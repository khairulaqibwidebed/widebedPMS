// Offline payment receipts (11 Dec 2026, Khairul), drawn like eZee's "OFF RECEIPT" (A4, the receipt twice: the original on
// top, "Receipt [Duplicate Copy]" below). Only for Checked payments. A group booking's payment gets one receipt for the group.
// The number (RC-0001...) comes from counters/receipts. Every receipt is kept in offlineReceipts/{RC-xxxx} with exactly
// what it printed (values), so it reprints the same even after the payment is edited (Khairul, 11 Dec 2026: a new receipt
// may be made, the old one is kept for reference). The payment holds its latest number (receiptNo, receiptAt, receiptBy,
// receiptByName); rules Draft 1.59.
import { collection, doc, getDoc, getDocs, query, where, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { audit } from '@/lib/finance-data.js';
import { loadPdfKit } from '@/lib/statement-pdf.js';
import { drawOnTemplate } from '@/lib/receipt-template-pdf.js';
import { loadTemplateFile } from '@/lib/receipt-templates.js';
import { chargeColumns } from '@/lib/owner-charges.js';

// Letterhead, as on the reference receipt
const NAME = 'WIDEBED Property Rental Management';
// Two lines, as on the reference, so the address ends well before "OWNED BY" on the right (11 Dec 2026: they touched)
const ADDRESS = ['HQ: 01-01, First Floor, Micasa Shoppes, 368-A, Jalan Tun Razak, 50400, Kuala Lumpur,', 'Malaysia'];
const CONTACT = 'Phone: +60125503141; Email : customerservice@widebed.com';
const URL = 'URL : klshortstay.com.my';
const OWNED = 'OWNED BY: 1 WORLD SHORT STAY';
const REG = 'Reg. Number: 201101 02 6921';

const money = v => 'RM ' + (Math.round((Number(v) || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dmy = iso => (/^\d{4}-\d{2}-\d{2}/.test(iso || '') ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
const uniq = list => [...new Set(list.map(x => String(x || '').trim()).filter(Boolean))];
// 11/12/2026 09:31:19 AM, Malaysia time
const enteredOn = d => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuala_Lumpur', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })
    .formatToParts(d).map(x => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}:${p.second} ${String(p.dayPeriod || '').toUpperCase()}`;
};
const toDate = t => (t?.toDate ? t.toDate() : t instanceof Date ? t : null);

export const canReceipt = rows => rows.length > 0 && rows.every(r => r.status === 'Checked');

// Every receipt made for these payments, newest first: [{ no, at (Date), byName, values }]
export async function loadReceipts(rows) {
  if (!rows.some(r => r.receiptNo)) return [];
  const id = rows[0].id;
  const [snap, log] = await Promise.all([
    getDocs(query(collection(db, 'offlineReceipts'), where('paymentIds', 'array-contains', id))),
    // Every receipt also wrote an audit line on the payment. Receipts made before they were kept as records (the first
    // ones on 11 Dec 2026) are only found there, and a newer receipt replaced their number on the payment.
    getDocs(query(collection(db, 'auditLog'), where('entity', '==', `offlinePayments/${id}`))).catch(() => null)
  ]);
  const list = snap.docs.map(d => { const x = d.data(); return { no: x.no, at: toDate(x.createdAt) || new Date(), byName: x.createdByName || '', values: x.values || null }; });
  const add = (no, at, byName) => { if (no && !list.some(x => x.no === no)) list.push({ no, at: at || new Date(), byName: byName || '', values: null }); };
  (log?.docs || []).map(d => d.data()).filter(a => a.action === 'offlinePayment.receipt')
    .forEach(a => add((a.changes || [])[0]?.new, toDate(a.at), a.userName));
  rows.forEach(r => add(r.receiptNo, toDate(r.receiptAt), r.receiptByName));
  return list.sort((a, b) => b.no.localeCompare(a.no, undefined, { numeric: true }));
}

// The printed values of one saved receipt. A first-day receipt with none saved is drawn from the payment as it is now,
// with its own date and maker (from the list: known = { at, byName }).
export async function savedReceipt(rows, no, known = null) {
  const s = await getDoc(doc(db, 'offlineReceipts', no));
  if (s.exists() && s.data().values) return s.data().values;
  const r = rows.find(x => x.receiptNo === no) || rows[0];
  return receiptValues(rows, { no, at: known?.at || toDate(r.receiptAt) || new Date(), byName: known?.byName ?? r.receiptByName ?? '' });
}

// A new receipt for these payments (one payment, or every unit of a group payment), from the payment as it is now.
// first: only make one if none exists yet (another person may have just made it): then that one is returned instead.
export async function newReceipt(me, rows, { first = false } = {}) {
  const user = await salesPersonOf(rows);
  const ownerId = rows[0]?.kind === 'owner' ? rows[0].ownerId : '';
  const owner = ownerId ? await getDoc(doc(db, 'owners', ownerId, 'private', 'contact')).then(s => s.data() || {}).catch(() => ({})) : {};
  return runTransaction(db, async tx => {
    const counter = doc(db, 'counters', 'receipts');
    const cs = await tx.get(counter);
    const fresh = await Promise.all(rows.map(r => tx.get(doc(db, 'offlinePayments', r.id))));
    const prev = fresh.map(s => s.data()?.receiptNo).find(Boolean) || '';
    if (first && prev) return { values: null, no: prev };
    // 23 Dec 2026: the payment's own receipt template; what it used is kept with the receipt, so it reprints the same
    // Templates are for owner payments only (24 Dec 2026, Khairul): the one picked, else the changed default
    // (receiptTemplates/default). Every other receipt, and an owner one with neither, is the built-in layout below.
    const own = fresh[0]?.data(), isOwner = own?.kind === 'owner';
    const tplId = isOwner ? own.receiptTemplate || '' : '';
    const tpl = isOwner ? (await tx.get(doc(db, 'receiptTemplates', tplId || 'default'))).data() || null : null;
    if (tplId && !tpl) throw new Error("This payment's receipt template was deleted. Edit the payment and pick another one.");
    // A template with its own numbering prints prefix + number (e.g. CSS72323); the RC number stays the record's id.
    // Read here: a transaction reads everything before it writes.
    const own2 = tpl?.numbered ? doc(db, 'counters', `rt_${tplId || 'default'}`) : null;
    const seq = own2 ? (await tx.get(own2)).data()?.next : null;
    if (own2 && !seq) throw new Error("This receipt template's next number is missing. Open the template and set it again.");
    const n = cs.exists() ? cs.data().next || 1 : 1;
    const no = 'RC-' + String(n).padStart(4, '0');
    const values = receiptValues(rows, { no, at: new Date(), byName: user || me.name || '' });
    // The payment is read fresh here; the extra values (and the owner's contact details) are kept only with a template
    if (tpl) Object.assign(values, templateValues(fresh.map(s => s.data()), { at: new Date() }, owner), { tpl: { name: tpl.name, fileId: tpl.fileId, fields: tpl.fields } });
    if (own2) {
      values.no = (tpl.prefix || '') + String(seq).padStart(tpl.digits || 1, '0');
      tx.set(own2, { next: seq + 1 });
    }
    tx.set(counter, { next: n + 1 });
    tx.set(doc(db, 'offlineReceipts', no), { no, paymentIds: rows.map(r => r.id), values, replaces: prev,
      createdAt: serverTimestamp(), createdBy: me.user.uid, createdByName: me.name || '' });
    rows.forEach(r => tx.update(doc(db, 'offlinePayments', r.id), { receiptNo: no, receiptAt: serverTimestamp(), receiptBy: me.user.uid, receiptByName: me.name || '' }));
    rows.forEach(r => audit(tx, me, { action: 'offlinePayment.receipt', entity: `offlinePayments/${r.id}`, propertyId: r.propertyId || null, changes: [{ field: 'receiptNo', old: prev || null, new: no }] }));
    return { values, no };
  });
}

// 15 Dec 2026 (Khairul): the User line is the booking's Sales person (offlineBookings.salesPersonName); a group with several
// different ones lists each once. No booking (Personal), no sales person set, or the booking can't be read: '' (the caller
// then uses the person making the receipt, as before).
async function salesPersonOf(rows) {
  const ids = uniq(rows.map(r => r.bookingId));
  if (!ids.length) return '';
  const names = await Promise.all(ids.map(id => getDoc(doc(db, 'offlineBookings', id)).then(s => s.data()?.salesPersonName || '').catch(() => '')));
  return uniq(names).join(', ');
}

// 15 Dec 2026 (Khairul): a receipt is made by itself when a payment turns Checked (a group: when every unit is Checked).
// ids = the payment(s) just saved; they are read fresh (createdAt is stamped by the server). Nothing is made when one of them
// is not Checked or already has a receipt. Returns { no } when one was made, else null.
export async function autoReceipt(me, ids) {
  const snaps = await Promise.all(ids.map(id => getDoc(doc(db, 'offlinePayments', id))));
  if (!snaps.length || snaps.some(s => !s.exists())) return null;
  const rows = snaps.map(s => ({ id: s.id, ...s.data() }));
  if (!canReceipt(rows) || rows.some(r => r.receiptNo)) return null;
  const r = await newReceipt(me, rows, { first: true });
  return r.values ? { no: r.no, printed: r.values.no } : null;   // values null: someone else made it a moment ago
}

// The Remark line (Khairul, 11 Dec 2026): the purpose only (the payment code stays in the PMS). A group's units often
// repeat the same text, so each different purpose is written once.
function remarkText(rows) {
  return uniq(rows.map(r => r.purpose)).join(' / ');
}

// "Ringgit Malaysia One Thousand Two Hundred and Eighty only" (amounts below a thousand million)
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const under1000 = n => [n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred` : '', n >= 100 && n % 100 ? 'and' : '',
  n % 100 < 20 ? ONES[n % 100] : [TENS[Math.floor(n % 100 / 10)], ONES[n % 10]].filter(Boolean).join(' ')].filter(Boolean).join(' ');
export function amountWords(v) {
  const sen = Math.round((Number(v) || 0) * 100), rm = Math.floor(sen / 100), c = sen % 100;
  if (sen <= 0 || rm >= 1e9) return '';
  const whole = [[1e6, 'Million'], [1e3, 'Thousand'], [1, '']].map(([size, name]) => {
    const n = Math.floor(rm / size) % 1000;
    return n ? `${under1000(n)} ${name}`.trim() : '';
  }).filter(Boolean).join(' ') || 'Zero';
  return `Ringgit Malaysia ${whole}${c ? ` and ${under1000(c)} Sen` : ''} only`;
}

// Extra values an owner receipt template may print (24 Dec 2026). owner = the contact part of the owner's record; blank when
// the person making the receipt may not read owners.
export function templateValues(rows, rc, owner = {}) {
  const r = rows[0] || {};
  // SST is typed on an owner payment; the payment's amount includes it. No SST: its three fields stay blank and
  // "Amount before SST" is the whole amount.
  const total = rows.reduce((t, x) => t + (Number(x.amount) || 0), 0), sst = rows.reduce((t, x) => t + (Number(x.sst) || 0), 0);
  return {
    ...chargeColumns({ items: r.items, purpose: r.purpose, amount: total, sst, sstRate: r.sstRate, renoCost: r.renoCost }),
    reno: r.renovationId || '',
    net: money(total - sst), sstLabel: sst > 0 ? `SST ${r.sstRate || 8}%` : '', sstRate: sst > 0 ? `${r.sstRate || 8}%` : '', sstAmount: sst > 0 ? money(sst) : '',
    issued: dmy(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(rc.at)),
    bankRef: r.bankRef || '', words: amountWords(total),
    payCode: uniq(rows.map(x => x.remarks)).join(', '), checkedBy: r.verifiedByName || '', checkedOn: dmy(r.verifiedDate),
    email: owner.email || '', phone: owner.phone || owner.whatsapp || '', joint: uniq((owner.coOwners || []).map(c => c.fullName)).join(', '),
    property: uniq(rows.map(x => x.propertyName)).join(', '), unit: uniq(rows.map(x => x.unitCode)).join(', ')
  };
}

// The values printed on the receipt
export function receiptValues(rows, rc) {
  const props = uniq(rows.map(r => r.propertyName)), units = uniq(rows.map(r => r.unitCode));
  return {
    no: rc.no,
    room: [props.join(', '), units.join(', ')].filter(Boolean).join(' '),
    guest: rows[0]?.guest || '',
    folio: uniq(rows.map(r => r.bookingNo)).join(', '),
    paymentDate: dmy(rows[0]?.date),
    // 15 Dec 2026 (Khairul): Entered On = when the payment was submitted (its createdAt; a group: the earliest), not when
    // the receipt was made. A payment without one (not stamped yet) falls back to the receipt's time.
    enteredOn: enteredOn(rows.map(r => toDate(r.createdAt)).filter(Boolean).sort((a, b) => a - b)[0] || rc.at),
    mode: rows[0]?.mode || '',
    amount: money(rows.reduce((t, r) => t + (Number(r.amount) || 0), 0)),
    remark: remarkText(rows),
    user: rc.byName
  };
}

export async function buildReceiptPdf(v) {
  if (v.tpl) return drawOnTemplate(await loadPdfKit(), await loadTemplateFile(v.tpl.fileId), v.tpl.fields, v);
  const { lib, fontkit, fonts } = await loadPdfKit();
  const pdf = await lib.PDFDocument.create();
  pdf.registerFontkit(fontkit);
  // Helvetica, as eZee's receipt; anything it can't write (a name in Chinese characters, say) uses the app's Roboto
  const helv = await pdf.embedFont(lib.StandardFonts.Helvetica), helvB = await pdf.embedFont(lib.StandardFonts.HelveticaBold);
  const other = await pdf.embedFont(fonts.regular, { subset: true }), otherB = await pdf.embedFont(fonts.bold, { subset: true });
  const fontFor = (s, bold) => { try { (bold ? helvB : helv).encodeText(s); return bold ? helvB : helv; } catch { return bold ? otherB : other; } };
  pdf.setTitle(`Receipt ${v.no}`); pdf.setAuthor('Widebed PMS'); pdf.setCreator('Widebed PMS'); pdf.setProducer('Widebed PMS');
  const W = 595.28, H = 841.89, L = 40, R = W - 40;
  const page = pdf.addPage([W, H]);
  const black = lib.rgb(0, 0, 0), grey = lib.rgb(0.55, 0.55, 0.55);
  const width = (s, size, bold) => fontFor(s, bold).widthOfTextAtSize(s, size);
  // y is measured from the top of the page, to the text's baseline
  const text = (s, x, y, { size = 8.5, bold = false, align = 'left' } = {}) => {
    s = String(s ?? ''); if (!s) return;
    const w = width(s, size, bold);
    page.drawText(s, { x: align === 'center' ? x - w / 2 : align === 'right' ? x - w : x, y: H - y, size, font: fontFor(s, bold), color: black });
  };
  const line = (x0, x1, y, { thick = 0.9, dash = null, color = black } = {}) =>
    page.drawLine({ start: { x: x0, y: H - y }, end: { x: x1, y: H - y }, thickness: thick, color, ...(dash ? { dashArray: dash } : {}) });
  // Words in lines no wider than max; past the last allowed line the text ends with "…"
  const wrap = (s, max, size, most) => {
    const out = [];
    for (const word of String(s || '').split(/\s+/).filter(Boolean)) {
      const last = out[out.length - 1];
      if (last != null && width(`${last} ${word}`, size) <= max) out[out.length - 1] = `${last} ${word}`; else out.push(word);
    }
    if (out.length > most) { out.length = most; let l = out[most - 1]; while (l && width(l + '…', size) > max) l = l.slice(0, -1); out[most - 1] = l + '…'; }
    return out;
  };
  // Payment code + purpose can be long: up to 3 lines
  const remark = wrap(v.remark, R - L - 100, 8.5, 3);

  const copy = (top, title, underline) => {
    text(NAME, W / 2, top + 14, { size: 11, bold: true, align: 'center' });
    text(ADDRESS[0], W / 2, top + 26, { size: 7.5, align: 'center' });
    text(OWNED, R, top + 26, { size: 5.5, align: 'right' });
    text(ADDRESS[1], W / 2, top + 35, { size: 7.5, align: 'center' });
    text(CONTACT, W / 2, top + 46, { size: 7.5, align: 'center' });
    text(REG, R, top + 46, { size: 5.5, align: 'right' });
    text(URL, W / 2, top + 57, { size: 7.5, align: 'center' });
    text(title, W / 2, top + 76, { size: 12, bold: true, align: 'center' });
    if (underline) { const w = width(title, 12, true); line(W / 2 - w / 2, W / 2 + w / 2, top + 78, { thick: 0.8 }); }
    line(L, R, top + 84, { thick: 1 });
    // Two columns: label, value on a dotted line
    const cell = (label, value, x, vx, vEnd, y) => { text(label, x, y, { bold: true }); text(value, vx, y); line(vx, vEnd, y + 3, { thick: 0.5, dash: [1.5, 1.5], color: grey }); };
    const rows = [['Room', v.room, 'Receipt No.', v.no], ['Guest Name', v.guest, 'Folio No.', v.folio],
      ['Payment Date', v.paymentDate, 'Entered On', v.enteredOn], ['Pay Method', v.mode, 'Amount', v.amount]];
    rows.forEach(([a, av, b, bv], i) => {
      const y = top + 102 + i * 18;
      cell(a, wrap(av, 165, 8.5, 1)[0] || '', L + 10, L + 100, 300, y);
      cell(b, wrap(bv, R - 410, 8.5, 1)[0] || '', 320, 410, R, y);
    });
    const ry = top + 102 + 4 * 18;
    text('Remark', L + 10, ry, { bold: true });
    (remark.length ? remark : ['']).forEach((l, i) => { text(l, L + 100, ry + i * 12); line(L + 100, R, ry + i * 12 + 3, { thick: 0.5, dash: [1.5, 1.5], color: grey }); });
    // Footer row: the text sits in the middle of its two lines (it was pressed against the bottom one)
    const fy = ry + Math.max(remark.length, 1) * 12 + 8;
    line(L, R, fy, { thick: 1 });
    text('User', L + 10, fy + 13, { bold: true });
    text(v.user, L + 100, fy + 13);
    text('Guest Signature', 340, fy + 13, { align: 'center' });
    text('Authorized Signatory', 480, fy + 13, { align: 'center' });
    line(L, R, fy + 19, { thick: 1 });
  };
  copy(40, 'Receipt', false);
  line(L, R, H / 2, { thick: 0.4, dash: [4, 3], color: grey });   // where to cut the page in two
  copy(H / 2 + 30, 'Receipt [Duplicate Copy]', true);
  return pdf.save();
}
