import { gameBus } from './game/bus.ts';
import { PhaserGame } from './game/PhaserGame.tsx';
import type { RunParams } from './logic/runParams.ts';
import { Playground } from './ui/Playground.tsx';
import { Screens } from './ui/Screens.tsx';

// React owns every screen except gameplay, drawn over the play scene. `run`
// holds the URL's ?seed= and ?speed=, which go to the scene with each game's
// start.
export function App({ run }: { run: RunParams }) {
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <PhaserGame bus={gameBus} sfx={run.sfx} />
      {run.playground ? <Playground bus={gameBus} run={run} /> : <Screens bus={gameBus} run={run} />}
    </div>
  );
}
