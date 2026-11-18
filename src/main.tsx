import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Latin only for the labels; VT323 readouts add latin-ext for station names (é, ł, ș …). Other scripts fall back to system fonts.
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/vt323/latin-400.css';
import '@fontsource/vt323/latin-ext-400.css';
import './index.css';
import App from './App.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
