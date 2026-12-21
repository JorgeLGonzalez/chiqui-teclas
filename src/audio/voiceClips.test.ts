import { describe, expect, it } from 'vitest';
import { LETTER_NAMES, voiceSample, type Language } from '../logic/letterNames';
import { CHEER_PHRASES } from '../logic/rewards';
import { cheerText, STRINGS } from '../ui/strings';
import { clipFile, findClip, VOICE_CLIPS } from './voiceClips';

const LANGUAGES: readonly Language[] = ['es', 'en'];

/** Everything the game asks the voice to say. */
function everythingSaid(language: Language): string[] {
  const text = STRINGS[language];
  return [
    ...Object.values(LETTER_NAMES[language]),
    ...CHEER_PHRASES.map((phrase) => cheerText(phrase, language)),
    text.slowDown,
    text.stillThere,
    text.pressSpaceToPlay,
    text.tapToPlay,
    voiceSample(language),
  ];
}

describe('voice clips', () => {
  it.each(LANGUAGES)('has a clip for everything the game says in %s', (language) => {
    const missing = everythingSaid(language).filter((text) => findClip(language, text) === null);
    expect(missing).toEqual([]);
  });

  it('gives every clip its own file', () => {
    const files = VOICE_CLIPS.map(clipFile);
    expect(new Set(files).size).toBe(files.length);
    expect(clipFile({ language: 'es', key: 'letter-enye' })).toBe('es/letter-enye.mp3');
    expect(findClip('es', 'eñe')?.key).toBe('letter-enye');
    expect(findClip('en', '¡Eso!')).toBeNull();
  });
});
