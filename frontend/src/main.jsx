/**
 * Browser entry point: loads the self-hosted IBM Plex fonts and the global stylesheet, then
 * mounts the React app inside the router.
 */
// Self-hosted fonts (no network needed for the demo).
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-sans/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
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
