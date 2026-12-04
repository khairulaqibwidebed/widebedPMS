// Drafts (4 Dec 2026, Khairul). What someone was typing comes back after a reload or an update of the PMS.
// Kept in this browser tab only (sessionStorage): closing the tab drops it. For the same account only, used once,
// gone after 30 minutes and on sign-out. Never kept: passwords and picked files (they are not in a form's data).
// Restoring never saves or sends anything: the person still presses Save.
//
// A component opts in with a `draft` option (the mixin below does the rest):
//   draft: {
//     name: 'my-leave',                 // unique; a function (this = component) may add a record id
//     label: 'Leave request',           // shown in the "Restored" popup
//     keys: ['f'],                      // data to keep; Discard puts these back to how data() starts them
//     when() { return !!this.f.from },  // optional: only keep while true (e.g. the popup is open)
//     ready() { return !this.loading }, // optional: wait for this before putting the draft back (up to 20 s)
//     stamp() { return this.rec?.updatedAt?.toMillis?.() },  // edit forms: the record's version. If it differs
//                                       // after the reload, someone else changed it: the draft is dropped with a warning
//     save() { ... }, restore(d) { ... }, discard() { ... },  // optional, instead of keys
//     sending() { return this.saving }, // optional: true while it must not be reloaded
//     quiet: true                       // optional: no "Restored" popup (filters, tabs); a function (d) decides per draft
//   Form mode (4 Dec 2026, drawers): instead of keys / save / restore / discard, give
//     form: 'u', omit: ['history'], extra: ['udTab']
//   The form object is remembered as it is once ready(); it is kept only when it differs from that, put back field by
//   field, and Discard returns it to how it opened. original, error and busy inside it are never kept; extra keys (a
//   tab) come back with it but don't count as typing.
//   stamp(d) is called with no argument when saving and with the saved data when putting back.
//   }
//   <script setup> pages (4 Dec 2026) call useDraft({ name, label, save, restore, discard, when, ready, sending, stamp,
//   quiet }) inside setup instead; the functions use the page's own refs (no `this`). Form mode and keys need `this`.
// Values go through JSON: dates come back as strings, so a form holding Date objects uses save / restore.
import { getCurrentInstance, onMounted, onBeforeUnmount, watch } from 'vue';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebase.js';
import { toast } from './toast.js';

const KEY = 'wb-draft', LIFE = 30 * 60 * 1000, WAIT = 20000;
const VERSION = 1;   // raise when saved forms change shape, so older drafts are ignored
const forms = new Set();   // { inst, opt }

// While testing on `npm run dev` only: what is saved and put back shows in the browser console as [drafts] lines
const log = (...a) => { if (import.meta.env.DEV) console.info('[drafts]', ...a); };
const nameOf = e => String(typeof e.opt.name === 'function' ? e.opt.name.call(e.inst) : e.opt.name || '');
const who = () => auth.currentUser?.uid || '';

function read() {
  try {
    const d = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    return d && d.v === VERSION && d.who === who() && Date.now() - d.at < LIFE ? d : null;
  } catch { return null; }
}
function write(d) {
  try { if (d && Object.keys(d.items).length) sessionStorage.setItem(KEY, JSON.stringify(d)); else sessionStorage.removeItem(KEY); }
  catch { /* storage blocked or full: no drafts */ }
}
export function clearDrafts() { write(null); }
export const peekDraft = name => read()?.items[name] ?? null;
export function takeDraft(name) {
  const d = read(), v = d?.items[name];
  if (v == null) return null;
  delete d.items[name]; write(d);
  return v;
}

// What one form would keep right now, or null
function keepOf(e) {
  const { inst, opt } = e;
  if (inst.$.isUnmounted) return null;
  if (opt.when && !opt.when.call(inst)) return null;
  let data;
  if (opt.save) data = opt.save.call(inst);
  else if (opt.form) {
    // form mode: kept only once something differs from how the form looked when it was ready
    const now = formSnap(e);
    if (e.start == null || now === e.start) return null;
    data = { form: JSON.parse(now), extra: Object.fromEntries((opt.extra || []).map(k => [k, inst[k]])) };
  }
  else if (opt.keys) data = Object.fromEntries(opt.keys.map(k => [k, inst[k]]));
  if (data == null) return null;
  const stamp = opt.stamp ? opt.stamp.call(inst) : undefined;
  return JSON.parse(JSON.stringify({ data, stamp: stamp == null ? null : String(stamp) }));
}

// form mode: the form object as text, without the keys never kept (the record it edits, messages, busy flags, omit)
const SKIP = ['original', 'error', 'busy'];
function formSnap(e) {
  const f = e.inst[e.opt.form] || {}, skip = [...SKIP, ...(e.opt.omit || [])];
  const out = JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(f).filter(([k]) => !skip.includes(k)))));
  if (e.opt.clean) e.opt.clean(out);   // e.g. take out IC and bank numbers inside lists
  return JSON.stringify(out);
}

function mainBox() { return document.querySelector('.main'); }

function saveAll(why) {
  const me = who();
  if (!me) { log(why, 'not signed in, nothing kept'); return; }
  const items = { ...(read()?.items || {}) };   // anything not put back yet (its page was still loading) is kept
  for (const e of forms) {
    try { const k = keepOf(e), n = nameOf(e); if (n && k) items[n] = k; log(why, n, k ? 'kept' : 'nothing to keep'); }
    catch (err) { console.warn('Draft skipped:', err.message); }
  }
  const y = Math.round(window.scrollY), m = Math.round(mainBox()?.scrollTop || 0);
  if (y > 0 || m > 0) items.scroll = { path: location.pathname + location.search, y, m };
  write({ v: VERSION, who: me, at: Date.now(), page: location.pathname + location.search, items });
  log(why, 'forms on screen:', forms.size, 'saved:', Object.keys(items));
}

// Put one form back, once
function restoreOne(e) {
  const { inst, opt } = e;
  const go = () => {
    if (inst.$.isUnmounted) return;
    const n = nameOf(e), saved = n && takeDraft(n);
    log('putting back:', n, saved ? 'yes' : 'draft gone');
    if (!saved) return;
    const label = opt.label || 'your form';
    if (opt.stamp) {
      const now = opt.stamp.call(inst, saved.data);   // at restore the saved data is passed, so stamp can find its record
      if ((now == null ? null : String(now)) !== saved.stamp) {
        toast.warn(`What you were typing in ${label} was not put back: someone changed it after you started.`);
        return;
      }
    }
    try {
      if (opt.restore) Promise.resolve(opt.restore.call(inst, saved.data)).catch(err => console.warn('Draft not fully restored:', err.message));
      else if (opt.form) { Object.assign(inst[opt.form], saved.data.form || {}); Object.assign(inst, saved.data.extra || {}); }
      else for (const k of opt.keys || []) if (k in saved.data) inst[k] = saved.data[k];
    } catch (err) { console.warn('Draft not restored:', err.message); return; }
    const quiet = typeof opt.quiet === 'function' ? opt.quiet.call(inst, saved.data) : opt.quiet;
    if (!quiet) toast.info(`Restored what you were typing: ${label}.`, { time: 15000, action: { label: 'Discard', run: () => discardOne(e) } });
  };
  log('form opened:', nameOf(e), peekDraft(nameOf(e)) ? 'has a draft, waiting until it is ready' : 'no draft', '| stored:', (() => { try { return sessionStorage.getItem(KEY)?.slice(0, 80) || 'none'; } catch { return 'blocked'; } })(), '| who:', who() || 'nobody');
  const has = !!peekDraft(nameOf(e));
  if (!has && !opt.form) return;
  // form mode: once ready, remember how the form looks (to tell later what was typed), then put the draft back
  const onReady = () => inst.$nextTick(() => { if (opt.form && e.start == null) e.start = formSnap(e); if (has) go(); });
  if (!opt.ready || opt.ready.call(inst)) { onReady(); return; }
  let timer = null;
  const stop = inst.$watch(() => !!opt.ready.call(inst), v => { if (v) { stop(); clearTimeout(timer); onReady(); } });
  timer = setTimeout(stop, WAIT);
}

function discardOne(e) {
  const { inst, opt } = e;
  if (inst.$.isUnmounted) return;
  if (opt.discard) { opt.discard.call(inst); return; }
  if (opt.form && e.start != null) { Object.assign(inst[opt.form], JSON.parse(e.start)); return; }   // fields left out (omit, clean) stay as they are
  if (!opt.keys) return;
  const fresh = inst.$options.data?.call(inst, inst) || {};
  for (const k of opt.keys) if (k in fresh) inst[k] = fresh[k];
}

// Global mixin (main.js): components with a draft option register here
export const draftsMixin = {
  created() {
    const opt = this.$options.draft;
    if (!opt) return;
    this.$_draft = { inst: this, opt };
    forms.add(this.$_draft);
  },
  mounted() { if (this.$_draft) restoreOne(this.$_draft); },
  beforeUnmount() { if (this.$_draft) forms.delete(this.$_draft); }
};

// <script setup> pages: the same, from inside setup()
export function useDraft(opt) {
  const e = { inst: getCurrentInstance().proxy, opt };
  forms.add(e);
  onMounted(() => restoreOne(e));
  onBeforeUnmount(() => forms.delete(e));
}

// For a restore that has to wait for the page to load something: resolves once fn() is true
export const until = fn => new Promise(done => {
  if (fn()) return done();
  const stop = watch(fn, v => { if (v) { stop(); done(); } });
});

// ---- For the update (lib/pwa.js) ----
// While the PMS reloads for a new version, a page whose form keeps a draft skips the browser's "Leave site?"
// warning (its beforeunload checks isUpdating()): the form comes back. Closing the tab still warns.
let updatingNow = false;
export function markUpdating() { updatingNow = true; }
export const isUpdating = () => updatingNow;

let typedAt = 0, typedPath = '';
const typed = e => {
  const t = e.target;
  if (!t?.matches?.('input, textarea, select, [contenteditable]')) return;
  typedAt = Date.now(); typedPath = location.pathname;
};

// Something is being sent or uploaded right now (busy buttons get .is-busy from lib/busy-buttons.js)
export const isSending = () => !!document.querySelector('.is-busy') ||
  [...forms].some(e => !e.inst.$.isUnmounted && e.opt.sending?.call(e.inst));
// Something on screen a draft cannot bring back: a typed password, or a picked file not uploaded yet
export const isUnsavable = () =>
  [...document.querySelectorAll('input[type=password]')].some(i => i.value) ||
  [...document.querySelectorAll('input[type=file]')].some(i => i.files?.length);
// Safe to reload by itself: nothing being sent, nothing that can't come back, nobody typing since `since`,
// and anything typed on this page is in a form that keeps a draft
export function canAutoUpdate(since) {
  if (isSending() || isUnsavable()) return false;
  if (typedAt >= since) return false;
  if (typedAt && typedPath === location.pathname && ![...forms].some(e => { try { return !!keepOf(e); } catch { return false; } })) return false;
  return true;
}

// Scroll position comes back once the page is tall enough; stops after 8 s or as soon as the person scrolls
export function restoreScroll() {
  const s = peekDraft('scroll');
  if (!s) return;
  if (s.path !== location.pathname + location.search) { takeDraft('scroll'); return; }
  let touched = false;
  const stop = () => { touched = true; };
  ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(ev => window.addEventListener(ev, stop, { once: true, passive: true }));
  const until = Date.now() + 8000;
  const step = () => {
    const box = mainBox();
    const tall = document.documentElement.scrollHeight - window.innerHeight >= (s.y || 0) &&
      (!box || box.scrollHeight - box.clientHeight >= (s.m || 0));
    if (!touched && !tall && Date.now() < until) return setTimeout(step, 150);
    takeDraft('scroll');
    if (touched) return;
    if (s.y) window.scrollTo({ top: s.y, behavior: 'instant' });
    if (s.m && box) box.scrollTo({ top: s.m, behavior: 'instant' });
  };
  setTimeout(step, 150);
}

if (typeof window !== 'undefined') {
  // Drafts belong to the page that was reloaded or updated. Opening another address in this tab (typed, a link, a
  // bookmark) drops them, so a form or booking from earlier doesn't pop open later by itself.
  try {
    const d = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    if (d && d.page !== location.pathname + location.search) { sessionStorage.removeItem(KEY); log('other page opened, drafts dropped'); }
  } catch { /* storage blocked */ }
  // Saved when the page goes away (reload, update, closing). Also when the tab is hidden, because a phone may
  // drop a hidden tab without warning; that copy is taken back when the tab shows again, so it can't come back later.
  let before = null, hiddenSave = false;
  window.addEventListener('pagehide', () => { hiddenSave = false; saveAll('page closing:'); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      try { before = sessionStorage.getItem(KEY); } catch { before = null; }
      saveAll('tab hidden:'); hiddenSave = true;
    } else if (hiddenSave) {
      hiddenSave = false;
      try { if (before) sessionStorage.setItem(KEY, before); else sessionStorage.removeItem(KEY); } catch { /* ignore */ }
    }
  });
  document.addEventListener('input', typed, true);
  document.addEventListener('change', typed, true);
  // Cleared on sign-out only (a real change from signed in to signed out), never on the first check after a reload
  let wasIn = false;
  onAuthStateChanged(auth, u => { if (u) wasIn = true; else if (wasIn) { wasIn = false; clearDrafts(); } });
}
