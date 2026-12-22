import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { App } from './App.tsx';
import { startBrowserUsage } from './analytics/browser.ts';
import { playThroughSilentMode } from './audio/session.ts';
import { preloadVoice, speakCalmDowns, speakCaughtLetters, speakCheers, speech } from './audio/speech.ts';
import { LOOK } from './config.ts';
import { installDebugHook } from './debug/install.ts';
import { gameBus } from './game/bus.ts';
import { parseRunParams } from './logic/runParams.ts';
import { connectBusToStore } from './state/busAdapter.ts';
import { browserStorage, readOnly } from './state/persistence.ts';
import { soundChanged, voiceTimingChanged } from './state/settingsSlice.ts';
import { createAppStore } from './state/store.ts';
import { watchDevice } from './ui/deviceWatch.ts';
import { loadFonts } from './ui/loadFonts.ts';
import { cheerText, levelUpSpoken, STRINGS } from './ui/strings.ts';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

// ?seed=, ?speed= and ?debug=1, read once for the life of the page.
const { params: run, warnings } = parseRunParams(window.location.search);
for (const warning of warnings) {
  console.warn(`Chiqui Teclas: ${warning}`);
}

// The playground reads her settings and progress, and saves nothing.
const store = createAppStore(run.playground ? { storage: readOnly(browserStorage()) } : {});
if (run.playground) {
  // It's for hearing everything, so sound and the voice are on whatever Setup says.
  store.dispatch(soundChanged(true));
  store.dispatch(voiceTimingChanged('onCatch'));
}
// For the life of the page: the scene's events become Redux actions.
connectBusToStore(gameBus, store.dispatch);
// For tap mode's Automatic setting: a finger as the pointer, and the first physical letter key.
watchDevice({ store, keys: window, matchMedia: (query) => window.matchMedia(query) });
if (run.debug) {
  installDebugHook(gameBus, store);
}
// Usage rows for the family's sheet; off in dev, with ?debug=1 (logged instead), and more (SPEC: Analytics). Never from the playground.
if (!run.playground) startBrowserUsage(store, gameBus, run);
// Before any sound: play through the iPad's Silent Mode, as a video does (not with ?session=auto).
if (run.session === 'playback') playThroughSilentMode(navigator);
// The voice (its clips load below, after the fonts): it says each caught letter's name, then a cheer's phrase after it,
// and "¡Despacio!" when key mashing starts a calm down.
speech.start((language) => store.getState().settings.voice[language]);
speakCaughtLetters(gameBus, () => store.getState().settings, speech);
speakCheers(gameBus, () => store.getState().settings, speech, cheerText, levelUpSpoken);
speakCalmDowns(gameBus, () => store.getState().settings, speech, (language) => STRINGS[language].slowDown);

// Andika first, so the title and the play scene draw their first text in it;
// then the voice's clips, so they don't compete with it.
void loadFonts(LOOK.fontLoadTimeoutMs).then(() => {
  createRoot(root).render(
    <StrictMode>
      <Provider store={store}>
        <App run={run} />
      </Provider>
    </StrictMode>,
  );
  preloadVoice(store.getState().settings.language);
});
