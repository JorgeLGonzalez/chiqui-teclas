import { describe, expect, it } from 'vitest';
import { DEFAULT_LEVELS } from './levelsSlice';
import { loadCaught, loadLevels, loadStickers, loadRecords, loadSettings, STORAGE_KEYS, writeJson, type KeyValueStorage } from './persistence';
import { DEFAULT_RECORDS } from './recordsSlice';
import { DEFAULT_SETTINGS, type SettingsState } from './settingsSlice';

/** An in-memory stand-in for `localStorage`. */
function memoryStorage(entries: Record<string, string> = {}): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(entries));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

const brokenStorage: KeyValueStorage = {
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('QuotaExceededError');
  },
};

const SAVED: SettingsState = {
  language: 'en',
  letterCase: 'lower',
  letterSet: 'name',
  name: 'Ana',
  hasEnye: true,
  mode: 'challenge',
  voiceTiming: 'off',
  voice: { es: 'Google español', en: null },
  sound: false,
  keyboardHint: 'always',
  tapMode: 'on',
  usageStats: false,
};

function withSettings(value: unknown): KeyValueStorage {
  return memoryStorage({ [STORAGE_KEYS.settings]: JSON.stringify(value) });
}

describe('loadSettings', () => {
  it('reads every saved setting', () => {
    expect(loadSettings(withSettings(SAVED))).toEqual(SAVED);
  });

  it('uses the defaults when nothing is saved or there is no storage', () => {
    expect(loadSettings(memoryStorage())).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it('reads a keyboard hint saved as on or off before "Always lit" came', () => {
    expect(loadSettings(withSettings({ keyboardHint: true })).keyboardHint).toBe('on');
    expect(loadSettings(withSettings({ keyboardHint: false })).keyboardHint).toBe('off');
    expect(loadSettings(withSettings({ keyboardHint: 'sometimes' })).keyboardHint).toBe('on');
  });

  it('uses the defaults when storage throws', () => {
    expect(loadSettings(brokenStorage)).toEqual(DEFAULT_SETTINGS);
  });

  it.each(['not json', '"a string"', '42', 'null', '[1, 2]'])('uses the defaults for saved data %j', (text) => {
    expect(loadSettings(memoryStorage({ [STORAGE_KEYS.settings]: text }))).toEqual(DEFAULT_SETTINGS);
  });

  it('replaces only the fields that are bad or missing', () => {
    const saved = {
      ...SAVED,
      language: 'fr',
      sound: 'yes',
      mode: undefined,
      tapMode: 'sometimes',
      usageStats: 'no',
      extra: 1,
    };
    expect(loadSettings(withSettings(saved))).toEqual({
      ...SAVED,
      language: DEFAULT_SETTINGS.language,
      sound: DEFAULT_SETTINGS.sound,
      mode: DEFAULT_SETTINGS.mode,
      tapMode: DEFAULT_SETTINGS.tapMode,
      usageStats: DEFAULT_SETTINGS.usageStats,
    });
  });

  it('falls back to the default set when "My name" has no usable name', () => {
    for (const name of ['', '123', 7]) {
      const loaded = loadSettings(withSettings({ ...SAVED, name }));
      expect(loaded.letterSet).toBe(DEFAULT_SETTINGS.letterSet);
      expect(loaded.name).toBe('');
    }
  });

  it('keeps a saved voice name, or null for Automático, per language', () => {
    const voice = { es: 'Google español', en: 'Samantha' };
    expect(loadSettings(withSettings({ ...SAVED, voice })).voice).toEqual(voice);
    expect(loadSettings(withSettings({ ...SAVED, voice: { es: null, en: null } })).voice).toEqual({ es: null, en: null });
  });

  it('keeps a saved voice this device may not have; speaking falls back to Automático', () => {
    // Which voices the device has isn't known until they load: see chooseVoice.
    const loaded = loadSettings(withSettings({ ...SAVED, voice: { es: 'A voice from another computer', en: null } }));
    expect(loaded.voice.es).toBe('A voice from another computer');
  });

  it.each([undefined, 'Google español', ['x'], { es: 7, en: '' }, { es: true }])(
    'uses Automático for a bad saved voice %j',
    (voice) => {
      expect(loadSettings(withSettings({ ...SAVED, voice })).voice).toEqual(DEFAULT_SETTINGS.voice);
    },
  );

  it('keeps a usable name with a fixed set', () => {
    const loaded = loadSettings(withSettings({ ...SAVED, letterSet: 'vowels' }));
    expect(loaded.letterSet).toBe('vowels');
    expect(loaded.name).toBe('Ana');
  });
});

describe('loadRecords', () => {
  it('reads the saved best scores', () => {
    const storage = memoryStorage({ [STORAGE_KEYS.records]: '{"relaxed":3,"challenge":12}' });
    expect(loadRecords(storage)).toEqual({ relaxed: 3, challenge: 12 });
  });

  it('uses 0 when nothing is saved, there is no storage, or storage throws', () => {
    expect(loadRecords(memoryStorage())).toEqual(DEFAULT_RECORDS);
    expect(loadRecords(null)).toEqual(DEFAULT_RECORDS);
    expect(loadRecords(brokenStorage)).toEqual(DEFAULT_RECORDS);
  });

  it('replaces each best score that is not a whole number of 0 or more', () => {
    for (const bad of [-1, 2.5, '7', null, Number.MAX_VALUE]) {
      const storage = memoryStorage({ [STORAGE_KEYS.records]: JSON.stringify({ relaxed: 4, challenge: bad }) });
      expect(loadRecords(storage)).toEqual({ relaxed: 4, challenge: 0 });
    }
  });
});

describe('loadCaught', () => {
  it('reads the saved catches per letter', () => {
    const storage = memoryStorage({ [STORAGE_KEYS.caught]: '{"A":31,"Ñ":2}' });
    expect(loadCaught(storage)).toEqual({ A: 31, Ñ: 2 });
  });

  it('has none when nothing is saved, there is no storage, storage throws, or it isn’t an object', () => {
    expect(loadCaught(memoryStorage())).toEqual({});
    expect(loadCaught(null)).toEqual({});
    expect(loadCaught(brokenStorage)).toEqual({});
    expect(loadCaught(memoryStorage({ [STORAGE_KEYS.caught]: '[1,2]' }))).toEqual({});
  });

  it('drops an entry that isn’t a game letter with a whole count above 0', () => {
    const saved = { A: 5, a: 3, '7': 2, AB: 1, E: 0, I: -2, O: 2.5, U: '4', B: null, C: Number.MAX_VALUE };
    const storage = memoryStorage({ [STORAGE_KEYS.caught]: JSON.stringify(saved) });
    expect(loadCaught(storage)).toEqual({ A: 5 });
  });
});

describe('loadStickers', () => {
  it('reads the saved stickers, dropping any that aren’t in the book or have no whole count', () => {
    const saved = { sol: 2, luna: 1, dragon: 3, pez: 0, mango: 1.5, globo: '2' };
    expect(loadStickers(memoryStorage({ [STORAGE_KEYS.stickers]: JSON.stringify(saved) }))).toEqual({ sol: 2, luna: 1 });
    expect(loadStickers(memoryStorage())).toEqual({});
    expect(loadStickers(brokenStorage)).toEqual({});
  });
});

describe('loadLevels', () => {
  it('reads the saved highest levels', () => {
    const storage = memoryStorage({ [STORAGE_KEYS.levels]: '{"relaxed":3,"challenge":7}' });
    expect(loadLevels(storage)).toEqual({ relaxed: 3, challenge: 7 });
  });

  it('uses level 1 when nothing is saved, there is no storage, or storage throws', () => {
    expect(loadLevels(memoryStorage())).toEqual(DEFAULT_LEVELS);
    expect(loadLevels(null)).toEqual(DEFAULT_LEVELS);
    expect(loadLevels(brokenStorage)).toEqual(DEFAULT_LEVELS);
  });

  it('replaces each level that is not a whole number of 1 or more', () => {
    for (const bad of [0, -1, 2.5, '7', null, Number.MAX_VALUE]) {
      const storage = memoryStorage({ [STORAGE_KEYS.levels]: JSON.stringify({ relaxed: 4, challenge: bad }) });
      expect(loadLevels(storage)).toEqual({ relaxed: 4, challenge: 1 });
    }
  });
});

describe('writeJson', () => {
  it('saves the value as JSON', () => {
    const storage = memoryStorage();
    writeJson(storage, 'key', { a: 1 });
    expect(storage.data.get('key')).toBe('{"a":1}');
  });

  it('drops a write that fails, or has no storage', () => {
    expect(() => writeJson(brokenStorage, 'key', 1)).not.toThrow();
    expect(() => writeJson(null, 'key', 1)).not.toThrow();
  });
});
