/**
 * Every on-screen string, in Spanish and English (SPEC: Screens). The type
 * makes both languages list the same keys. Task 7 grows this into the full
 * table for the screens.
 */
import type { Language } from '../logic/letterNames';

const es = {
  title: 'Chiqui Teclas',
  pressSpaceToPlay: 'Presiona Espacio para jugar',
  paused: 'Pausa',
  pressSpaceToResume: 'Presiona Espacio para seguir',
  gameOver: 'Fin del juego',
  pressSpaceToPlayAgain: 'Presiona Espacio para jugar otra vez',
  score: 'Puntos',
  lives: 'Vidas',
} as const;

export type StringKey = keyof typeof es;

export const STRINGS: Readonly<Record<Language, Readonly<Record<StringKey, string>>>> = {
  es,
  en: {
    title: 'Chiqui Teclas',
    pressSpaceToPlay: 'Press Space to play',
    paused: 'Paused',
    pressSpaceToResume: 'Press Space to keep playing',
    gameOver: 'Game over',
    pressSpaceToPlayAgain: 'Press Space to play again',
    score: 'Score',
    lives: 'Lives',
  },
};
