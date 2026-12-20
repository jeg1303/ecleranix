import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './auth/AuthContext.jsx';
import { ToastProvider } from './components/Toast.jsx';
import { flushQueue } from './offline.js';
import './index.css';

// Light/dark mode bootstrapping (also applied pre-paint in index.html).
(function initTheme() {
  const stored = localStorage.getItem('wrp_theme');
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = stored === 'dark' || (!stored && prefersDark);
  document.documentElement.classList.toggle('dark', dark);
  // Keep the OS preference in sync when the user has not chosen explicitly.
  if (!stored && window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
      if (!localStorage.getItem('wrp_theme')) document.documentElement.classList.toggle('dark', e.matches);
    });
  }
})();

// PWA registration (production build; the dev server has no /sw.js origin file).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

// Offline report queue: flush queued submissions on reconnect and at startup.
function attachSync() {
  const run = () => flushQueue().then((r) => {
    if (r.synced) window.dispatchEvent(new CustomEvent('wrp:synced', { detail: r }));
    return r;
  });
  window.addEventListener('online', run);
  run();
}
attachSync();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
