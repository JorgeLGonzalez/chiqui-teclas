import { useLayoutEffect, useRef } from 'react';
import type { EventBus } from './bus.ts';
import { createGame } from './createGame.ts';

// Mounts one Phaser game in a div. React StrictMode mounts, unmounts and mounts
// again in development, so the cleanup destroys the game and the next mount
// creates a fresh one.
export function PhaserGame({ bus }: { bus: EventBus }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const mounted = createGame(container, bus);
    return () => mounted.dispose();
  }, [bus]);

  return <div ref={containerRef} style={{ width: '100%', height: '100%' }} />;
}
