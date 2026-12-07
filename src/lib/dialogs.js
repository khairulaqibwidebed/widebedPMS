// Popups behave the same everywhere (4 Dec 2026). Every page's popups already share the look (.modal-back + .modal, or
// .drawer); this adds the behaviour without editing each page:
//   - screen readers are told it is a popup (role="dialog" + aria-modal="true")
//   - when it opens, the keyboard focus moves into it (unless the popup already focused something itself)
//   - Tab and Shift+Tab go round inside the top popup instead of into the page behind it
//   - when it closes, the focus goes back to the button that opened it
// Escape stays per popup (v-esc="close" in directives.js): a form with unsaved work must not close by accident.
// v-esc also only fires for the top popup now, so Escape on a confirm over a form closes the confirm only.
const ROOTS = '.modal-back, .drawer';
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), '
  + 'textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

const shown = el => el.isConnected && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
const focusables = root => [...root.querySelectorAll(FOCUSABLE)].filter(shown);

// The popups open now, the top one last (highest z-index, then the later one in the page)
export function openDialogs() {
  const list = [...document.querySelectorAll(ROOTS)].filter(shown);
  const z = el => parseInt(getComputedStyle(el).zIndex, 10) || 0;
  return list.sort((a, b) => (z(a) - z(b)) || (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
}
export const topDialog = () => openDialogs().at(-1) || null;

// Escape for an element (v-esc): true when no other popup is above the one this element sits in
export function isTopFor(el) {
  const top = topDialog();
  if (!top || top.contains(el) || el.contains(top)) return true;
  // A drawer's dark backdrop (.drawer-back) sits next to the drawer, not around it
  if (el.matches?.('.drawer-back')) {
    const peer = el.parentElement?.querySelector(':scope > .drawer') || el.nextElementSibling;
    return !!peer && (peer === top || peer.contains(top));
  }
  return false;
}

function label(root) {
  const box = root.matches('.drawer') ? root : root.querySelector('[role="dialog"], .modal') || root;
  if (!box.getAttribute('role')) box.setAttribute('role', 'dialog');
  if (box.getAttribute('role') === 'dialog' && !box.hasAttribute('aria-modal')) box.setAttribute('aria-modal', 'true');
  if (!box.hasAttribute('aria-label') && !box.hasAttribute('aria-labelledby')) {
    const h = box.querySelector('h1, h2, h3');
    if (h) { if (!h.id) h.id = 'dlg-h-' + Math.random().toString(36).slice(2, 8); box.setAttribute('aria-labelledby', h.id); }
  }
}

let lastOutside = null;      // the last element focused outside every popup (the opener)
const openers = new Map();   // popup -> what had the focus when it opened
let open = new Set();

function sync() {
  const now = new Set(openDialogs());
  for (const root of now) if (!open.has(root)) {
    label(root);
    // The opener: what has the focus right now (the button just clicked), else the last thing focused outside popups
    const a = document.activeElement;
    openers.set(root, a && a !== document.body && !a.closest(ROOTS) ? a : lastOutside);
    // Give the popup's own code a moment (many focus their first field in nextTick), then focus the first field
    // On a phone, focus the popup box itself: focusing a field would pop the keyboard up over half the popup.
    setTimeout(() => {
      if (!shown(root) || root.contains(document.activeElement)) return;
      if (matchMedia('(pointer: coarse)').matches) {
        const box = root.querySelector('[role="dialog"]') || root;
        if (!box.hasAttribute('tabindex')) box.setAttribute('tabindex', '-1');
        box.focus({ preventScroll: true });
        return;
      }
      const f = focusables(root), first = f.find(x => x.matches('[autofocus]')) || f.find(x => x.matches('input, select, textarea')) || f[0];
      first?.focus({ preventScroll: true });
    }, 60);
  }
  for (const root of open) if (!now.has(root)) {
    const back = openers.get(root);
    openers.delete(root);
    // Lost = nothing focused, or the focus is still inside the popup that is closing (it may be playing its close animation)
    const a = document.activeElement;
    const lost = !a || a === document.body || !a.isConnected || root.contains(a);
    if (lost && back?.isConnected && shown(back) && !now.size) back.focus({ preventScroll: true });
    else if (lost && now.size) { const t = topDialog(); focusables(t)[0]?.focus({ preventScroll: true }); }
  }
  open = now;
}

export function startDialogs() {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
  document.addEventListener('focusin', e => { if (!e.target.closest?.(ROOTS)) lastOutside = e.target; }, true);
  // Tab stays inside the top popup
  document.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || e.defaultPrevented) return;
    const top = topDialog();
    if (!top) return;
    const f = focusables(top);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1], at = document.activeElement;
    if (!top.contains(at)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    else if (e.shiftKey && at === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
  });
  let queued = false;
  // A short timer, not requestAnimationFrame: that one pauses in background tabs, and popups can open there too
  const later = () => { if (queued) return; queued = true; setTimeout(() => { queued = false; sync(); }, 16); };
  new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
}
