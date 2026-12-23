/**
 * Every on-screen string, in Spanish and English (SPEC: Screens). The type
 * makes both languages list the same keys, and `strings.test.ts` checks that
 * none is left empty. Spanish is the default and should sound natural to a
 * Puerto Rican family.
 */
import { CELEBRATION } from '../config.ts';
import type { Language } from '../logic/letterNames';
import { ALL_LETTERS, type Letter } from '../logic/letters.ts';
import type { PlaybackGroup, PlaybackId } from '../logic/playback';
import type { CheerPhrase } from '../logic/rewards';
import type { StickerName } from '../logic/stickers';

const es = {
  title: 'Chiqui Teclas',

  // Title
  pressSpaceToPlay: 'Presiona Espacio para jugar',
  tapToPlay: 'Toca para jugar',
  spaceBar: 'Espacio',
  play: '¡A jugar!',
  openSetup: 'Ajustes',
  fullScreen: 'Pantalla completa',
  exitFullScreen: 'Salir de pantalla completa',

  // Setup
  setupTitle: 'Ajustes',
  done: 'Listo',
  mode: 'Modo',
  modeRelaxed: 'Relajado',
  modeRelaxedHelp: 'Sin vidas. Nunca se acaba.',
  modeChallenge: 'Reto',
  modeChallengeHelp: 'Con vidas. Se acaba al perderlas todas.',
  levels: 'Niveles',
  startsAtLevel: 'empieza en el nivel',
  levelsReset: 'Volver al nivel 1',
  gold: 'Teclas de oro',
  goldHelp: 'Una tecla se pone de oro cuando su letra se ha atrapado {catches} veces.',
  goldNone: 'Ninguna todavía.',
  goldReset: 'Empezar de nuevo',
  letters: 'Letras',
  letterSetAll: 'Todas las letras',
  letterSetVowels: 'Vocales',
  letterSetHomeRow: 'Fila del medio',
  letterSetTopRow: 'Fila de arriba',
  letterSetBottomRow: 'Fila de abajo',
  letterSetName: 'Mi nombre',
  namePlaceholder: 'Escribe un nombre',
  nameEmpty: 'Escribe un nombre primero.',
  nameNoLetters: 'Ese nombre no tiene letras.',
  hasEnye: 'El teclado tiene Ñ',
  lettersInPlay: 'Letras que caen',
  language: 'Idioma',
  letterCase: 'Mayúsculas o minúsculas',
  letterCaseUpper: 'MAYÚSCULAS',
  letterCaseLower: 'minúsculas',
  voice: 'Voz',
  voiceOff: 'Apagada',
  voiceOnCatch: 'Al atrapar una letra',
  voiceMissing: 'Este aparato no tiene una voz en español, así que no se dirán las letras.',
  voiceChoice: 'Qué voz',
  voiceAuto: 'Automático',
  voiceTry: 'Probar',
  voiceFailed: 'La voz no está funcionando en este aparato, así que no se dirán las letras. Prueba otra vez con «Probar».',
  voiceTesting: 'Probando…',
  voiceTestStarted: 'La voz está hablando.',
  voiceTestEnded: 'La voz habló. Si no se oyó nada, sube el volumen o apaga el modo silencio.',
  voiceTestFailed: 'La voz no habló',
  voiceSystem: 'La voz del sistema',
  keyboardHint: 'Teclado de ayuda',
  keyboardHintOff: 'Apagado',
  keyboardHintOffHelp: 'Sin teclado abajo.',
  keyboardHintOn: 'Se va quitando',
  keyboardHintOnHelp: 'Ayuda menos en cada nivel.',
  keyboardHintAlways: 'Siempre',
  keyboardHintAlwaysHelp: 'La tecla siempre se ilumina.',
  sound: 'Sonido',
  usageStats: 'Enviar estadísticas de uso a la familia',
  usageStatsHelp: 'Cuándo y cuánto se juega, sin nombres ni datos personales.',
  version: 'Versión',
  tapMode: 'Jugar tocando la pantalla',
  tapModeAuto: 'Automático',
  tapModeAutoHelp: 'Sí en una pantalla táctil, hasta que se presione una letra en un teclado.',
  tapModeOn: 'Sí',
  tapModeOnHelp: 'Se juega tocando las teclas en la pantalla.',
  tapModeOff: 'No',
  tapModeOffHelp: 'Se juega solo con un teclado.',

  // Pause
  paused: 'Pausa',
  pressSpaceToResume: 'Presiona Espacio para seguir',
  resume: 'Seguir',
  backToTitle: 'Volver al inicio',

  // Nobody playing: the auto-pause's screen, whose question the voice asks too
  stillThere: '¿Sigues ahí?',
  imHere: '¡Sigo aquí!',
  tapToResume: 'Toca la pantalla para seguir',

  // HUD and game over
  pause: 'Pausar',
  score: 'Puntos',
  level: 'Nivel',
  toNextLevel: 'Hacia el próximo nivel',
  lives: 'Vidas',
  gameOver: 'Fin del juego',
  bestScore: 'Mejor puntuación',
  pressSpaceToPlayAgain: 'Presiona Espacio para jugar otra vez',
  playAgain: 'Jugar otra vez',

  // Cheers, every 10 hits: shown in the banner and said by the voice
  cheerGreat: '¡Muy bien!',
  cheerFantastic: '¡Fantástico!',
  cheerStar: '¡Eres una estrella!',
  cheerFast: '¡Qué rápido!',
  cheerKeepGoing: '¡Sigue así!',
  cheerEso: '¡Eso!',

  // Level-up: shown in the banner and said by the voice; {level} is the new level
  levelUp: '¡Nivel {level}!',
  levelUpPast: '¡Subiste de nivel!',

  // The sticker book: its screen, a new sticker in a game, and each sticker's name, shown and said
  stickerBook: 'Mis calcomanías',
  stickersCount: '{count} de {total}',
  newSticker: '¡Calcomanía nueva!',
  newStickers: 'Calcomanías nuevas',
  stickerNotYet: 'Todavía no',
  stickerSol: 'Sol',
  stickerEstrella: 'Estrella',
  stickerCorazon: 'Corazón',
  stickerArcoiris: 'Arcoíris',
  stickerMariposa: 'Mariposa',
  stickerCoqui: 'Coquí',
  stickerAmapola: 'Amapola',
  stickerPez: 'Pez',
  stickerTortuga: 'Tortuga',
  stickerMango: 'Mango',
  stickerPina: 'Piña',
  stickerLuna: 'Luna',
  stickerChiringa: 'Chiringa',
  stickerConcha: 'Concha',
  stickerGlobo: 'Globo',
  stickerPiragua: 'Piragua',

  // Key mashing: said by the voice when a calm down starts
  slowDown: '¡Despacio!',
} as const;

export type StringKey = keyof typeof es;
export type Strings = Readonly<Record<StringKey, string>>;

const en: Strings = {
  title: 'Chiqui Teclas',

  pressSpaceToPlay: 'Press Space to play',
  tapToPlay: 'Tap to play',
  spaceBar: 'Space',
  play: 'Play!',
  openSetup: 'Setup',
  fullScreen: 'Full screen',
  exitFullScreen: 'Exit full screen',

  setupTitle: 'Setup',
  done: 'Done',
  mode: 'Mode',
  modeRelaxed: 'Relaxed',
  modeRelaxedHelp: 'No lives. It never ends.',
  modeChallenge: 'Challenge',
  modeChallengeHelp: 'With lives. It ends when they run out.',
  levels: 'Levels',
  startsAtLevel: 'starts at level',
  levelsReset: 'Back to level 1',
  gold: 'Gold keys',
  goldHelp: 'A key turns gold once its letter has been caught {catches} times.',
  goldNone: 'None yet.',
  goldReset: 'Start over',
  letters: 'Letters',
  letterSetAll: 'All letters',
  letterSetVowels: 'Vowels',
  letterSetHomeRow: 'Home row',
  letterSetTopRow: 'Top row',
  letterSetBottomRow: 'Bottom row',
  letterSetName: 'My name',
  namePlaceholder: 'Type a name',
  nameEmpty: 'Type a name first.',
  nameNoLetters: 'That name has no letters.',
  hasEnye: 'Keyboard has Ñ',
  lettersInPlay: 'Letters that fall',
  language: 'Language',
  letterCase: 'Uppercase or lowercase',
  letterCaseUpper: 'UPPERCASE',
  letterCaseLower: 'lowercase',
  voice: 'Voice',
  voiceOff: 'Off',
  voiceOnCatch: 'When a letter is caught',
  voiceMissing: 'This device has no English voice, so the letters won’t be spoken.',
  voiceChoice: 'Which voice',
  voiceAuto: 'Automatic',
  voiceTry: 'Try it',
  voiceFailed: 'The voice isn’t working on this device, so the letters won’t be spoken. Try again with “Try it”.',
  voiceTesting: 'Trying…',
  voiceTestStarted: 'The voice is speaking.',
  voiceTestEnded: 'The voice spoke. If you heard nothing, turn up the volume or turn off Silent Mode.',
  voiceTestFailed: 'The voice didn’t speak',
  voiceSystem: 'The system voice',
  keyboardHint: 'Keyboard hint',
  keyboardHintOff: 'Off',
  keyboardHintOffHelp: 'No keyboard at the bottom.',
  keyboardHintOn: 'Fades',
  keyboardHintOnHelp: 'Helps less at each level.',
  keyboardHintAlways: 'Always lit',
  keyboardHintAlwaysHelp: 'The key always lights up.',
  sound: 'Sound',
  usageStats: 'Send usage stats to the family',
  usageStatsHelp: 'When and how much the game is played, with no names or personal data.',
  version: 'Version',
  tapMode: 'Play by tapping the screen',
  tapModeAuto: 'Automatic',
  tapModeAutoHelp: 'On for a touch screen, until a letter is pressed on a keyboard.',
  tapModeOn: 'On',
  tapModeOnHelp: 'Play by tapping the keys on the screen.',
  tapModeOff: 'Off',
  tapModeOffHelp: 'Play with a keyboard only.',

  paused: 'Paused',
  pressSpaceToResume: 'Press Space to keep playing',
  resume: 'Keep playing',
  backToTitle: 'Back to start',

  stillThere: 'Are you still there?',
  imHere: 'I’m here!',
  tapToResume: 'Tap the screen to keep playing',

  pause: 'Pause',
  score: 'Score',
  level: 'Level',
  toNextLevel: 'Toward the next level',
  lives: 'Lives',
  gameOver: 'Game over',
  bestScore: 'Best score',
  pressSpaceToPlayAgain: 'Press Space to play again',
  playAgain: 'Play again',

  cheerGreat: 'Great job!',
  cheerFantastic: 'Fantastic!',
  cheerStar: 'You’re a star!',
  cheerFast: 'So fast!',
  cheerKeepGoing: 'Keep going!',
  cheerEso: 'That’s it!',

  levelUp: 'Level {level}!',
  stickerBook: 'My stickers',
  stickersCount: '{count} of {total}',
  newSticker: 'New sticker!',
  newStickers: 'New stickers',
  stickerNotYet: 'Not yet',
  stickerSol: 'Sun',
  stickerEstrella: 'Star',
  stickerCorazon: 'Heart',
  stickerArcoiris: 'Rainbow',
  stickerMariposa: 'Butterfly',
  stickerCoqui: 'Coquí',
  stickerAmapola: 'Hibiscus',
  stickerPez: 'Fish',
  stickerTortuga: 'Turtle',
  stickerMango: 'Mango',
  stickerPina: 'Pineapple',
  stickerLuna: 'Moon',
  stickerChiringa: 'Kite',
  stickerConcha: 'Seashell',
  stickerGlobo: 'Balloon',
  stickerPiragua: 'Snow cone',
  levelUpPast: 'Level up!',

  slowDown: 'Slow down!',
};

export const STRINGS: Readonly<Record<Language, Strings>> = { es, en };

/** The playground's own words (SPEC: Built for AI agents, Playground): a name for everything it plays back. */
export interface PlaygroundStrings {
  readonly title: string;
  /** Setup's link to it. */
  readonly open: string;
  readonly leave: string;
  readonly all: string;
  readonly stop: string;
  readonly reducedMotion: string;
  readonly groups: Readonly<Record<PlaybackGroup, string>>;
  readonly items: Readonly<Record<PlaybackId, string>>;
}

/** The keys that say the letters' names, the same in both languages: each shows its letter. */
const LETTER_KEYS = Object.fromEntries(ALL_LETTERS.map((letter) => [`name-${letter}`, letter])) as Record<
  `name-${Letter}`,
  string
>;

export const PLAYGROUND_STRINGS: Readonly<Record<Language, PlaygroundStrings>> = {
  es: {
    title: 'Ver los premios',
    open: 'Ver todos los premios y sonidos',
    leave: 'Volver al juego',
    all: 'Todos',
    stop: 'Parar',
    reducedMotion: 'Este aparato pide menos movimiento, así que faltan casi todas las animaciones.',
    groups: {
      letters: 'Letras',
      names: 'Abecedario',
      cheers: 'Cada 10',
      levels: 'Niveles',
      garden: 'Jardín y cielo',
      screens: 'Pantallas',
      sounds: 'Sonidos',
    },
    items: {
      ...LETTER_KEYS,
      hit: 'Acierto',
      'fancy-spinBounce': 'Gira y rebota',
      'fancy-balloon': 'Globo',
      'fancy-fireworks': 'Fuegos artificiales',
      'fancy-jelly': 'Gelatina',
      'fancy-butterfly': 'Mariposa',
      'fancy-snack': 'Merienda del coquí',
      miss: 'Se cae',
      wrongKey: 'Otra tecla',
      calmDown: '¡Despacio!',
      'cheer-10': '10: gira el sol',
      'cheer-20': '20: arcoíris',
      'cheer-30': '30: cotorras',
      'cheer-40': '40: baila el jardín',
      'levelUp-flowers': 'Flores',
      'levelUp-fireworks': 'Fuegos artificiales',
      'levelUp-choir': 'Coro de coquíes',
      'levelUp-kites': 'Chiringas',
      'levelUp-parranda': 'Parranda',
      grow: 'Crece una planta',
      wilt: 'Se va una planta',
      cloud: 'Una nube más',
      rain: 'Lluvia',
      sunny: 'Sale el sol',
      sticker: 'Calcomanía nueva',
      gameOver: 'Fin del juego',
      pause: 'Pausa',
      idle: '¿Sigues ahí?',
      'sound-pop': 'Acierto',
      'sound-bonk': 'Se cae',
      'sound-boop': 'Otra tecla',
      'sound-jingle': 'Nivel nuevo',
      'sound-coqui': 'Coquí',
      'sound-choir': 'Coro de coquíes',
      'sound-parranda': 'Parranda',
      'sound-gameOver': 'Fin del juego',
      'sound-whoop': '¡Despacio!',
    },
  },
  en: {
    title: 'See the rewards',
    open: 'See all the rewards and sounds',
    leave: 'Back to the game',
    all: 'All',
    stop: 'Stop',
    reducedMotion: 'This device asks for less motion, so most of the animations are left out.',
    groups: {
      letters: 'Letters',
      names: 'Alphabet',
      cheers: 'Every 10',
      levels: 'Levels',
      garden: 'Garden and sky',
      screens: 'Screens',
      sounds: 'Sounds',
    },
    items: {
      ...LETTER_KEYS,
      hit: 'Hit',
      'fancy-spinBounce': 'Spin and bounce',
      'fancy-balloon': 'Balloon',
      'fancy-fireworks': 'Fireworks',
      'fancy-jelly': 'Jelly',
      'fancy-butterfly': 'Butterfly',
      'fancy-snack': 'Coquí’s snack',
      miss: 'Miss',
      wrongKey: 'Wrong key',
      calmDown: 'Slow down!',
      'cheer-10': '10: sun spins',
      'cheer-20': '20: rainbow',
      'cheer-30': '30: parrots',
      'cheer-40': '40: garden dances',
      'levelUp-flowers': 'Flowers',
      'levelUp-fireworks': 'Fireworks',
      'levelUp-choir': 'Coquí choir',
      'levelUp-kites': 'Kites',
      'levelUp-parranda': 'Parranda',
      grow: 'Grow a plant',
      wilt: 'Lose a plant',
      cloud: 'One more cloud',
      rain: 'Rain',
      sunny: 'Sun comes out',
      sticker: 'New sticker',
      gameOver: 'Game over',
      pause: 'Pause',
      idle: 'Are you there?',
      'sound-pop': 'Hit',
      'sound-bonk': 'Miss',
      'sound-boop': 'Wrong key',
      'sound-jingle': 'Level up',
      'sound-coqui': 'Coquí',
      'sound-choir': 'Coquí choir',
      'sound-parranda': 'Parranda',
      'sound-gameOver': 'Game over',
      'sound-whoop': 'Slow down!',
    },
  },
};

/** Each cheer phrase's key in the string table. */
export const CHEER_KEYS: Readonly<Record<CheerPhrase, StringKey>> = {
  great: 'cheerGreat',
  fantastic: 'cheerFantastic',
  star: 'cheerStar',
  fast: 'cheerFast',
  keepGoing: 'cheerKeepGoing',
  eso: 'cheerEso',
};

/** A cheer phrase's words in a language, for the banner and the voice. */
export function cheerText(phrase: CheerPhrase, language: Language): string {
  return STRINGS[language][CHEER_KEYS[phrase]];
}

/** Each sticker's name in the string table, shown in the book and said when she taps it. */
export const STICKER_KEYS: Readonly<Record<StickerName, StringKey>> = {
  sol: 'stickerSol',
  estrella: 'stickerEstrella',
  corazon: 'stickerCorazon',
  arcoiris: 'stickerArcoiris',
  mariposa: 'stickerMariposa',
  coqui: 'stickerCoqui',
  amapola: 'stickerAmapola',
  pez: 'stickerPez',
  tortuga: 'stickerTortuga',
  mango: 'stickerMango',
  pina: 'stickerPina',
  luna: 'stickerLuna',
  chiringa: 'stickerChiringa',
  concha: 'stickerConcha',
  globo: 'stickerGlobo',
  piragua: 'stickerPiragua',
};

/** A sticker's name in a language. */
export function stickerText(sticker: StickerName, language: Language): string {
  return STRINGS[language][STICKER_KEYS[sticker]];
}

/** The level-up banner's words for a level: "¡Nivel 3!" / "Level 3!". */
export function levelUpText(level: number, language: Language): string {
  return STRINGS[language].levelUp.replace('{level}', String(level));
}

/**
 * What the voice says at a level-up: the banner's words up to
 * `CELEBRATION.spokenLevels`, which have recorded clips, and "¡Subiste de
 * nivel!" / "Level up!" past it.
 */
export function levelUpSpoken(level: number, language: Language): string {
  return level <= CELEBRATION.spokenLevels ? levelUpText(level, language) : STRINGS[language].levelUpPast;
}

/** Each language's name in that language, for the language picker in Setup. */
export const LANGUAGE_NAMES: Readonly<Record<Language, string>> = { es: 'Español', en: 'English' };
