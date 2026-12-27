import './receiz/android-wallet-hardware';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import {registerBankEntry} from './pwa/updates';
import './styles/tokens.css';
import './styles/app.css';
import './styles/features.css';
import './pwa/update-button.css';

// The console owns the single Bank root for normal and shared-link entry.
export function mountBank() {
  createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    const start = () => registerBankEntry(navigator.serviceWorker);
    // Initial offline preparation shares the connection with first-page assets.
    // Start it after the page loads. Controlled launches can check immediately.
    if (navigator.serviceWorker.controller || document.readyState === 'complete') start();
    else window.addEventListener('load', start, {once:true});
  }
}
