import { describe, expect, it, vi } from 'vitest';
import { createEventBus } from '../game/bus';
import type { Letter } from '../logic/letters';
import type { FallingLetter } from '../logic/round';
import { createAppStore } from '../state/store';
import { createDebugHook } from './hook';
import { createSceneLink, type DebuggableScene } from './sceneLink';

/** A scene stand-in that records what the hook asks of it. */
function fakeScene(onAdvance: (seconds: number) => void = () => {}) {
  const onScreen: FallingLetter[] = [{ id: 1, letter: 'A', x: 0.5, y: 0.25, speed: 0.2, color: '#ff4a4a' }];
  const held: boolean[] = [];
  const scene: DebuggableScene = {
    letters: () => onScreen,
    weather: () => ({ clouds: 2, raining: false }),
    garden: () => ['helecho', 'bromelia'],
    butterflies: () => ['helecho', 'helecho'],
    levelUpShow: () => 'kites',
    cheerShow: () => 'rainbow',
    sun: () => 'spin',
    coqui: () => 'coquiSings',
    coquiAt: () => 0.42,
    holdClock: (value) => held.push(value),
    advance: onAdvance,
    spawn: (letter: Letter, x = 0.3) => {
      const spawned: FallingLetter = { id: 2, letter, x, y: 0, speed: 0.2, color: '#ffe03a' };
      onScreen.push(spawned);
      return spawned;
    },
  };
  return { scene, held, onScreen };
}

function setUp() {
  const bus = createEventBus();
  const store = createAppStore({ storage: null });
  const link = createSceneLink();
  const lines: string[] = [];
  const tapped: Letter[] = [];
  const hook = createDebugHook({
    bus,
    store,
    link,
    write: (line) => lines.push(line),
    // A stand-in tap keyboard with every key but Z, which sends what the real one does.
    tapKey: (letter) => {
      if (letter === 'Z') return false;
      tapped.push(letter);
      bus.emit('keyTapped', { key: letter });
      return true;
    },
  });
  return { bus, store, link, lines, hook, tapped };
}

describe('debug hook', () => {
  it('reads the Redux state', () => {
    const { hook, store } = setUp();
    expect(hook.state()).toBe(store.getState());
  });

  it('logs every bus event as one [chiqui] JSON line, numbered', () => {
    const { bus, lines } = setUp();
    bus.emit('hit', { letter: 'A', score: 1, towardLevel: 0 });
    bus.emit('pause');
    expect(lines).toEqual([
      '[chiqui] {"seq":1,"name":"hit","payload":{"letter":"A","score":1,"towardLevel":0}}',
      '[chiqui] {"seq":2,"name":"pause"}',
    ]);
  });

  it('returns the last n events, oldest first, 20 by default', () => {
    const { bus, hook } = setUp();
    for (let score = 1; score <= 30; score += 1) {
      bus.emit('hit', { letter: 'A', score, towardLevel: score });
    }
    expect(hook.events(2).map((e) => e.seq)).toEqual([29, 30]);
    expect(hook.events()).toHaveLength(20);
    expect(hook.events(0)).toEqual([]);
  });

  it('gives no letters before the scene starts, then copies of the scene’s', () => {
    const { hook, link } = setUp();
    expect(hook.letters()).toEqual([]);
    const { scene, onScreen } = fakeScene();
    link.attach(scene);
    expect(hook.letters()).toEqual(onScreen);
    expect(hook.letters()[0]).not.toBe(onScreen[0]);
  });

  it('gives sunny weather before the scene starts, then the scene’s', () => {
    const { hook, link } = setUp();
    expect(hook.weather()).toEqual({ clouds: 0, raining: false });
    link.attach(fakeScene().scene);
    expect(hook.weather()).toEqual({ clouds: 2, raining: false });
  });

  it('gives no garden before the scene starts, then the scene’s plants', () => {
    const { hook, link } = setUp();
    expect(hook.garden()).toEqual([]);
    link.attach(fakeScene().scene);
    expect(hook.garden()).toEqual(['helecho', 'bromelia']);
  });

  it('gives no butterflies before the scene starts, then the scene’s', () => {
    const { hook, link } = setUp();
    expect(hook.butterflies()).toEqual([]);
    link.attach(fakeScene().scene);
    expect(hook.butterflies()).toEqual(['helecho', 'helecho']);
  });

  it('gives no level-up’s show before the scene starts, then the scene’s', () => {
    const { hook, link } = setUp();
    expect(hook.levelUpShow()).toBeNull();
    link.attach(fakeScene().scene);
    expect(hook.levelUpShow()).toBe('kites');
  });

  it('gives no cheer’s show before the scene starts, then the scene’s', () => {
    const { hook, link } = setUp();
    expect(hook.cheerShow()).toBeNull();
    link.attach(fakeScene().scene);
    expect(hook.cheerShow()).toBe('rainbow');
  });

  it('gives no sun move before the scene starts, then the scene’s', () => {
    const { hook, link } = setUp();
    expect(hook.sun()).toBeNull();
    link.attach(fakeScene().scene);
    expect(hook.sun()).toBe('spin');
  });

  it('gives no coquí before the scene starts, then how the scene’s looks and where it sits', () => {
    const { hook, link } = setUp();
    expect(hook.coqui()).toBeNull();
    expect(hook.coquiAt()).toBeNull();
    link.attach(fakeScene().scene);
    expect(hook.coqui()).toBe('coquiSings');
    expect(hook.coquiAt()).toBe(0.42);
  });

  it('holds the clock, even for a scene that starts later', () => {
    const { hook, link } = setUp();
    hook.pause();
    const { scene, held } = fakeScene();
    link.attach(scene);
    hook.resume();
    expect(held).toEqual([true, false]);
  });

  it('steps in game seconds and returns the events the step caused', () => {
    const { bus, hook, link } = setUp();
    bus.emit('pause');
    const advance = vi.fn((seconds: number) => {
      if (seconds > 1) bus.emit('miss', { letter: 'A', lives: 4, level: 1 });
    });
    link.attach(fakeScene(advance).scene);
    expect(hook.step(250)).toEqual([]);
    expect(hook.step(1500)).toEqual([{ seq: 2, name: 'miss', payload: { letter: 'A', lives: 4, level: 1 } }]);
    expect(advance.mock.calls).toEqual([[0.25], [1.5]]);
  });

  it('refuses to step without a scene or by a bad amount', () => {
    const { hook, link } = setUp();
    expect(() => hook.step(100)).toThrow(/not started/);
    link.attach(fakeScene().scene);
    expect(() => hook.step(-1)).toThrow(RangeError);
    expect(() => hook.step(Number.NaN)).toThrow(RangeError);
  });

  it('spawns a letter typed in any case, and refuses what isn’t a letter', () => {
    const { hook, link } = setUp();
    link.attach(fakeScene().scene);
    expect(hook.spawn('e', 0.7)).toEqual({ id: 2, letter: 'E', x: 0.7, y: 0, speed: 0.2, color: '#ffe03a' });
    expect(hook.spawn('ñ').letter).toBe('Ñ');
    expect(() => hook.spawn('7')).toThrow(/one letter/);
    expect(() => hook.spawn('AB')).toThrow(/one letter/);
  });

  it('forgets a scene once it detaches, but not a newer one', () => {
    const { hook, link } = setUp();
    const detachFirst = link.attach(fakeScene().scene);
    link.attach(fakeScene().scene);
    detachFirst();
    expect(hook.letters()).toHaveLength(1);
  });

  it('taps a key of the tap keyboard and returns the events it caused', () => {
    const { hook, tapped } = setUp();
    expect(hook.tap('ñ').map((e) => [e.name, e.payload])).toEqual([['keyTapped', { key: 'Ñ' }]]);
    expect(tapped).toEqual(['Ñ']);
  });

  it('says why it can’t tap', () => {
    const { hook } = setUp();
    expect(() => hook.tap('7')).toThrow(RangeError);
    expect(() => hook.tap('Z')).toThrow(/No tap keyboard/);
  });
});
