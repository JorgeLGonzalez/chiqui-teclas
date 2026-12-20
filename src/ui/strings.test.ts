import { describe, expect, it } from 'vitest';
import { LANGUAGE_NAMES, STRINGS } from './strings';

describe('string table', () => {
  const spanishKeys = Object.keys(STRINGS.es).sort();

  it('has the same keys in both languages', () => {
    expect(Object.keys(STRINGS.en).sort()).toEqual(spanishKeys);
  });

  it.each(['es', 'en'] as const)('fills in every string in %s', (language) => {
    for (const key of spanishKeys) {
      const text: unknown = (STRINGS[language] as Record<string, unknown>)[key];
      expect(typeof text, key).toBe('string');
      expect(String(text).trim(), key).not.toBe('');
    }
  });

  it('names each language in that language', () => {
    expect(LANGUAGE_NAMES).toEqual({ es: 'Español', en: 'English' });
  });
});
