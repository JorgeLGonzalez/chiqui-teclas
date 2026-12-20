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
  sessionStartRow(context, { device: 'iPad', tapMode: true, language: 'es', fullScreen: true }),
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
