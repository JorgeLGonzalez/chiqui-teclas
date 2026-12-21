/**
 * Earns stickers from the game's moments (SPEC: Rewards, Sticker book): a
 * level-up, every `STICKERS.runOf` hits in a row with no miss, and a new best
 * score at game over. Listener middleware, since earning one reads the
 * session, the records and the stickers already earned, after the action
 * that earned it.
 */
import type { ListenerMiddlewareInstance } from '@reduxjs/toolkit';
import { bestEarnsSticker, nextSticker, runEarnsSticker, type StickerReason } from '../logic/stickers';
import { gameOver, hit, leveledUp } from './sessionSlice';
import { stickerEarned } from './stickersSlice';
import type { RootState } from './store';

export function listenForStickers(listener: ListenerMiddlewareInstance<RootState>): void {
  const startListening = listener.startListening.withTypes<RootState>();
  const earn = (reason: StickerReason, state: RootState) => stickerEarned({ sticker: nextSticker(state.stickers), reason });

  startListening({
    actionCreator: hit,
    effect: (_action, api) => {
      const { session } = api.getState();
      if (session.status === 'playing' && runEarnsSticker(session.run)) api.dispatch(earn('run', api.getState()));
    },
  });
  startListening({
    actionCreator: leveledUp,
    effect: (_action, api) => {
      if (api.getState().session.status === 'playing') api.dispatch(earn('level', api.getState()));
    },
  });
  startListening({
    actionCreator: gameOver,
    effect: (action, api) => {
      const before = api.getOriginalState();
      const { mode, score } = action.payload;
      if (before.session.status === 'playing' && bestEarnsSticker(before.records[mode], score)) {
        api.dispatch(earn('best', api.getState()));
      }
    },
  });
}
