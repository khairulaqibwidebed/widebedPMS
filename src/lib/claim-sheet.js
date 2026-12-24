// 15 Dec 2026 (Khairul): a claim as the company's Excel "Staff Claim Form", filled in and ready to print.
// Template: public/templates/staff-claim.xlsx, made from "Company Expenses Claim Form.xlsx" (original in
// ../_backups/2026-12-15/claim-excel/): only the Staff Claim sheet, sample data removed, text kept in the cells, three extra
// cell styles (98 cost, 99 purpose wrapped, 100 text wrapped,
// 101 and 102 dates as dd/mm/yyyy whatever the PC's setting, 103 unused). Column M is 17 wide (10.66 in the original) so the account number fits). Rows 7 to 12 of the template are the expense rows (12 is the
// closing row); more than 5 expenses push everything under them down. Rows 28 to 35 are the supplier / TIN list, grown the same way.
// claimSheet(c) gives the values (also drawn by ClaimSheetDialog.vue as the preview); claimXlsx(c) gives the .xlsx file.
import { COST_OF, ORIGINS, UNDER, TYPES } from '@/lib/claims.js';
import { readZip, writeZip, zipText } from '@/lib/zip-lite.js';
import { safeFileName } from '@/lib/agreements/bytes.js';

const isDay = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const toDay = t => {
  const d = t?.toDate ? t.toDate() : t instanceof Date ? t : null;
  if (!d) return '';
  const my = new Date(d.getTime() + 8 * 3600e3);   // Malaysia time
  return my.toISOString().slice(0, 10);
};
export const dmy = s => (isDay(s) ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '');
const num = v => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Math.round(Number(v) * 100) / 100);

// -> { ref, company, name, ic, holder, account, bank, rows: [...], total, suppliers: [{ name, tin }], preparedBy, preparedOn, approvedBy, approvedOn }
export function claimSheet(c) {
  const p = c.payee || {};
  const items = c.items?.length ? c.items
    : [{ date: c.date, supplier: '', description: c.description || '', purpose: TYPES[c.type] || '', amount: c.amount, old: true }];   // claims sent before 14 Dec
  const rows = items.map(x => ({
    date: isDay(x.date) ? x.date : '',
    supplier: x.supplier || '',
    einvoice: x.old ? '' : x.einvoice ? 'Yes' : 'No',
    under: x.einvoice ? UNDER[x.einvoiceUnder] || '' : '',
    einvoiceDate: x.einvoice && isDay(x.einvoiceDate) ? x.einvoiceDate : '',
    origin: ORIGINS[x.origin] || '',
    invoiceNo: x.invoiceNo || '',
    description: x.description || '',
    unit: x.unit || '',
    cost: COST_OF[x.cost] || num(x.cost) || null,   // Owner or Tenant; an amount on older claims; empty when neither
    purpose: x.purpose || '',
    amount: num(x.amount) || 0,
  }));
  const suppliers = [];
  for (const x of items) {
    // 16 Dec 2026 (Khairul): only e-Invoice suppliers with a TIN, once each
    const name = String(x.supplier || '').trim(), tin = x.einvoice ? String(x.tin || '').trim() : '';
    if (name && tin && !suppliers.some(s => s.name.toLowerCase() === name.toLowerCase())) suppliers.push({ name, tin });
  }
  const hist = Array.isArray(c.history) ? c.history : [];
  const sent = hist.find(h => h.action === 'submitted'), ok = [...hist].reverse().find(h => h.action === 'approved');
  return {
    ref: c.ref || '', company: c.company || '', name: c.name || '', ic: p.ic || '', holder: p.holder || '', account: p.account || '', bank: p.bank || '',
    rows, total: Math.round(rows.reduce((t, r) => t + r.amount, 0) * 100) / 100, suppliers,
    preparedBy: c.name || '', preparedOn: toDay(c.createdAt) || toDay(sent?.at),
    approvedBy: c.approvedByName || ok?.byName || '', approvedOn: toDay(c.approvedAt) || toDay(ok?.at),
  };
}

export const claimFileName = c => safeFileName(`Staff Claim ${c.ref || ''} ${c.name || ''}`) + '.xlsx';

// ---------- several claims as one form (18 Dec 2026) ----------
const refNo = r => +(/\d+$/.exec(r || '') || [0])[0];
// "CL-0009 to CL-0011, CL-0015": a run of three or more is shortened
function refList(refs) {
  const out = [];
  for (let i = 0, j; i < refs.length; i = j) {
    for (j = i + 1; j < refs.length && refNo(refs[j]) === refNo(refs[j - 1]) + 1; j++);
    out.push(...(j - i > 2 ? [`${refs[i]} to ${refs[j - 1]}`] : refs.slice(i, j)));
  }
  return out.join(', ');
}
// -> one claimSheet() per person, company and payment details (the header holds only one of each), expenses in claim number
// order. Each also has count (how many claims) and tab (its Excel tab name).
export function claimSheets(claims) {
  const groups = new Map();
  for (const c of [...claims].sort((a, b) => refNo(a.ref) - refNo(b.ref))) {
    const p = c.payee || {}, key = JSON.stringify([c.uid || c.name, c.company || '', p.ic || '', p.holder || '', p.account || '', p.bank || '']);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(claimSheet(c));
  }
  const used = new Set();
  return [...groups.values()].map(list => {
    const rows = list.flatMap(m => m.rows), suppliers = [];
    for (const x of list.flatMap(m => m.suppliers)) if (!suppliers.some(y => y.name.toLowerCase() === x.name.toLowerCase())) suppliers.push(x);
    const base = groups.size === 1 ? 'Staff Claim' : (String(list[0].name).replace(/[\\/?*[\]:"]/g, ' ').replace(/^'+|'+$/g, '').trim().slice(0, 26) || 'Staff Claim');
    let tab = base;
    for (let n = 2; used.has(tab.toLowerCase()); n++) tab = `${base} (${n})`;
    used.add(tab.toLowerCase());
    return {
      ...list[0], ref: refList(list.map(m => m.ref).filter(Boolean)), rows, suppliers, tab, count: list.length,
      total: Math.round(rows.reduce((t, r) => t + r.amount, 0) * 100) / 100,
      preparedOn: list.map(m => m.preparedOn).filter(Boolean).sort().pop() || '',
    };
  });
}
export const claimsFileName = claims => {
  if (claims.length === 1) return claimFileName(claims[0]);
  const names = [...new Set(claims.map(c => c.name || ''))];
  return safeFileName(`Staff Claim ${names.length === 1 ? names[0] : ''} (${claims.length} claims)`) + '.xlsx';
};

// ---------- the .xlsx ----------
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const serial = iso => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5) + 25569;
const cStr = (r, s, t) => (t === '' || t == null ? `<c r="${r}" s="${s}"/>` : `<c r="${r}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(t)}</t></is></c>`);
const cNum = (r, s, n) => (n == null ? `<c r="${r}" s="${s}"/>` : `<c r="${r}" s="${s}"><v>${n}</v></c>`);
const cDay = (r, s, iso) => (isDay(iso) ? cNum(r, s, serial(iso)) : `<c r="${r}" s="${s}"/>`);

// Put a cell into a template row (the cell must already be there, as in the template)
function setCell(row, ref, xml) {
  const re = new RegExp(`<c r="${ref}"(?: [^>]*?)?(?:/>|>[\\s\\S]*?</c>)`);
  if (!re.test(row)) throw new Error(`Template cell ${ref} is missing.`);
  return row.replace(re, xml);
}
// Move a template row down by d rows
const shift = (row, d) => (d ? row.replace(/<row r="(\d+)"/, (_, n) => `<row r="${+n + d}"`).replace(/ r="([A-Z]+)(\d+)"/g, (_, c, n) => ` r="${c}${+n + d}"`) : row);
// Roughly how many lines a wrapped cell needs (Calibri 11 at the column's width)
const lines = (t, w) => Math.max(1, ...String(t || '').split('\n').map(l => Math.ceil((l.length * 1.08) / w) || 1));

// The template's one sheet filled with a claimSheet() -> { xml, last (its last row) }
function fillSheet(sheet, m) {
  const rows = new Map();
  for (const x of sheet.matchAll(/<row r="(\d+)"[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g)) rows.set(+x[1], x[0]);
  const N = Math.max(5, m.rows.length), d = N - 5, S = Math.max(8, m.suppliers.length);

  // Header (rows 1 to 3) and the claim no. under the title
  let r1 = rows.get(1), r2 = rows.get(2), r3 = rows.get(3);
  r1 = setCell(r1, 'C1', cStr('C1', 58, `: ${m.company}`)); r1 = setCell(r1, 'M1', cStr('M1', 63, m.holder));
  r2 = setCell(r2, 'C2', cStr('C2', 58, `: ${m.name}`)); r2 = setCell(r2, 'M2', cStr('M2', 63, m.account));
  r2 = setCell(r2, 'H2', cStr('H2', 64, m.ref ? `Claim no. ${m.ref}` : ''));
  r3 = setCell(r3, 'C3', cStr('C3', 58, `: ${m.ic}`)); r3 = setCell(r3, 'M3', cStr('M3', 63, m.bank));

  // Expense rows: 7 .. 6+N, then the closing row and the total
  const items = [];
  for (let i = 0; i < N; i++) {
    const r = 7 + i, x = m.rows[i];
    const h = x ? Math.max(15.75, 15 * Math.max(lines(x.supplier, 31), lines(x.description, 32), lines(x.purpose, 31), lines(x.invoiceNo, 24)) + 1.5) : 15.75;
    items.push(`<row r="${r}" spans="1:13" ht="${h}" customHeight="1" x14ac:dyDescent="0.3">` + [
      cNum(`A${r}`, 48, i + 1),
      cDay(`B${r}`, 101, x?.date), cStr(`C${r}`, 92, x?.supplier), cStr(`D${r}`, 80, x?.einvoice), cStr(`E${r}`, 88, x?.under),
      cDay(`F${r}`, 101, x?.einvoiceDate), cStr(`G${r}`, 88, x?.origin), cStr(`H${r}`, 100, x?.invoiceNo), cStr(`I${r}`, 92, x?.description),
      cStr(`J${r}`, 85, x?.unit), typeof x?.cost === 'string' ? cStr(`K${r}`, 98, x.cost) : cNum(`K${r}`, 98, x?.cost ?? null), cStr(`L${r}`, 99, x?.purpose), cNum(`M${r}`, 53, x ? x.amount : null),
    ].join('') + '</row>');
  }
  const closing = shift(rows.get(12), d);
  let total = shift(rows.get(13), d);
  total = setCell(total, `M${13 + d}`, `<c r="M${13 + d}" s="70"><f>SUM(M7:M${12 + d})</f><v>${m.total}</v></c>`);

  // Notes, prepared / approved (rows 14 to 27)
  const mid = [];
  for (let r = 14; r <= 27; r++) {
    let row = rows.get(r);
    if (!row) continue;
    if (r === 21) { row = setCell(row, 'J21', cStr('J21', 89, m.preparedBy)); }   // Approved by and its date stay empty, signed by hand (Khairul, 15 Dec)
    if (r === 22) { row = setCell(row, 'J22', cDay('J22', 102, m.preparedOn)); }
    mid.push(shift(row, d));
  }

  // Supplier / TIN list: from row 28 (+d), 8 rows at least
  const sup = [], merges = [];
  for (let i = 0; i < S; i++) {
    const r = 28 + d + i, x = m.suppliers[i];
    sup.push(`<row r="${r}" spans="1:13" ht="22.5" customHeight="1" x14ac:dyDescent="0.3">` +
      cNum(`A${r}`, 41, i + 1) + cStr(`B${r}`, 93, x?.name) + `<c r="C${r}" s="94"/>` + cStr(`D${r}`, 95, x?.tin) + `<c r="E${r}" s="96"/></row>`);
    merges.push(`<mergeCell ref="B${r}:C${r}"/>`, `<mergeCell ref="D${r}:E${r}"/>`);
  }
  const last = 28 + d + S - 1;

  const data = [r1, r2, r3, rows.get(4), rows.get(5), rows.get(6), ...items, closing, total, ...mid, ...sup].join('');
  sheet = sheet.replace(/<sheetData>[\s\S]*<\/sheetData>/, `<sheetData>${data}</sheetData>`)
    .replace(/<mergeCells[^>]*>[\s\S]*?<\/mergeCells>/, `<mergeCells count="${merges.length}">${merges.join('')}</mergeCells>`)
    .replace(/<dimension ref="[^"]*"\/>/, `<dimension ref="A1:Q${last}"/>`)
    .replace(/<pageSetup ([^>]*?)\/>/, (_, a) => `<pageSetup ${a.replace(/ fitTo(Width|Height)="\d+"/g, '')} fitToWidth="1" fitToHeight="0"/>`);   // one page wide, more pages for long claims
  return { xml: sheet, last };
}

// claims -> one workbook, a tab per claimSheets() entry
export async function claimXlsx(claims) {
  const list = claimSheets([].concat(claims));
  const res = await fetch('/templates/staff-claim.xlsx');
  if (!res.ok) throw new Error('The claim form template could not be loaded. Refresh the page and try again.');
  const files = await readZip(await res.arrayBuffer());
  const template = zipText(files, 'xl/worksheets/sheet1.xml');
  const tabs = [], names = [], rels = [], types = [];
  list.forEach((m, i) => {
    const n = i + 1, { xml, last } = fillSheet(template, m), tab = esc(m.tab), id = i ? `rIdSheet${n}` : 'rId1';
    // Only the first tab is selected, and two sheets may not share an id
    files.set(`xl/worksheets/sheet${n}.xml`, i ? xml.replace(' tabSelected="1"', '').replace(/ xr:uid="[^"]*"/, '') : xml);
    tabs.push(`<sheet name="${tab}" sheetId="${n}" r:id="${id}"/>`);
    names.push(`<definedName name="_xlnm.Print_Area" localSheetId="${i}">'${tab.replace(/'/g, "''")}'!$A$1:$M$${last}</definedName>`);
    if (i) {
      rels.push(`<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${n}.xml"/>`);
      types.push(`<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`);
    }
  });
  files.set('xl/workbook.xml', zipText(files, 'xl/workbook.xml')
    .replace(/<sheets>[\s\S]*<\/sheets>/, () => `<sheets>${tabs.join('')}</sheets>`)
    .replace(/<definedNames>[\s\S]*<\/definedNames>/, () => `<definedNames>${names.join('')}</definedNames>`));
  files.set('xl/_rels/workbook.xml.rels', zipText(files, 'xl/_rels/workbook.xml.rels').replace('</Relationships>', () => rels.join('') + '</Relationships>'));
  files.set('[Content_Types].xml', zipText(files, '[Content_Types].xml').replace('</Types>', () => types.join('') + '</Types>'));
  return writeZip(files);
}

// ---------- preview and print (ClaimSheetDialog.vue) ----------
// Column widths of the template, in Excel characters (about 7 px each)
export const COLS = [5.66, 13, 31.33, 10.66, 17.66, 11.55, 11.44, 24.33, 32.44, 12.89, 15, 31.66, 17];

// Shared by the preview and the print page, so both look the same
export const SHEET_CSS = `
.cs-sheet { font: 11pt Calibri, Carlito, 'Segoe UI', Arial, sans-serif; color: #000; background: #fff; }
.cs-sheet table { border-collapse: collapse; table-layout: fixed; }
.cs-sheet td { padding: 2px 4px; vertical-align: middle; overflow-wrap: anywhere; }
.cs-camb { font-family: Cambria, Georgia, 'Times New Roman', serif; }
.cs-b { font-weight: 700; } .cs-c { text-align: center; } .cs-r { text-align: right; } .cs-red { color: #f00; } .cs-small { font-size: 10pt; }
.cs-title { border: 2px solid #000; text-align: center; font-weight: 700; font-family: Cambria, Georgia, serif; }
.cs-grid td.cs-g { border: 1px solid #000; }
.cs-head td { background: #bfbfbf; font-weight: 700; text-align: center; white-space: pre-line; height: 64px; }
.cs-amt { background: #bfbfbf; font-weight: 700; text-align: right; border-left: 3px double #000 !important; border-right: 3px double #000 !important; }
.cs-total td { background: #bfbfbf; font-size: 12pt; font-weight: 700; border-top: 3px double #000; border-bottom: 3px double #000; }
.cs-sup th { background: #595959; color: #fff; font-family: Cambria, Georgia, serif; font-weight: 700; padding: 3px 6px; text-align: left; }
.cs-sup th:first-child { text-align: center; }
.cs-sup td { border: 1px solid #000; height: 28px; font-size: 10pt; }
`;
export const PRINT_CSS = `@page { size: A4 landscape; margin: 8mm; } html, body { margin: 0; } .cs-sheet { zoom: .63; } .cs-sheet + .cs-sheet { break-before: page; }`;
