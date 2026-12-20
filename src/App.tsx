import { gameBus } from './game/bus.ts';
import { PhaserGame } from './game/PhaserGame.tsx';
import type { RunParams } from './logic/runParams.ts';
import { TemporaryStart } from './ui/TemporaryStart.tsx';

// React owns every screen except gameplay. Until the screens arrive (task 7),
// a temporary overlay starts, pauses and resumes the game. `run` holds the
// URL's ?seed= and ?speed=, which go to the scene with each game's start.
export function App({ run }: { run: RunParams }) {
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <PhaserGame bus={gameBus} />
      <TemporaryStart bus={gameBus} run={run} />
    </div>
  );
}
