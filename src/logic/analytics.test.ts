import { describe, expect, it } from 'vitest';
import { ANALYTICS } from '../config';
import {
  browserProfile,
  checkRow,
  gameEndRow,
  guessDevice,
  isId,
  NO_PLACE,
  placeFromLookup,
  ROW_FIELDS,
  sessionEndRow,
  sessionStartRow,
  startTally,
  tallyCalmDown,
  tallyIdlePause,
  tallyCheer,
  tallyClouds,
  tallyHit,
  tallyLevel,
  tallyMiss,
  tallyPause,
  tallyResume,
  tallyWrongKey,
  timeZoneOrEmpty,
  usageOutput,
  uuidFromBytes,
  wholeSeconds,
  type GameTally,
  type RowContext,
  type UsageConditions,
} from './analytics';

const VISITOR = '0f8fad5b-d9cb-469f-a165-70867728950e';
const SESSION = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const T0 = Date.UTC(2026, 11, 20, 15, 0, 0);

const at = (now: number): RowContext => ({ visitor: VISITOR, session: SESSION, build: 'abc1234', now });

/** What the browser and the lookup add to a session_start row. */
const MORE = {
  browser: 'Safari',
  browserVersion: 18,
  os: 'iPadOS',
  formFactor: 'tablet',
  timeZone: 'America/Puerto_Rico',
  region: 'Puerto Rico',
  country: 'PR',
} as const;

const START = { mode: 'relaxed', letterSet: 'all', letterCase: 'upper', tapMode: true, now: T0 } as const;

describe('rows', () => {
  it('builds a session_start row with the spec fields', () => {
    const row = sessionStartRow(at(T0), { device: 'iPad', tapMode: true, language: 'es', fullScreen: false, ...MORE });
    expect(row).toEqual({
      event: 'session_start',
      time: '2026-12-20T15:00:00.000Z',
      visitor: VISITOR,
      session: SESSION,
      build: 'abc1234',
      device: 'iPad',
      tapMode: true,
      language: 'es',
      fullScreen: false,
      ...MORE,
    });
    expect(checkRow(row)).toBe(true);
    expect(checkRow({ ...row, timeZone: '', region: '', country: '' })).toBe(true);
  });

  it('builds a session_end row with its length and games', () => {
    const row = sessionEndRow(at(T0 + 125_400), { startedAt: T0, games: 2 });
    expect(row).toMatchObject({ event: 'session_end', seconds: 125, games: 2 });
    expect(Object.keys(row).sort()).toEqual(Object.keys(ROW_FIELDS.session_end).sort());
    expect(checkRow(row)).toBe(true);
  });

  it('builds a game_end row from a tally, with paused time left out', () => {
    let tally = startTally(START);
    tally = tallyHit(tallyHit(tallyHit(tally)));
    tally = tallyWrongKey(tally);
    tally = tallyLevel(tally, 2);
    tally = tallyMiss(tally, 1);
    tally = tallyClouds(tallyClouds(tally, 2), 1);
    tally = tallyPause(tally, T0 + 30_000);
    tally = tallyResume(tally, T0 + 90_000);
    const row = gameEndRow(at(T0 + 100_000), tally, 'quit');
    expect(row).toEqual({
      event: 'game_end',
      time: '2026-12-20T15:01:40.000Z',
      visitor: VISITOR,
      session: SESSION,
      build: 'abc1234',
      mode: 'relaxed',
      letterSet: 'all',
      letterCase: 'upper',
      tapMode: true,
      end: 'quit',
      continued: false,
      seconds: 40,
      hits: 3,
      misses: 1,
      wrongKeys: 1,
      calmDowns: 0,
      level: 2,
      cheers: 0,
      clouds: 2,
      idlePauses: 0,
    });
    expect(checkRow(row)).toBe(true);
  });

  it('says "name" for My name, and nothing of the name or its letters', () => {
    const tally = startTally({ ...START, letterSet: 'name' });
    const row = gameEndRow(at(T0 + 1000), tally, 'over');
    expect(row.letterSet).toBe('name');
    const text = JSON.stringify(row);
    // The row's fields are fixed and none holds free text; the check would drop any other field.
    expect(Object.keys(row).sort()).toEqual(Object.keys(ROW_FIELDS.game_end).sort());
    expect(checkRow({ ...row, name: 'Ana' })).toBe(false);
    expect(checkRow({ ...row, letters: ['A', 'N'] })).toBe(false);
    expect(text).not.toMatch(/Ana/);
  });

  it('counts cheers, calm downs and idle pauses', () => {
    const tally = tallyIdlePause(tallyCalmDown(tallyCheer(tallyCheer(startTally(START)))));
    expect(gameEndRow(at(T0), tally, 'over')).toMatchObject({ cheers: 2, calmDowns: 1, idlePauses: 1 });
  });

  it('continues a game from an earlier session at its level and clouds', () => {
    const paused = startTally({ ...START, continuing: { level: 3, clouds: 2, playing: false } });
    expect(paused).toMatchObject({ continued: true, level: 3, clouds: 2, playingSince: null });
    const row = gameEndRow(at(T0 + 60_000), tallyResume(paused, T0 + 50_000), 'over');
    expect(row).toMatchObject({ continued: true, seconds: 10, level: 3, clouds: 2 });
  });

  it('keeps the highest level when Relajado steps down', () => {
    const tally = tallyMiss(tallyLevel(startTally(START), 3), 2);
    expect(tally.level).toBe(3);
  });

  it('pausing twice or resuming while playing changes nothing', () => {
    const tally = startTally(START);
    expect(tallyResume(tally, T0 + 5)).toBe(tally);
    const paused = tallyPause(tally, T0 + 1000);
    expect(tallyPause(paused, T0 + 9000)).toBe(paused);
  });

  it('caps long times at the limit', () => {
    expect(wholeSeconds(10 * 86_400_000)).toBe(ANALYTICS.limits.seconds);
    expect(wholeSeconds(-5)).toBe(0);
    const tally: GameTally = { ...startTally(START), playedMs: 10 * 86_400_000, playingSince: null };
    expect(checkRow(gameEndRow(at(T0), tally, 'over'))).toBe(true);
  });
});

describe('checkRow', () => {
  const good = sessionEndRow(at(T0 + 5000), { startedAt: T0, games: 0 });

  it('takes a good row', () => {
    expect(checkRow(good)).toBe(true);
  });

  it.each([
    ['not an object', 'session_end'],
    ['null', null],
    ['an array', [good]],
    ['an unknown event', { ...good, event: 'page_view' }],
    ['an extra field', { ...good, extra: 1 }],
    ['a missing field', Object.fromEntries(Object.entries(good).filter(([key]) => key !== 'games'))],
    ['an undefined field', { ...good, games: undefined }],
    ['a field of another event', { ...good, device: 'iPad' }],
    ['a fraction', { ...good, seconds: 1.5 }],
    ['a negative number', { ...good, games: -1 }],
    ['a number too big', { ...good, games: ANALYTICS.limits.games + 1 }],
    ['a number as a string', { ...good, seconds: '5' }],
    ['a bad visitor ID', { ...good, visitor: 'Ana' }],
    ['a bad time', { ...good, time: 'yesterday' }],
    ['an impossible time', { ...good, time: '2026-13-45T99:00:00.000Z' }],
    ['a long build', { ...good, build: 'x'.repeat(41) }],
    ['a formula', { ...good, build: '=HYPERLINK("x")' }],
  ])('drops a row with %s', (_why, row) => {
    expect(checkRow(row)).toBe(false);
  });

  it('drops a session_start with an unknown device or a string for a boolean', () => {
    const row = sessionStartRow(at(T0), { device: 'Mac', tapMode: false, language: 'en', fullScreen: true, ...MORE });
    expect(checkRow({ ...row, device: 'iPhone' })).toBe(false);
    expect(checkRow({ ...row, tapMode: 'false' })).toBe(false);
  });

  it.each([
    ['an unknown browser', { browser: 'Opera' }],
    ['a version past the limit', { browserVersion: 1000 }],
    ['a time zone that isn’t one', { timeZone: '=1+1' }],
    ['a region with digits or a formula', { region: '=HYPERLINK("x")' }],
    ['a region too long', { region: 'A'.repeat(41) }],
    ['a country that isn’t two capitals', { country: 'usa' }],
    ['an IP address left in', { ip: '203.0.113.7' }],
  ])('drops a session_start row with %s', (_why, change) => {
    const row = sessionStartRow(at(T0), { device: 'Mac', tapMode: false, language: 'en', fullScreen: true, ...MORE });
    expect(checkRow({ ...row, ...change })).toBe(false);
  });
});

describe('browserProfile', () => {
  const UA = {
    ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
    macSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
    macChrome: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    chromebook: 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
    windowsEdge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
    firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
    iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
    iphoneSafari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
    androidPhone: 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
    androidTablet: 'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  };

  it.each([
    ['an iPad, which says Macintosh but has touch', UA.ipad, 5, { browser: 'Safari', browserVersion: 18, os: 'iPadOS', formFactor: 'tablet' }],
    ['Safari on a Mac', UA.macSafari, 0, { browser: 'Safari', browserVersion: 18, os: 'macOS', formFactor: 'desktop' }],
    ['Chrome on a Mac', UA.macChrome, 0, { browser: 'Chrome', browserVersion: 131, os: 'macOS', formFactor: 'desktop' }],
    ['a Chromebook', UA.chromebook, 0, { browser: 'Chrome', browserVersion: 130, os: 'ChromeOS', formFactor: 'desktop' }],
    ['Edge on Windows', UA.windowsEdge, 0, { browser: 'Edge', browserVersion: 131, os: 'Windows', formFactor: 'desktop' }],
    ['Firefox', UA.firefox, 0, { browser: 'Firefox', browserVersion: 133, os: 'Windows', formFactor: 'desktop' }],
    ['Chrome on an iPhone', UA.iphoneChrome, 5, { browser: 'Chrome', browserVersion: 131, os: 'iOS', formFactor: 'phone' }],
    ['Safari on an iPhone', UA.iphoneSafari, 5, { browser: 'Safari', browserVersion: 18, os: 'iOS', formFactor: 'phone' }],
    ['Samsung Internet on a phone', UA.androidPhone, 5, { browser: 'Samsung Internet', browserVersion: 26, os: 'Android', formFactor: 'phone' }],
    ['an Android tablet', UA.androidTablet, 5, { browser: 'Chrome', browserVersion: 131, os: 'Android', formFactor: 'tablet' }],
    ['something else', 'curl/8.0', 0, { browser: 'other', browserVersion: 0, os: 'other', formFactor: 'desktop' }],
  ])('knows %s', (_what, userAgent, touch, expected) => {
    expect(browserProfile(userAgent, touch)).toEqual(expected);
  });
});

describe('timeZoneOrEmpty', () => {
  it('keeps an IANA name and drops anything else', () => {
    expect(timeZoneOrEmpty('America/Puerto_Rico')).toBe('America/Puerto_Rico');
    expect(timeZoneOrEmpty('America/Argentina/Buenos_Aires')).toBe('America/Argentina/Buenos_Aires');
    expect(timeZoneOrEmpty('UTC')).toBe('UTC');
    expect(timeZoneOrEmpty('Etc/GMT+4')).toBe('Etc/GMT+4');
    expect(timeZoneOrEmpty(undefined)).toBe('');
    expect(timeZoneOrEmpty('=cmd|x')).toBe('');
  });
});

describe('placeFromLookup', () => {
  it('keeps the region and the country only: never the IP address, the city or the coordinates', () => {
    const answer = {
      ip: '203.0.113.7',
      city: 'Cambridge',
      region: 'Massachusetts',
      country: 'US',
      loc: '42.3,-71.1',
      org: 'AS7922 Comcast',
      postal: '02139',
      timezone: 'America/New_York',
    };
    expect(placeFromLookup(answer)).toEqual({ region: 'Massachusetts', country: 'US' });
    expect(placeFromLookup({ region: 'Puerto Rico', country: 'PR' })).toEqual({ region: 'Puerto Rico', country: 'PR' });
    expect(placeFromLookup({ region: 'Río Grande', country: 'pr' })).toEqual({ region: 'Río Grande', country: 'PR' });
  });

  it('empties anything that isn’t a short name or a two-letter code', () => {
    expect(placeFromLookup(null)).toEqual(NO_PLACE);
    expect(placeFromLookup('Massachusetts')).toEqual(NO_PLACE);
    expect(placeFromLookup({ region: 42, country: 'USA' })).toEqual(NO_PLACE);
    expect(placeFromLookup({ region: '=IMPORTXML("x")', country: 'US' })).toEqual({ region: '', country: 'US' });
    expect(placeFromLookup({ bogon: true, ip: '127.0.0.1' })).toEqual(NO_PLACE);
  });
});

describe('usageOutput', () => {
  const live: UsageConditions = {
    usageStats: true,
    debug: false,
    dev: false,
    webdriver: false,
    globalPrivacyControl: false,
    url: 'https://script.google.com/macros/s/x/exec',
  };

  it('sends in a live build with a URL', () => {
    expect(usageOutput(live)).toBe('send');
  });

  it.each([
    ['in dev', { dev: true }],
    ['under automation', { webdriver: true }],
    ['with Global Privacy Control', { globalPrivacyControl: true }],
    ['with no URL', { url: '' }],
  ])('sends nothing %s', (_why, change) => {
    expect(usageOutput({ ...live, ...change })).toBe('off');
  });

  it('logs instead of sending with ?debug=1, even in dev or under automation', () => {
    expect(usageOutput({ ...live, debug: true })).toBe('log');
    expect(usageOutput({ ...live, debug: true, dev: true, webdriver: true, url: '' })).toBe('log');
  });

  it('does nothing at all, not even the log, with usage stats off', () => {
    expect(usageOutput({ ...live, usageStats: false })).toBe('off');
    expect(usageOutput({ ...live, usageStats: false, debug: true })).toBe('off');
  });
});

describe('guessDevice', () => {
  it.each([
    ['Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15', 5, 'iPad'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari', 5, 'iPad'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0', 0, 'Mac'],
    ['Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 Chrome/131.0', 10, 'Chromebook'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', 5, 'other'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0', 0, 'other'],
  ] as const)('%s with %i touch points is %s', (userAgent, touchPoints, device) => {
    expect(guessDevice(userAgent, touchPoints)).toBe(device);
  });
});

describe('IDs', () => {
  it('makes a version 4 UUID from 16 bytes', () => {
    const id = uuidFromBytes(new Uint8Array(16).fill(0xff));
    expect(id).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
    expect(isId(id)).toBe(true);
    expect(isId(uuidFromBytes(new Uint8Array(16)))).toBe(true);
  });

  it('needs exactly 16 bytes', () => {
    expect(() => uuidFromBytes(new Uint8Array(8))).toThrow();
  });
});
