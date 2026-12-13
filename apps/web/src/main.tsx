import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ready } from './store';
import '@fontsource/dm-serif-display/400.css';
import '@fontsource/dm-serif-display/400-italic.css';
import '@fontsource/manrope/400.css';
import '@fontsource/manrope/500.css';
import '@fontsource/manrope/600.css';
import '@fontsource/manrope/700.css';
import '@fontsource/manrope/800.css';
import './styles.css';

const root = createRoot(document.getElementById('root')!);
ready.then(
  () => root.render(<StrictMode><App /></StrictMode>),
  // nothing is saved while the stored copy can't be read, so a reload can still recover it
  () => root.render(<p style={{ padding: 40 }}>Waypoint couldn't read its saved data in this browser. Reload the page to try again.</p>),
);
