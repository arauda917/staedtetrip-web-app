import '@fontsource-variable/figtree';
import '@fontsource-variable/gabarito';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Admin } from './Admin';
import { App } from './App';
import art from './art.svg?raw';

const page = location.pathname.replace(/\/$/, '') === '/admin' ? <Admin /> : <App />;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* Zeichnungen als Symbole, die alle Bereiche über <Art> verwenden */}
    <div className="art" dangerouslySetInnerHTML={{ __html: art }} />
    {page}
  </StrictMode>,
);
