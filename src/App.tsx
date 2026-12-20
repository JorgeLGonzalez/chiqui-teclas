import { gameBus } from './game/bus.ts';
import { PhaserGame } from './game/PhaserGame.tsx';
import { TemporaryStart } from './ui/TemporaryStart.tsx';

// React owns every screen except gameplay. Until the screens arrive (task 7),
// a temporary overlay starts, pauses and resumes the game.
export function App() {
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <PhaserGame bus={gameBus} />
      <TemporaryStart bus={gameBus} />
    </div>
  );
}
