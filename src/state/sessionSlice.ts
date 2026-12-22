/**
 * The game in progress, as React needs it for the HUD, pause and game-over
 * screens (SPEC: Redux slices; The one rule).
 *
 * The play scene owns the game's progress: it runs the scoring logic in
 * `src/logic/scoring.ts`, because it needs the level for the difficulty and
 * never reads the store. Its events carry the results, and this slice mirrors
 * them, so the rules live in one place and the two copies can't drift.
 *
 * Only discrete events land here, a few per second at most. Actions that
 * don't fit the current status (a hit while paused, resume while playing)
 * change nothing.
 */
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Mode } from '../config';
import type { KeyboardKind } from '../logic/layout';
import type { Letter } from '../logic/letters';
import { startProgress } from '../logic/scoring';
import type { StickerName } from '../logic/stickers';
import { stickerEarned } from './stickersSlice';

export type SessionStatus = 'idle' | 'playing' | 'paused' | 'over';

/**
 * Why the game is paused: the player or the page (Esc, the pause button, a
 * hidden tab), or nobody playing (SPEC: Mechanics, Nobody playing), which
 * shows "¿Sigues ahí?" in place of the Pause screen.
 */
export type PauseReason = 'player' | 'idle';

export interface SessionState {
  readonly status: SessionStatus;
  /**
   * The keyboard at the bottom of the screen this game (none, the hint or tap
   * mode's), decided when it starts and kept to its end, so the play area
   * never changes size mid-game.
   */
  readonly keyboard: KeyboardKind;
  readonly mode: Mode;
  readonly score: number;
  /** Lives left, or null in a mode without lives. */
  readonly lives: number | null;
  readonly level: number;
  /**
   * Hits toward the next level, which the progress bar shows (SPEC: Rewards,
   * Progress bar). It starts over at a level-up and at a level drop.
   */
  readonly towardLevel: number;
  /** Letters that reached the bottom this game. */
  readonly misses: number;
  /** Letter keys this game that matched nothing on screen. They cost nothing. */
  readonly wrongKeys: number;
  /** Calm downs this game, each brought by key mashing (SPEC: Mechanics, Key mashing). */
  readonly calmDowns: number;
  /** Why the game is paused, or null when it isn't. */
  readonly pauseReason: PauseReason | null;
  /** Times this game paused because nobody was playing. */
  readonly idlePauses: number;
  /** Hits in a row since the last miss, this game; a wrong key doesn't break it. A long run earns a sticker. */
  readonly run: number;
  /** The stickers earned this game, in order (SPEC: Rewards, Sticker book). */
  readonly stickers: readonly StickerName[];
  /**
   * Whether this game is played in tap mode, decided when it starts and kept
   * until it ends (SPEC: Input, Tap mode): the keyboard and the HUD's pause
   * button don't change in the middle of a game.
   */
  readonly tapMode: boolean;
}

export interface HitPayload {
  /** The letter caught, which the `caught` slice counts. */
  readonly letter: Letter;
  /** The score after the hit. */
  readonly score: number;
  /** Hits toward the next level after the hit; 0 on the hit that levels up. */
  readonly towardLevel: number;
}

export interface MissPayload {
  /** Lives left after the miss, or null in a mode without lives. */
  readonly lives: number | null;
  /** The level after the miss; Relajado can step down a level. */
  readonly level: number;
}

export interface IdlePausePayload {
  /** Lives after the pause, which in Reto gives back those lost while nobody was playing; null without lives. */
  readonly lives: number | null;
}

export interface LevelUpPayload {
  /** The game's mode. The levels slice also reads it. */
  readonly mode: Mode;
  /** The new level. */
  readonly level: number;
}

export interface GameOverPayload {
  readonly mode: Mode;
  /** The final score. The records slice also reads it. */
  readonly score: number;
}

export interface StartPayload {
  readonly mode: Mode;
  readonly tapMode: boolean;
  /** The level the game starts at (`startingLevel()`). */
  readonly level: number;
  readonly keyboard: KeyboardKind;
}

function fresh(mode: Mode, startLevel = 1): SessionState {
  const { score, lives, level } = startProgress(mode, startLevel);
  return {
    status: 'idle',
    keyboard: 'none',
    mode,
    score,
    lives,
    level,
    towardLevel: 0,
    misses: 0,
    wrongKeys: 0,
    calmDowns: 0,
    pauseReason: null,
    idlePauses: 0,
    run: 0,
    stickers: [],
    tapMode: false,
  };
}

const initialState: SessionState = fresh('relaxed');

export const sessionSlice = createSlice({
  name: 'session',
  initialState,
  reducers: {
    /** A new game in this mode, from the title screen or after game over; in tap mode or not, at a starting level. */
    started: {
      reducer(state, action: PayloadAction<StartPayload>) {
        if (state.status === 'idle' || state.status === 'over') {
          const { mode, tapMode, level, keyboard } = action.payload;
          return { ...fresh(mode, level), status: 'playing' as const, tapMode, keyboard };
        }
        return state;
      },
      prepare(mode: Mode, tapMode = false, level = 1, keyboard: KeyboardKind = tapMode ? 'tap' : 'hint') {
        return { payload: { mode, tapMode, level, keyboard } };
      },
    },
    hit(state, action: PayloadAction<HitPayload>) {
      if (state.status === 'playing') {
        state.score = action.payload.score;
        state.towardLevel = action.payload.towardLevel;
        state.run += 1;
      }
    },
    missed(state, action: PayloadAction<MissPayload>) {
      if (state.status === 'playing') {
        if (action.payload.level < state.level) {
          // A level drop (Relajado): the count toward the next level starts over, as in the round.
          state.towardLevel = 0;
        }
        state.lives = action.payload.lives;
        state.level = action.payload.level;
        state.misses += 1;
        state.run = 0;
      }
    },
    /** Reto: a run of hits gave a life back. */
    healed(state, action: PayloadAction<{ readonly lives: number }>) {
      if (state.status === 'playing') {
        state.lives = action.payload.lives;
      }
    },
    wrongKey(state) {
      if (state.status === 'playing') {
        state.wrongKeys += 1;
      }
    },
    /** Key mashing started a calm down. */
    calmedDown(state) {
      if (state.status === 'playing') {
        state.calmDowns += 1;
      }
    },
    leveledUp(state, action: PayloadAction<LevelUpPayload>) {
      if (state.status === 'playing') {
        state.level = action.payload.level;
        state.towardLevel = 0;
      }
    },
    /** Paused by the player or the page: Esc, the pause button, a hidden tab or a window that loses focus. */
    paused(state) {
      if (state.status === 'playing') {
        state.status = 'paused';
        state.pauseReason = 'player';
      }
    },
    /** The scene paused itself because nobody was playing, with the lives after any it gave back (Reto). */
    idlePaused(state, action: PayloadAction<IdlePausePayload>) {
      if (state.status === 'playing') {
        state.status = 'paused';
        state.pauseReason = 'idle';
        state.idlePauses += 1;
        state.lives = action.payload.lives;
      }
    },
    resumed(state) {
      if (state.status === 'paused') {
        state.status = 'playing';
        state.pauseReason = null;
      }
    },
    gameOver(state, action: PayloadAction<GameOverPayload>) {
      if (state.status === 'playing') {
        state.status = 'over';
        state.score = action.payload.score;
      }
    },
    /** Leaves the game for the title screen: from pause, or after game over. */
    backToTitle(state) {
      return fresh(state.mode);
    },
  },
  extraReducers: (builder) => {
    builder.addCase(stickerEarned, (state, action) => {
      // Earned in a game, or by its game over.
      if (state.status === 'playing' || state.status === 'over') {
        state.stickers.push(action.payload.sticker);
      }
    });
  },
});

export const {
  started,
  hit,
  missed,
  wrongKey,
  calmedDown,
  healed,
  leveledUp,
  paused,
  idlePaused,
  resumed,
  gameOver,
  backToTitle,
} = sessionSlice.actions;
