import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Press Start 2P (SIL Open Font License), self-hosted: the CSP allows fonts from 'self' only.
import '@fontsource/press-start-2p/latin-400.css';
import './styles/tokens.css';
import './styles/arcade.css';
import { App } from './App';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
