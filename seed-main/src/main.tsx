import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Analytics } from '@vercel/analytics/react';
import App from './App';
import './styles/global.css';

/**
 * Vercel Web Analytics — visitors and page views.
 *
 * It lives here rather than inside `App` so it sits outside the application's
 * own render tree: it renders `null` and only injects a script tag, so there is
 * no reason for it to re-run whenever app state changes.
 *
 * The script it injects is same-origin (`/_vercel/insights/script.js`), served
 * by Vercel's edge alongside the app. That matters for two reasons this project
 * already cares about: it adds no third-party host to the critical path, and it
 * is not subject to the external-host blocking that a CDN tag would be. Off
 * Vercel — local dev, `vite preview`, any other host — the endpoint simply does
 * not exist and the component is inert.
 */
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <Analytics />
  </StrictMode>,
);
