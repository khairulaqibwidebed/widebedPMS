// PWA: registers the service worker (public build only, never on `npm run dev`) and keeps two flags for AppShell:
//   pwa.updateReady: a new version is downloaded and waiting -> "New version available" bar, Reload applies it
//   pwa.offline:     the device has no connection -> "You're offline" bar
//   pwa.updating:    the update is being applied by itself (4 Dec 2026, see tryAutoUpdate)
import { reactive } from 'vue';
import { canAutoUpdate, markUpdating } from './drafts.js';

export const pwa = reactive({ updateReady: false, updating: false, offline: typeof navigator !== 'undefined' && navigator.onLine === false });
let waiting = null, reloading = false;

// Automatic update (4 Dec 2026, Khairul). When the person comes back to the tab after 1 minute or more away and a new
// version is waiting (or turns up in the 20 s after they return), it is applied by itself: forms with drafts
// (lib/drafts.js) come back after the reload. Not while something is being sent, a password is typed or a file is
// picked, not once they start typing again, and not if they typed on this page in a form that keeps no draft.
// Otherwise the "new version" popup stays as before.
const AWAY = 60 * 1000, GRACE = 20 * 1000;
let hiddenAt = 0, backAt = 0;
function tryAutoUpdate() {
  if (!pwa.updateReady || pwa.updating || !backAt || Date.now() - backAt > GRACE) return;
  if (!canAutoUpdate(backAt)) return;
  pwa.updating = true;
  applyUpdate();
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
  backAt = hiddenAt && Date.now() - hiddenAt >= AWAY ? Date.now() : 0;
  hiddenAt = 0;
  tryAutoUpdate();
});

export function startPwa() {
  window.addEventListener('online', () => { pwa.offline = false; });
  window.addEventListener('offline', () => { pwa.offline = true; });
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js');
      const hadController = !!navigator.serviceWorker.controller;   // first install: nothing to replace, no bar
      const track = w => {
        if (!w) return;
        const done = () => { if (w.state === 'installed' && navigator.serviceWorker.controller) { waiting = w; pwa.updateReady = true; tryAutoUpdate(); } };
        done(); w.addEventListener('statechange', done);
      };
      if (hadController) track(reg.waiting);
      reg.addEventListener('updatefound', () => track(reg.installing));
      // Check for a new version when the app comes back to the front, and every 30 minutes
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
      setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
      // A push clicked while a PMS window was open but couldn't be moved by the service worker: go there
      navigator.serviceWorker.addEventListener('message', e => { if (e.data?.type === 'open' && e.data.link) location.assign(e.data.link); });
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloading && pwa.updateReady) { reloading = true; location.reload(); } });
    } catch (e) { console.warn('Service worker not registered:', e.message); }
  });
}

// Reload button on the bar: let the waiting version take over, then the page reloads (controllerchange above).
export function applyUpdate() {
  markUpdating();
  if (waiting) { waiting.postMessage('skipWaiting'); setTimeout(() => location.reload(), 4000); }   // reload anyway if the switch-over is slow
  else location.reload();
}
