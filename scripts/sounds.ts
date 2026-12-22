/**
 * Synthesizes the game's sound effects (SPEC: Audio, Sound effects) from
 * plain sine tones, so every file is our own work, dedicated to the public
 * domain (CC0) in CREDITS.md. No samples and no randomness: the same code
 * always makes the same bytes, which `sounds.test.ts` checks against the
 * files in `public/sounds/`.
 *
 * Every sound is soft and rounded: sine waves with a few quiet overtones, a
 * short fade in (no clicks) and an exponential fade out. No noise, no square
 * waves, nothing that sounds like a buzzer.
 *
 * `make-sounds.ts` writes them; run `npm run sounds` after changing this file.
 */

/** Samples per second. The sounds have nothing above a few kHz, so this is plenty. */
export const SAMPLE_RATE = 22050;

/** How loud each file's loudest sample is, out of 1. The scene sets each cue's volume on top. */
const PEAK = 0.8;

interface Tone {
  /** Seconds from the start of the sound. */
  readonly at: number;
  /** Seconds the tone lasts, its fade out included. */
  readonly duration: number;
  /** Frequency at the start, in Hz. */
  readonly from: number;
  /** Frequency at the end of `glide`, in Hz; the same as `from` for a steady pitch. */
  readonly to?: number;
  /** Seconds the pitch takes to slide from `from` to `to`. */
  readonly glide?: number;
  /** Seconds to fade in. */
  readonly attack: number;
  /** Seconds for the level to fall to about a third (an exponential decay's time constant). */
  readonly decay: number;
  /** Overtones as [multiple of the frequency, level, how much faster it decays]. */
  readonly overtones?: readonly (readonly [number, number, number])[];
  readonly level?: number;
}

/** Adds one tone into `out`. The pitch slides exponentially, which sounds even to the ear. */
function addTone(out: Float64Array, tone: Tone) {
  const { at, duration, from, attack, decay, overtones = [], level = 1 } = tone;
  const to = tone.to ?? from;
  const glide = tone.glide ?? duration;
  const start = Math.round(at * SAMPLE_RATE);
  const length = Math.round(duration * SAMPLE_RATE);
  // The last few milliseconds fade to silence, so the tone never ends on a click.
  const tail = Math.round(0.008 * SAMPLE_RATE);
  const partials: (readonly [number, number, number])[] = [[1, 1, 1], ...overtones];
  const phases = partials.map(() => 0);
  for (let i = 0; i < length && start + i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    const frequency = from * Math.pow(to / from, Math.min(t / glide, 1));
    const fadeIn = Math.min(t / attack, 1);
    const fadeOut = Math.min((length - i) / tail, 1);
    let sample = 0;
    partials.forEach(([multiple, partLevel, decayFactor], p) => {
      const phase = (phases[p] ?? 0) + (2 * Math.PI * frequency * multiple) / SAMPLE_RATE;
      phases[p] = phase;
      sample += partLevel * Math.exp((-t * decayFactor) / decay) * Math.sin(phase);
    });
    out[start + i] = (out[start + i] ?? 0) + level * fadeIn * fadeOut * sample;
  }
}

function render(tones: readonly Tone[]): Float64Array {
  const seconds = Math.max(...tones.map((tone) => tone.at + tone.duration));
  const out = new Float64Array(Math.ceil(seconds * SAMPLE_RATE));
  for (const tone of tones) addTone(out, tone);
  let loudest = 0;
  for (const sample of out) loudest = Math.max(loudest, Math.abs(sample));
  if (loudest > 0) {
    for (let i = 0; i < out.length; i++) out[i] = ((out[i] ?? 0) / loudest) * PEAK;
  }
  return out;
}

/** A soft bell: a sine with two quiet overtones that die away sooner. */
function bell(at: number, from: number, duration: number, decay: number, level = 1): Tone {
  return {
    at,
    duration,
    from,
    attack: 0.004,
    decay,
    level,
    overtones: [
      [2, 0.25, 2.5],
      [3, 0.08, 4],
    ],
  };
}

/** A round, mellow note for the game-over tune. */
function note(at: number, from: number, duration: number, decay: number): Tone {
  return {
    at,
    duration,
    from,
    attack: 0.02,
    decay,
    overtones: [
      [2, 0.15, 1.5],
      [3, 0.05, 2],
    ],
  };
}

/** "Co-quí", with the "quí" at `pitch` times the coquí's own. */
function coQui(at: number, pitch: number, level: number): Tone[] {
  return [
    { at, duration: 0.12, from: 1150 * pitch, attack: 0.01, decay: 0.05, level },
    { at: at + 0.15, duration: 0.24, from: 1850 * pitch, to: 2350 * pitch, glide: 0.13, attack: 0.012, decay: 0.08, level },
  ];
}

/** A hand drum (a pandereta): a low tone that drops as it's struck. */
function drum(at: number, from: number, level: number): Tone {
  return { at, duration: 0.2, from, to: from * 0.7, glide: 0.08, attack: 0.003, decay: 0.06, overtones: [[1.6, 0.3, 2.5]], level };
}

/** A scrape of the güiro: a few tiny, high clicks close together. */
function scrape(at: number, clicks: number): Tone[] {
  return Array.from({ length: clicks }, (_, i) => ({
    at: at + i * 0.018,
    duration: 0.03,
    from: 2500 + i * 90,
    attack: 0.002,
    decay: 0.006,
    overtones: [[1.47, 0.6, 1]] as const,
    level: 0.28,
  }));
}

/** Note frequencies in Hz. */
const C4 = 261.63;
const E4 = 329.63;
const G4 = 392.0;
const C5 = 523.25;
const E5 = 659.25;
const G5 = 783.99;
const C6 = 1046.5;

/** Each sound effect by its file name (without `.wav`). */
export const SOUNDS = {
  /** Hit: a quick bubble pop, a sine that slides up fast. */
  pop: render([{ at: 0, duration: 0.12, from: 380, to: 1100, glide: 0.07, attack: 0.002, decay: 0.03 }]),
  /** Miss: a soft, low rubber "bonk" that slides down. */
  bonk: render([
    {
      at: 0,
      duration: 0.26,
      from: 260,
      to: 110,
      glide: 0.18,
      attack: 0.003,
      decay: 0.07,
      overtones: [[2, 0.25, 1.5]],
    },
  ]),
  /** Wrong key: a gentle, neutral "boop", a little softer to start than the others. */
  boop: render([{ at: 0, duration: 0.16, from: 480, to: 400, glide: 0.12, attack: 0.008, decay: 0.06 }]),
  /**
   * Level-up: a little fanfare of bells, "ta-da-da-DAA, da-DAA": up a C major
   * chord to the high C, then a skip back to G and up to C again, held.
   */
  jingle: render([
    bell(0, C5, 0.3, 0.12, 0.8),
    bell(0.1, E5, 0.3, 0.12, 0.8),
    bell(0.2, G5, 0.3, 0.12, 0.85),
    bell(0.32, C6, 0.32, 0.16, 0.9),
    bell(0.6, G5, 0.22, 0.1, 0.8),
    bell(0.72, C6, 0.72, 0.3, 0.95),
  ]),
  /**
   * Key mashing (the calm down): a soft, slow "whoop" that falls, like a
   * slide whistle going down. It fades in gently, so it never startles.
   */
  whoop: render([
    {
      at: 0,
      duration: 0.55,
      from: 720,
      to: 240,
      glide: 0.45,
      attack: 0.05,
      decay: 0.22,
      overtones: [[2, 0.12, 1.5]],
    },
  ]),
  /**
   * The coquí's song, at a cheer: "co", a short steady note, then "quí",
   * higher and sliding up, the way Puerto Rico's tree frog sings its name.
   */
  coqui: render([
    { at: 0, duration: 0.12, from: 1150, attack: 0.01, decay: 0.05, overtones: [[2, 0.08, 1.5]], level: 0.8 },
    {
      at: 0.17,
      duration: 0.26,
      from: 1850,
      to: 2350,
      glide: 0.14,
      attack: 0.012,
      decay: 0.08,
      overtones: [[2, 0.06, 1.5]],
      level: 0.8,
    },
  ]),
  /** The level-up's coquí choir: "co-quí" from little ones, in turn, each at its own pitch. */
  choir: render([
    ...coQui(0, 1, 0.8),
    ...coQui(0.22, 1.19, 0.6),
    ...coQui(0.44, 0.89, 0.7),
    ...coQui(0.66, 1.12, 0.6),
    ...coQui(0.88, 1, 0.8),
    ...coQui(0.94, 1.26, 0.5),
  ]),
  /** The level-up's parranda: panderetas, "tum, ta-ta, tum, ta", with a güiro scraping between. */
  parranda: render([
    ...[0, 0.36, 0.72, 1.08].map((at) => drum(at, 165, 1)),
    ...[0.18, 0.27, 0.54, 0.9, 0.99].map((at) => drum(at, 260, 0.6)),
    ...scrape(0.09, 5),
    ...scrape(0.45, 5),
    ...scrape(0.81, 5),
    ...scrape(1.2, 9),
  ]),
  /** Game over: three mellow notes down a C major chord, the last one held. */
  gameOver: render([note(0, G4, 0.4, 0.25), note(0.2, E4, 0.4, 0.25), note(0.4, C4, 0.7, 0.35)]),
} as const satisfies Record<string, Float64Array>;

export type SoundName = keyof typeof SOUNDS;

/** Encodes samples in [-1, 1] as a mono 16-bit PCM WAV file. */
export function toWav(samples: Float64Array): Uint8Array {
  const dataBytes = samples.length * 2;
  const bytes = new Uint8Array(44 + dataBytes);
  const view = new DataView(bytes.buffer);
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  view.setUint32(16, 16, true); // fmt chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true); // bytes per second
  view.setUint16(32, 2, true); // bytes per sample frame
  view.setUint16(34, 16, true); // bits per sample
  ascii(36, 'data');
  view.setUint32(40, dataBytes, true);
  samples.forEach((sample, i) => {
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
  });
  return bytes;
}
