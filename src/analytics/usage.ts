/**
 * Usage analytics, the browser side (SPEC: Analytics). It follows the
 * session actions (RTK listener middleware, through `addListener`), the
 * weather, cheers and calm downs on the bus and the page's visibility, and builds rows with
 * `src/logic/analytics.ts`. Idle pauses ("¿Sigues ahí?") come as the session's `idlePaused`. Discrete events only, never per frame.
 *
 * - A session is one stretch of the page being visible: it starts when the
 *   page loads visible or becomes visible again, and ends when it is hidden
 *   (`visibilitychange`, with `pagehide` as a fallback; never `unload`).
 * - A game's row goes at game over, when a parent quits to the title, or
 *   when the session ends mid-game (`end: 'hidden'`). If the page comes back
 *   while that game is still paused, the rest of it is a new row with
 *   `continued`, in the new session.
 * - Whether a session's rows go anywhere is decided when it starts, and each
 *   row is checked again as it goes: turning usage stats off in Setup stops
 *   rows at once, and turning it on starts them from the next session.
 *
 * No DOM here: `browser.ts` passes in the page, so this runs in tests.
 */
import { addListener, isAnyOf } from '@reduxjs/toolkit';
import type { EventBus } from '../game/bus';
import {
  checkRow,
  gameEndRow,
  NO_PLACE,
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
  usageOutput,
  type AnalyticsRow,
  type BrowserProfile,
  type Device,
  type GameEnd,
  type GameTally,
  type Place,
  type RowContext,
  type UsageConditions,
} from '../logic/analytics';
import { selectTapMode } from '../state/deviceSlice';
import {
  backToTitle,
  gameOver,
  hit,
  idlePaused,
  leveledUp,
  missed,
  paused,
  resumed,
  started,
  wrongKey,
} from '../state/sessionSlice';
import type { AppDispatch, RootState } from '../state/store';

/** The page, as the analytics see it. */
export interface UsagePage {
  /** Whether the page is visible now. */
  visible(): boolean;
  /** Whether the page fills the screen now (full screen, or a home-screen app). */
  fullScreen(): boolean;
  /** Listens for a page event. Returns a function that stops listening. */
  listen(type: 'visibilitychange' | 'pagehide' | 'pageshow', handler: () => void): () => void;
}

export interface UsageDeps {
  readonly store: { getState(): RootState; dispatch: AppDispatch };
  readonly bus: EventBus;
  readonly page: UsagePage;
  readonly device: Device;
  /** The browser, its version, the operating system and the kind of device. */
  readonly profile: BrowserProfile;
  /** The device's time zone, or empty. */
  readonly timeZone: string;
  /**
   * Roughly where the session is, from an IP lookup (SPEC: Analytics,
   * Region): at once when it's known, or a promise that settles within
   * `ANALYTICS.placeWaitMs`, never rejecting. Asked only when rows are sent.
   */
  place(): Place | Promise<Place>;
  /** The site's build: the commit. */
  readonly build: string;
  /** Everything that decides where rows go but Setup's setting, which is read from the store. */
  readonly conditions: Omit<UsageConditions, 'usageStats'>;
  /** Now, in milliseconds since the epoch. */
  now(): number;
  /** A new random ID for a session. */
  newId(): string;
  /** The visitor ID, made and kept the first time a row goes out. */
  visitor(): string;
  /** Sends a row to the sheet. */
  send(row: AnalyticsRow): void;
  /** Logs a row to the console (`?debug=1`). */
  log(row: AnalyticsRow): void;
}

interface Session {
  readonly id: string;
  readonly startedAt: number;
  /** Game rows sent so far. */
  games: number;
  /** Whether this session's rows go anywhere, decided when it started. */
  readonly recording: boolean;
}

/** Starts following the page and the game. Returns a function that stops it. */
export function startUsage(deps: UsageDeps): () => void {
  const { store, bus, page } = deps;
  let session: Session | null = null;
  let tally: GameTally | null = null;
  // The game in progress's clouds now, for the rest of a game in a new session.
  let clouds = 0;

  const output = () => usageOutput({ ...deps.conditions, usageStats: store.getState().settings.usageStats });

  /** Builds and puts out a row, if this session records and the output isn't off now. */
  const emit = (build: (context: RowContext) => AnalyticsRow) => {
    if (session !== null) emitFor(session, build);
  };

  /** As `emit`, for a given session, which may have ended since (a row that waited for the lookup). */
  const emitFor = (from: Session, build: (context: RowContext) => AnalyticsRow) => {
    if (!from.recording) return;
    const where = output();
    if (where === 'off') return;
    const row = build({ visitor: deps.visitor(), session: from.id, build: deps.build, now: deps.now() });
    if (!checkRow(row)) return;
    if (where === 'log') {
      deps.log(row);
    } else {
      deps.send(row);
    }
  };

  const endGame = (end: GameEnd) => {
    if (tally === null) return;
    const finished = tally;
    tally = null;
    if (session === null) return;
    session.games += 1;
    emit((context) => gameEndRow(context, finished, end));
  };

  const startSession = () => {
    if (session !== null) return;
    const state = store.getState();
    const started: Session = { id: deps.newId(), startedAt: deps.now(), games: 0, recording: output() !== 'off' };
    session = started;
    const fields = {
      device: deps.device,
      tapMode: selectTapMode(state),
      language: state.settings.language,
      fullScreen: page.fullScreen(),
      ...deps.profile,
      timeZone: deps.timeZone,
    };
    // Its time is when the session started, even if it waited for the region.
    const startRow = (place: Place) =>
      emitFor(started, (context) => sessionStartRow({ ...context, now: started.startedAt }, { ...fields, ...place }));
    // The region is looked up only for rows that are sent: never with ?debug=1, in a dev build or when off.
    const place = started.recording && output() === 'send' ? deps.place() : NO_PLACE;
    if (place instanceof Promise) {
      void place.then(startRow);
    } else {
      startRow(place);
    }
    const { status } = state.session;
    if (tally === null && (status === 'playing' || status === 'paused')) {
      // The page came back to a game from the last session: the rest of it is a row of its own.
      tally = startTally({
        mode: state.session.mode,
        letterSet: state.settings.letterSet,
        letterCase: state.settings.letterCase,
        tapMode: state.session.tapMode,
        now: deps.now(),
        continuing: { level: state.session.level, clouds, playing: status === 'playing' },
      });
    }
  };

  const endSession = () => {
    if (session === null) return;
    endGame('hidden');
    const ended = session;
    emit((context) => sessionEndRow(context, ended));
    session = null;
  };

  const stopListening = store.dispatch(
    addListener.withTypes<RootState, AppDispatch>()({
      matcher: isAnyOf(started, hit, missed, wrongKey, leveledUp, paused, idlePaused, resumed, gameOver, backToTitle),
      effect: (action, api) => {
        const before = api.getOriginalState().session.status;
        const after = api.getState().session.status;
        if (started.match(action)) {
          if (after !== 'playing' || (before !== 'idle' && before !== 'over')) return;
          const { settings } = api.getState();
          clouds = 0;
          tally = startTally({
            mode: action.payload.mode,
            letterSet: settings.letterSet,
            letterCase: settings.letterCase,
            tapMode: action.payload.tapMode,
            startLevel: action.payload.level,
            now: deps.now(),
          });
          return;
        }
        if (backToTitle.match(action)) {
          endGame('quit');
          return;
        }
        if (tally === null) return;
        if (paused.match(action)) {
          tally = tallyPause(tally, deps.now());
        } else if (idlePaused.match(action)) {
          // Nobody was playing: the time it waits is left out, like any pause, and it's counted.
          if (before === 'playing') tally = tallyIdlePause(tallyPause(tally, deps.now()));
        } else if (resumed.match(action)) {
          tally = tallyResume(tally, deps.now());
        } else if (before !== 'playing') {
          // The slice ignores game events outside play, and so does the tally.
        } else if (hit.match(action)) {
          tally = tallyHit(tally);
        } else if (missed.match(action)) {
          tally = tallyMiss(tally, action.payload.level);
        } else if (wrongKey.match(action)) {
          tally = tallyWrongKey(tally);
        } else if (leveledUp.match(action)) {
          tally = tallyLevel(tally, action.payload.level);
        } else if (gameOver.match(action)) {
          endGame('over');
        }
      },
    }),
  );

  const stops = [
    stopListening,
    bus.on('weather', (weather) => {
      clouds = weather.clouds;
      if (tally !== null) tally = tallyClouds(tally, weather.clouds);
    }),
    bus.on('cheer', () => {
      if (tally !== null) tally = tallyCheer(tally);
    }),
    bus.on('calmDown', () => {
      if (tally !== null) tally = tallyCalmDown(tally);
    }),
    page.listen('visibilitychange', () => (page.visible() ? startSession() : endSession())),
    page.listen('pagehide', endSession),
    // A page restored from the back-forward cache comes back visible.
    page.listen('pageshow', () => {
      if (page.visible()) startSession();
    }),
  ];

  if (page.visible()) startSession();

  return () => {
    for (const stop of stops) stop();
  };
}
