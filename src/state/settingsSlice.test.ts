import { describe, expect, it } from 'vitest';
import {
  activeLetters,
  DEFAULT_SETTINGS,
  fixedLetterSetChosen,
  hasEnyeChanged,
  keyboardHintChanged,
  tapModeChanged,
  languageChanged,
  letterCaseChanged,
  modeChanged,
  nameChosen,
  settingsSlice,
  soundChanged,
  voiceChosen,
  voiceTimingChanged,
  usageStatsChanged,
  type SettingsState,
} from './settingsSlice';

const reduce = settingsSlice.reducer;

describe('settings slice', () => {
  it('starts with the spec defaults', () => {
    expect(reduce(undefined, { type: '@@init' })).toEqual({
      language: 'es',
      letterCase: 'upper',
      letterSet: 'all',
      name: '',
      hasEnye: false,
      mode: 'relaxed',
      voiceTiming: 'onCatch',
      voice: { es: null, en: null },
      sound: true,
      keyboardHint: 'on',
      tapMode: 'auto',
      usageStats: true,
    });
  });

  it('turns usage stats off and on', () => {
    const off = reduce(DEFAULT_SETTINGS, usageStatsChanged(false));
    expect(off.usageStats).toBe(false);
    expect(reduce(off, usageStatsChanged(true)).usageStats).toBe(true);
  });

  it('changes tap mode', () => {
    expect(reduce(DEFAULT_SETTINGS, tapModeChanged('on')).tapMode).toBe('on');
    expect(reduce(DEFAULT_SETTINGS, tapModeChanged('off')).tapMode).toBe('off');
  });

  it('changes the language', () => {
    expect(reduce(DEFAULT_SETTINGS, languageChanged('en')).language).toBe('en');
  });

  it('changes the letter case', () => {
    expect(reduce(DEFAULT_SETTINGS, letterCaseChanged('lower')).letterCase).toBe('lower');
  });

  it('picks a fixed letter set', () => {
    expect(reduce(DEFAULT_SETTINGS, fixedLetterSetChosen('homeRow')).letterSet).toBe('homeRow');
  });

  describe('nameChosen', () => {
    it('picks "My name" with a usable name', () => {
      const next = reduce(DEFAULT_SETTINGS, nameChosen('José'));
      expect(next.letterSet).toBe('name');
      expect(next.name).toBe('José');
    });

    it.each(['', '   ', '123 !?'])('ignores a name that makes no set: %j', (name) => {
      expect(reduce(DEFAULT_SETTINGS, nameChosen(name))).toBe(DEFAULT_SETTINGS);
    });

    it('keeps the name when a fixed set is picked later', () => {
      const named = reduce(DEFAULT_SETTINGS, nameChosen('Ana'));
      const next = reduce(named, fixedLetterSetChosen('vowels'));
      expect(next.letterSet).toBe('vowels');
      expect(next.name).toBe('Ana');
    });
  });

  it('turns the "Keyboard has Ñ" toggle on and off', () => {
    const on = reduce(DEFAULT_SETTINGS, hasEnyeChanged(true));
    expect(on.hasEnye).toBe(true);
    expect(reduce(on, hasEnyeChanged(false)).hasEnye).toBe(false);
  });

  it('keeps "My name" when Ñ is turned off, since Ñ becomes N', () => {
    const named: SettingsState = reduce(reduce(DEFAULT_SETTINGS, hasEnyeChanged(true)), nameChosen('Ñ'));
    const next = reduce(named, hasEnyeChanged(false));
    expect(next.letterSet).toBe('name');
    expect(next.name).toBe('Ñ');
  });

  it('changes the mode', () => {
    expect(reduce(DEFAULT_SETTINGS, modeChanged('challenge')).mode).toBe('challenge');
  });

  it('changes when the voice speaks', () => {
    expect(reduce(DEFAULT_SETTINGS, voiceTimingChanged('off')).voiceTiming).toBe('off');
  });

  it('chooses a voice for one language, and goes back to Automático', () => {
    const chosen = reduce(DEFAULT_SETTINGS, voiceChosen({ language: 'es', voice: 'Google español' }));
    expect(chosen.voice).toEqual({ es: 'Google español', en: null });
    const both = reduce(chosen, voiceChosen({ language: 'en', voice: 'Samantha' }));
    expect(both.voice).toEqual({ es: 'Google español', en: 'Samantha' });
    expect(reduce(both, voiceChosen({ language: 'es', voice: null })).voice).toEqual({ es: null, en: 'Samantha' });
  });

  it('keeps each language’s voice when the language changes', () => {
    const chosen = reduce(DEFAULT_SETTINGS, voiceChosen({ language: 'es', voice: 'Google español' }));
    expect(reduce(chosen, languageChanged('en')).voice.es).toBe('Google español');
  });

  it('turns sound off', () => {
    expect(reduce(DEFAULT_SETTINGS, soundChanged(false)).sound).toBe(false);
  });

  it('sets the keyboard hint: on by default, off, or always lit', () => {
    expect(DEFAULT_SETTINGS.keyboardHint).toBe('on');
    expect(reduce(DEFAULT_SETTINGS, keyboardHintChanged('off')).keyboardHint).toBe('off');
    expect(reduce(DEFAULT_SETTINGS, keyboardHintChanged('always')).keyboardHint).toBe('always');
  });
});

describe('activeLetters', () => {
  it('gives the chosen fixed set', () => {
    expect(activeLetters({ ...DEFAULT_SETTINGS, letterSet: 'vowels' })).toEqual(['A', 'E', 'I', 'O', 'U']);
  });

  it('adds Ñ to all letters when the keyboard has it', () => {
    expect(activeLetters(DEFAULT_SETTINGS)).not.toContain('Ñ');
    expect(activeLetters({ ...DEFAULT_SETTINGS, hasEnye: true })).toContain('Ñ');
  });

  it('gives the letters of the name for "My name"', () => {
    expect(activeLetters({ ...DEFAULT_SETTINGS, letterSet: 'name', name: 'José' })).toEqual(['J', 'O', 'S', 'E']);
  });

  it('falls back to all letters for a name that makes no set', () => {
    expect(activeLetters({ ...DEFAULT_SETTINGS, letterSet: 'name', name: '123' })).toHaveLength(26);
  });
});
