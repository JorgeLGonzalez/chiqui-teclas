/**
 * Every tuning number in the game lives here (SPEC: Modes, Mechanics).
 * `config.test.ts` checks the Modes table, the level tables and the level-up
 * rules against SPEC.md, so change both together.
 */

export type Mode = 'relaxed' | 'challenge';

export interface ModeConfig {
  /** Misses in a row that drop the level by one, or null if it never drops. */
  readonly stepDownAfterMisses: number | null;
  /** Lives at the start, or null if the game never ends. */
  readonly lives: number | null;
}

/** The Modes table in SPEC.md; how fast each level is lives in `LEVELS`. */
export const MODES: Readonly<Record<Mode, ModeConfig>> = {
  relaxed: {
    stepDownAfterMisses: 3,
    lives: null,
  },
  challenge: {
    stepDownAfterMisses: null,
    lives: 5,
  },
};

/** How hard one level is: a row of a mode's level table. */
export interface LevelConfig {
  /** Seconds for a letter to fall the full play area, at the level's base speed. */
  readonly fallSeconds: number;
  /** Seconds between new letters. */
  readonly spawnGapSeconds: number;
  /** Most letters allowed on screen at once. */
  readonly maxLetters: number;
  /**
   * How much each letter's speed varies around the base: it falls at the
   * base speed times a random factor in [1 - this, 1 + this), set when it
   * starts falling. Wider at higher levels, so some letters are clearly faster.
   */
  readonly speedSpread: number;
  /**
   * When the keyboard hint lights the lowest letter's key (SPEC: Mechanics,
   * Keyboard hint): once the letter has fallen this fraction of the play
   * area, so 0 is at once; or null for not at all.
   */
  readonly hintLight: number | null;
  /**
   * How much of the keyboard hint a physical keyboard shows: all of it, only
   * the row with the lowest letter, or none. Tap mode always shows every key.
   */
  readonly hintKeys: HintKeys;
}

/** How much of the keyboard hint shows (`LevelConfig.hintKeys`). */
export type HintKeys = 'all' | 'row' | 'none';

/**
 * The level tables in SPEC.md (Mechanics, Leveling up): row 1 is level 1.
 * Past the last row the level keeps counting up, but the difficulty stays
 * at the last row.
 */
export const LEVELS: Readonly<Record<Mode, readonly LevelConfig[]>> = {
  relaxed: [
    { fallSeconds: 10, spawnGapSeconds: 2.5, maxLetters: 1, speedSpread: 0.15, hintLight: 0, hintKeys: 'all' },
    { fallSeconds: 9.5, spawnGapSeconds: 2.3, maxLetters: 2, speedSpread: 0.2, hintLight: 0, hintKeys: 'all' },
    { fallSeconds: 9, spawnGapSeconds: 2.2, maxLetters: 2, speedSpread: 0.25, hintLight: 0.25, hintKeys: 'all' },
    { fallSeconds: 8.5, spawnGapSeconds: 2, maxLetters: 3, speedSpread: 0.3, hintLight: 0.5, hintKeys: 'all' },
    { fallSeconds: 8, spawnGapSeconds: 1.9, maxLetters: 3, speedSpread: 0.35, hintLight: 0.75, hintKeys: 'all' },
    { fallSeconds: 7.5, spawnGapSeconds: 1.8, maxLetters: 3, speedSpread: 0.35, hintLight: null, hintKeys: 'all' },
  ],
  challenge: [
    { fallSeconds: 6, spawnGapSeconds: 1.8, maxLetters: 2, speedSpread: 0.15, hintLight: 0, hintKeys: 'all' },
    { fallSeconds: 5.4, spawnGapSeconds: 1.6, maxLetters: 3, speedSpread: 0.2, hintLight: 0.25, hintKeys: 'all' },
    { fallSeconds: 4.9, spawnGapSeconds: 1.45, maxLetters: 3, speedSpread: 0.25, hintLight: 0.5, hintKeys: 'all' },
    { fallSeconds: 4.4, spawnGapSeconds: 1.3, maxLetters: 4, speedSpread: 0.3, hintLight: 0.75, hintKeys: 'all' },
    { fallSeconds: 4, spawnGapSeconds: 1.15, maxLetters: 4, speedSpread: 0.35, hintLight: null, hintKeys: 'all' },
    { fallSeconds: 3.6, spawnGapSeconds: 1, maxLetters: 5, speedSpread: 0.4, hintLight: null, hintKeys: 'row' },
    { fallSeconds: 3.3, spawnGapSeconds: 0.9, maxLetters: 5, speedSpread: 0.4, hintLight: null, hintKeys: 'none' },
    { fallSeconds: 3, spawnGapSeconds: 0.8, maxLetters: 6, speedSpread: 0.4, hintLight: null, hintKeys: 'none' },
  ],
};

/** When the level changes (SPEC: Mechanics, Leveling up). */
export const LEVEL_UP = {
  /** Hits needed for each level-up. */
  hitsPerLevel: 50,
  /**
   * A game starts this many levels below the highest level reached in its
   * mode on this device (never below 1).
   */
  startBelowBest: 1,
  /**
   * The celebration (SPEC: Rewards, Level-up celebration): the letters hold
   * this long, in game seconds, while the flowers fall and the coquí sings.
   */
  celebrationSeconds: 2.5,
} as const;

/**
 * The level-up celebration's look (SPEC: Rewards, Level-up celebration), on
 * real time. The letters hold for `LEVEL_UP.celebrationSeconds` of game time
 * meanwhile. Not in the spec's numbers; tunable.
 */
/**
 * The progress bar toward the next level (SPEC: Rewards, Progress bar): a
 * segment for each cheer, `LEVEL_UP.hitsPerLevel / REWARDS.hitsPerCheer` in
 * all. After a level-up it shows full for `fullMs`, through the celebration,
 * then empties. Its size is in `screens.css`, with the rest of the HUD.
 */
export const PROGRESS_BAR = {
  fullMs: 2500,
} as const;

export const CELEBRATION = {
  /** How long the "¡Nivel N!" banner shows, and the coquí sings. */
  ms: 2500,
  /** Flowers that rain down the play area, each falling over `fallMs`, one starting every `staggerMs`. */
  flowers: 36,
  fallMs: 2000,
  staggerMs: 14,
  /** Their colors: the garden's hibiscus, bougainvillea, flor de maga and orange and yellow blooms. */
  flowerColors: ['#ff4f6d', '#f0509e', '#d81b8c', '#ef3b36', '#ff9f1c', '#ffd23f'],
  /** Each flower's size, as a share of the screen's shorter side. */
  flowerOfShorterSide: 0.05,
  /** How far each sways side to side as it falls, as a share of the width, and how many turns it spins. */
  swayOfWidth: 0.025,
  spins: 1.2,
  /** The coquí jumps this many times, each this share of its height, over `coquiHopMs`. */
  coquiHops: 3,
  coquiHopOfHeight: 0.6,
  coquiHopMs: 480,
  /**
   * The shows that take turns with the flowers (`src/logic/levelUpShows.ts`).
   * The kites and the parranda go on a little after the letters fall again,
   * behind them.
   */
  shows: {
    fireworks: {
      ms: 2500,
      duskColor: '#111c4a',
      duskAlpha: 0.88,
      count: 8,
      colors: ['#ff5d73', '#ffd23f', '#5fe3a1', '#7cc4ff', '#ff9f1c', '#d9a1ff'],
      /** Each one's time, as a share of the show's, and how much of that it spends going up. */
      lifeOfShow: 0.42,
      riseOfLife: 0.3,
      sparks: 12,
      burstOfShorterSide: 0.17,
      sparkOfShorterSide: 0.009,
    },
    choir: {
      ms: 2500,
      count: 7,
      /** They sing in this many parts, one after another, this many rounds. */
      parts: 3,
      rounds: 3,
      puff: 0.12,
      sizeOfCoqui: 0.8,
    },
    kites: {
      ms: 3800,
      count: 6,
      /** Each starts this share of the show after the one before. */
      stagger: 0.07,
      sizeOfShorterSide: 0.2,
      driftOfWidth: 0.16,
      sways: 1.5,
      swayOfWidth: 0.015,
      tiltDegrees: 9,
      /** How far to the left of it a kite's string meets the ground. */
      stringOfWidth: 0.12,
      textureScale: 2,
    },
    parranda: {
      ms: 4400,
      count: 5,
      steps: 12,
      /** Their size, as a multiple of the coquí's, so the instruments show. */
      sizeOfCoqui: 1.25,
      /** Between them, and each hop, in their own heights. */
      spacingOfCoqui: 1.35,
      hopOfCoqui: 0.22,
      tiltDegrees: 5,
    },
  },
  /** The voice says "¡Nivel N!" up to this level, which has a recorded clip; "¡Subiste de nivel!" past it. */
  spokenLevels: 20,
} as const;

/** The keyboard hint's safety net (SPEC: Mechanics, Keyboard hint). */
export const HINT = {
  /** Misses in a row that bring the hint's help back: every key, lit at once. */
  helpAfterMisses: 2,
  /** Hits in a row that end the help, so the hint fades again. */
  helpUntilHits: 3,
} as const;

/** How each letter's fall varies around its level's speed (SPEC: Mechanics, Falling). */
export const FALLING = {
  /**
   * Cap: no letter takes less than this many seconds to fall, however wide
   * the level's speed spread. Not in the spec; tunable.
   */
  shortestFallSeconds: 2.5,
} as const;

/** The play scene's clock (SPEC: Built for AI agents, Repeatable games; Mechanics, Pausing). */
export const CLOCK = {
  /** Game logic advances in fixed steps of this many seconds, whatever the frame rate. */
  stepSeconds: 1 / 60,
  /**
   * The most time one frame may add. A longer frame (a slow device, or the
   * first frame after the tab comes back) is cut to this, so letters never
   * jump or pour in at once.
   */
  longestFrameSeconds: 0.25,
} as const;

/** How big a letter is on screen (SPEC: Mechanics, Screen size). Not in the spec; tunable. */
export const LETTER_SIZE = {
  /** Font size as a fraction of the screen's shorter side. */
  ofShorterSide: 0.12,
  /** A letter's width, spacing included, as a multiple of its font size. Wide enough for W and M. */
  widthPerFontSize: 1.1,
  /**
   * Where a letter lands (SPEC: Mechanics, Falling): its center stops this
   * many font sizes above the top of the garden's grass, so the letter's
   * foot rests on the grass. Tuned by eye for Andika's capitals.
   */
  landsAboveGrassOfFontSize: 0.36,
} as const;

/**
 * The space kept at the bottom of the screen for the keyboard hint (SPEC:
 * Mechanics, Screen size and Keyboard hint). The play area ends at its top,
 * so letters are missed where the hint begins. The hint is drawn in this
 * space. Not in the spec; tunable.
 */
export const KEYBOARD_HINT_SPACE = {
  /** The hint is at most this share of the screen's width. */
  mostWidthShare: 0.94,
  /** The hint's width over its height: ten keys across, three rows, and a margin. */
  aspect: 3.2,
  /** The hint is at most this share of the screen's height, so tall letters still have room to fall. */
  mostHeightShare: 0.3,
} as const;

/**
 * The HUD beside the keyboard (SPEC: Screens, Play): its sizes as shares of
 * a key's height, kept smaller where its spot is narrow. Not in the spec's
 * numbers; tunable.
 */
export const HUD = {
  /** The score's number. */
  scoreOfKey: 0.5,
  /** The progress bar's em: a segment is 0.9 of it wide and 0.34 tall. */
  barOfKey: 0.36,
  /** The level's sprout and number. */
  levelOfKey: 0.4,
} as const;

/** The sticker book (SPEC: Rewards, Sticker book). */
export const STICKERS = {
  /** Hits in a row with no miss that earn a sticker: at this many, then each this many more. */
  runOf: 30,
  /** How long a new sticker shows during a game; several in a row take turns. */
  toastMs: 2200,
  /** The new sticker's height, as a share of the screen's shorter side. */
  toastOfShorterSide: 0.2,
  /** Its turn as it pops in, in degrees, before it settles at `tilt`. */
  popTurn: -25,
  /** How much it tilts, in degrees, once it settles. */
  tilt: -6,
  /** A sticker tapped in the book wiggles this long. */
  wiggleMs: 600,
} as const;

/**
 * Gold keys (SPEC: Rewards, Gold keys): a key on the keyboard hint turns gold
 * once its letter has been caught this many times on this device.
 */
export const GOLD = {
  /** Catches of a letter, over every game and both modes, that turn its key gold. */
  catches: 30,
  /** The shine when a key turns gold during a game. Not in the spec; tunable. */
  shineMs: 1200,
  /** How much the key grows at the top of its shine. */
  shineScale: 1.35,
  /** A gold key's fill, from its top to its bottom, its border, and its label. */
  fillTop: '#ffe680',
  fillBottom: '#f5b301',
  border: '#b07800',
  label: '#7a4a00',
} as const;

/** How the keyboard hint's keys sit in its space (SPEC: Mechanics, Keyboard hint). Not in the spec; tunable. */
export const KEYBOARD_HINT_KEYS = {
  /** Room left around the keys, in key widths across and key heights down, for the lit key's glow. */
  margin: 0.5,
  /** The gap between keys, as a share of one key's width plus its gap. */
  gapShare: 0.12,
  /** A key's label, as a share of the key's size. */
  labelShare: 0.6,
  /** A key that isn't lit or gold: cream, with a navy label, to stand out on the garden's soil (`GARDEN.soilColor`). */
  fill: '#f3e3c3',
  label: '#1f3a5f',
  border: '#5b3a26',
  /** The lit key's ring and glow: light, since a red or orange letter's own glow is lost on the soil. */
  ring: '#fffdf5',
  glow: '#fff3c4',
} as const;

/**
 * The keyboard in tap mode (SPEC: Input, Tap mode): the keyboard hint, grown
 * so a child's finger can play on it. Its space is kept at the bottom as the
 * hint's is, and the play area ends at its top.
 */
export const TAP_KEYBOARD = {
  /** The spec's floor: each key is at least this many CSS pixels tall. */
  minKeyHeightCss: 56,
  /** The keyboard is this share of the screen's width: as wide as the screen allows. */
  widthShare: 0.98,
  /** Keys are square until the keyboard is this share of the screen's height. Not in the spec; tunable. */
  mostHeightShare: 0.36,
  /**
   * The keyboard is never more than this share of the screen's height, even
   * when the 56 px floor asks for more (a short window with tap mode On).
   */
  hardestHeightShare: 0.6,
  /** A tapped key's press: how long it sinks and comes back. Not in the spec; tunable. */
  pressMs: 140,
  /** How far a tapped key sinks, as a share of its height. */
  pressSink: 0.08,
  /** How much a tapped key shrinks at the bottom of its press. */
  pressScale: 0.92,
} as const;

/** The game's look (SPEC: Mechanics, Look). Not in the spec; tunable. */
export const LOOK = {
  /** The font, bundled in `public/fonts/andika/`; the rest of the stack is a fallback. */
  fontFamily: "Andika, ui-rounded, 'Trebuchet MS', sans-serif",
  /** How long to wait for Andika before drawing anything; after that the fallback is used. */
  fontLoadTimeoutMs: 3000,
  /** The play area's background: sky blue. */
  sky: '#87ceeb',
  /**
   * Letter colors, picked at random for each letter, never one already on
   * screen. Bright and warm so they stand out on sky blue; no blues or cyans.
   * There are more colors than the most letters on screen (the highest `maxLetters` in `LEVELS`).
   */
  letterColors: ['#ff4a4a', '#ff9f1c', '#ffe03a', '#8be33c', '#ff6fcf', '#b77bff', '#ffffff', '#2bd97c'],
  /** Every letter's outline, so light colors like yellow and white still read clearly. */
  outline: '#1f3a5f',
  /** Outline thickness as a fraction of the font size. */
  outlineOfFontSize: 0.1,
  /** A soft shadow under each letter, as a fraction of the font size, so letters look like stickers. */
  shadowOfFontSize: 0.05,
  shadowColor: 'rgba(31, 58, 95, 0.35)',
} as const;

/** The hit and miss effects (SPEC: Mechanics, Hit and Miss). Not in the spec; tunable. */
export const EFFECTS = {
  /** Hit: the letter grows to this scale while it fades out. */
  popScale: 1.7,
  popMs: 260,
  /** The "+1": its font size as a fraction of the letter's. */
  plusOneSize: 0.6,
  /** How far the "+1" floats up, as a multiple of the letter's font size. */
  plusOneRise: 0.9,
  /** The "+1" floats up and fades out over this long in all, starting to fade after `plusOneHoldMs`. */
  plusOneMs: 550,
  plusOneHoldMs: 200,
  /** Miss: the letter blinks this many times, each blink this long, then fades out. */
  missBlinks: 3,
  missBlinkMs: 90,
  missFadeMs: 200,
  /** The lowest the letter's opacity goes in a blink. */
  missBlinkAlpha: 0.15,
} as const;

/**
 * The weather (SPEC: Rewards, Weather). `relaxedMostClouds` and
 * `hitsToClearCloud` are in the spec, and `config.test.ts` checks them
 * against it. In Reto the clouds are the lives lost, so it rains once they
 * reach `MODES.challenge.lives`. The look is not in the spec; tunable.
 */
export const WEATHER = {
  /** Relajado: the clouds stop at this many, a light overcast. */
  relaxedMostClouds: 3,
  /** Relajado: this many hits in a row blow the newest cloud away. */
  hitsToClearCloud: 5,
  /** Reto: this many hits in a row blow the newest cloud away, and give its life back. */
  retoHitsToClearCloud: 10,
  /**
   * The sky at its darkest. Each cloud moves it a share of the way there from
   * `LOOK.sky`, all the way at `darkestAtClouds`. The palette test checks
   * that every letter still reads on it.
   */
  darkestSky: '#8d9aa6',
  darkestAtClouds: 5,
  /** How long the sky takes to dim or brighten to its new color. */
  skyChangeMs: 1200,
  sun: {
    color: 0xffd93b,
    /** The soft glow around the sun, and its opacity. */
    glowColor: 0xffffff,
    glowAlpha: 0.35,
    /** The glow's radius, in sun radii. */
    glowScale: 1.35,
    /** The sun's radius, as a share of the screen's shorter side. */
    radiusOfShorterSide: 0.085,
    /**
     * Its center, in shorter sides from the top-right corner (the HUD has
     * the top-left one).
     */
    fromRight: 0.17,
    fromTop: 0.16,
    /**
     * Tap mode's pause button takes the top-right corner (16px in, 72px
     * across), so the sun's glow always stays at least this many CSS pixels
     * from the right edge, with or without the button, and keeps one place.
     */
    clearOfRightCss: 96,
    /** The rays (SPEC: Rewards, Sun). Lengths and widths are in sun radii. */
    rays: {
      /** Long and short in turn, so an even number. */
      count: 12,
      color: '#ffd93b',
      /** Where they start, from the sun's center; just off its edge. */
      from: 1.14,
      longLength: 0.46,
      shortLength: 0.3,
      /** Half a ray's width where it starts, and its round tip's radius. */
      halfWidth: 0.18,
      tipRadius: 0.1,
      /** They lengthen and shorten by this share, once every `pulseMs`. */
      pulse: 0.12,
      pulseMs: 3600,
      /** Each hit stretches them by up to this share, out and back over `stretchMs`. */
      stretch: 0.45,
      stretchMs: 380,
      /** Each cheer spins them this many turns. */
      spinTurns: 1,
      spinMs: 1600,
      /** A level-up spins them this many turns over the celebration, longer by up to this share, in these colors. */
      celebrateTurns: 1.5,
      celebrateGrow: 0.8,
      rainbow: ['#ff4a4a', '#ff9f1c', '#ffe03a', '#2bd97c', '#b77bff', '#ff6fcf'],
      /** Under the darkest sky they're shorter by this share. */
      shortenUnderClouds: 0.6,
    },
    /** Specks of light that drift out from the sun, each over `driftMs`, fading in and out. */
    specks: {
      count: 7,
      color: 0xfff6c9,
      alpha: 0.9,
      from: 1.3,
      to: 2.5,
      radius: 0.055,
      driftMs: 6000,
    },
  },
  /**
   * Each cloud's spot, in sun radii from the sun's center, and its size, in
   * sun radii. Cloud n goes to spot n, so each new one covers a little more
   * of the sun; the fifth covers its middle.
   */
  cloudSpots: [
    { dx: -1.5, dy: 0.95, size: 1.15 },
    { dx: 1.35, dy: 0.75, size: 1.05 },
    { dx: -0.75, dy: -0.55, size: 1.1 },
    { dx: 0.75, dy: -0.2, size: 1.15 },
    { dx: 0, dy: 0.45, size: 1.35 },
  ],
  /** Each cloud's color, by spot: a little grayer each time. */
  cloudColors: [0xffffff, 0xf3f5f7, 0xe4e8ec, 0xd4dae0, 0xc2cad2],
  cloudAlpha: 0.96,
  /** A cloud's puffs: centers and radii in cloud sizes. */
  cloudPuffs: [
    { x: -0.62, y: 0.12, r: 0.42 },
    { x: -0.2, y: -0.2, r: 0.55 },
    { x: 0.3, y: -0.08, r: 0.5 },
    { x: 0.7, y: 0.16, r: 0.36 },
    { x: 0.02, y: 0.2, r: 0.45 },
  ],
  /** A cloud drifts in from past the right edge to its spot over this long, and out again when it clears. */
  cloudDriftMs: 1400,
  cloudLeaveMs: 900,
  /** With reduced motion, a cloud fades in (or out) in place over this long instead. */
  cloudFadeMs: 700,
  rain: {
    /** Raindrops on screen at once. */
    drops: 70,
    color: 0x3f6e9a,
    alpha: 0.6,
    /** A drop's length and line width, as shares of the screen's shorter side. */
    lengthOfShorterSide: 0.045,
    widthOfShorterSide: 0.004,
    /** Play-area heights per second; gentle. */
    speed: 0.7,
    /** How far a drop leans across as it falls, as a share of its length. */
    slant: 0.25,
    /** The rain fades in over this long. */
    fadeInMs: 900,
  },
} as const;

/**
 * The garden along the bottom of the play area (SPEC: Rewards, Garden): one
 * plant more for each level. The plants are drawn by `scripts/garden.ts`
 * into `public/garden/`, in the order she grows them. Not in the spec's
 * numbers; tunable.
 */
export const GARDEN = {
  /**
   * The plants, in order: level 1 has the first, level 2 the first two, and
   * so on. `x` is where each stands, as a fraction of the width (kept whole on
   * screen), and `heightOfBand` its height as a multiple of the garden's band.
   * Taller plants stand behind shorter ones.
   */
  plants: [
    { name: 'helecho', x: 0.46, heightOfBand: 0.75 },
    { name: 'bromelia', x: 0.6, heightOfBand: 0.8 },
    { name: 'amapola', x: 0.31, heightOfBand: 0.8 },
    { name: 'trinitaria', x: 0.74, heightOfBand: 0.72 },
    { name: 'florDeMaga', x: 0.17, heightOfBand: 0.95 },
    { name: 'heliconia', x: 0.87, heightOfBand: 1 },
    { name: 'platano', x: 0.04, heightOfBand: 1.12 },
    { name: 'palma', x: 0.97, heightOfBand: 1.3 },
  ],
  /** The band's height: this share of the play area's height, but no more than this share of the screen's shorter side. */
  bandOfPlayHeight: 0.16,
  bandOfShorterSide: 0.2,
  /** The grass along the bottom, as a share of the band; plants stand this far into it. */
  grassOfBand: 0.2,
  plantedInGrass: 0.45,
  grassColor: '#5fae4a',
  /** The soil below the grass, behind the keyboard, and the grass's shade along its top. */
  soilColor: '#8a5a3b',
  soilShadeColor: '#744a30',
  /** How deep that shade is, as a share of the grass's height. */
  soilShadeOfGrass: 0.3,
  /** The grass's outline, the letters' outline color, as a share of the grass's height. */
  grassOutlineOfGrass: 0.12,
  /** Each picture is drawn at this many pixels per unit of its SVG, so it stays sharp when scaled down. */
  textureScale: 2,
  /** A new plant grows from nothing over this long (with reduced motion it fades in over `fadeMs`). */
  growMs: 900,
  /** A plant lost to a level drop shrinks away over this long (with reduced motion it fades out). */
  shrinkMs: 500,
  fadeMs: 600,
  /** Under the clouds, plants droop by up to this share of their height, and darken toward `dimTint`. */
  droop: 0.08,
  dimTint: '#b8c4b0',
  /**
   * The coquí (SPEC: Rewards, Coquí): its height as a multiple of the band;
   * how far up the bromeliad it sits, as a share of the bromeliad's height;
   * and how far right of the bromeliad's middle, as a multiple of the band,
   * on its outer leaves, clear of its flower. Before the bromeliad grows, it
   * sits on the grass in the same spot.
   */
  /** The butterflies some caught letters turn into (SPEC: Rewards, Fancy hits). */
  butterflies: {
    /** The most in the garden; one more, and the oldest flies away. */
    most: 8,
    /** Where they settle on a plant: across from its middle, in its widths, and up from its foot, in its heights. */
    spots: [
      { across: 0, up: 0.92 },
      { across: -0.3, up: 0.58 },
      { across: 0.3, up: 0.66 },
    ],
    /** Its width at rest, as a share of the band's height, and as it leaves the letter, as a share of the font size. */
    sizeOfBand: 0.42,
    startOfFontSize: 0.9,
    /** The flight to its plant: how long, how many times it swings, how far, and how much it tilts. */
    flyMs: 2600,
    swings: 2.5,
    swayOfShorterSide: 0.07,
    tiltDegrees: 14,
    /** One beat of its wings, flying and at rest, and how narrow they close. */
    flapMs: 190,
    restFlapMs: 2600,
    closed: 0.3,
  },
  coqui: {
    heightOfBand: 0.62,
    perchOfBromelia: 0.1,
    rightOfBromeliaOfBand: 0.4,
    /** A hit: it hops this share of its height, up and down over `hopMs`. */
    hopOfHeight: 0.35,
    hopMs: 320,
    /**
     * Each hop goes toward the caught letter, at most this share of the
     * width at a time (about a plant's spot), and it stays where it lands.
     */
    hopMostOfWidth: 0.15,
    /** It looks the way it hopped for this long after it lands, then faces her again. */
    lookAfterHopMs: 500,
    /** Within this share of the band of its bromeliad's spot, it sits up in the bromeliad; farther, on the grass. */
    bromeliaReachOfBand: 0.5,
    /** A cheer: it sings for this long, its throat puffing out to `puffScale` twice. */
    singMs: 1000,
    puffScale: 1.08,
    /** Its snack (SPEC: Rewards, Fancy hits): its mouth's height, in its own; and its tongue's width and tip, in its heights. */
    mouthOfHeight: 0.58,
    tongueColor: '#ff7d92',
    tongueOfHeight: 0.1,
    tongueTipOfHeight: 0.11,
    /** After it swallows, it looks pleased this long, and gulps, swelling to `gulpScale`. */
    yumMs: 1100,
    gulpScale: 1.15,
  },
} as const;

/**
 * The cheer (SPEC: Rewards, Cheer every 10 hits). `hitsPerCheer` is in the
 * spec, and `config.test.ts` checks it against it. The look is not in the
 * spec; tunable.
 */
export const REWARDS = {
  /** Every this many hits toward the next level is a cheer, and a segment of the progress bar. */
  hitsPerCheer: 10,
  /** The banner shows for this long in all, popping in over `bannerInMs` and fading out over the last `bannerFadeMs`. */
  bannerMs: 1500,
  bannerInMs: 220,
  bannerFadeMs: 400,
  /**
   * The banner's font size, in CSS pixels: a share of the screen's shorter
   * side, but no more than a share of the band it sits in (two lines must
   * fit), and never past `bannerMostPx`.
   */
  bannerOfShorterSide: 0.12,
  bannerOfBand: 0.36,
  bannerMostPx: 120,
  /** At its pop-in, the banner starts this big and overshoots to `bannerOvershoot`. */
  bannerStartScale: 0.6,
  bannerOvershoot: 1.08,
  /** The stars that burst out from a cheer's letter. */
  stars: {
    count: 10,
    /** Each star's outer radius, as a share of the letter's font size; the inner one is `innerOfOuter` of it. */
    sizeOfFontSize: 0.22,
    innerOfOuter: 0.45,
    /** The outline's width, as a share of a star's outer radius. */
    outlineOfSize: 0.25,
    /** How far they fly out, as a multiple of the letter's font size. */
    reachOfFontSize: 1.9,
    /** They fly out over this long, spinning, then fade over the last `fadeMs`. */
    flyMs: 900,
    fadeMs: 400,
    /** Turns each star makes as it flies. */
    spinTurns: 0.75,
    /** With reduced motion they fade in and out in place, around the letter, over this long. */
    stillMs: 900,
    /** With reduced motion, how far out they sit, as a multiple of the font size. */
    stillReachOfFontSize: 1.1,
    /**
     * They keep clear of the sun and of the top-right corner, where tap
     * mode's pause button sits (`.corner-button`: 16px in, 72px across).
     */
    cornerButtonCss: { inset: 16, size: 72 },
  },
  /** The shows that build toward the level-up: a rainbow at 20, parrots at 30, a dance at 40 (`src/logic/cheerShows.ts`). */
  shows: {
    rainbow: {
      ms: 3200,
      colors: ['#ff4a4a', '#ff9f1c', '#ffe03a', '#2bd97c', '#4a90ff', '#b77bff'],
      alpha: 0.78,
      /** It's drawn from one foot to the other by this much of the show, and starts to fade at that. */
      drawnBy: 0.35,
      fadeFrom: 0.7,
      /** Its middle across the screen, and its outer radius at most, of the width and of the height above the ground. */
      across: 0.46,
      mostOfWidth: 0.42,
      mostOfHeight: 0.85,
      /** Each color's width, as a share of that radius. */
      bandOfRadius: 0.035,
    },
    parrots: {
      ms: 3800,
      count: 5,
      sizeOfShorterSide: 0.11,
      /** Where the first one flies, down from the top of the play area, and how far up it climbs, in play area heights. */
      fromTop: 0.52,
      climb: 0.14,
      /** How far each pair is behind and to the side of the one ahead, and how much they bob, in their own widths. */
      backOfSize: 1.05,
      apartOfSize: 0.6,
      bobOfSize: 0.06,
      flapMs: 320,
      textureScale: 2,
    },
    dance: {
      ms: 2800,
      sways: 4,
      leanDegrees: 15,
      stretch: 0.07,
      /** The coquí hops along: this many times, this share of its height. */
      coquiHops: 5,
      coquiHopOfHeight: 0.45,
    },
  },
  /**
   * Fancy hits (SPEC: Rewards, Fancy hits): about 1 hit in 8 does something
   * fun in place of the normal pop. The rate is in the spec; the look is not.
   */
  fancy: {
    /**
     * The chance that a hit which may be fancy is. A cheer's hit and the hit
     * right after a fancy one may not, so this is a little over 1 in 8 to
     * make about 1 hit in 8 fancy over a game (`rewards.test.ts` checks it).
     */
    chance: 0.16,
    /** Each effect lasts this long. */
    ms: 1500,
    /** How see-through a fancy letter and its sparks are, out of 1: they draw behind the falling letters. */
    alpha: 0.55,
    /** Spin and bounce, balloon and fireworks' sparks fade out from this far through (0 to 1). */
    fadeFrom: 0.7,
    /** It flies this many play-area widths across and heights up (bouncing off the edges), turning `turns` times. */
    spinBounce: { acrossWidths: 1.6, upHeights: 1.2, turns: 2 },
    /**
     * It floats up to the top of the play area, swaying `swings` times by
     * `swayOfFontSize` font sizes each way and tilting with the sway, and
     * grows a little.
     */
    balloon: { swayOfFontSize: 0.5, swings: 1.5, tiltDegrees: 12, growTo: 1.15 },
    /**
     * The letter swells to `letterScale` and is gone by `letterUntil` (0 to
     * 1) of the way through, as `sparks` sparks in its color fly
     * `reachOfFontSize` font sizes out and drop `dropOfFontSize` as they fall.
     * Each spark's radius is `sparkOfFontSize` of the font size.
     */
    fireworks: {
      sparks: 12,
      sparkOfFontSize: 0.13,
      reachOfFontSize: 2.2,
      dropOfFontSize: 0.9,
      letterScale: 1.5,
      letterUntil: 0.25,
    },
    /**
     * It swells to `swellTo` over the first `swellUntil` (0 to 1), wobbles
     * `wobbles` times, squashing by up to `wobble`, and shrinks away from
     * `shrinkFrom` on.
     */
    /** Butterfly: the letter turns this much as it shrinks away into the butterfly, by `letterUntil` of the way through. */
    butterfly: { turnDegrees: 180, letterUntil: 0.22 },
    /** Snack: the coquí's tongue reaches the letter by `catchAt`, holds it until `pullFrom`, and has it in its mouth by `eatenAt`, this small. */
    snack: { catchAt: 0.16, pullFrom: 0.26, eatenAt: 0.58, shrinkTo: 0.2 },
    jelly: { swellTo: 1.35, swellUntil: 0.2, wobble: 0.18, wobbles: 4, shrinkFrom: 0.75 },
  },
} as const;

/**
 * Key mashing (SPEC: Mechanics, Key mashing): what counts as mashing, on the
 * round's own clock, and how long the calm down it brings lasts. In the spec,
 * and `config.test.ts` checks them against it.
 */
export const MASHING = {
  /** This many wrong keys within `wrongKeysSeconds` is mashing. */
  wrongKeys: 4,
  wrongKeysSeconds: 1,
  /** This many keys of any kind (hits too) within `fastKeysSeconds` is mashing: a palm or a fist. */
  fastKeys: 3,
  fastKeysSeconds: 0.1,
  /** A calm down lasts this long, in game seconds. */
  calmDownSeconds: 2,
} as const;

/**
 * The auto-pause when nobody is playing (SPEC: Mechanics, Nobody playing):
 * whichever comes first of no key or tap for `seconds` of game time, or
 * `missesInARow` letters reaching the bottom with no key or tap between them,
 * pauses the game with the "¿Sigues ahí?" screen. First guesses; tunable.
 */
export const IDLE = {
  /** No key or tap for this long, in game seconds, is nobody playing. */
  seconds: 20,
  /** This many letters in a row reaching the bottom untouched is nobody playing. */
  missesInARow: 3,
  /**
   * With lives (Reto), a miss that would end the game, when it's at least this
   * many in a row untouched, is nobody playing too: the game pauses instead of
   * ending. One alone is a real game over.
   */
  missesInARowToSaveGame: 2,
} as const;

/**
 * The sound effects (SPEC: Audio, Sound effects), one for each cue. The files
 * in `public/sounds/` are made by `scripts/sounds.ts` (`npm run sounds`).
 * `volume` is how loud each plays, out of 1. Not in the spec; tunable.
 */
export const SOUND_EFFECTS = {
  /** A hit. */
  pop: { file: 'sounds/pop.wav', volume: 0.5 },
  /** A miss. */
  bonk: { file: 'sounds/bonk.wav', volume: 0.6 },
  /** A wrong key: quieter than the rest, since it isn't a mistake that matters. */
  boop: { file: 'sounds/boop.wav', volume: 0.35 },
  /** A level-up: a little fanfare of bells. */
  jingle: { file: 'sounds/jingle.wav', volume: 0.5 },
  /** A cheer: the coquí sings "co-quí". */
  coqui: { file: 'sounds/coqui.wav', volume: 0.4 },
  /** The level-up's coquí choir, once the jingle's last note is held (`delay`, in seconds). */
  choir: { file: 'sounds/choir.wav', volume: 0.3, delay: 0.75 },
  /** The level-up's parranda: hand drums and a güiro, from the jingle's last note too. */
  parranda: { file: 'sounds/parranda.wav', volume: 0.45, delay: 0.72 },
  /** Game over (Reto only). */
  gameOver: { file: 'sounds/gameOver.wav', volume: 0.55 },
  /** Key mashing starts a calm down: a soft falling "whoop". */
  whoop: { file: 'sounds/whoop.wav', volume: 0.45 },
} as const;

export type SoundCue = keyof typeof SOUND_EFFECTS;

/**
 * The `idle` mode of `?sfx=` (SPEC: Debug, Audio switches): the Web Audio
 * context sleeps
 * `idleMarginMs` after the last sound effect ends, and every `idleCheckMs` it
 * is put to sleep if a gesture woke it with nothing to play. Not in the spec;
 * tunable.
 */
export const SOUND_GATE = {
  idleMarginMs: 100,
  idleCheckMs: 500,
} as const;

/** The voice that says the letters' names (SPEC: Audio, Spoken letters). Not in the spec; tunable. */
export const SPEECH = {
  /**
   * How long to wait for the browser's voices (`voiceschanged`) before saying
   * there is none for a language. Chrome lists them a moment after the page loads.
   */
  voicesTimeoutMs: 3000,
  /** Speaking speed: 1 is the voice's normal pace. A little slower for a young child. */
  rate: 0.9,
  pitch: 1,
  /** Out of 1. */
  volume: 1,
  /**
   * How long something handed to the browser may take to start speaking
   * before it counts as failed and the next is said. Chrome's server voices
   * can take a second to start.
   */
  startTimeoutMs: 3000,
  /**
   * How long something may go on speaking before it is cut short and the
   * next is said, in case the browser never says it ended (the owner's iPad
   * does that now and then, and what comes next then never starts):
   * `speakingBaseMs` plus `speakingMsPerChar` for each character of the text.
   * Longer than anything the game says takes; "equis" gets 2.5 s, "Presiona
   * Espacio para jugar" 4.7 s.
   */
  speakingBaseMs: 2000,
  speakingMsPerChar: 100,
  /**
   * After this many things in a row fail to speak (an error, or no start),
   * the voice stops trying for the rest of the page's life: a failing voice
   * can freeze an iPad's page each time it is used (issue #52).
   */
  giveUpAfter: 3,
  /**
   * How long to wait after cancelling before handing over the next thing to
   * say: WebKit drops an utterance handed over right after a cancel.
   */
  cancelGapMs: 50,
  /** Gestures the silent unlock is tried on before it stops, if no speech has started by then. */
  unlockGestures: 3,
} as const;

/**
 * Run settings from the page's URL (SPEC: Built for AI agents, Repeatable
 * games). `?seed=` and `?speed=` replace the defaults, so any run can be
 * replayed exactly.
 */
export const RUN = {
  /**
   * The seed a game uses when the URL has no `?seed=`. Each game is the same
   * sequence for the same key presses at the same times.
   */
  defaultSeed: 20261220,
  /** How fast the scene's clock runs against real time, without `?speed=`. */
  defaultSpeed: 1,
  /** `?speed=` is kept between these. Not in the spec; tunable. */
  slowestSpeed: 0.1,
  fastestSpeed: 50,
} as const;

/** The playground, `?playground=1` (SPEC: Built for AI agents, Playground). */
export const PLAYGROUND = {
  /** The garden's level when it opens: room to grow and to lose a few. */
  startLevel: 5,
  /** Growing past this level goes back to 1, so there's always a plant to see grow. */
  mostLevel: 8,
  /** A letter shows this long before it's caught, and a sound waits this long for the tap to unlock the audio. */
  catchAfterMs: 450,
  soundAfterMs: 120,
  /** Where the letter is, as fractions of the play area, taking turns across. */
  letterAcross: [0.3, 0.62, 0.45],
  letterDown: 0.42,
  /** When a group plays in turn: how long a short one takes, a letter's name, a cheer, and the rest after a long one. */
  shortMs: 1600,
  nameMs: 1000,
  cheerMs: 4600,
  gapMs: 600,
  /** Game over shows this many stickers, and this score. */
  gameOverStickers: 9,
  gameOverScore: 785,
} as const;

/** The `?debug=1` hook (SPEC: Built for AI agents, Debug hook and Event log). */
export const DEBUG = {
  /** Bus events the hook keeps for `events(n)`; older ones are dropped. */
  eventsKept: 500,
  /** How many events `events()` returns when no count is given. */
  defaultEventCount: 20,
  /** A frame longer than this is logged as a long frame, with the bus events it saw. */
  longFrameMs: 100,
  /** Long frames the hook keeps for `longFrames()`; older ones are dropped. */
  longFramesKept: 50,
} as const;

/**
 * Usage analytics (SPEC: Analytics). Rows go to a Google Sheet through the
 * Apps Script web app in `analytics/apps-script.js`; the README says how to
 * set it up.
 */
export const ANALYTICS = {
  /**
   * The Apps Script web app's URL, ending in `/exec`. Empty sends nothing.
   * The URL is public in the site, so the script checks every row.
   */
  url: 'https://script.google.com/macros/s/AKfycbyuNXq_bwsZnNCi7CFywtt0R6t4_vUyyvhivtPWktyx-WpmQVSBmnCKFjUa6ewpQRqc/exec',
  /**
   * Where the session's region and country come from (SPEC: Analytics,
   * Region): ipinfo.io's public API, which needs no key and answers browsers
   * (CORS), up to 1,000 lookups a day for each visitor's IP address. It sees
   * the visitor's IP address; only the region and the country are kept.
   * Empty makes no lookup, and the rows' region and country stay empty.
   */
  placeUrl: 'https://ipinfo.io/json',
  /** The session's first row waits this long for the lookup at most, then goes without it. */
  placeWaitMs: 3000,
  /**
   * The largest values a row may carry. `analytics/apps-script.js` drops a
   * row past them, and its copy of these limits is tested to match. Longer
   * times are sent as the limit.
   */
  limits: {
    /** A game or a session, in seconds: a day. */
    seconds: 86_400,
    /** Hits, misses, wrong keys, calm downs and cheers in one game. */
    count: 100_000,
    level: 1_000,
    clouds: 100,
    /** Games in one session. */
    games: 10_000,
    /** A browser's major version. */
    browserVersion: 999,
  },
} as const;
