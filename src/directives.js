// Small helpers for things Alpine did with .window and .outside.
//   v-esc="close"            Escape anywhere on the page runs close() while this element is shown
//                            (4 Dec 2026: only when no other popup is open above it, so Escape closes the top popup only)
//   v-click-outside="close"  a click outside this element runs close()
import { isTopFor } from './lib/dialogs.js';
const handlers = new WeakMap();
export const esc = {
  mounted(el, b) { const h = e => { if (e.key === 'Escape' && isTopFor(el)) b.value(e); }; handlers.set(el, h); window.addEventListener('keydown', h); },
  unmounted(el) { window.removeEventListener('keydown', handlers.get(el)); }
};
export const clickOutside = {
  mounted(el, b) { const h = e => { if (!el.contains(e.target)) b.value(e); }; handlers.set(el, h); setTimeout(() => document.addEventListener('click', h)); },
  unmounted(el) { document.removeEventListener('click', handlers.get(el)); }
};
