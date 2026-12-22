import { describe, expect, it } from 'vitest';
import { createEventBus, type SceneEvents } from '../game/bus';
import type { AnalyticsRow, Place, UsageConditions } from '../logic/analytics';
import { connectBusToStore } from '../state/busAdapter';
import { pointerChanged } from '../state/deviceSlice';
import { backToTitle, paused, resumed, started } from '../state/sessionSlice';
import { nameChosen, usageStatsChanged } from '../state/settingsSlice';
import { createAppStore } from '../state/store';
import { startUsage, type UsagePage } from './usage';

const T0 = Date.UTC(2026, 11, 20, 15, 0, 0);
const CHEER: SceneEvents['cheer']['phrase'] = 'great';

type PageEvent = Parameters<UsagePage['listen']>[0];

const PR: Place = { region: 'Puerto Rico', country: 'PR' };

function setUp(
  conditions: Partial<Omit<UsageConditions, 'usageStats'>> = {},
  { visible = true, place = (): Place | Promise<Place> => PR } = {},
) {
  let lookups = 0;
  const store = createAppStore({ storage: null });
  const bus = createEventBus();
  connectBusToStore(bus, store.dispatch);
  let now = T0;
  let isVisible = visible;
  const handlers = new Map<PageEvent, Set<() => void>>();
  const sent: AnalyticsRow[] = [];
  const logged: AnalyticsRow[] = [];
  let ids = 0;
  let visitorMade = 0;
  const page: UsagePage = {
    visible: () => isVisible,
    fullScreen: () => false,
    listen(type, handler) {
      const set = handlers.get(type) ?? new Set();
      handlers.set(type, set);
      set.add(handler);
      return () => set.delete(handler);
    },
  };
  const stop = startUsage({
    store,
    bus,
    page,
    device: 'iPad',
    profile: { browser: 'Safari', browserVersion: 18, os: 'iPadOS', formFactor: 'tablet' },
    timeZone: 'America/Puerto_Rico',
    place: () => {
      lookups += 1;
      return place();
    },
    build: 'abc1234',
    conditions: {
      debug: false,
      dev: false,
      webdriver: false,
      globalPrivacyControl: false,
      url: 'https://script.google.com/macros/s/x/exec',
      ...conditions,
    },
    now: () => now,
    newId: () => `00000000-0000-4000-8000-${String(++ids).padStart(12, '0')}`,
    visitor: () => {
      visitorMade += 1;
      return '0f8fad5b-d9cb-469f-a165-70867728950e';
    },
    send: (row) => sent.push(row),
    log: (row) => logged.push(row),
  });
  const fire = (type: PageEvent) => {
    for (const handler of handlers.get(type) ?? []) handler();
  };
  return {
    store,
    bus,
    sent,
    logged,
    stop,
    visitorMade: () => visitorMade,
    lookups: () => lookups,
    wait(ms: number) {
      now += ms;
    },
    hide() {
      isVisible = false;
      fire('visibilitychange');
    },
    show() {
      isVisible = true;
      fire('visibilitychange');
    },
    fire,
    events: () => sent.map((row) => row.event),
  };
}

/** The game's moves as the scene would send them over the bus. */
function playSome(t: ReturnType<typeof setUp>) {
  t.bus.emit('hit', { letter: 'A', score: 1, towardLevel: 0 });
  t.bus.emit('hit', { letter: 'B', score: 2, towardLevel: 0 });
  t.bus.emit('wrongKey', { key: 'Q' });
  t.bus.emit('miss', { letter: 'C', lives: null, level: 1 });
  t.bus.emit('weather', { clouds: 1, raining: false });
}

describe('usage analytics', () => {
  it('starts a session when the page loads visible', () => {
    const t = setUp();
    expect(t.sent).toEqual([
      expect.objectContaining({ event: 'session_start', device: 'iPad', tapMode: false, language: 'es' }),
    ]);
  });

  it('waits for a page that loads hidden to be shown', () => {
    const t = setUp({}, { visible: false });
    expect(t.sent).toEqual([]);
    t.show();
    expect(t.events()).toEqual(['session_start']);
  });

  it('says whether tap mode is on at the start of a session', () => {
    const t = setUp({}, { visible: false });
    t.store.dispatch(pointerChanged({ coarse: true }));
    t.show();
    expect(t.sent[0]).toMatchObject({ tapMode: true });
  });

  it('sends a game at game over, with its counts and time', () => {
    const t = setUp();
    t.store.dispatch(started('challenge', true));
    playSome(t);
    t.bus.emit('levelUp', { mode: 'relaxed', level: 2 });
    t.bus.emit('cheer', { phrase: CHEER, hits: 10 });
    t.bus.emit('calmDown');
    t.bus.emit('calmOver');
    t.wait(42_000);
    t.bus.emit('gameOver', { mode: 'challenge', score: 2 });
    expect(t.sent[1]).toMatchObject({
      event: 'game_end',
      mode: 'challenge',
      letterSet: 'all',
      letterCase: 'upper',
      tapMode: true,
      end: 'over',
      continued: false,
      seconds: 42,
      hits: 2,
      misses: 1,
      wrongKeys: 1,
      level: 2,
      clouds: 1,
      cheers: 1,
      calmDowns: 1,
      idlePauses: 0,
    });
    // Going back to the title after game over sends nothing more.
    t.store.dispatch(backToTitle());
    expect(t.events()).toEqual(['session_start', 'game_end']);
  });

  it('sends a game when a parent quits to the title, with paused time left out', () => {
    const t = setUp();
    t.store.dispatch(started('relaxed'));
    t.wait(10_000);
    t.store.dispatch(paused());
    t.wait(60_000);
    t.store.dispatch(resumed());
    t.wait(5_000);
    t.store.dispatch(paused());
    t.store.dispatch(backToTitle());
    expect(t.sent[1]).toMatchObject({ event: 'game_end', mode: 'relaxed', end: 'quit', seconds: 15 });
  });

  it('counts the pauses when nobody was playing, with their time left out', () => {
    const t = setUp();
    t.store.dispatch(started('relaxed', true));
    t.wait(20_000);
    t.bus.emit('idlePause', { lives: null });
    t.wait(300_000);
    t.store.dispatch(resumed());
    t.wait(20_000);
    t.bus.emit('idlePause', { lives: null });
    // A blur while "¿Sigues ahí?" shows changes nothing.
    t.store.dispatch(paused());
    t.store.dispatch(backToTitle());
    expect(t.sent[1]).toMatchObject({ event: 'game_end', end: 'quit', seconds: 40, idlePauses: 2 });
  });

  it('never sends the name or the letters of "My name"', () => {
    const t = setUp();
    t.store.dispatch(nameChosen('Ana'));
    t.store.dispatch(started('relaxed'));
    t.bus.emit('hit', { letter: 'A', score: 1, towardLevel: 0 });
    t.store.dispatch(paused());
    t.store.dispatch(backToTitle());
    t.hide();
    expect(t.sent[1]).toMatchObject({ letterSet: 'name' });
    expect(JSON.stringify(t.sent)).not.toMatch(/Ana|"A"|"N"/);
  });

  it('ends the session when the page is hidden, and starts a new one when it comes back', () => {
    const t = setUp();
    t.wait(30_000);
    t.hide();
    t.fire('pagehide');
    t.wait(5_000);
    t.show();
    expect(t.events()).toEqual(['session_start', 'session_end', 'session_start']);
    expect(t.sent[1]).toMatchObject({ seconds: 30, games: 0 });
    const [first, , second] = t.sent;
    expect(first?.session).not.toBe(second?.session);
    expect(first?.session).toBe(t.sent[1]?.session);
  });

  it('ends the session on pagehide when visibilitychange never came', () => {
    const t = setUp();
    t.fire('pagehide');
    t.fire('pagehide');
    expect(t.events()).toEqual(['session_start', 'session_end']);
  });

  it('starts a session for a page restored visible from the back-forward cache', () => {
    const t = setUp();
    t.fire('pagehide');
    t.fire('pageshow');
    expect(t.events()).toEqual(['session_start', 'session_end', 'session_start']);
  });

  it('splits a game across sessions when the page is hidden mid-game', () => {
    const t = setUp();
    t.store.dispatch(started('relaxed'));
    playSome(t);
    t.wait(20_000);
    t.hide();
    // The screens pause the game when the page is hidden.
    t.store.dispatch(paused());
    t.wait(600_000);
    t.show();
    t.store.dispatch(resumed());
    t.bus.emit('hit', { letter: 'D', score: 3, towardLevel: 0 });
    t.wait(8_000);
    t.store.dispatch(paused());
    t.store.dispatch(backToTitle());
    expect(t.events()).toEqual(['session_start', 'game_end', 'session_end', 'session_start', 'game_end']);
    expect(t.sent[1]).toMatchObject({ end: 'hidden', continued: false, seconds: 20, hits: 2, clouds: 1 });
    expect(t.sent[2]).toMatchObject({ event: 'session_end', games: 1 });
    expect(t.sent[4]).toMatchObject({ end: 'quit', continued: true, seconds: 8, hits: 1, misses: 0, clouds: 1 });
  });

  it('logs rows instead of sending them with ?debug=1, and looks up no region', () => {
    const t = setUp({ debug: true, dev: true });
    t.hide();
    expect(t.sent).toEqual([]);
    expect(t.logged.map((row) => row.event)).toEqual(['session_start', 'session_end']);
    expect(t.lookups()).toBe(0);
    expect(t.logged[0]).toMatchObject({ region: '', country: '', timeZone: 'America/Puerto_Rico' });
  });

  it('puts the browser, the time zone and the region on the session_start row', () => {
    const t = setUp();
    expect(t.sent[0]).toMatchObject({
      event: 'session_start',
      browser: 'Safari',
      browserVersion: 18,
      os: 'iPadOS',
      formFactor: 'tablet',
      timeZone: 'America/Puerto_Rico',
      region: 'Puerto Rico',
      country: 'PR',
    });
  });

  it('waits for the region lookup, and dates the row from the session’s start', async () => {
    let answer: (place: Place) => void = () => {};
    const t = setUp({}, { place: () => new Promise<Place>((resolve) => (answer = resolve)) });
    expect(t.sent).toEqual([]);
    t.wait(1200);
    t.bus.emit('hit', { letter: 'A', score: 1, towardLevel: 1 });
    answer({ region: 'Massachusetts', country: 'US' });
    await Promise.resolve();
    expect(t.sent[0]).toMatchObject({ event: 'session_start', time: new Date(T0).toISOString(), region: 'Massachusetts', country: 'US' });
  });

  it('still sends the session_start row when the page is hidden before the lookup answers', async () => {
    let answer: (place: Place) => void = () => {};
    const t = setUp({}, { place: () => new Promise<Place>((resolve) => (answer = resolve)) });
    t.hide();
    answer({ region: '', country: '' });
    await Promise.resolve();
    expect(t.events()).toEqual(['session_end', 'session_start']);
    expect(new Set(t.sent.map((row) => row.session)).size).toBe(1);
  });

  it.each([
    ['in dev', { dev: true }],
    ['under automation', { webdriver: true }],
    ['with Global Privacy Control', { globalPrivacyControl: true }],
    ['with no URL', { url: '' }],
  ])('sends and logs nothing %s, and makes no visitor ID', (_why, conditions) => {
    const t = setUp(conditions);
    t.store.dispatch(started('relaxed'));
    t.bus.emit('gameOver', { mode: 'relaxed', score: 0 });
    t.hide();
    expect(t.sent).toEqual([]);
    expect(t.logged).toEqual([]);
    expect(t.visitorMade()).toBe(0);
  });

  it('stops at once when Setup turns usage stats off, and starts again from the next session', () => {
    const t = setUp({}, { visible: false });
    t.store.dispatch(usageStatsChanged(false));
    t.show();
    t.store.dispatch(usageStatsChanged(true));
    t.hide();
    expect(t.sent).toEqual([]);
    t.show();
    t.store.dispatch(usageStatsChanged(false));
    t.hide();
    expect(t.events()).toEqual(['session_start']);
    expect(t.visitorMade()).toBe(1);
  });

  it('stops listening when stopped', () => {
    const t = setUp();
    t.stop();
    t.store.dispatch(started('relaxed'));
    t.bus.emit('gameOver', { mode: 'relaxed', score: 0 });
    t.hide();
    expect(t.events()).toEqual(['session_start']);
  });
});
