// Tutorial Guide helpers (14 Dec 2026). Pure functions (no Vue, no Firebase) so they are easy to test.
// Progress entry per tutorial: { step, done, version, updatedAt, completedAt? }
//   step = how many steps the person has got past (0 = not started); done = finished at least once.

// A tutorial as one person is shown it (18 Dec 2026): null when they can't do its main job, else without the steps
// they can't follow. A tutorial or step may carry need(me, facts): me = the session, facts = what is switched off
// (lib/tutorial-facts.js). Step numbers and progress count the shown steps only.
export function forPerson(t, me, facts = {}) {
  if (!t || (t.need && !t.need(me, facts))) return null;
  const steps = t.steps.filter(s => !s.need || s.need(me, facts));
  return steps.length === t.steps.length ? t : { ...t, steps };
}

// Status of one tutorial for one person. A version bump in the data restarts unfinished progress.
export function statusOf(entry, t) {
  const total = t.steps.length;
  const e = entry && (entry.version || 1) === (t.version || 1) ? entry : (entry && entry.done ? { ...entry, step: 0 } : null);
  if (e && e.done) return { status: 'done', step: total, total, pct: 100 };
  const step = Math.max(0, Math.min(total - 1, Number(e && e.step) || 0));
  return { status: step > 0 ? 'progress' : 'new', step, total, pct: Math.round(step / total * 100) };
}

// Where a tutorial opens: the step after the last one reached, or the beginning to repeat a finished one.
export function resumeStep(entry, t) {
  const s = statusOf(entry, t);
  let i = s.status === 'progress' ? s.step : 0;
  // On a page an earlier Next opened (stay): start again from the step that opens it
  while (i > 0 && t.steps[i]?.stay) i -= 1;
  // Stopped inside a popup form (closed when the tour ended): go back to the step whose Next opens it
  const opener = t.steps.slice(0, i).map(x => !!x.clickOnNext).lastIndexOf(true);
  if (opener >= 0 && t.steps.slice(opener + 1, i + 1).some(x => x.closeOnBack)) i = opener;
  return i;
}

// The entry after the person moves past step index `index` (0-based). Never goes backwards; finishing marks done.
export function advance(entry, t, index, now = Date.now()) {
  const total = t.steps.length;
  const version = t.version || 1;
  const old = entry && (entry.version || 1) === version ? entry : (entry && entry.done ? { done: true, completedAt: entry.completedAt } : {});
  if (index >= total - 1) return { step: total, done: true, version, updatedAt: now, completedAt: old.completedAt || now };
  if (old.done) return { ...old, step: total, version, updatedAt: now };   // repeating a finished one keeps it finished
  return { step: Math.max(Number(old.step) || 0, index + 1), done: false, version, updatedAt: now };
}

// Two copies of the progress (this browser and Firestore): per tutorial, finished wins, then the furthest step.
export function mergeProgress(a = {}, b = {}) {
  const out = { ...a };
  for (const [id, e] of Object.entries(b || {})) {
    const x = out[id];
    if (!e || typeof e !== 'object') continue;
    if (!x) { out[id] = e; continue; }
    if ((x.version || 1) !== (e.version || 1)) { out[id] = (e.updatedAt || 0) > (x.updatedAt || 0) ? e : x; continue; }
    const done = !!(x.done || e.done);
    out[id] = { ...x, ...e, done, step: Math.max(Number(x.step) || 0, Number(e.step) || 0), updatedAt: Math.max(x.updatedAt || 0, e.updatedAt || 0),
      ...(done ? { completedAt: x.completedAt || e.completedAt || null } : {}) };
  }
  return out;
}

// Search: title, description, page route and department name.
export function matchesQuery(t, deptLabel, q) {
  const s = String(q || '').trim().toLowerCase();
  if (!s) return true;
  return [t.title, t.description, t.route, deptLabel].join(' ').toLowerCase().includes(s);
}

// One box around several boxes {x, y, w, h} (a step can light up more than one field). Empty list gives null.
export function unionRect(rects) {
  const list = (rects || []).filter(Boolean);
  if (!list.length) return null;
  const x = Math.min(...list.map(r => r.x)), y = Math.min(...list.map(r => r.y));
  return { x, y, w: Math.max(...list.map(r => r.x + r.w)) - x, h: Math.max(...list.map(r => r.y + r.h)) - y };
}

// Where the tooltip goes. rect = the highlighted area {x, y, w, h}; size = tooltip {w, h}; vp = viewport {w, h}.
// avoid = a bigger box the tooltip should not cover either (the popup form the field is in), or null. When there is
// no room outside it, the tooltip goes next to rect instead.
// Tries the preferred side, then the opposite, then the other two; if none fits, the side with the most room,
// pushed inside the screen. The arrow always points at the middle of rect.
// Returns { top, left, side, arrow } (arrow = px along the tooltip edge, or null).
const OPPOSITE = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
export function placeTooltip(rect, size, vp, prefer = 'bottom', gap = 14, margin = 12, avoid = null) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  if (!rect) return { top: Math.max(margin, (vp.h - size.h) / 2), left: Math.max(margin, (vp.w - size.w) / 2), side: 'center', arrow: null };
  const box = avoid ? unionRect([rect, avoid]) : rect;   // the tooltip goes outside this
  const room = {
    top: box.y - gap - margin,
    bottom: vp.h - (box.y + box.h) - gap - margin,
    left: box.x - gap - margin,
    right: vp.w - (box.x + box.w) - gap - margin
  };
  const need = { top: size.h, bottom: size.h, left: size.w, right: size.w };
  const p = OPPOSITE[prefer] ? prefer : 'bottom';
  const order = [p, OPPOSITE[p], ...['bottom', 'top', 'right', 'left'].filter(s => s !== p && s !== OPPOSITE[p])];
  const fits = order.find(s => room[s] >= need[s]);
  // No room around the popup (a very wide drawer): beside the field instead, inside the popup, still off the field
  if (!fits && avoid) return placeTooltip(rect, size, vp, prefer, gap, margin, null);
  const side = fits || order.slice().sort((a, b) => (room[b] - need[b]) - (room[a] - need[a]))[0];
  let top, left;
  if (side === 'top' || side === 'bottom') {
    left = clamp(rect.x + rect.w / 2 - size.w / 2, margin, Math.max(margin, vp.w - size.w - margin));
    top = side === 'bottom' ? box.y + box.h + gap : box.y - gap - size.h;
    top = clamp(top, margin, Math.max(margin, vp.h - size.h - margin));
  } else {
    top = clamp(rect.y + rect.h / 2 - size.h / 2, margin, Math.max(margin, vp.h - size.h - margin));
    left = side === 'right' ? box.x + box.w + gap : box.x - gap - size.w;
    left = clamp(left, margin, Math.max(margin, vp.w - size.w - margin));
  }
  const along = side === 'top' || side === 'bottom' ? rect.x + rect.w / 2 - left : rect.y + rect.h / 2 - top;
  const len = side === 'top' || side === 'bottom' ? size.w : size.h;
  return { top: Math.round(top), left: Math.round(left), side, arrow: Math.round(clamp(along, 18, len - 18)) };
}
