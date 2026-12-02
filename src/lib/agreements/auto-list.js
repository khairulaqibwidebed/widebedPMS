// lib/agreements/auto-list.js — Special Conditions that print themselves.
//
// Fields marked "Add to the numbered list" (by default every field named "Special Condition …") need no box on the
// page. When the agreement is made, the PDF's own text is read to find the "SPECIAL CONDITIONS" heading and the last
// numbered point under it (e.g. "5. No Pet allowed."). Each filled-in condition is then printed below it as 6, 7, 8…
// with the same indent, letter size and spacing. Empty conditions are skipped, so the numbers never have gaps.

export const LIST_HEADING = /^special\s+conditions?$/i;
export const BOTTOM_MARGIN = 60, TOP_MARGIN = 72;   // points; used when the list has to go on to a new page

// Field types that can be added to the list. A "List (add more)" field gives one point per box.
export const canList = f => !!f && ['text', 'textarea', 'list'].includes(f.type);
// Is this field added to the list? Ticked/unticked in the form builder; untouched = by its name
// ("Special Condition 1", or any list field with "condition" in its name).
export const isListField = f => canList(f) && (f.autoList ?? (f.type === 'list' ? /condition/i : /\bspecial\s+conditions?\b/i).test(String(f.label || '')));

// The conditions to print, in form order. A field already placed by hand on the page prints there instead.
export function listItems(fields, values, mappings = []) {
  const placed = new Set(mappings.map(m => m.fieldId));
  return fields
    .filter(f => isListField(f) && !placed.has(f.id))
    .flatMap(f => (Array.isArray(values[f.id]) ? values[f.id] : [values[f.id]]))
    .map(v => String(v ?? '').trim())
    .filter(Boolean);
}

// ---------- Reading the PDF's text ----------
// pages = [{ w, h, lines: [{ y, cells: [{ x, w, size, str }] }] }], lines top to bottom, cells left to right.
export async function readTextLines(doc) {
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const vp = page.getViewport({ scale: 1 });
    const items = (await page.getTextContent()).items.filter(it => String(it.str || '').trim());
    const lines = [];
    for (const it of items) {
      const [a, b, c, d, x, y] = it.transform;
      const size = Math.hypot(c, d) || Math.hypot(a, b) || it.height || 10;
      let line = lines.find(l => Math.abs(l.y - y) <= 2);
      if (!line) { line = { y, cells: [] }; lines.push(line); }
      line.cells.push({ x, w: it.width || 0, size, str: String(it.str) });
    }
    lines.sort((p, q) => q.y - p.y).forEach(l => l.cells.sort((p, q) => p.x - q.x));
    pages.push({ w: vp.width, h: vp.height, lines });
  }
  return pages;
}

const lineText = l => l.cells.map(c => c.str).join(' ').replace(/\s+/g, ' ').trim();
const median = a => { if (!a.length) return NaN; const s = [...a].sort((p, q) => p - q); return s[Math.floor(s.length / 2)]; };
const NUM = /^\s*(\d{1,3})[.)](\s*)(.*)$/;

// Where the next point goes. Returns null when there is no heading with numbered points under it.
// { page (1-based), numberX, textX, right, lastNumber, y (baseline of the next point), size, lineGap, itemGap, pageW, pageH }
export function findListSlot(pages) {
  let page = -1, start = -1;
  pages.forEach((p, pi) => p.lines.forEach((l, li) => { if (LIST_HEADING.test(lineText(l))) { page = pi; start = li; } }));   // the last heading wins (Schedule B is near the end)
  if (page < 0) return null;
  const { w: pageW, h: pageH, lines } = pages[page];

  // Points under the heading: a line starting with "1." etc. Following lines that line up with its text are its continuation.
  const items = [];
  for (const l of lines.slice(start + 1)) {
    const first = l.cells[0], m = NUM.exec(first.str);
    const cur = items[items.length - 1];
    if (m && (!cur || Math.abs(first.x - cur.numberX) < 6)) {
      let textX = l.cells[1]?.x;
      if (m[3]) textX = undefined;   // number and words in one piece: the indent comes from its next line
      items.push({ n: Number(m[1]), numberX: first.x, textX, size: first.size, lines: [l] });
    } else if (cur && first.x > cur.numberX + 4 && cur.lines[cur.lines.length - 1].y - l.y < cur.size * 2.2) {
      cur.lines.push(l);
      cur.textX ??= first.x;
    } else if (cur) break;   // something else starts (a signature block, another heading)
  }
  if (!items.length) return null;

  const last = items[items.length - 1];
  const size = median(items.map(i => i.size)) || 10;
  const gaps = items.flatMap(i => i.lines.slice(1).map((l, k) => i.lines[k].y - l.y));
  const lineGap = median(gaps) || size * 1.15;
  const between = items.slice(1).map((it, k) => items[k].lines[items[k].lines.length - 1].y - it.lines[0].y - lineGap).filter(g => g >= 0);
  const itemGap = Number.isFinite(median(between)) ? median(between) : lineGap * 0.8;
  const textX = median(items.map(i => i.textX).filter(Number.isFinite)) || last.numberX + size * 1.8;
  // Right edge: the widest line of the list, unless every point is short (then mirror the left margin).
  const ends = items.flatMap(i => i.lines.map(l => { const c = l.cells[l.cells.length - 1]; return c.x + c.w; }));
  const mirrored = pageW - last.numberX;
  const right = Math.max(...ends) - textX > (mirrored - textX) * 0.6 ? Math.max(...ends) : mirrored;

  return {
    page: page + 1, numberX: last.numberX, textX, right, lastNumber: last.n, size, lineGap, itemGap, pageW, pageH,
    y: last.lines[last.lines.length - 1].y - lineGap - itemGap
  };
}
