import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);

// Offline support: register the service worker in production builds only,
// so the dev server's module graph is never stale-cached.
// Registered with a relative URL so it resolves correctly both at the
// custom-domain root and under a GitHub Pages project subpath.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {
      // Registration failures (e.g. sandboxed iframe) are non-fatal
    });
  });
}