// lib/inventory-upload.js — reading any spreadsheet or PDF for Inventory > Bulk upload (30 Nov 2026).
// No Firestore here (lib/inventory.js importUpload saves). Works with our template and with other layouts, e.g. a supplier or
// owner quotation: a letterhead first, the heading row further down, sections such as "1) Beddings", an item split into sizes
// ("Bedsheet" then "- King"), Subtotal / Total rows, and columns with no heading ("COST" on the row below).
//
//   readFile(file)                -> [{ name, aoa }]            (xlsx / xls / csv / pdf)
//   findTable(aoa)                -> { headerRow, columns, sections } | null
//   guessMap(columns, stores)     -> { fieldKey: colId | '' } and how sure each guess is
//   extractRows(sheets, map, opts)-> the rows to check (lib/inventory.js checkRows)

// Our fields and the headings that mean them (first = strongest). A store room's stock is `stock:<storeId>`.
export const FIELDS = [
  { key: 'code', label: 'Code', alias: ['code', 'item code', 'sku', 'item no', 'part no', 'stock code'] },
  { key: 'name', label: 'Name', required: true, alias: ['name', 'item name', 'item', 'description', 'description of items', 'product', 'product name', 'particulars', 'items'] },
  { key: 'category', label: 'Category', alias: ['category', 'type', 'group', 'section'] },
  { key: 'unit', label: 'Counted by', alias: ['counted by', 'unit', 'uom', 'unit of measure', 'units'] },
  { key: 'min', label: 'Low stock below', alias: ['low stock below', 'min', 'minimum', 'reorder level', 'reorder point', 'min stock', 'minimum stock'] },
  { key: 'borrowable', label: 'Borrowable (Y/N)', alias: ['borrowable (y/n)', 'borrowable', 'returnable'] },
  { key: 'cost', label: 'Price we pay (RM)', alias: ['price we pay (rm)', 'unit cost (rm)', 'unit cost', 'cost', 'cost price', 'purchase price', 'buying price', 'cost (rm)', 'price (rm)', 'unit price rm', 'unit price (rm)', 'unit price', 'price', 'rate'] }
];
const STOCK_ALIAS = ['stock', 'qty', 'quantity', 'on hand', 'qty on hand', 'balance', 'stock today', 'opening stock'];
// Headings we know but never import (they still help find the heading row)
const OTHER_HEADS = ['no', 'no.', 'total', 'total rm', 'amount', 'margin', 'remarks', 'subtotal'];

export const norm = s => String(s ?? '').toLowerCase().replace(/[　-鿿]+/g, ' ').replace(/[^a-z0-9()/ ]+/g, ' ').replace(/\s+/g, ' ').trim();
export const letterOf = i => { let s = ''; i++; while (i) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };
const ALL_ALIAS = new Set([...FIELDS.flatMap(f => f.alias), ...STOCK_ALIAS, ...OTHER_HEADS]);
const isNum = v => v !== '' && v != null && Number.isFinite(Number(String(v).replace(/,/g, '').replace(/^rm\s*/i, '')));
export const toNum = v => { if (v === '' || v == null) return null; const n = Number(String(v).replace(/,/g, '').replace(/rm/ig, '').trim()); return Number.isFinite(n) ? n : NaN; };
const text = v => String(v ?? '').replace(/\s+/g, ' ').trim();

// ---------- Reading ----------
export async function readFile(file) {
  if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') return [{ name: file.name.replace(/\.pdf$/i, ''), aoa: await pdfTable(file) }];
  const X = await import('xlsx');
  const wb = X.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' });
  return wb.SheetNames.map(name => ({ name, aoa: X.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '', raw: true, blankrows: true }) }));
}

// A PDF's text laid out as rows and columns: lines by height, columns where many lines start text at the same place.
async function pdfTable(file) {
  const [{ loadPdfJs }, { pdfLines }] = await Promise.all([import('@/lib/agreements/pdf.js'), import('@/lib/ezee-files.js')]);
  const lines = await pdfLines(await loadPdfJs(), new Uint8Array(await file.arrayBuffer()));
  if (!lines.length) throw new Error('This PDF has no text in it (it is a scanned picture). Export the list to Excel and upload that instead.');
  const xs = lines.flatMap(l => l.map(c => c.x)).sort((a, b) => a - b);
  const starts = [];
  xs.forEach(x => { if (!starts.length || x - starts[starts.length - 1].x > 14) starts.push({ x, n: 1 }); else starts[starts.length - 1].n++; });
  const cols = starts.filter(s => s.n >= Math.max(2, lines.length * 0.04)).map(s => s.x);
  if (!cols.length) cols.push(xs[0]);
  return lines.map(l => {
    const row = new Array(cols.length).fill('');
    l.forEach(c => {
      let i = 0; while (i + 1 < cols.length && cols[i + 1] <= c.x + 4) i++;
      row[i] = row[i] ? `${row[i]} ${c.str}` : c.str;
    });
    return row;
  });
}

// ---------- The table in a sheet ----------
const headScore = row => (row || []).filter(v => ALL_ALIAS.has(norm(v))).length;
const SECTION = /^\s*(\d{1,2})\s*[).]\s*(.{2,60})$/;
export const SKIP = /^(sub\s*total|total|remarks?\b|size\s*:|note\s*:|prepared by|signature)/i;
// The item list is over (a quotation's summary, totals and bank details come after it)
const END = /^(order confirmation|summary|grand total|terms( and|\s*&)? conditions|bank details|payment terms)\b/i;

// Finds the heading row (the first with 2+ known headings in the first 80 rows) and the columns that hold data.
export function findTable(aoa) {
  let headerRow = -1, best = 1;
  for (let i = 0; i < Math.min(aoa.length, 80); i++) { const s = headScore(aoa[i]); if (s > best) { best = s; headerRow = i; if (s >= 4) break; } }
  if (headerRow < 0) return null;
  const head = aoa[headerRow], below = aoa[headerRow + 1] || [], data = aoa.slice(headerRow + 1);
  const width = Math.max(head.length, ...data.slice(0, 200).map(r => r.length));
  const columns = [];
  for (let i = 0; i < width; i++) {
    const vals = data.map(r => r[i]).filter(v => text(v) !== '');
    if (!vals.length && !text(head[i])) continue;
    let label = text(head[i]);
    // No heading: use a word on the row below (e.g. COST), else the column letter
    if (!label && text(below[i]) && !isNum(below[i])) label = text(below[i]);
    columns.push({ index: i, letter: letterOf(i), label: label || `Column ${letterOf(i)}`, named: !!label, id: label ? `h:${norm(label)}` : `c:${letterOf(i)}`,
      samples: vals.filter(v => !ALL_ALIAS.has(norm(v)) && !SECTION.test(text(v))).slice(0, 3).map(v => (isNum(v) ? String(+Number(String(v).replace(/,/g, '')).toFixed(2)) : text(v).slice(0, 30))) });
  }
  // A section title just above the heading row ("1) Beddings" on the row before "No | Description | ...") starts the first section
  let firstSection = '';
  for (let i = headerRow - 1; i >= Math.max(0, headerRow - 3) && !firstSection; i--) firstSection = sectionOf(aoa[i]);
  const sections = [firstSection, ...data.map(r => sectionOf(r))].filter(Boolean);
  return { headerRow, columns, firstSection, sections: [...new Set(sections)] };
}
// "1) Beddings" / "2.  Electrical Appliances" on a row of its own -> "Beddings"
function sectionOf(row) {
  const cells = (row || []).map(text).filter(Boolean);
  if (!cells.length || cells.length > 2 || cells.some(isNum)) return '';
  const m = SECTION.exec(cells.join(' '));
  return m ? m[2].trim() : '';
}

// ---------- Matching our fields to the file's columns ----------
function score(field, label) {
  const n = norm(label);
  if (!n) return 0;
  const exact = field.alias.indexOf(n);
  if (exact >= 0) return 100 - exact;
  const part = field.alias.findIndex(a => a.length > 2 && (n.includes(a) || a.includes(n)) && n.length > 2);
  return part >= 0 ? 50 - part : 0;
}
// map: { name: colId, cost: colId, 'stock:hq': colId, ... }; sure: { key: 'matched' | 'guessed' }
export function guessMap(columns, stores) {
  const fields = [...FIELDS, ...stores.map((s, i) => ({ key: `stock:${s.id}`, alias: [norm(s.name), ...(i === 0 ? STOCK_ALIAS : [])] }))];
  const pairs = [];
  // A column whose heading is exactly one of our headings (e.g. "Unit Price RM") is never a partial guess for another field
  const exactCols = new Set(columns.filter(c => fields.some(f => score(f, c.label) >= 90)).map(c => c.id));
  fields.forEach(f => columns.forEach(c => { const s = score(f, c.label); if (s && (s >= 90 || !exactCols.has(c.id))) pairs.push({ f: f.key, c: c.id, s }); }));
  pairs.sort((a, b) => b.s - a.s);
  const map = {}, sure = {}, used = new Set();
  pairs.forEach(p => { if (map[p.f] || used.has(p.c)) return; map[p.f] = p.c; used.add(p.c); sure[p.f] = p.s >= 100 - 3 ? 'matched' : 'guessed'; });
  // Two price-like columns side by side (cost + selling price): an unnamed column labelled COST wins; the other is left out
  fields.forEach(f => { if (!map[f.key]) map[f.key] = ''; });
  return { map, sure };
}
// Problems with a map: a column used twice, the name not picked
export function mapProblems(map) {
  const out = [], seen = {};
  Object.entries(map).forEach(([k, c]) => { if (c) (seen[c] ||= []).push(k); });
  Object.values(seen).filter(ks => ks.length > 1).forEach(ks => out.push({ keys: ks, text: 'is matched to more than one field' }));
  if (!map.name) out.push({ keys: ['name'], text: 'Pick the column that holds the item name' });
  return out;
}

// ---------- Rows ----------
// The columns a sheet uses for each field: the map picked on screen (made from the first sheet); a field whose column isn't
// in this sheet (another layout, e.g. "PRICE (RM)" instead of "COST") takes this sheet's own best guess.
// Returns { fieldKey: { index, label, from: 'map' | 'guess' } }
export function sheetColumns(table, map, stores) {
  const own = guessMap(table.columns, stores).map, out = {};
  Object.keys(map).forEach(k => {
    const id = map[k];
    let c = id ? table.columns.find(x => x.id === id) : null, from = 'map';
    if (!c && id) { c = table.columns.find(x => x.id === own[k]); from = 'guess'; }
    out[k] = c ? { index: c.index, label: c.label, from } : { index: -1, label: '', from: '' };
  });
  return out;
}

// sheets = [{ name, aoa, table }] (the ones ticked); map from guessMap (edited); opts = { catSource: 'column' | 'section' | 'one', oneCat, stores }
export function extractRows(sheets, map, opts = {}) {
  const out = [];
  for (const sh of sheets) {
    const t = sh.table; if (!t) continue;
    const cols = sheetColumns(t, map, opts.stores || []);
    const idx = {}; Object.keys(cols).forEach(k => { idx[k] = cols[k].index; });
    const get = (r, k) => (idx[k] >= 0 ? r[idx[k]] : '');
    let section = t.firstSection || '', parent = '';
    const rows = sh.aoa;
    for (let i = t.headerRow + 1; i < rows.length; i++) {
      const r = rows[i] || [];
      if (r.some(v => END.test(text(v)))) break;
      const sec = sectionOf(r);
      if (sec) { section = sec; parent = ''; continue; }
      if (headScore(r) >= 2) continue;                       // the heading repeated for the next section
      let name = text(get(r, 'name'));
      if (!name || SKIP.test(name) || ALL_ALIAS.has(norm(name))) continue;
      // A second heading line ("Bedding, Linen & Soft Touches | COST"): a heading word where a number should be
      if (['cost', 'min'].some(k => ALL_ALIAS.has(norm(get(r, k))))) continue;
      const stockKeys = Object.keys(map).filter(k => k.startsWith('stock:') && idx[k] >= 0);
      const hasNumbers = ['cost', 'min'].some(k => text(get(r, k))) || stockKeys.some(k => text(r[idx[k]]));
      const variant = /^[-–•*]+\s*/.test(name);
      if (!variant && !hasNumbers) {
        // "Bedsheet" with its sizes on the next rows ("- King"): a parent, not an item
        const next = rows.slice(i + 1).find(x => text((x || [])[idx.name]));
        if (next && /^[-–•*]/.test(text(next[idx.name]))) { parent = name; continue; }
      }
      if (variant) name = parent ? `${parent} - ${name.replace(/^[-–•*]+\s*/, '').replace(/^\*+/, '')}` : name.replace(/^[-–•*]+\s*/, '');
      else parent = '';
      const stock = {};
      stockKeys.forEach(k => { stock[k.slice(6)] = get(r, k); });
      out.push({
        sheet: sh.name, n: i + 1, code: text(get(r, 'code')).toUpperCase(), name: name.slice(0, 120),
        category: opts.catSource === 'section' ? (section || opts.oneCat || '') : opts.catSource === 'one' ? (opts.oneCat || '') : text(get(r, 'category')) || opts.oneCat || '',
        unit: text(get(r, 'unit')), min: get(r, 'min'), borrowable: get(r, 'borrowable'), cost: get(r, 'cost'), stock
      });
    }
  }
  return out;
}
