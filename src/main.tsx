import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { App } from './App.tsx';
import { gameBus } from './game/bus.ts';
import { connectBusToStore } from './state/busAdapter.ts';
import { createAppStore } from './state/store.ts';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

const store = createAppStore();
// For the life of the page: the scene's events become Redux actions.
connectBusToStore(gameBus, store.dispatch);

createRoot(root).render(
  <StrictMode>
    <Provider store={store}>
      <App />
    </Provider>
  </StrictMode>,
);
