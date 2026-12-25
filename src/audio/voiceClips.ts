/**
 * The recorded voice (SPEC: Audio, Spoken letters): one short clip for each
 * thing the game says, in each language, in `public/voice/`. Playing clips
 * through Web Audio, the same audio as the sound effects, instead of the
 * browser's speech keeps the iPad from switching between the two, which froze
 * it and dropped words (issue #52).
 *
 * The Spanish clips are a person's voice. The English ones are made on a Mac by
 * `scripts/make-voice.ts` (`npm run voice`), until people record them:
 * `scripts/import-voice.ts` (`npm run voice:import`) splits a recording into
 * clips that take their place under the same file names, with no code change. A test checks that every clip listed here has its file.
 */
import { LETTER_NAMES, voiceSample, type Language } from '../logic/letterNames.ts';
import type { Letter } from '../logic/letters.ts';
import { CELEBRATION } from '../config.ts';
import { CHEER_KEYS, levelUpText, STICKER_KEYS, STRINGS, type StringKey } from '../ui/strings.ts';

/** The voice that made a language's clips, as Setup lists it: a person's for Spanish, the Mac's for English. */
export const CLIP_VOICES: Readonly<Record<Language, { readonly name: string; readonly lang: string }>> = {
  es: { name: 'Voz grabada', lang: 'es' },
  en: { name: 'Samantha', lang: 'en-US' },
};

export interface VoiceClip {
  readonly language: Language;
  /** The file's name without its extension, such as `letter-b` or `cheer-star`. */
  readonly key: string;
  /** What the game asks the voice to say; the clip is found by it. */
  readonly text: string;
}

/** The phrases from the string table the voice says, by clip key. */
const PHRASES: readonly (readonly [string, StringKey])[] = [
  ['press-space', 'pressSpaceToPlay'],
  ['tap-to-play', 'tapToPlay'],
  ['still-there', 'stillThere'],
  ['slow-down', 'slowDown'],
  ['level-up', 'levelUpPast'],
  ...Object.entries(CHEER_KEYS).map(([phrase, key]): readonly [string, StringKey] => [`cheer-${kebab(phrase)}`, key]),
  ...Object.entries(STICKER_KEYS).map(([sticker, key]): readonly [string, StringKey] => [`sticker-${sticker}`, key]),
];

function kebab(name: string): string {
  return name.replace(/[A-Z]/g, (capital) => `-${capital.toLowerCase()}`);
}

function letterKey(letter: Letter): string {
  return letter === 'Ñ' ? 'letter-enye' : `letter-${letter.toLowerCase()}`;
}

function clipsFor(language: Language): VoiceClip[] {
  const letters = Object.entries(LETTER_NAMES[language]) as [Letter, string][];
  return [
    ...letters.map(([letter, text]) => ({ language, key: letterKey(letter), text })),
    ...PHRASES.map(([key, stringKey]) => ({ language, key, text: STRINGS[language][stringKey] })),
    // "¡Nivel 2!" to the last level with a clip; a game starts at level 1, so it's never said.
    ...Array.from({ length: CELEBRATION.spokenLevels - 1 }, (_, i) => ({
      language,
      key: `level-${i + 2}`,
      text: levelUpText(i + 2, language),
    })),
    { language, key: 'sample', text: voiceSample(language) },
  ];
}

/** Every clip, Spanish then English. */
export const VOICE_CLIPS: readonly VoiceClip[] = [...clipsFor('es'), ...clipsFor('en')];

/** A clip's file, under `public/voice/`. */
export function clipFile(clip: Pick<VoiceClip, 'language' | 'key'>): string {
  return `${clip.language}/${clip.key}.mp3`;
}

/** What the Title says, which may be the first thing heard. */
const TITLE_KEYS: ReadonlySet<string> = new Set(['press-space', 'tap-to-play']);

/**
 * Every clip once, in the order to load them (SPEC: Loading): the Title's
 * prompts in `language`, the rest of `language`, then the other language.
 */
export function clipLoadOrder(language: Language): readonly (readonly VoiceClip[])[] {
  const own = VOICE_CLIPS.filter((clip) => clip.language === language);
  return [
    own.filter((clip) => TITLE_KEYS.has(clip.key)),
    own.filter((clip) => !TITLE_KEYS.has(clip.key)),
    VOICE_CLIPS.filter((clip) => clip.language !== language),
  ];
}

const byText = new Map(VOICE_CLIPS.map((clip) => [`${clip.language}|${clip.text}`, clip]));

/** The clip that says `text` in `language`, or null if there is none. */
export function findClip(language: Language, text: string): VoiceClip | null {
  return byText.get(`${language}|${text}`) ?? null;
}
