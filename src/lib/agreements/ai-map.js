// lib/agreements/ai-map.js — asks /api/agreement-map where fields should go, and turns the answer into mappings.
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

// fields = the fields to place; pageNums = which pages to look at (default all). Returns suggested mappings.
export async function suggestPlacements(doc, pages, fields, pageNums) {
  const lines = await readTextLines(doc);
  const nums = pageNums?.length ? pageNums : pages.map((_, i) => i + 1);
  const payloadFields = fields.map(f => ({ id: f.id, label: f.label, type: f.type, options: f.options || [] }));
  if (!auth.currentUser) throw new Error('Sign in again to use auto-place.');
  const token = await auth.currentUser.getIdToken();
  const batches = [];
  for (let i = 0; i < nums.length; i += PER_CALL) batches.push(nums.slice(i, i + PER_CALL));
  const results = await Promise.all(batches.map(async group => {
    const body = { fields: payloadFields, pages: await Promise.all(group.map(async n => ({
      n, w: pages[n - 1].w, h: pages[n - 1].h, image: await pageImage(doc, n),
      text: lines[n - 1].lines.flatMap(l => l.cells.map(c => ({ s: c.str, x: Math.round(c.x), y: Math.round(lines[n - 1].h - l.y - c.size * 0.95), w: Math.round(c.w) })))
    }))) };
    const r = await fetch('/api/agreement-map', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || (r.status === 404 ? 'Auto-place only works on the live site.' : `Auto-place failed (${r.status}).`));
    return j.placements;
  }));
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  return results.flat().map(p => {
    const s = pages[p.page - 1], w = clamp(p.w / s.w, 4 / s.w, 1), h = clamp(p.h / s.h, 4 / s.h, 1);
    return { id: newId('m_'), fieldId: p.fieldId, page: p.page, x: clamp(p.x / s.w, 0, 1 - w), y: clamp(p.y / s.h, 0, 1 - h), w, h,
      font: 'Helvetica', size: 10, color: '#000000', align: p.mark ? 'center' : 'left', multiline: !!p.multiline,
      mark: p.mark || '', matchValue: p.matchValue || '', ai: { confidence: p.confidence, reason: p.reason } };
  });
}
