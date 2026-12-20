import { describe, expect, it } from 'vitest';
import spec from '../../SPEC.md?raw';
import { CHEER_PHRASES } from '../logic/rewards';
import { CHEER_KEYS, cheerText, LANGUAGE_NAMES, STRINGS } from './strings';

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

  it('has the spec’s cheer phrases, in its order, in both languages', () => {
    const bullet = spec.split('\n').find((line) => line.startsWith('- Phrases rotate through')) ?? '';
    const quoted = (part: string) => [...part.matchAll(/"([^"]+)"/g)].map((match) => match[1]);
    const [spanish = '', english = ''] = bullet.split('in English');
    expect(CHEER_PHRASES.map((phrase) => cheerText(phrase, 'es'))).toEqual(quoted(spanish));
    // The table uses a typographic apostrophe; the spec a plain one.
    expect(CHEER_PHRASES.map((phrase) => cheerText(phrase, 'en').replace('’', "'"))).toEqual(quoted(english));
  });

  it('has the spec’s words for a calm down, in both languages', () => {
    const bullet = spec.split('\n').find((line) => line.includes('Mashing starts a **calm down**')) ?? '';
    expect(bullet).toContain(`"${STRINGS.es.slowDown}" / "${STRINGS.en.slowDown}"`);
  });

  it('has the spec’s words for nobody playing, in both languages', () => {
    const screen = spec.split('\n').find((line) => line.startsWith('5. **¿Sigues ahí?**')) ?? '';
    expect(screen).toContain(`**${STRINGS.es.stillThere}** ("${STRINGS.en.stillThere}")`);
    expect(screen).toContain(`"${STRINGS.es.imHere}" / "${STRINGS.en.imHere.replace('’', "'")}"`);
    expect(screen).toContain(`"${STRINGS.es.pressSpaceToResume}"`);
    expect(screen).toContain(`"${STRINGS.es.tapToResume}" / "${STRINGS.en.tapToResume}"`);
  });

  it('keys each cheer phrase to its own string', () => {
    const keys = CHEER_PHRASES.map((phrase) => CHEER_KEYS[phrase]);
    expect(new Set(keys).size).toBe(CHEER_PHRASES.length);
  });
});
