import { describe, expect, it } from 'vitest';
import { STICKERS } from '../config';
import { gameOver, hit, leveledUp, missed, paused, started } from './sessionSlice';
import { createAppStore } from './store';

function store() {
  return createAppStore({ storage: null });
}

function hits(s: ReturnType<typeof store>, count: number, from = 0) {
  for (let i = 1; i <= count; i += 1) s.dispatch(hit({ letter: 'A', score: from + i, towardLevel: 0 }));
}

describe('earning stickers', () => {
  it('earns one every run of hits with no miss, in the book’s order', () => {
    const s = store();
    s.dispatch(started('relaxed'));
    hits(s, STICKERS.runOf - 1);
    expect(s.getState().session.stickers).toEqual([]);
    hits(s, 1, STICKERS.runOf - 1);
    expect(s.getState().session.stickers).toEqual(['sol']);
    hits(s, STICKERS.runOf, STICKERS.runOf);
    expect(s.getState().session.stickers).toEqual(['sol', 'estrella']);
    expect(s.getState().stickers).toEqual({ sol: 1, estrella: 1 });
  });

  it('starts the run over after a miss', () => {
    const s = store();
    s.dispatch(started('relaxed'));
    hits(s, STICKERS.runOf - 1);
    s.dispatch(missed({ lives: null, level: 1 }));
    hits(s, STICKERS.runOf - 1, STICKERS.runOf);
    expect(s.getState().session.stickers).toEqual([]);
  });

  it('earns one at each level-up', () => {
    const s = store();
    s.dispatch(started('relaxed'));
    s.dispatch(leveledUp({ mode: 'relaxed', level: 2 }));
    expect(s.getState().session.stickers).toEqual(['sol']);
  });

  it('earns one for a new best score at game over, not for a lower one', () => {
    const s = store();
    s.dispatch(started('challenge'));
    s.dispatch(gameOver({ mode: 'challenge', score: 12 }));
    expect(s.getState().session.stickers).toEqual(['sol']);
    s.dispatch(started('challenge'));
    s.dispatch(gameOver({ mode: 'challenge', score: 8 }));
    expect(s.getState().session.stickers).toEqual([]);
    expect(s.getState().stickers).toEqual({ sol: 1 });
  });

  it('earns nothing outside a game, or while paused', () => {
    const s = store();
    s.dispatch(leveledUp({ mode: 'relaxed', level: 2 }));
    s.dispatch(started('relaxed'));
    s.dispatch(paused());
    s.dispatch(leveledUp({ mode: 'relaxed', level: 2 }));
    expect(s.getState().stickers).toEqual({});
  });
});
