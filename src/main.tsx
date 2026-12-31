import '@fontsource-variable/archivo/wdth.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Admin } from './Admin';
import { App } from './App';

const isAdmin = () => location.hash === '#admin';
const admin = isAdmin();
addEventListener('hashchange', () => {
  if (isAdmin() !== admin) location.reload();
});

createRoot(document.getElementById('root')!).render(<StrictMode>{admin ? <Admin /> : <App />}</StrictMode>);
