import { describe, expect, it } from 'vitest';
import { stickerEarned } from './stickersSlice';
import { MODES } from '../config';
import {
  backToTitle,
  calmedDown,
  gameOver,
  healed,
  hit,
  idlePaused,
  leveledUp,
  missed,
  paused,
  resumed,
  sessionSlice,
  started,
  wrongKey,
  type SessionState,
} from './sessionSlice';

const reduce = sessionSlice.reducer;
const idle = reduce(undefined, { type: '@@init' });

function playing(mode: SessionState['mode'] = 'challenge'): SessionState {
  return reduce(idle, started(mode));
}

describe('session slice', () => {
  it('starts idle, at level 1 with no score', () => {
    expect(idle).toEqual({
      status: 'idle',
      keyboard: 'none',
      mode: 'relaxed',
      score: 0,
      lives: null,
      level: 1,
      towardLevel: 0,
      misses: 0,
      wrongKeys: 0,
      calmDowns: 0,
      pauseReason: null,
      idlePauses: 0,
      run: 0,
      stickers: [],
      tapMode: false,
    });
  });

  describe('started', () => {
    it('starts a game with the mode’s lives', () => {
      expect(playing('challenge')).toEqual({
        status: 'playing',
        keyboard: 'hint',
        mode: 'challenge',
        score: 0,
        lives: MODES.challenge.lives,
        level: 1,
        towardLevel: 0,
        misses: 0,
        wrongKeys: 0,
        calmDowns: 0,
        pauseReason: null,
        idlePauses: 0,
        run: 0,
        stickers: [],
        tapMode: false,
      });
      expect(playing('relaxed').lives).toBeNull();
    });

    it('keeps whether the game is in tap mode, until the next game', () => {
      const tapping = reduce(idle, started('relaxed', true));
      expect(tapping.tapMode).toBe(true);
      expect(reduce(tapping, paused()).tapMode).toBe(true);
      const over = reduce(tapping, gameOver({ mode: 'relaxed', score: 1 }));
      expect(reduce(over, started('relaxed', false)).tapMode).toBe(false);
      expect(reduce(over, backToTitle()).tapMode).toBe(false);
    });

    it('starts over after game over', () => {
      const over = reduce(playing(), gameOver({ mode: 'challenge', score: 7 }));
      expect(reduce(over, started('relaxed'))).toEqual(playing('relaxed'));
    });

    it('does nothing while a game is playing or paused', () => {
      const scored = reduce(playing(), hit({ letter: 'A', score: 3, towardLevel: 0 }));
      expect(reduce(scored, started('relaxed'))).toBe(scored);
      const onHold = reduce(scored, paused());
      expect(reduce(onHold, started('relaxed'))).toBe(onHold);
    });
  });

  describe('hit', () => {
    it('takes the score from the scene', () => {
      expect(reduce(playing(), hit({ letter: 'A', score: 1, towardLevel: 0 })).score).toBe(1);
    });

    it('counts the run of hits since the last miss, which a wrong key doesn’t break', () => {
      let state = reduce(playing('relaxed'), hit({ letter: 'A', score: 1, towardLevel: 0 }));
      state = reduce(state, wrongKey());
      state = reduce(state, hit({ letter: 'E', score: 2, towardLevel: 0 }));
      expect(state.run).toBe(2);
      state = reduce(state, missed({ lives: null, level: 1 }));
      expect(state.run).toBe(0);
      expect(reduce(state, hit({ letter: 'I', score: 3, towardLevel: 0 })).run).toBe(1);
    });

    it('does nothing unless playing', () => {
      expect(reduce(idle, hit({ letter: 'A', score: 1, towardLevel: 0 }))).toBe(idle);
      const onHold = reduce(playing(), paused());
      expect(reduce(onHold, hit({ letter: 'A', score: 1, towardLevel: 0 }))).toBe(onHold);
    });
  });

  describe('missed', () => {
    it('takes lives and level from the scene', () => {
      const next = reduce(playing(), missed({ lives: 4, level: 1 }));
      expect(next.lives).toBe(4);
      expect(next.level).toBe(1);
    });

    it('counts the misses', () => {
      const once = reduce(playing('relaxed'), missed({ lives: null, level: 1 }));
      expect(once.misses).toBe(1);
      expect(reduce(once, missed({ lives: null, level: 1 })).misses).toBe(2);
    });

    it('can step the level down in Relajado', () => {
      const up = reduce(playing('relaxed'), leveledUp({ mode: 'relaxed', level: 2 }));
      expect(reduce(up, missed({ lives: null, level: 1 })).level).toBe(1);
    });

    it('does nothing unless playing', () => {
      const onHold = reduce(playing(), paused());
      expect(reduce(onHold, missed({ lives: 4, level: 1 }))).toBe(onHold);
    });
  });

  describe('stickers', () => {
    it('keeps the stickers earned this game, through its game over, and starts over with a new game', () => {
      let state = reduce(playing('challenge'), stickerEarned({ sticker: 'sol', reason: 'run' }));
      state = reduce(state, gameOver({ mode: 'challenge', score: 40 }));
      state = reduce(state, stickerEarned({ sticker: 'estrella', reason: 'best' }));
      expect(state.stickers).toEqual(['sol', 'estrella']);
      expect(reduce(state, started('challenge')).stickers).toEqual([]);
      expect(reduce(idle, stickerEarned({ sticker: 'sol', reason: 'run' }))).toBe(idle);
    });
  });

  describe('wrongKey', () => {
    it('counts wrong keys and changes nothing else', () => {
      const start = playing();
      const next = reduce(reduce(start, wrongKey()), wrongKey());
      expect(next).toEqual({ ...start, wrongKeys: 2 });
    });

    it('does nothing unless playing', () => {
      const onHold = reduce(playing(), paused());
      expect(reduce(onHold, wrongKey())).toBe(onHold);
      expect(reduce(idle, wrongKey())).toBe(idle);
    });

    it('starts over with a new game', () => {
      const over = reduce(reduce(playing(), wrongKey()), gameOver({ mode: 'challenge', score: 0 }));
      expect(reduce(over, started('challenge')).wrongKeys).toBe(0);
    });
  });

  describe('calmedDown', () => {
    it('counts calm downs and changes nothing else', () => {
      const start = playing();
      expect(reduce(reduce(start, calmedDown()), calmedDown())).toEqual({ ...start, calmDowns: 2 });
    });

    it('does nothing unless playing', () => {
      const onHold = reduce(playing(), paused());
      expect(reduce(onHold, calmedDown())).toBe(onHold);
      expect(reduce(idle, calmedDown())).toBe(idle);
    });

    it('starts over with a new game', () => {
      const over = reduce(reduce(playing(), calmedDown()), gameOver({ mode: 'challenge', score: 0 }));
      expect(reduce(over, started('challenge')).calmDowns).toBe(0);
    });
  });

  describe('leveledUp', () => {
    it('takes the new level from the scene', () => {
      expect(reduce(playing(), leveledUp({ mode: 'relaxed', level: 2 })).level).toBe(2);
    });

    it('does nothing unless playing', () => {
      expect(reduce(idle, leveledUp({ mode: 'relaxed', level: 2 }))).toBe(idle);
    });
  });

  describe('paused and resumed', () => {
    it('pauses a game that is playing, and resumes it', () => {
      const onHold = reduce(playing(), paused());
      expect(onHold.status).toBe('paused');
      expect(reduce(onHold, resumed()).status).toBe('playing');
    });

    it('pausing does nothing unless playing', () => {
      expect(reduce(idle, paused())).toBe(idle);
    });

    it('resuming does nothing unless paused', () => {
      const game = playing();
      expect(reduce(game, resumed())).toBe(game);
      expect(reduce(idle, resumed())).toBe(idle);
    });

    it('keeps why: the player or the page, or nobody playing', () => {
      expect(playing().pauseReason).toBeNull();
      expect(reduce(playing(), paused()).pauseReason).toBe('player');
      const nobody = reduce(playing(), idlePaused({ lives: 5 }));
      expect(nobody).toMatchObject({ status: 'paused', pauseReason: 'idle', idlePauses: 1 });
      expect(reduce(nobody, resumed())).toMatchObject({ status: 'playing', pauseReason: null, idlePauses: 1 });
    });

    it('counts idle pauses this game, and starts over with the next', () => {
      const twice = reduce(reduce(reduce(playing(), idlePaused({ lives: 5 })), resumed()), idlePaused({ lives: 5 }));
      expect(twice.idlePauses).toBe(2);
      const over = reduce(reduce(twice, resumed()), gameOver({ mode: 'challenge', score: 0 }));
      expect(reduce(over, started('challenge')).idlePauses).toBe(0);
    });

    it('takes the lives back from an idle pause: in Reto, the misses while nobody was playing cost nothing', () => {
      const away = reduce(reduce(reduce(playing(), missed({ lives: 4, level: 1 })), missed({ lives: 3, level: 1 })), missed({ lives: 2, level: 1 }));
      expect(away.lives).toBe(2);
      expect(reduce(away, idlePaused({ lives: 5 })).lives).toBe(5);
      expect(reduce(playing('relaxed'), idlePaused({ lives: null })).lives).toBeNull();
    });

    it('counts the hits toward the next level for the progress bar, starting over at a level-up or a level drop', () => {
      let state = reduce(playing('relaxed'), hit({ letter: 'A', score: 1, towardLevel: 1 }));
      state = reduce(state, hit({ letter: 'E', score: 2, towardLevel: 2 }));
      expect(state.towardLevel).toBe(2);
      // A miss that doesn't drop the level keeps the count.
      state = reduce(state, missed({ lives: null, level: 1 }));
      expect(state.towardLevel).toBe(2);
      const up = reduce(reduce(state, hit({ letter: 'I', score: 3, towardLevel: 0 })), leveledUp({ mode: 'relaxed', level: 2 }));
      expect(up).toMatchObject({ level: 2, towardLevel: 0 });
      const climbing = reduce(up, hit({ letter: 'O', score: 4, towardLevel: 1 }));
      expect(reduce(climbing, missed({ lives: null, level: 1 }))).toMatchObject({ level: 1, towardLevel: 0 });
    });

    it('takes a life given back by a run of hits (Reto), only while playing', () => {
      const missedOne = reduce(playing(), missed({ lives: 4, level: 1 }));
      expect(reduce(missedOne, healed({ lives: 5 })).lives).toBe(5);
      const onHold = reduce(missedOne, paused());
      expect(reduce(onHold, healed({ lives: 5 }))).toBe(onHold);
    });

    it('an idle pause does nothing unless playing, and a blur during one keeps it idle', () => {
      expect(reduce(idle, idlePaused({ lives: 5 }))).toBe(idle);
      const nobody = reduce(playing(), idlePaused({ lives: 5 }));
      expect(reduce(nobody, paused())).toBe(nobody);
      expect(reduce(nobody, idlePaused({ lives: 5 }))).toBe(nobody);
    });
  });

  describe('gameOver', () => {
    it('ends the game with the final score', () => {
      const over = reduce(playing(), gameOver({ mode: 'challenge', score: 12 }));
      expect(over.status).toBe('over');
      expect(over.score).toBe(12);
    });

    it('does nothing unless playing', () => {
      expect(reduce(idle, gameOver({ mode: 'challenge', score: 12 }))).toBe(idle);
    });
  });

  describe('backToTitle', () => {
    it('leaves a paused game for the title screen', () => {
      const onHold = reduce(reduce(playing('challenge'), hit({ letter: 'A', score: 5, towardLevel: 0 })), paused());
      expect(reduce(onHold, backToTitle())).toEqual({
        status: 'idle',
        keyboard: 'none',
        mode: 'challenge',
        score: 0,
        lives: MODES.challenge.lives,
        level: 1,
        towardLevel: 0,
        misses: 0,
        wrongKeys: 0,
        calmDowns: 0,
        pauseReason: null,
        idlePauses: 0,
        run: 0,
        stickers: [],
        tapMode: false,
      });
    });

    it('leaves the game-over screen for the title screen', () => {
      const over = reduce(playing(), gameOver({ mode: 'challenge', score: 3 }));
      expect(reduce(over, backToTitle()).status).toBe('idle');
    });
  });
});
