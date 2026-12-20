import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { KEYBOARD_HINT_KEYS, TAP_KEYBOARD } from '../config';
import type { EventBus } from '../game/bus';
import { keyboardRows } from '../logic/keyboard';
import { keyboardKind, keySizes, playLayout } from '../logic/layout';
import { toLetter, type Letter } from '../logic/letters';
import type { Target } from '../logic/round';
import { useAppSelector } from '../state/hooks';

const NO_TARGET: Target = { letter: null, color: null };

/**
 * The lowest letter on screen, from the scene's `targetChanged` events.
 * Cleared when a game starts or is quit, so a new game never starts with the
 * last game's key lit.
 */
function useTarget(bus: EventBus): Target {
  const [target, setTarget] = useState<Target>(NO_TARGET);
  useEffect(() => {
    const stops = [
      bus.on('targetChanged', setTarget),
      bus.on('start', () => setTarget(NO_TARGET)),
      bus.on('quit', () => setTarget(NO_TARGET)),
    ];
    return () => {
      for (const stop of stops) stop();
    };
  }, [bus]);
  return target;
}

/** The size of an element, in CSS pixels, kept up to date; null until measured. */
function useSize(ref: RefObject<HTMLElement | null>): { width: number; height: number } | null {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    const element = ref.current;
    if (element === null) return;
    const measure = () => {
      const { width, height } = element.getBoundingClientRect();
      setSize((old) => (old?.width === width && old.height === height ? old : { width, height }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

/** A key's quick press: it sinks a little and comes back. Separate from the lit key's own movement. */
function pressKey(key: HTMLElement) {
  const { pressMs, pressSink, pressScale } = TAP_KEYBOARD;
  if (typeof key.animate !== 'function') return;
  key.animate(
    [
      { translate: '0 0', scale: '1' },
      { translate: `0 ${pressSink * 100}%`, scale: String(pressScale), offset: 0.35 },
      { translate: '0 0', scale: '1' },
    ],
    { duration: pressMs, easing: 'ease-out' },
  );
}

/**
 * A picture of the keyboard along the bottom of the screen, with the key for
 * the lowest letter lit in that letter's color (SPEC: Mechanics, Keyboard
 * hint). It sits in the space `playLayout()` keeps for it, below the play
 * area. Shown while a game is playing or paused, when the hint is on.
 *
 * In tap mode (SPEC: Input, Tap mode) it is also the keyboard the child plays
 * on: shown even if Setup turned the hint off, bigger, and each key counts on
 * `pointerdown`, once per finger, sending `keyTapped` on the bus. It blocks
 * the browser's zoom, selection, callout and scrolling. Whether a game is in
 * tap mode is decided when it starts, so the keyboard stays the same to the
 * end of the game.
 *
 * Always mounted, so it hears every `targetChanged`, even one sent before a
 * game's first render.
 */
export function KeyboardHint({ bus }: { bus: EventBus }) {
  const target = useTarget(bus);
  const layer = useRef<HTMLDivElement>(null);
  const size = useSize(layer);
  const status = useAppSelector((state) => state.session.status);
  const tapMode = useAppSelector((state) => state.session.tapMode);
  const hintOn = useAppSelector((state) => state.settings.keyboardHint);
  const hasEnye = useAppSelector((state) => state.settings.hasEnye);
  const letterCase = useAppSelector((state) => state.settings.letterCase);
  const inGame = status === 'playing' || status === 'paused';
  const kind = keyboardKind(hintOn, tapMode);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    // Only a finger, a pen or a mouse's main button; and no focus, selection or mouse events after it.
    if (event.button !== 0) return;
    event.preventDefault();
    const key = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-key]') : null;
    const letter = toLetter(key?.dataset.key ?? '');
    if (key === null || letter === null) return;
    pressKey(key);
    bus.emit('keyTapped', { key: letter });
  };

  const board = (() => {
    if (!(inGame && kind !== 'none' && size !== null && size.width > 0 && size.height > 0)) return null;
    const { hintWidth, hintHeight } = playLayout(size.width, size.height, kind);
    const rows = keyboardRows(hasEnye);
    const { keyWidth, keyHeight, gapX, gapY, pitchX } = keySizes(hintWidth, hintHeight, rows, kind);
    const keySize = Math.min(keyWidth, keyHeight);
    const label = (letter: Letter) => (letterCase === 'lower' ? letter.toLocaleLowerCase('es') : letter);
    const tap = kind === 'tap';
    return (
      <div
        className={tap ? 'keyboard-hint tap' : 'keyboard-hint'}
        data-layout={hasEnye ? 'es' : 'us'}
        data-tap={tap ? '' : undefined}
        style={{ width: hintWidth, height: hintHeight }}
        onPointerDown={tap ? onPointerDown : undefined}
        onContextMenu={tap ? (event) => event.preventDefault() : undefined}
      >
        <div className="keyboard-keys" style={{ gap: gapY }}>
          {rows.map((row) => (
            <div key={row.keys[0]} className="keyboard-row" style={{ gap: gapX, paddingLeft: row.offset * pitchX }}>
              {row.keys.map((letter) => {
                const lit = letter === target.letter;
                return (
                  <div
                    key={letter}
                    className={lit ? 'key lit' : 'key'}
                    data-key={letter}
                    data-lit={lit ? '' : undefined}
                    style={{
                      width: keyWidth,
                      height: keyHeight,
                      fontSize: keySize * KEYBOARD_HINT_KEYS.labelShare,
                      ...(lit && target.color !== null
                        ? {
                            backgroundColor: target.color,
                            boxShadow: `0 0 ${keySize * 0.35}px ${keySize * 0.12}px ${target.color}, 0 ${keySize * 0.06}px 0 rgb(31 58 95 / 35%)`,
                          }
                        : {}),
                    }}
                  >
                    {label(letter)}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    );
  })();

  // The layer fills the screen so it can measure it; only the keyboard shows.
  return (
    <div ref={layer} className="keyboard-hint-layer" aria-hidden="true">
      {board}
    </div>
  );
}
