/**
 * The Redux store (SPEC: Redux slices). Settings, records and levels are loaded from
 * storage when the store is made, and listener middleware saves each one
 * whenever it changes.
 */
import { combineReducers, configureStore, createListenerMiddleware } from '@reduxjs/toolkit';
import { deviceSlice } from './deviceSlice';
import { levelsSlice } from './levelsSlice';
import { browserStorage, loadLevels, loadRecords, loadSettings, STORAGE_KEYS, writeJson, type KeyValueStorage } from './persistence';
import { recordsSlice } from './recordsSlice';
import { sessionSlice } from './sessionSlice';
import { settingsSlice } from './settingsSlice';

const rootReducer = combineReducers({
  settings: settingsSlice.reducer,
  session: sessionSlice.reducer,
  records: recordsSlice.reducer,
  levels: levelsSlice.reducer,
  device: deviceSlice.reducer,
});

export type RootState = ReturnType<typeof rootReducer>;

export interface StoreOptions {
  /** Where settings, records and levels are kept; `localStorage` by default, null for none. */
  readonly storage?: KeyValueStorage | null;
}

export function createAppStore({ storage = browserStorage() }: StoreOptions = {}) {
  const persistence = createListenerMiddleware();
  const startListening = persistence.startListening.withTypes<RootState>();

  startListening({
    predicate: (_action, current, previous) => current.settings !== previous.settings,
    effect: (_action, api) => writeJson(storage, STORAGE_KEYS.settings, api.getState().settings),
  });
  startListening({
    predicate: (_action, current, previous) => current.records !== previous.records,
    effect: (_action, api) => writeJson(storage, STORAGE_KEYS.records, api.getState().records),
  });
  startListening({
    predicate: (_action, current, previous) => current.levels !== previous.levels,
    effect: (_action, api) => writeJson(storage, STORAGE_KEYS.levels, api.getState().levels),
  });

  return configureStore({
    reducer: rootReducer,
    preloadedState: {
      settings: loadSettings(storage),
      records: loadRecords(storage),
      levels: loadLevels(storage),
    },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().prepend(persistence.middleware),
  });
}

export type AppStore = ReturnType<typeof createAppStore>;
export type AppDispatch = AppStore['dispatch'];
