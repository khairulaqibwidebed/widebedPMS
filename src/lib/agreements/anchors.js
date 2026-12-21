// lib/agreements/anchors.js — keeps placed fields next to their printed words when the PDF changes.
//
// Before the PDF is swapped (Update from master, Replace PDF), every box gets an "anchor": the nearest printed words on
// its page (same row to its left first, else the closest line above it) and the box's distance from them in points.
// After the swap the same words are looked for in the new PDF and the box is moved by the same distance, so it follows
// the wording even when the text moved up or down, or onto another page.
import { readTextLines } from './auto-list.js';

const norm = s => String(s || '').toLowerCase().replace(/\s+/g, '').replace(/[:：.。,，()（）]/g, '');

// Printed words of every page as boxes in points from the top-left: [{ page, text, key, x, top, right, bottom }]
export async function textBoxes(doc) {
  const pages = await readTextLines(doc), out = [];
  pages.forEach((p, i) => p.lines.forEach(l => l.cells.forEach(c => {
    const key = norm(c.str);
    if (key.length < 2 || /^\d+[.)]?$/.test(key)) return;   // skip numbers like "1." – they repeat everywhere
    const top = p.h - l.y - c.size * 0.95;
    out.push({ page: i + 1, text: c.str.trim(), key, x: c.x, top, right: c.x + c.w, bottom: top + c.size * 1.2 });
  })));
  return out;
}

// The anchor of one box: { key, text, n (which copy of these words on the page), dx, dy }, or null.
function anchorOf(m, size, boxes) {
  const bx = m.x * size.w, by = m.y * size.h, bh = m.h * size.h;
  const onPage = boxes.filter(b => b.page === m.page);
  let best = null, score = Infinity;
  for (const b of onPage) {
    const sameRow = b.bottom > by - 2 && b.top < by + bh + 2;          // overlaps the box vertically
    const left = b.right <= bx + 4, above = b.bottom <= by + 2;
    if (!(sameRow && left) && !above) continue;                         // only words before the box
    const s = sameRow ? bx - b.right : (by - b.bottom) * 2 + Math.abs(bx - b.x) * 0.5 + 40;
    if (s < score) { score = s; best = b; }
  }
  if (!best || score > 260) return null;                                // nothing printed close enough
  const n = onPage.filter(b => b.key === best.key && (b.top < best.top || (b.top === best.top && b.x < best.x))).length;
  return { key: best.key, text: best.text, n, dx: bx - best.x, dy: by - best.top };
}

// Call with the OLD PDF before swapping. Returns Map(mappingId -> anchor).
export async function takeAnchors(oldDoc, mappings, pages) {
  const boxes = await textBoxes(oldDoc), out = new Map();
  for (const m of mappings) { const a = pages[m.page - 1] && anchorOf(m, pages[m.page - 1], boxes); if (a) out.set(m.id, a); }
  return out;
}

// Call with the NEW PDF after swapping. Moves the boxes (in place). Returns { moved, lost: [mappingId] }.
export async function followAnchors(newDoc, mappings, anchors, newPages) {
  const boxes = await textBoxes(newDoc), lost = [];
  let moved = 0;
  for (const m of mappings) {
    const a = anchors.get(m.id);
    if (!a) { lost.push(m.id); continue; }
    let hits = boxes.filter(b => b.key === a.key);
    if (!hits.length) hits = boxes.filter(b => b.key.length > 5 && (b.key.startsWith(a.key) || a.key.startsWith(b.key)));
    if (!hits.length) { lost.push(m.id); continue; }
    // Same copy number on the nearest page (the wording can push a section onto the next page).
    const byPage = hits.filter(h => h.page === m.page);
    const hit = byPage[a.n] || byPage[byPage.length - 1] || hits.sort((p, q) => Math.abs(p.page - m.page) - Math.abs(q.page - m.page))[0];
    const size = newPages[hit.page - 1];
    const w = m.w, h = m.h;                                             // keep the size
    m.page = hit.page;
    m.x = Math.min(Math.max((hit.x + a.dx) / size.w, 0), 1 - w);
    m.y = Math.min(Math.max((hit.top + a.dy) / size.h, 0), 1 - h);
    moved++;
  }
  return { moved, lost };
}
