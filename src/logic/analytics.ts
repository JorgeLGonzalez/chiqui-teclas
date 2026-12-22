/**
 * Usage analytics rows (SPEC: Analytics): building them from a session and a
 * game, and checking them. Pure: the browser side (`src/analytics/`) reads
 * the page, the store and the bus, and feeds what happened in here.
 *
 * Rows are flat, so each field is a column of the sheet. A game's row never
 * carries the letters of "My name", only that the set was "name".
 *
 * `analytics/apps-script.js` checks every row it receives against its own
 * copy of `ROW_FIELDS`, and `appsScript.test.ts` checks that the two match.
 */
import { ANALYTICS, type Mode } from '../config';
import type { Language } from './letterNames';
import type { FixedLetterSet } from './letters';

export type AnalyticsEvent = 'session_start' | 'game_end' | 'session_end';

/** The device, guessed from the user agent and the touch points. */
export type Device = 'iPad' | 'Mac' | 'Chromebook' | 'other';

export const BROWSERS = ['Safari', 'Chrome', 'Edge', 'Firefox', 'Samsung Internet', 'other'] as const;
export type Browser = (typeof BROWSERS)[number];
export const SYSTEMS = ['iPadOS', 'iOS', 'macOS', 'ChromeOS', 'Windows', 'Android', 'Linux', 'other'] as const;
export type OperatingSystem = (typeof SYSTEMS)[number];
export const FORM_FACTORS = ['phone', 'tablet', 'desktop'] as const;
export type FormFactor = (typeof FORM_FACTORS)[number];

/** The browser, its major version (0 when unknown), the operating system and the kind of device, from the user agent. */
export interface BrowserProfile {
  readonly browser: Browser;
  readonly browserVersion: number;
  readonly os: OperatingSystem;
  readonly formFactor: FormFactor;
}

/**
 * Roughly where the session is (SPEC: Analytics, Region): the state or region
 * and the two-letter country, from an IP lookup. Empty when unknown. Never the
 * IP address, a city or coordinates.
 */
export interface Place {
  readonly region: string;
  readonly country: string;
}

export const NO_PLACE: Place = { region: '', country: '' };

/** The kind of letter set: a fixed set, or "name" for "My name" (never its letters). */
export type LetterSetKind = FixedLetterSet | 'name';

/**
 * How a game's row came to be sent: game over, a parent quitting to the
 * title, or the page being hidden mid-game (the session ended; if the page
 * comes back, the rest of the game is a new row with `continued`).
 */
export type GameEnd = 'over' | 'quit' | 'hidden';

interface RowBase {
  readonly event: AnalyticsEvent;
  /** When the row was made, as an ISO 8601 UTC time. */
  readonly time: string;
  /** The anonymous visitor ID: a random UUID kept in `localStorage`. */
  readonly visitor: string;
  /** The session's random UUID. */
  readonly session: string;
  /** The site's build: the commit it was built from. */
  readonly build: string;
}

export interface SessionStartRow extends RowBase, BrowserProfile, Place {
  readonly event: 'session_start';
  readonly device: Device;
  readonly tapMode: boolean;
  readonly language: Language;
  readonly fullScreen: boolean;
  /** The device's time zone ("America/Puerto_Rico"), or empty when the browser doesn't say. */
  readonly timeZone: string;
}

export interface GameEndRow extends RowBase {
  readonly event: 'game_end';
  readonly mode: Mode;
  readonly letterSet: LetterSetKind;
  readonly letterCase: 'upper' | 'lower';
  readonly tapMode: boolean;
  readonly end: GameEnd;
  /** True for the rest of a game that started in an earlier session. */
  readonly continued: boolean;
  /** Seconds played, paused time left out. */
  readonly seconds: number;
  readonly hits: number;
  readonly misses: number;
  readonly wrongKeys: number;
  readonly calmDowns: number;
  /** The highest level reached. */
  readonly level: number;
  readonly cheers: number;
  /** The most clouds at once. */
  readonly clouds: number;
  /** Times the game paused because nobody was playing ("¿Sigues ahí?"). */
  readonly idlePauses: number;
}

export interface SessionEndRow extends RowBase {
  readonly event: 'session_end';
  /** How long the session lasted, in seconds. */
  readonly seconds: number;
  /** Game rows sent in this session. */
  readonly games: number;
}

export type AnalyticsRow = SessionStartRow | GameEndRow | SessionEndRow;

// ---------------------------------------------------------------------------
// The fields each event carries, and what each may hold.

export type FieldRule =
  | { readonly kind: 'enum'; readonly values: readonly string[] }
  | { readonly kind: 'int'; readonly min: number; readonly max: number }
  | { readonly kind: 'bool' }
  | { readonly kind: 'id' }
  | { readonly kind: 'time' }
  | { readonly kind: 'build' }
  /** An IANA time zone name, or empty. */
  | { readonly kind: 'timeZone' }
  /** A region's name (letters, spaces and a little punctuation, short), or empty. */
  | { readonly kind: 'region' }
  /** A two-letter country code, or empty. */
  | { readonly kind: 'country' };

const { limits } = ANALYTICS;
const count: FieldRule = { kind: 'int', min: 0, max: limits.count };
const seconds: FieldRule = { kind: 'int', min: 0, max: limits.seconds };
const bool: FieldRule = { kind: 'bool' };

const COMMON: Readonly<Record<keyof RowBase, FieldRule>> = {
  event: { kind: 'enum', values: ['session_start', 'game_end', 'session_end'] },
  time: { kind: 'time' },
  visitor: { kind: 'id' },
  session: { kind: 'id' },
  build: { kind: 'build' },
};

/** Every field of each event, with its rule. A row with any other field, or one missing, is dropped. */
export const ROW_FIELDS: {
  readonly [E in AnalyticsEvent]: Readonly<Record<keyof Extract<AnalyticsRow, { event: E }>, FieldRule>>;
} = {
  session_start: {
    ...COMMON,
    device: { kind: 'enum', values: ['iPad', 'Mac', 'Chromebook', 'other'] },
    tapMode: bool,
    language: { kind: 'enum', values: ['es', 'en'] },
    fullScreen: bool,
    browser: { kind: 'enum', values: BROWSERS },
    browserVersion: { kind: 'int', min: 0, max: limits.browserVersion },
    os: { kind: 'enum', values: SYSTEMS },
    formFactor: { kind: 'enum', values: FORM_FACTORS },
    timeZone: { kind: 'timeZone' },
    region: { kind: 'region' },
    country: { kind: 'country' },
  },
  game_end: {
    ...COMMON,
    mode: { kind: 'enum', values: ['relaxed', 'challenge'] },
    letterSet: { kind: 'enum', values: ['all', 'vowels', 'homeRow', 'topRow', 'bottomRow', 'name'] },
    letterCase: { kind: 'enum', values: ['upper', 'lower'] },
    tapMode: bool,
    end: { kind: 'enum', values: ['over', 'quit', 'hidden'] },
    continued: bool,
    seconds,
    hits: count,
    misses: count,
    wrongKeys: count,
    calmDowns: count,
    level: { kind: 'int', min: 1, max: limits.level },
    cheers: count,
    clouds: { kind: 'int', min: 0, max: limits.clouds },
    idlePauses: count,
  },
  session_end: {
    ...COMMON,
    seconds,
    games: { kind: 'int', min: 0, max: limits.games },
  },
};

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;
const BUILD = /^[0-9a-z.-]{1,40}$/;
const TIME_ZONE = /^$|^[A-Za-z]+(\/[A-Za-z0-9_+-]+){0,2}$/;
const REGION = /^$|^[\p{L}][\p{L} .'-]{0,39}$/u;
const COUNTRY = /^$|^[A-Z]{2}$/;

function fits(rule: FieldRule, value: unknown): boolean {
  switch (rule.kind) {
    case 'enum':
      return typeof value === 'string' && rule.values.includes(value);
    case 'int':
      return Number.isInteger(value) && (value as number) >= rule.min && (value as number) <= rule.max;
    case 'bool':
      return typeof value === 'boolean';
    case 'id':
      return typeof value === 'string' && ID.test(value);
    case 'time':
      return typeof value === 'string' && TIME.test(value) && !Number.isNaN(Date.parse(value));
    case 'build':
      return typeof value === 'string' && BUILD.test(value);
    case 'timeZone':
      return typeof value === 'string' && value.length <= 40 && TIME_ZONE.test(value);
    case 'region':
      return typeof value === 'string' && REGION.test(value);
    case 'country':
      return typeof value === 'string' && COUNTRY.test(value);
  }
}

function isEvent(value: unknown): value is AnalyticsEvent {
  return value === 'session_start' || value === 'game_end' || value === 'session_end';
}

/**
 * Whether `row` is a row the sheet accepts: a known event, exactly its
 * fields, and every value in range. The same check the Apps Script makes.
 */
export function checkRow(row: unknown): row is AnalyticsRow {
  if (typeof row !== 'object' || row === null || Array.isArray(row)) return false;
  const record = row as Readonly<Record<string, unknown>>;
  if (!isEvent(record.event)) return false;
  const fields: Readonly<Record<string, FieldRule>> = ROW_FIELDS[record.event];
  const keys = Object.keys(record);
  if (keys.length !== Object.keys(fields).length) return false;
  return keys.every((key) => {
    const rule = fields[key];
    return rule !== undefined && fits(rule, record[key]);
  });
}

// ---------------------------------------------------------------------------
// When rows go out.

export interface UsageConditions {
  /** Setup's usage stats setting. */
  readonly usageStats: boolean;
  /** `?debug=1`. */
  readonly debug: boolean;
  /** A dev build (`vite` rather than `vite build`). */
  readonly dev: boolean;
  /** `navigator.webdriver`: the page is driven by automation, such as the smoke test. */
  readonly webdriver: boolean;
  /** `navigator.globalPrivacyControl`: the browser asks not to be tracked. */
  readonly globalPrivacyControl: boolean;
  /** The Apps Script's URL; empty for none. */
  readonly url: string;
}

/**
 * What happens to a row: `send` it to the sheet, `log` it to the console
 * (with `?debug=1`, for agents; nothing is sent), or nothing at all (`off`).
 * Setup's usage stats off wins over everything, even the log.
 */
export function usageOutput(conditions: UsageConditions): 'send' | 'log' | 'off' {
  if (!conditions.usageStats) return 'off';
  if (conditions.debug) return 'log';
  if (conditions.dev || conditions.webdriver || conditions.globalPrivacyControl || conditions.url === '') {
    return 'off';
  }
  return 'send';
}

// ---------------------------------------------------------------------------
// Building rows.

/** The fields every row has but the event. */
export interface RowContext {
  readonly visitor: string;
  readonly session: string;
  readonly build: string;
  /** Now, in milliseconds since the epoch. */
  readonly now: number;
}

function base<E extends AnalyticsEvent>(event: E, context: RowContext) {
  return {
    event,
    time: new Date(context.now).toISOString(),
    visitor: context.visitor,
    session: context.session,
    build: context.build,
  };
}

/** Whole seconds in `ms`, no more than the limit. */
export function wholeSeconds(ms: number): number {
  return Math.min(Math.max(Math.round(ms / 1000), 0), limits.seconds);
}

function capped(value: number, max: number): number {
  return Math.min(Math.max(Math.round(value), 0), max);
}

export interface SessionStartFields extends BrowserProfile, Place {
  readonly device: Device;
  readonly tapMode: boolean;
  readonly language: Language;
  readonly fullScreen: boolean;
  readonly timeZone: string;
}

export function sessionStartRow(context: RowContext, fields: SessionStartFields): SessionStartRow {
  const { device, tapMode, language, fullScreen, browser, browserVersion, os, formFactor, timeZone, region, country } = fields;
  return {
    ...base('session_start', context),
    device,
    tapMode,
    language,
    fullScreen,
    browser,
    browserVersion,
    os,
    formFactor,
    timeZone,
    region,
    country,
  };
}

export function sessionEndRow(context: RowContext, session: { readonly startedAt: number; readonly games: number }): SessionEndRow {
  return {
    ...base('session_end', context),
    seconds: wholeSeconds(context.now - session.startedAt),
    games: capped(session.games, limits.games),
  };
}

/**
 * The device, guessed from the user agent and the touch points. iPadOS
 * Safari says "Macintosh" by default, so a Mac with touch is an iPad. An
 * iPhone or an Android phone is "other".
 */
export function guessDevice(userAgent: string, maxTouchPoints: number): Device {
  if (/iPad/.test(userAgent)) return 'iPad';
  if (/CrOS/.test(userAgent)) return 'Chromebook';
  if (/Macintosh/.test(userAgent)) return maxTouchPoints > 1 ? 'iPad' : 'Mac';
  return 'other';
}

/**
 * The browser, its major version, the operating system and the kind of
 * device, from the user agent and the touch points. iPadOS Safari says
 * "Macintosh", so a Mac with touch is an iPad. Chrome on iOS says CriOS,
 * Firefox FxiOS and Edge EdgiOS; every other browser checks come before
 * Chrome's and Safari's, which the others' user agents also name.
 */
export function browserProfile(userAgent: string, maxTouchPoints: number): BrowserProfile {
  const os = guessSystem(userAgent, maxTouchPoints);
  const formFactor: FormFactor =
    os === 'iPadOS' ? 'tablet' : os === 'iOS' ? 'phone' : os === 'Android' ? (/Mobile/.test(userAgent) ? 'phone' : 'tablet') : 'desktop';
  const found: readonly (readonly [Browser, RegExp])[] = [
    ['Samsung Internet', /SamsungBrowser\/(\d+)/],
    ['Edge', /Edg(?:e|A|iOS)?\/(\d+)/],
    ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/],
    ['Chrome', /(?:CriOS|Chrome)\/(\d+)/],
    ['Safari', /Version\/(\d+)[^ ]* (?:Mobile\/\S+ )?Safari\//],
  ];
  for (const [browser, pattern] of found) {
    const match = pattern.exec(userAgent);
    if (match !== null) {
      return { browser, browserVersion: Math.min(Number(match[1]), limits.browserVersion), os, formFactor };
    }
  }
  return { browser: 'other', browserVersion: 0, os, formFactor };
}

function guessSystem(userAgent: string, maxTouchPoints: number): OperatingSystem {
  if (/iPad/.test(userAgent)) return 'iPadOS';
  if (/iPhone|iPod/.test(userAgent)) return 'iOS';
  if (/CrOS/.test(userAgent)) return 'ChromeOS';
  if (/Android/.test(userAgent)) return 'Android';
  if (/Windows/.test(userAgent)) return 'Windows';
  if (/Macintosh/.test(userAgent)) return maxTouchPoints > 1 ? 'iPadOS' : 'macOS';
  if (/Linux/.test(userAgent)) return 'Linux';
  return 'other';
}

/** The time zone the browser names, if it's one the sheet takes; empty if not. */
export function timeZoneOrEmpty(timeZone: string | undefined): string {
  return timeZone !== undefined && fits({ kind: 'timeZone' }, timeZone) ? timeZone : '';
}

/**
 * The region and the country from an IP lookup's answer (ipinfo.io's
 * `region` and `country`). Everything else in it is left out: the IP
 * address, the city, the coordinates. A field that isn't a short name or a
 * two-letter code is empty.
 */
export function placeFromLookup(answer: unknown): Place {
  if (typeof answer !== 'object' || answer === null) return NO_PLACE;
  const { region, country } = answer as { readonly region?: unknown; readonly country?: unknown };
  const trimmed = typeof region === 'string' ? region.trim() : '';
  const code = typeof country === 'string' ? country.trim().toUpperCase() : '';
  return {
    region: fits({ kind: 'region' }, trimmed) ? trimmed : '',
    country: fits({ kind: 'country' }, code) ? code : '',
  };
}

// ---------------------------------------------------------------------------
// A game's tally, from its events. Each function returns a new tally.

export interface GameTally {
  readonly mode: Mode;
  readonly letterSet: LetterSetKind;
  readonly letterCase: 'upper' | 'lower';
  readonly tapMode: boolean;
  readonly continued: boolean;
  readonly hits: number;
  readonly misses: number;
  readonly wrongKeys: number;
  readonly calmDowns: number;
  readonly cheers: number;
  /** The highest level so far. */
  readonly level: number;
  /** The most clouds at once so far. */
  readonly clouds: number;
  readonly idlePauses: number;
  /** Time played before `playingSince`, in milliseconds. */
  readonly playedMs: number;
  /** When play last started or resumed, or null while paused. */
  readonly playingSince: number | null;
}

export interface TallyStart {
  readonly mode: Mode;
  readonly letterSet: LetterSetKind;
  readonly letterCase: 'upper' | 'lower';
  readonly tapMode: boolean;
  /** The level a new game starts at; 1 if not given. */
  readonly startLevel?: number;
  /** Now, in milliseconds. */
  readonly now: number;
  /** For the rest of a game from an earlier session: its level and clouds now, and whether it's playing or paused. */
  readonly continuing?: { readonly level: number; readonly clouds: number; readonly playing: boolean };
}

/** A game that starts now, playing; or, with `continuing`, the rest of one from an earlier session. */
export function startTally({ mode, letterSet, letterCase, tapMode, startLevel = 1, now, continuing }: TallyStart): GameTally {
  return {
    mode,
    letterSet,
    letterCase,
    tapMode,
    continued: continuing !== undefined,
    hits: 0,
    misses: 0,
    wrongKeys: 0,
    calmDowns: 0,
    cheers: 0,
    level: continuing?.level ?? startLevel,
    clouds: continuing?.clouds ?? 0,
    idlePauses: 0,
    playedMs: 0,
    playingSince: continuing === undefined || continuing.playing ? now : null,
  };
}

export const tallyHit = (tally: GameTally): GameTally => ({ ...tally, hits: tally.hits + 1 });

/** A miss, with the level after it (Relajado can step down; the tally keeps the highest). */
export const tallyMiss = (tally: GameTally, level: number): GameTally => ({
  ...tally,
  misses: tally.misses + 1,
  level: Math.max(tally.level, level),
});

export const tallyWrongKey = (tally: GameTally): GameTally => ({ ...tally, wrongKeys: tally.wrongKeys + 1 });

export const tallyLevel = (tally: GameTally, level: number): GameTally => ({
  ...tally,
  level: Math.max(tally.level, level),
});

export const tallyClouds = (tally: GameTally, clouds: number): GameTally => ({
  ...tally,
  clouds: Math.max(tally.clouds, clouds),
});

/** A cheer (every 10th hit), from the `cheer` bus event. */
export const tallyCheer = (tally: GameTally): GameTally => ({ ...tally, cheers: tally.cheers + 1 });

/** A calm down from key mashing, from the `calmDown` bus event. */
export const tallyCalmDown = (tally: GameTally): GameTally => ({ ...tally, calmDowns: tally.calmDowns + 1 });

/** A pause because nobody was playing, from the session's `idlePaused`; `tallyPause` stops the time too. */
export const tallyIdlePause = (tally: GameTally): GameTally => ({ ...tally, idlePauses: tally.idlePauses + 1 });

/** Play stops (paused): the time since it started counts. Already paused changes nothing. */
export function tallyPause(tally: GameTally, now: number): GameTally {
  if (tally.playingSince === null) return tally;
  return { ...tally, playedMs: tally.playedMs + Math.max(now - tally.playingSince, 0), playingSince: null };
}

/** Play starts again. Already playing changes nothing. */
export function tallyResume(tally: GameTally, now: number): GameTally {
  return tally.playingSince === null ? { ...tally, playingSince: now } : tally;
}

/** The game's row, with play up to `context.now` counted. */
export function gameEndRow(context: RowContext, tally: GameTally, end: GameEnd): GameEndRow {
  const played = tallyPause(tally, context.now);
  return {
    ...base('game_end', context),
    mode: tally.mode,
    letterSet: tally.letterSet,
    letterCase: tally.letterCase,
    tapMode: tally.tapMode,
    end,
    continued: tally.continued,
    seconds: wholeSeconds(played.playedMs),
    hits: capped(tally.hits, limits.count),
    misses: capped(tally.misses, limits.count),
    wrongKeys: capped(tally.wrongKeys, limits.count),
    calmDowns: capped(tally.calmDowns, limits.count),
    level: Math.min(Math.max(Math.round(tally.level), 1), limits.level),
    cheers: capped(tally.cheers, limits.count),
    clouds: capped(tally.clouds, limits.clouds),
    idlePauses: capped(tally.idlePauses, limits.count),
  };
}

/** A random version 4 UUID from 16 random bytes (from `crypto.getRandomValues`). */
export function uuidFromBytes(bytes: Uint8Array): string {
  if (bytes.length !== 16) throw new Error('uuidFromBytes needs 16 bytes');
  const b = Array.from(bytes);
  b[6] = ((b[6] ?? 0) & 0x0f) | 0x40;
  b[8] = ((b[8] ?? 0) & 0x3f) | 0x80;
  const hex = b.map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Whether `value` is an ID this module makes (a version 4 UUID). */
export function isId(value: unknown): value is string {
  return typeof value === 'string' && ID.test(value);
}
