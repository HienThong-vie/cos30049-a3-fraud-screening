/**
 * Browser entry point: loads the self-hosted Geist, Geist Mono and Instrument Serif fonts and
 * the global stylesheet, then mounts the React app inside the router.
 */
// Self-hosted fonts (no network needed for the demo). Geist ships as one variable file.
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import './index.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';

import App from './App.jsx';
import { prefetchChartsWhenIdle } from './charts/lazy.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);

// Fetch the Plotly chunk once the browser is idle, unless the visitor asked to save data.
if (!navigator.connection?.saveData) prefetchChartsWhenIdle();
