import { useLayoutEffect, useRef } from 'react';
import { createGame } from './createGame.ts';

// Mounts one Phaser game in a div. React StrictMode mounts, unmounts and mounts
// again in development, so the cleanup destroys the game and the next mount
// creates a fresh one.
export function PhaserGame() {
  const containerRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const game = createGame(container);
    return () => game.destroy(true);
  }, []);

  return <div ref={containerRef} style={{ width: '100%', height: '100%' }} />;
}
