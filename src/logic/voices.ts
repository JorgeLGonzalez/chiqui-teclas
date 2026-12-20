/**
 * Picks the voice that speaks the letters (SPEC: Audio, Spoken letters).
 *
 * Spanish prefers a Latin American voice: `es-US` first, then `es-MX` or any
 * other Latin American (`es-419`) voice, then any Spanish voice, and a Spain
 * (`es-ES`) voice only as a last resort. English prefers `en-US`, then any
 * English voice.
 *
 * Within a region, a natural voice beats an old robotic one, and the joke
 * voices some systems install (macOS's "Bubbles", "Zarvox"…) come last of all.
 * Then a voice on the device beats one from a server, which answers sooner,
 * then the system's default voice, then the order the browser listed them in.
 *
 * The parent can choose another voice in Setup; `chooseVoice` uses it when
 * the device has it.
 *
 * Pure: it sees only what `SpeechSynthesisVoice` tells about a voice.
 */
import type { Language } from './letterNames';

/** What the ranking reads from a voice: the fields `SpeechSynthesisVoice` has. */
export interface VoiceInfo {
  readonly name: string;
  /** A BCP 47 tag such as `es-US`; some browsers write `es_US`. */
  readonly lang: string;
  /** On the device rather than a server. */
  readonly localService: boolean;
  /** The system's default voice. iPad Safari says every voice is. */
  readonly default: boolean;
  /**
   * The browser's id for the voice, unique where `name` may not be: iPad
   * Safari lists "Eddy" once for each Spanish locale, and a voice's compact
   * and enhanced downloads under the same name, told apart only here
   * (`com.apple.voice.enhanced.es-MX.Paulina`).
   */
  readonly voiceURI?: string;
}

/** Regions whose Spanish counts as Latin American, with `419` (Latin America itself). */
const LATIN_AMERICA = new Set([
  '419',
  'AR',
  'BO',
  'CL',
  'CO',
  'CR',
  'CU',
  'DO',
  'EC',
  'GT',
  'HN',
  'MX',
  'NI',
  'PA',
  'PE',
  'PR',
  'PY',
  'SV',
  'UY',
  'VE',
]);

/** macOS's joke voices: singing, bubbling, whispering. Never chosen while another voice exists. */
const NOVELTY_VOICES = [
  'Albert',
  'Bad News',
  'Bahh',
  'Bells',
  'Boing',
  'Bubbles',
  'Cellos',
  'Deranged',
  'Good News',
  'Hysterical',
  'Jester',
  'Organ',
  'Pipe Organ',
  'Superstar',
  'Trinoids',
  'Whisper',
  'Wobble',
  'Zarvox',
];

/** Older robotic voices (macOS's Eloquence voices and the like): usable, but not first. */
const ROBOTIC_VOICES = [
  'Eddy',
  'Flo',
  'Fred',
  'Grandma',
  'Grandpa',
  'Junior',
  'Kathy',
  'Ralph',
  'Reed',
  'Rocko',
  'Sandy',
  'Shelley',
];

/** Words in a name that mark a better voice than the plain one with the same name. */
const BETTER_VOICE = /\b(enhanced|premium|natural|neural|mejorada|mejorado)\b/i;

/** The language and region of a tag such as `es-US`, `es_419` or `es-Latn-MX`; region null if there is none. */
export function parseLang(lang: string): { readonly language: string; readonly region: string | null } {
  const [language = '', ...rest] = lang.split(/[-_]/);
  const region = rest.find((part) => /^([A-Za-z]{2}|\d{3})$/.test(part));
  return { language: language.toLowerCase(), region: region === undefined ? null : region.toUpperCase() };
}

/**
 * How well a voice's language fits: 0 is best. Null if it isn't the language
 * at all.
 */
export function regionRank(lang: string, language: Language): number | null {
  const parsed = parseLang(lang);
  if (parsed.language !== language) return null;
  if (language === 'en') return parsed.region === 'US' ? 0 : 1;
  if (parsed.region === 'US') return 0;
  if (parsed.region !== null && LATIN_AMERICA.has(parsed.region)) return 1;
  if (parsed.region === 'ES') return 3;
  return 2;
}

/** Whether `name` is one of `names`, alone or followed by a bracket, as Chrome writes "Eddy (Spanish (Mexico))". */
function isNamed(name: string, names: readonly string[]): boolean {
  const trimmed = name.trim();
  return names.some((n) => trimmed === n || trimmed.startsWith(`${n} (`));
}

/** Words in an Apple voice id that mark a better download of a voice. */
const BETTER_VOICE_URI = /\.(premium|enhanced)\./i;

/** How good a voice sounds by its name, and by its id where it has one: lower is better. */
export function qualityRank(name: string, voiceURI = ''): number {
  if (isNamed(name, NOVELTY_VOICES)) return 3;
  if (isNamed(name, ROBOTIC_VOICES)) return 2;
  return BETTER_VOICE.test(name) || BETTER_VOICE_URI.test(voiceURI) ? 0 : 1;
}

/** How Setup and the saved choice name a voice: its id where it has one, otherwise its name. */
export function voiceId(voice: VoiceInfo): string {
  return voice.voiceURI !== undefined && voice.voiceURI !== '' ? voice.voiceURI : voice.name;
}

/**
 * The list without repeats: one voice for each name and language tag, the
 * better download where there are two (an enhanced voice over its compact
 * one), otherwise the first listed. Order is kept.
 */
export function uniqueVoices<V extends VoiceInfo>(voices: readonly V[]): V[] {
  const best = new Map<string, V>();
  for (const voice of voices) {
    const key = `${voice.name}|${voice.lang}`;
    const kept = best.get(key);
    if (kept === undefined || qualityRank(voice.name, voice.voiceURI) < qualityRank(kept.name, kept.voiceURI)) {
      best.set(key, voice);
    }
  }
  const kept = new Set(best.values());
  return voices.filter((voice) => kept.has(voice));
}

/** The language's voices, best first, by the ranking above. Voices in other languages are left out. */
export function rankVoices<V extends VoiceInfo>(voices: readonly V[], language: Language): V[] {
  const ranked: { voice: V; key: readonly number[] }[] = [];
  for (const [index, voice] of voices.entries()) {
    const region = regionRank(voice.lang, language);
    if (region === null) continue;
    const quality = qualityRank(voice.name, voice.voiceURI);
    // Joke voices lose to every other voice; robotic ones only within a region.
    const key = [
      quality === 3 ? 1 : 0,
      region,
      quality,
      voice.localService ? 0 : 1,
      voice.default ? 0 : 1,
      index,
    ];
    ranked.push({ voice, key });
  }
  return ranked.sort((a, b) => compareKeys(a.key, b.key)).map(({ voice }) => voice);
}

/** The best voice for the language, or null if there is none. */
export function pickVoice<V extends VoiceInfo>(voices: readonly V[], language: Language): V | null {
  return rankVoices(voices, language)[0] ?? null;
}

/**
 * The language's voice `chosen`, by its `voiceId` (or by its name, as choices
 * were saved before), if this device has it; null for Automático, or for a
 * chosen voice that isn't here (SPEC: Choosing the voice).
 */
export function findChosenVoice<V extends VoiceInfo>(
  voices: readonly V[],
  language: Language,
  chosen: string | null,
): V | null {
  if (chosen === null) return null;
  const inLanguage = voices.filter((voice) => regionRank(voice.lang, language) !== null);
  return (
    inLanguage.find((voice) => voiceId(voice) === chosen) ?? inLanguage.find((voice) => voice.name === chosen) ?? null
  );
}

/** The voice that speaks: the parent's choice when this device has it, otherwise the ranking's pick. */
export function chooseVoice<V extends VoiceInfo>(
  voices: readonly V[],
  language: Language,
  chosen: string | null,
): V | null {
  return findChosenVoice(voices, language, chosen) ?? pickVoice(voices, language);
}

function compareKeys(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < a.length; i += 1) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}
