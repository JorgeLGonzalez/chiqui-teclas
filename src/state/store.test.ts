// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from './persistence';
import { DEFAULT_RECORDS } from './recordsSlice';
import { DEFAULT_LEVELS } from './levelsSlice';
import { gameOver, hit, leveledUp, started } from './sessionSlice';
import { DEFAULT_SETTINGS, keyboardHintChanged, languageChanged, modeChanged, nameChosen } from './settingsSlice';
import { createAppStore } from './store';

beforeEach(() => {
  localStorage.clear();
});

describe('store', () => {
  it('starts with the defaults when nothing is saved', () => {
    const state = createAppStore().getState();
    expect(state.settings).toEqual(DEFAULT_SETTINGS);
    expect(state.records).toEqual(DEFAULT_RECORDS);
    expect(state.levels).toEqual(DEFAULT_LEVELS);
    expect(state.caught).toEqual({});
    expect(state.session.status).toBe('idle');
  });

  it('keeps settings, records, levels and catches across a reload, but not the session', () => {
    const before = createAppStore();
    before.dispatch(languageChanged('en'));
    before.dispatch(modeChanged('challenge'));
    before.dispatch(nameChosen('José'));
    before.dispatch(keyboardHintChanged('off'));
    before.dispatch(started('challenge'));
    before.dispatch(hit({ letter: 'E', score: 8, towardLevel: 0 }));
    before.dispatch(leveledUp({ mode: 'challenge', level: 2 }));
    before.dispatch(gameOver({ mode: 'challenge', score: 8 }));

    // A fresh store reading the same localStorage stands in for a page reload.
    const after = createAppStore().getState();
    expect(after.settings).toEqual(before.getState().settings);
    expect(after.settings).toMatchObject({ language: 'en', mode: 'challenge', letterSet: 'name', name: 'José' });
    expect(after.records).toEqual({ relaxed: 0, challenge: 8 });
    expect(after.levels).toEqual({ relaxed: 1, challenge: 2 });
    expect(after.caught).toEqual({ E: 1 });
    expect(after.session.status).toBe('idle');
  });

  it('falls back to the defaults when the saved data is bad', () => {
    localStorage.setItem(STORAGE_KEYS.settings, '{not json');
    localStorage.setItem(STORAGE_KEYS.records, '"oops"');
    const state = createAppStore().getState();
    expect(state.settings).toEqual(DEFAULT_SETTINGS);
    expect(state.records).toEqual(DEFAULT_RECORDS);
  });

  it('saves nothing for session actions but a hit’s catch', () => {
    const store = createAppStore();
    store.dispatch(started('relaxed'));
    expect(localStorage.length).toBe(0);
    store.dispatch(hit({ letter: 'A', score: 1, towardLevel: 0 }));
    expect(localStorage.length).toBe(1);
    expect(localStorage.getItem(STORAGE_KEYS.caught)).toBe('{"A":1}');
  });

  it('works without storage', () => {
    const store = createAppStore({ storage: null });
    store.dispatch(languageChanged('en'));
    expect(store.getState().settings.language).toBe('en');
    expect(localStorage.length).toBe(0);
  });
});
