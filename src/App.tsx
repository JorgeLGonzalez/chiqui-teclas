import { PhaserGame } from './game/PhaserGame.tsx';

// React owns every screen except gameplay. For now there is only the play scene.
export function App() {
  return <PhaserGame />;
}
