/**
 * Runs `analytics/apps-script.js`, the Google Apps Script web app, with
 * stand-ins for Apps Script's services, and checks that it takes the rows
 * the game builds, drops bad ones, and checks the same fields and limits as
 * `src/logic/analytics.ts`.
 */
import { describe, expect, it } from 'vitest';
import script from '../../analytics/apps-script.js?raw';
import { gameEndRow, ROW_FIELDS, sessionEndRow, sessionStartRow, startTally, tallyHit } from '../logic/analytics';

interface FakeSheet {
  rows: unknown[][];
  frozen: number;
}

function loadScript() {
  const sheets = new Map<string, FakeSheet>();
  const spreadsheet = {
    getSheetByName: (name: string) => (sheets.has(name) ? sheetApi(name) : null),
    insertSheet: (name: string) => {
      sheets.set(name, { rows: [], frozen: 0 });
      return sheetApi(name);
    },
  };
  function sheetApi(name: string) {
    const sheet = sheets.get(name);
    if (sheet === undefined) throw new Error(`no sheet ${name}`);
    return {
      getLastRow: () => sheet.rows.length,
      getLastColumn: () => Math.max(0, ...sheet.rows.map((row) => row.length)),
      getRange: (row: number, column: number, rows: number, columns: number) => ({
        setValues: (values: unknown[][]) => {
          expect([values.length, values[0]?.length]).toEqual([rows, columns]);
          values.forEach((cells, i) => {
            const target = sheet.rows[row - 1 + i] ?? [];
            cells.forEach((cell, j) => {
              target[column - 1 + j] = cell;
            });
            sheet.rows[row - 1 + i] = target;
          });
        },
      }),
      appendRow: (cells: unknown[]) => {
        sheet.rows.push(cells);
      },
      setFrozenRows: (rows: number) => {
        sheet.frozen = rows;
      },
    };
  }
  let locked = false;
  const services = {
    SpreadsheetApp: { getActiveSpreadsheet: () => spreadsheet },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => {
          locked = true;
          return true;
        },
        releaseLock: () => {
          locked = false;
        },
      }),
    },
    ContentService: { createTextOutput: (text: string) => ({ text }) },
  };
  const run = new Function(
    ...Object.keys(services),
    `${script}\nreturn { doPost: doPost, doGet: doGet, setUp: setUp, checkRow: checkRow, FIELDS: FIELDS, COLUMNS: COLUMNS };`,
  ) as (...args: unknown[]) => {
    doPost(e: unknown): { text: string };
    doGet(): { text: string };
    setUp(): void;
    checkRow(row: unknown): unknown;
    FIELDS: unknown;
    COLUMNS: string[];
  };
  const api = run(...Object.values(services));
  return { ...api, sheets, isLocked: () => locked };
}

const VISITOR = '0f8fad5b-d9cb-469f-a165-70867728950e';
const SESSION = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const T0 = Date.UTC(2026, 11, 20, 15, 0, 0);
const context = { visitor: VISITOR, session: SESSION, build: 'abc1234', now: T0 };

const ROWS = [
  sessionStartRow(context, {
    device: 'iPad',
    tapMode: true,
    language: 'es',
    fullScreen: true,
    browser: 'Safari',
    browserVersion: 18,
    os: 'iPadOS',
    formFactor: 'tablet',
    timeZone: 'America/Puerto_Rico',
    region: 'Puerto Rico',
    country: 'PR',
  }),
  gameEndRow(
    { ...context, now: T0 + 60_000 },
    tallyHit(startTally({ mode: 'challenge', letterSet: 'name', letterCase: 'lower', tapMode: true, now: T0 })),
    'over',
  ),
  sessionEndRow({ ...context, now: T0 + 90_000 }, { startedAt: T0, games: 1 }),
];

const post = (body: string) => ({ postData: { contents: body, type: 'text/plain' } });

describe('the Apps Script', () => {
  it('checks the same fields and limits as the game', () => {
    expect(loadScript().FIELDS).toEqual(ROW_FIELDS);
  });

  it('has a column for every field of every event', () => {
    const { COLUMNS } = loadScript();
    const fields = new Set(Object.values(ROW_FIELDS).flatMap((fields) => Object.keys(fields)));
    expect(new Set(COLUMNS)).toEqual(new Set(['received', ...fields]));
    expect(COLUMNS).toHaveLength(fields.size + 1);
  });

  it('takes every row the game builds', () => {
    const { checkRow } = loadScript();
    for (const row of ROWS) {
      expect(checkRow(JSON.parse(JSON.stringify(row)))).not.toBeNull();
    }
  });

  it.each([
    ['an unknown event', { ...ROWS[2], event: 'hack' }],
    ['an extra field', { ...ROWS[2], note: 'hi' }],
    ['a number too big', { ...ROWS[2], seconds: 86_401 }],
    ['a string for a number', { ...ROWS[2], games: '1' }],
    ['a formula', { ...ROWS[0], device: '=IMPORTXML("x")' }],
    ['the letters of a name', { ...ROWS[1], letterSet: 'ANA' }],
  ])('drops %s', (_why, row) => {
    expect(loadScript().checkRow(row)).toBeNull();
  });

  it('adds each good row under a header row, in column order, with blanks for other events', () => {
    const script = loadScript();
    for (const row of ROWS) {
      expect(script.doPost(post(JSON.stringify(row))).text).toBe('ok');
    }
    const sheet = script.sheets.get('Usage');
    expect(sheet?.frozen).toBe(1);
    const [header, start, game, end] = sheet?.rows ?? [];
    expect(header).toEqual(script.COLUMNS);
    const cell = (cells: unknown[] | undefined, column: string) => cells?.[script.COLUMNS.indexOf(column)];
    expect(cell(start, 'event')).toBe('session_start');
    expect(cell(start, 'device')).toBe('iPad');
    expect(cell(start, 'hits')).toBe('');
    expect(cell(start, 'time')).toEqual(new Date(T0));
    expect(cell(start, 'received')).toBeInstanceOf(Date);
    expect(cell(game, 'letterSet')).toBe('name');
    expect(cell(game, 'hits')).toBe(1);
    expect(cell(game, 'device')).toBe('');
    expect(cell(end, 'games')).toBe(1);
    expect(script.isLocked()).toBe(false);
  });

  it('says it is up on a GET, and setUp makes the Usage tab with its header', () => {
    const script = loadScript();
    expect(script.doGet().text).toBe('Chiqui Teclas usage: ok');
    expect(script.sheets.size).toBe(0);
    script.setUp();
    script.setUp();
    expect(script.sheets.get('Usage')?.rows).toEqual([script.COLUMNS]);
  });

  it('adds the newer columns’ headers to a sheet made by an older version, and its rows line up', () => {
    const script = loadScript();
    script.setUp();
    const sheet = script.sheets.get('Usage');
    if (sheet === undefined) throw new Error('no Usage tab');
    // The header row before idlePauses was added.
    const old = script.COLUMNS.slice(0, script.COLUMNS.indexOf('idlePauses'));
    sheet.rows = [old];
    expect(script.doPost(post(JSON.stringify(ROWS[1]))).text).toBe('ok');
    const [header, game] = sheet.rows;
    expect(header).toEqual(script.COLUMNS);
    expect(game?.[script.COLUMNS.indexOf('idlePauses')]).toBe(0);
    expect(game?.[script.COLUMNS.indexOf('hits')]).toBe(1);
  });

  it.each([
    ['no body', {}],
    ['an empty body', post('')],
    ['not JSON', post('{event:')],
    ['a body too long', post(JSON.stringify({ ...ROWS[2], pad: 'x'.repeat(3000) }))],
    ['a bad row', post(JSON.stringify({ ...ROWS[2], event: 'hack' }))],
  ])('adds nothing for %s, and still answers ok', (_why, e) => {
    const script = loadScript();
    expect(script.doPost(e).text).toBe('ok');
    expect(script.sheets.size).toBe(0);
  });
});
