/**
 * What the screens do to the game (SPEC: Screens; Bridge between Phaser and
 * React). Each command updates the session slice and tells the scene through
 * the bus, and does nothing when it doesn't fit the session's status, so a
 * key press and a button tap can both call it safely.
 *
 * No React here, so it can be unit-tested with a plain store and bus.
 */
import type { EventBus } from '../game/bus';
import { difficulty, startingLevel } from '../logic/difficulty';
import { keyboardKind } from '../logic/layout';
import type { RunParams } from '../logic/runParams';
import { selectTapMode } from '../state/deviceSlice';
import { backToTitle, paused, resumed, started } from '../state/sessionSlice';
import { activeLetters } from '../state/settingsSlice';
import type { AppStore } from '../state/store';

export interface GameControl {
  /** Starts a game with the saved settings, from Title or after game over. */
  start(): void;
  /** Pauses a game in progress (Esc, a hidden tab, a window that loses focus). */
  pause(): void;
  /** Resumes a paused game. */
  resume(): void;
  /** Leaves a paused or finished game for Title. */
  quit(): void;
}

export function createGameControl(
  store: Pick<AppStore, 'getState' | 'dispatch'>,
  bus: EventBus,
  run: Pick<RunParams, 'seed' | 'speed'>,
): GameControl {
  const status = () => store.getState().session.status;
  return {
    start() {
      if (status() !== 'idle' && status() !== 'over') return;
      const state = store.getState();
      const { settings } = state;
      // Tap mode is decided now and kept for the whole game.
      const tapMode = selectTapMode(state);
      const startLevel = startingLevel(state.levels[settings.mode]);
      const keyboard = keyboardKind(settings.keyboardHint, tapMode, difficulty(settings.mode, startLevel).hintKeys);
      store.dispatch(started(settings.mode, tapMode, startLevel, keyboard));
      // The scene reads these settings once, now, and never the store.
      bus.emit('start', {
        mode: settings.mode,
        startLevel,
        letters: activeLetters(settings),
        letterCase: settings.letterCase,
        keyboard,
        hintFades: settings.keyboardHint !== 'always',
        sound: settings.sound,
        seed: run.seed,
        speed: run.speed,
      });
    },
    pause() {
      if (status() !== 'playing') return;
      store.dispatch(paused());
      bus.emit('pause');
    },
    resume() {
      if (status() !== 'paused') return;
      store.dispatch(resumed());
      bus.emit('resume');
    },
    quit() {
      if (status() !== 'paused' && status() !== 'over') return;
      store.dispatch(backToTitle());
      bus.emit('quit');
    },
  };
}
