import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { GOLD, KEYBOARD_HINT_KEYS, TAP_KEYBOARD } from '../config';
import type { EventBus } from '../game/bus';
import { keyboardRows } from '../logic/keyboard';
import { difficulty } from '../logic/difficulty';
import { goldLetters } from '../logic/gold';
import { keysShown } from '../logic/hint';
import { keySizes, playLayout } from '../logic/layout';
import { toLetter, type Letter } from '../logic/letters';
import type { Target } from '../logic/round';
import { useAppSelector } from '../state/hooks';
import { useSize } from './useSize';

const NO_TARGET: Target = { letter: null, color: null, lit: false, help: false };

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

/**
 * Whether a calm down from key mashing is on (SPEC: Mechanics, Key mashing),
 * from the scene's `calmDown` and `calmOver`. Cleared when a game starts or
 * is quit, which ends a calm down without a `calmOver`.
 */
function useCalm(bus: EventBus): boolean {
  const [calm, setCalm] = useState(false);
  useEffect(() => {
    const stops = [
      bus.on('calmDown', () => setCalm(true)),
      bus.on('calmOver', () => setCalm(false)),
      bus.on('start', () => setCalm(false)),
      bus.on('quit', () => setCalm(false)),
    ];
    return () => {
      for (const stop of stops) stop();
    };
  }, [bus]);
  return calm;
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

/** Whether the device asks for reduced motion. */
function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** A key that just turned gold shines: it grows with a golden glow, then settles. */
function shineKey(key: HTMLElement) {
  if (typeof key.animate !== 'function') return;
  const keySize = Math.min(key.offsetWidth, key.offsetHeight);
  const glow = `0 0 ${keySize * 0.6}px ${keySize * 0.25}px ${GOLD.fillTop}`;
  key.animate(
    [
      { scale: '1', boxShadow: 'none' },
      { scale: String(GOLD.shineScale), boxShadow: glow, offset: 0.3 },
      { scale: '1', boxShadow: 'none' },
    ],
    { duration: GOLD.shineMs, easing: 'ease-in-out' },
  );
}

/**
 * The letters whose keys are gold (SPEC: Rewards, Gold keys), from the
 * `caught` slice. A key that turns gold while the keyboard shows gets
 * `shineKey`, not one that was gold when the page loaded.
 */
function useGold(layer: RefObject<HTMLDivElement | null>): ReadonlySet<Letter> {
  const counts = useAppSelector((state) => state.caught);
  const key = goldLetters(counts).join('');
  const before = useRef(key);
  useEffect(() => {
    const was = before.current;
    before.current = key;
    if (reducedMotion()) return;
    for (const letter of key) {
      if (was.includes(letter)) continue;
      const element = layer.current?.querySelector<HTMLElement>(`[data-key="${letter}"]`);
      if (element) shineKey(element);
    }
  }, [key, layer]);
  return new Set([...key] as Letter[]);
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
 * During a calm down from key mashing it dims, and a tapped key doesn't
 * press; the scene ignores the tap.
 *
 * A key whose letter she has caught often enough is gold when it isn't lit
 * (SPEC: Rewards, Gold keys), and shines when it turns gold.
 *
 * Always mounted, so it hears every `targetChanged`, even one sent before a
 * game's first render.
 */
export function KeyboardHint({ bus }: { bus: EventBus }) {
  const target = useTarget(bus);
  const calm = useCalm(bus);
  const layer = useRef<HTMLDivElement>(null);
  const size = useSize(layer);
  const gold = useGold(layer);
  const status = useAppSelector((state) => state.session.status);
  const kind = useAppSelector((state) => state.session.keyboard);
  const mode = useAppSelector((state) => state.session.mode);
  const level = useAppSelector((state) => state.session.level);
  const hintSetting = useAppSelector((state) => state.settings.keyboardHint);
  const hasEnye = useAppSelector((state) => state.settings.hasEnye);
  const letterCase = useAppSelector((state) => state.settings.letterCase);
  const inGame = status === 'playing' || status === 'paused';
  const shown = keysShown(difficulty(mode, level), kind === 'tap', hintSetting !== 'always', target.help);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    // Only a finger, a pen or a mouse's main button; and no focus, selection or mouse events after it.
    if (event.button !== 0) return;
    event.preventDefault();
    const key = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-key]') : null;
    const letter = toLetter(key?.dataset.key ?? '');
    if (key === null || letter === null) return;
    if (!calm) pressKey(key);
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
        className={['keyboard-hint', tap && 'tap', calm && 'calm'].filter(Boolean).join(' ')}
        data-layout={hasEnye ? 'es' : 'us'}
        data-tap={tap ? '' : undefined}
        data-calm={calm ? '' : undefined}
        style={{ width: hintWidth, height: hintHeight }}
        onPointerDown={tap ? onPointerDown : undefined}
        onContextMenu={tap ? (event) => event.preventDefault() : undefined}
      >
        <div className="keyboard-keys" style={{ gap: gapY }}>
          {rows.map((row) => (
            <div key={row.keys[0]} className="keyboard-row" style={{ gap: gapX, paddingLeft: row.offset * pitchX }}>
              {row.keys.map((letter) => {
                const lit = target.lit && letter === target.letter;
                const golden = !lit && gold.has(letter);
                // At higher levels a physical keyboard shows only the lowest letter's row, then no keys.
                const hidden =
                  shown === 'none' ||
                  (shown === 'row' && (target.letter === null || !row.keys.includes(target.letter)));
                return (
                  <div
                    key={letter}
                    className={['key', lit && 'lit', golden && 'gold', hidden && 'hidden'].filter(Boolean).join(' ')}
                    data-key={letter}
                    data-lit={lit ? '' : undefined}
                    data-gold={golden ? '' : undefined}
                    data-hidden={hidden ? '' : undefined}
                    style={{
                      width: keyWidth,
                      height: keyHeight,
                      fontSize: keySize * KEYBOARD_HINT_KEYS.labelShare,
                      ...(lit && target.color !== null
                        ? {
                            backgroundColor: target.color,
                            boxShadow: `0 0 0 ${keySize * 0.07}px ${KEYBOARD_HINT_KEYS.ring}, 0 0 ${keySize * 0.35}px ${keySize * 0.17}px ${KEYBOARD_HINT_KEYS.glow}`,
                          }
                        : golden
                          ? {
                              background: `linear-gradient(${GOLD.fillTop}, ${GOLD.fillBottom})`,
                              borderColor: GOLD.border,
                              color: GOLD.label,
                            }
                          : !lit
                            ? {
                                backgroundColor: KEYBOARD_HINT_KEYS.fill,
                                borderColor: KEYBOARD_HINT_KEYS.border,
                                color: KEYBOARD_HINT_KEYS.label,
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
