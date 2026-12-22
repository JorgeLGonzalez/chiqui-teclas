/**
 * Chiqui Teclas usage analytics: the Google Apps Script web app that writes
 * the game's usage rows to a Google Sheet (SPEC: Analytics). The README's
 * "Usage analytics" section says how to set it up.
 *
 * The game sends each row as JSON in a POST body (`navigator.sendBeacon`, as
 * text/plain). The web app's URL is public in the site, so every row is
 * checked before it's added: a known event, exactly that event's fields, and
 * every value in range. Anything else is dropped without a word.
 *
 * FIELDS must match `ROW_FIELDS` in `src/logic/analytics.ts` (and its limits,
 * `ANALYTICS.limits` in `src/config.ts`); `src/analytics/appsScript.test.ts`
 * checks that they do. After changing this file, paste it into the Apps
 * Script editor again and deploy a new version (README).
 */

/** The tab the rows go to. It's made, with a header row, if it isn't there. */
var SHEET_NAME = 'Usage';

var SECONDS = { kind: 'int', min: 0, max: 86400 };
var COUNT = { kind: 'int', min: 0, max: 100000 };
var BOOL = { kind: 'bool' };

var COMMON = {
  event: { kind: 'enum', values: ['session_start', 'game_end', 'session_end'] },
  time: { kind: 'time' },
  visitor: { kind: 'id' },
  session: { kind: 'id' },
  build: { kind: 'build' },
};

function withCommon(fields) {
  var all = {};
  Object.keys(COMMON).forEach(function (key) {
    all[key] = COMMON[key];
  });
  Object.keys(fields).forEach(function (key) {
    all[key] = fields[key];
  });
  return all;
}

/** Every field of each event, with what it may hold. */
var FIELDS = {
  session_start: withCommon({
    device: { kind: 'enum', values: ['iPad', 'Mac', 'Chromebook', 'other'] },
    tapMode: BOOL,
    language: { kind: 'enum', values: ['es', 'en'] },
    fullScreen: BOOL,
    browser: { kind: 'enum', values: ['Safari', 'Chrome', 'Edge', 'Firefox', 'Samsung Internet', 'other'] },
    browserVersion: { kind: 'int', min: 0, max: 999 },
    os: { kind: 'enum', values: ['iPadOS', 'iOS', 'macOS', 'ChromeOS', 'Windows', 'Android', 'Linux', 'other'] },
    formFactor: { kind: 'enum', values: ['phone', 'tablet', 'desktop'] },
    timeZone: { kind: 'timeZone' },
    region: { kind: 'region' },
    country: { kind: 'country' },
  }),
  game_end: withCommon({
    mode: { kind: 'enum', values: ['relaxed', 'challenge'] },
    letterSet: { kind: 'enum', values: ['all', 'vowels', 'homeRow', 'topRow', 'bottomRow', 'name'] },
    letterCase: { kind: 'enum', values: ['upper', 'lower'] },
    tapMode: BOOL,
    end: { kind: 'enum', values: ['over', 'quit', 'hidden'] },
    continued: BOOL,
    seconds: SECONDS,
    hits: COUNT,
    misses: COUNT,
    wrongKeys: COUNT,
    calmDowns: COUNT,
    level: { kind: 'int', min: 1, max: 1000 },
    cheers: COUNT,
    clouds: { kind: 'int', min: 0, max: 100 },
    idlePauses: COUNT,
  }),
  session_end: withCommon({
    seconds: SECONDS,
    games: { kind: 'int', min: 0, max: 10000 },
  }),
};

/**
 * The sheet's columns, in order: when the row arrived, then every field of
 * every event. New fields go at the end, so a sheet made by an older version
 * keeps its columns; `usageSheet` adds their headers.
 */
var COLUMNS = [
  'received',
  'time',
  'event',
  'visitor',
  'session',
  'build',
  'device',
  'tapMode',
  'language',
  'fullScreen',
  'mode',
  'letterSet',
  'letterCase',
  'end',
  'continued',
  'seconds',
  'hits',
  'misses',
  'wrongKeys',
  'calmDowns',
  'level',
  'cheers',
  'clouds',
  'games',
  'idlePauses',
  'browser',
  'browserVersion',
  'os',
  'formFactor',
  'timeZone',
  'region',
  'country',
];

var ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
var TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;
var BUILD = /^[0-9a-z.-]{1,40}$/;
var TIME_ZONE = /^$|^[A-Za-z]+(\/[A-Za-z0-9_+-]+){0,2}$/;
var REGION = /^$|^[\p{L}][\p{L} .'-]{0,39}$/u;
var COUNTRY = /^$|^[A-Z]{2}$/;

/** The largest POST body read; a real row is well under 1 KB. */
var MOST_BYTES = 2000;

function fits(rule, value) {
  switch (rule.kind) {
    case 'enum':
      return typeof value === 'string' && rule.values.indexOf(value) !== -1;
    case 'int':
      return typeof value === 'number' && value % 1 === 0 && value >= rule.min && value <= rule.max;
    case 'bool':
      return typeof value === 'boolean';
    case 'id':
      return typeof value === 'string' && ID.test(value);
    case 'time':
      return typeof value === 'string' && TIME.test(value) && !isNaN(Date.parse(value));
    case 'build':
      return typeof value === 'string' && BUILD.test(value);
    case 'timeZone':
      return typeof value === 'string' && value.length <= 40 && TIME_ZONE.test(value);
    case 'region':
      return typeof value === 'string' && REGION.test(value);
    case 'country':
      return typeof value === 'string' && COUNTRY.test(value);
    default:
      return false;
  }
}

/** The row if it's one the sheet takes, else null. */
function checkRow(row) {
  if (typeof row !== 'object' || row === null || Array.isArray(row)) return null;
  if (!Object.prototype.hasOwnProperty.call(FIELDS, row.event)) return null;
  var fields = FIELDS[row.event];
  var keys = Object.keys(row);
  if (keys.length !== Object.keys(fields).length) return null;
  for (var i = 0; i < keys.length; i++) {
    var key = keys[i];
    if (!Object.prototype.hasOwnProperty.call(fields, key) || !fits(fields[key], row[key])) return null;
  }
  return row;
}

/** The row's cells, in COLUMNS order; blank for the fields its event doesn't have. */
function toCells(row, received) {
  return COLUMNS.map(function (column) {
    if (column === 'received') return received;
    if (column === 'time') return new Date(row.time);
    return Object.prototype.hasOwnProperty.call(row, column) ? row[column] : '';
  });
}

/**
 * The Usage tab, made with a frozen header row if it's missing. A header row
 * from an older version of this script gets the newer columns' headers added
 * at its end.
 */
function usageSheet() {
  var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = spreadsheet.getSheetByName(SHEET_NAME);
  if (sheet === null) {
    sheet = spreadsheet.insertSheet(SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(COLUMNS);
    sheet.setFrozenRows(1);
  } else if (sheet.getLastColumn() < COLUMNS.length) {
    var from = sheet.getLastColumn();
    sheet.getRange(1, from + 1, 1, COLUMNS.length - from).setValues([COLUMNS.slice(from)]);
  }
  return sheet;
}

/** Parses and checks a POST body; the row, or null. */
function readRow(e) {
  var body = e && e.postData && typeof e.postData.contents === 'string' ? e.postData.contents : '';
  if (body === '' || body.length > MOST_BYTES) return null;
  try {
    return checkRow(JSON.parse(body));
  } catch {
    return null;
  }
}

/** The web app: adds a row that passes the checks. It answers "ok" either way; a beacon never reads it. */
// eslint-disable-next-line no-unused-vars -- Apps Script calls it.
function doPost(e) {
  var row = readRow(e);
  if (row !== null) {
    var lock = LockService.getScriptLock();
    if (lock.tryLock(10000)) {
      try {
        usageSheet().appendRow(toCells(row, new Date()));
      } finally {
        lock.releaseLock();
      }
    }
  }
  return ContentService.createTextOutput('ok');
}

/** Opening the web app's URL in a browser says it's up. Nothing is added. */
// eslint-disable-next-line no-unused-vars -- Apps Script calls it.
function doGet() {
  return ContentService.createTextOutput('Chiqui Teclas usage: ok');
}

/**
 * Run this once from the editor (Run ▶ with "setUp" picked) to make the
 * Usage tab and its header row, and to grant the script access to the sheet.
 */
// eslint-disable-next-line no-unused-vars -- run by hand from the editor.
function setUp() {
  usageSheet();
}
