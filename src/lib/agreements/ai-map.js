// lib/agreements/ai-map.js — asks /api/agreement-map (Gemini) where fields should go, and turns the answer into mappings.
// Fields go to the AI as short codes (F1, F2…) instead of their long ids, so a mistyped id can't lose a placement.
import { auth } from '@/lib/firebase.js';
import { readTextLines } from './auto-list.js';
import { newId } from './fields.js';

const PER_CALL = 4;   // pages per request: keeps each request well under Vercel's 4.5 MB body limit

async function pageImage(doc, n) {
  const page = await doc.getPage(n), vp1 = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: 1100 / vp1.width });
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(vp.width), height: Math.round(vp.height) });
  await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
  return canvas.toDataURL('image/jpeg', 0.75).split(',')[1];
}

// fields = the fields to place; pageNums = which pages to look at (default all).
// onProgress({ phase: 'read', page, done, total }) while each page is read, then
// onProgress({ phase: 'ask', done, total, waiting: [page numbers still with the AI] }) as each part comes back.
// Returns { list: suggested mappings (each with .ai = { confidence, reason }), answered, unmatched }.
export async function suggestPlacements(doc, pages, fields, pageNums, onProgress = () => {}) {
  if (!auth.currentUser) throw new Error('Sign in again to use auto-place.');
  const nums = pageNums?.length ? pageNums : pages.map((_, i) => i + 1);
  onProgress({ phase: 'read', page: nums[0], done: 0, total: nums.length });
  const lines = await readTextLines(doc);
  const code = new Map(), back = new Map();
  fields.forEach((f, i) => { code.set(f.id, 'F' + (i + 1)); back.set('F' + (i + 1), f.id); });
  const payloadFields = fields.map(f => ({ id: code.get(f.id), label: f.label, type: f.type, options: f.options || [], help: f.help || '' }));
  // Read the pages one by one (picture + words), so the designer can count them
  const read = new Map();
  for (const [k, n] of nums.entries()) {
    onProgress({ phase: 'read', page: n, done: k, total: nums.length });
    read.set(n, { n, w: pages[n - 1].w, h: pages[n - 1].h, image: await pageImage(doc, n),
      text: lines[n - 1].lines.flatMap(l => l.cells.map(c => ({ s: c.str, x: Math.round(c.x), y: Math.round(lines[n - 1].h - l.y - c.size * 0.95), w: Math.round(c.w) }))) });
  }
  const token = await auth.currentUser.getIdToken();
  const batches = [];
  for (let i = 0; i < nums.length; i += PER_CALL) batches.push(nums.slice(i, i + PER_CALL));
  const waiting = new Set(nums);
  let back_ = 0;
  onProgress({ phase: 'ask', done: 0, total: batches.length, waiting: [...waiting] });
  const results = await Promise.all(batches.map(async group => {
    const body = { fields: payloadFields, pages: group.map(n => read.get(n)) };
    const r = await fetch('/api/agreement-map', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || (r.status === 404 ? 'Auto-place only works on the live site.' : `Auto-place failed (${r.status}).`));
    group.forEach(n => waiting.delete(n));
    onProgress({ phase: 'ask', done: ++back_, total: batches.length, waiting: [...waiting] });
    return j;
  }));
  return toMappings(results, back, pages);
}

// Server answers -> mappings (pure, tested). back = Map(code -> fieldId).
export function toMappings(results, back, pages) {
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  const answered = results.reduce((s, j) => s + (j.answered || 0), 0);
  const list = [];
  let unmatched = 0;
  for (const p of results.flatMap(j => j.placements || [])) {
    const fieldId = back.get(String(p.fieldId || '').trim().toUpperCase()), s = pages[Number(p.page) - 1];
    if (!fieldId || !s) { unmatched++; continue; }
    const w = clamp(p.w / s.w, 4 / s.w, 1), h = clamp(p.h / s.h, 4 / s.h, 1);
    list.push({ id: newId('m_'), fieldId, page: Number(p.page), x: clamp(p.x / s.w, 0, 1 - w), y: clamp(p.y / s.h, 0, 1 - h), w, h,
      font: 'Helvetica', size: 10, color: '#000000', align: p.mark ? 'center' : 'left', multiline: !!p.multiline,
      mark: p.mark || '', matchValue: p.matchValue || '', ai: { confidence: Number(p.confidence) || 0, reason: p.reason || '' } });
  }
  return { list, answered, unmatched };
}

// Puts the AI's boxes in: a field the AI placed loses its old boxes (the new ones keep the old font, size and colour);
// a field it didn't place, or placed with low confidence, keeps its old boxes.
// A new box takes over an old box's id where it can, so the screen slides that box to its new spot.
// Returns { mappings, placedFields, newIds, moved, added, kept, removed, tags: { fieldId: 'move'|'new'|'kept' } }.
export function applyPlacements(mappings, list, minConfidence = 0.4) {
  const good = list.filter(s => s.ai.confidence >= minConfidence);
  const byField = new Map();
  for (const s of good) { if (!byField.has(s.fieldId)) byField.set(s.fieldId, []); byField.get(s.fieldId).push(s); }
  const out = mappings.filter(m => !byField.has(m.fieldId));
  const newIds = [], tags = {};
  let moved = 0, added = 0, removed = 0;
  const near = (a, b) => a.page === b.page && Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.006;
  for (const [fieldId, boxes] of byField) {
    const olds = mappings.filter(m => m.fieldId === fieldId);
    const style = olds.find(m => !m.mark);
    let changed = false;
    boxes.forEach(({ ai: _, ...b }, i) => {
      const old = olds[i];
      if (style && !b.mark) Object.assign(b, { font: style.font, size: style.size, color: style.color });
      if (old) { b.id = old.id; if (!near(old, b)) { moved++; changed = true; } }
      else { added++; changed = true; }
      out.push(b); newIds.push(b.id);
    });
    removed += Math.max(0, olds.length - boxes.length);
    tags[fieldId] = !olds.length ? 'new' : changed ? 'move' : 'kept';
  }
  const keptFields = [...new Set(mappings.filter(m => !byField.has(m.fieldId)).map(m => m.fieldId))];
  keptFields.forEach(id => { tags[id] = 'kept'; });
  const kept = mappings.filter(m => !byField.has(m.fieldId)).length;
  return { mappings: out, placedFields: byField.size, newIds, moved, added, kept, removed, tags };
}
