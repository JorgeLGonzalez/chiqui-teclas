import { useLayoutEffect, useRef } from 'react';
import type { EventBus } from './bus.ts';
import type { SfxMode } from '../logic/runParams.ts';
import { createGame } from './createGame.ts';

// Mounts one Phaser game in a div. React StrictMode mounts, unmounts and mounts
// again in development, so the cleanup destroys the game and the next mount
// creates a fresh one.
// `sfx` (`?sfx=`) is how sound effects play.
export function PhaserGame({ bus, sfx = 'webaudio' }: { bus: EventBus; sfx?: SfxMode }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const mounted = createGame(container, bus, { sfx });
    return () => mounted.dispose();
  }, [bus, sfx]);

  return <div ref={containerRef} style={{ width: '100%', height: '100%' }} />;
}
