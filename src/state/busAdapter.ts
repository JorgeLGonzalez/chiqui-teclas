/**
 * Turns the play scene's bus events into Redux actions (SPEC: Bridge between
 * Phaser and React). The scene runs the scoring rules, so each action only
 * carries its results for the slices to copy.
 *
 * `targetChanged`, `cheer` and `calmOver` are not mirrored: the keyboard hint
 * and the cheer banner listen to the bus. `calmDown` is only counted; the
 * hint hears it on the bus to dim. `idlePause` pauses the session with the
 * reason `idle`, and the lives after any it gave back (Reto); the scene has
 * already paused itself.
 * Nor are `sound`, `audio`, `speak`, `weather` and `fancyHit`, which are only for the
 * debug event log; the scene draws the weather and the fancy hits itself.
 */
import type { EventBus } from '../game/bus';
import { calmedDown, gameOver, healed, hit, idlePaused, leveledUp, missed, wrongKey } from './sessionSlice';
import type { AppDispatch } from './store';

/** Starts forwarding. Returns a function that stops it. */
export function connectBusToStore(bus: EventBus, dispatch: AppDispatch): () => void {
  const stops = [
    bus.on('hit', ({ letter, score, towardLevel }) => dispatch(hit({ letter, score, towardLevel }))),
    bus.on('miss', ({ lives, level }) => dispatch(missed({ lives, level }))),
    bus.on('healed', ({ lives }) => dispatch(healed({ lives }))),
    bus.on('wrongKey', () => dispatch(wrongKey())),
    bus.on('calmDown', () => dispatch(calmedDown())),
    bus.on('idlePause', ({ lives }) => dispatch(idlePaused({ lives }))),
    bus.on('levelUp', ({ mode, level }) => dispatch(leveledUp({ mode, level }))),
    bus.on('gameOver', ({ mode, score }) => dispatch(gameOver({ mode, score }))),
  ];
  return () => {
    for (const stop of stops) {
      stop();
    }
  };
}
