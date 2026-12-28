// Rental Submission Form PDF (10 Dec 2026, Khairul), made per agent booking. The template is Khairul's own Word form
// (docs/Rental_Submission_Form.docx) saved as PDF into public/templates/rental-submission.pdf; the values are written onto
// its blank lines with pdf-lib. If the Word file changes: save it as PDF over that file, then check the positions in AT.
// Total rental received = the booking's monthly rent, not the money paid in (Khairul, 10 Dec 2026).
// The monthly rent is already net of the agent fee, so: total collected = rent + agent fee; balance to owner = the rent. A bank account the
// person can't read is left blank.
import { collection, doc, getDoc, query, setDoc, serverTimestamp, where } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { getScoped, scoped } from '@/lib/property-scope.js';
import { loadPdfKit } from '@/lib/statement-pdf.js';
import { loadBookingLines, loadAgent } from '@/lib/agent-commission.js';
import { depositOf, leaseMonths, leaseSpan } from '@/lib/booking-invoice.js';
import { payCounts, rentalParts } from '@/lib/booking-pay.js';
import { loadBank } from '@/pages/Marketing/agents.js';
import { can } from '@/lib/access.js';

// Who may make the form: Finance, Directors and Operations
export const canMakeRentalForm = me => ['finance', 'operations'].includes(me?.role) || can(me, 'rentalForm.view');

const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
const sum = (list, f) => r2(list.reduce((a, x) => a + (Number(f(x)) || 0), 0));
const read = async ref => { try { const s = await getDoc(ref); return s.exists() ? s.data() : {}; } catch { return {}; } };

// Everything the PMS knows for one booking
export async function loadRentalFormData(bookingId) {
  const snap = await getDoc(doc(db, 'offlineBookings', bookingId));
  if (!snap.exists()) throw new Error('This booking was not found.');
  const b = { id: bookingId, ...snap.data() };
  const [prop, allLines, agent, bank, pays] = await Promise.all([
    b.propertyId ? read(doc(db, 'properties', b.propertyId)) : {},
    loadBookingLines(bookingId),
    b.agentId ? loadAgent(b.agentId).catch(() => null) : null,
    b.agentId ? loadBank(b.agentId).catch(() => null) : null,
    getScoped(b.propertyId ? query(collection(db, 'offlinePayments'), where('bookingId', '==', bookingId), where('propertyId', '==', b.propertyId))
      : scoped(query(collection(db, 'offlinePayments'), where('bookingId', '==', bookingId)))).then(s => s.docs.map(d => d.data())).catch(() => null)
  ]);
  const lines = allLines.filter(l => l.status !== 'cancelled');
  const first = String(b.arrival || '').slice(0, 7);
  const parts = (pays || []).filter(payCounts).flatMap(rentalParts);
  const months = [...new Set([first, ...leaseMonths(b, b.monthlyRent).map(m => m.m), ...parts.map(p => p.m)])].filter(Boolean).sort();
  return {
    booking: b, months, lines, parts, paymentsRead: pays !== null,
    // The latest month with money in, else the check-in month
    month: parts.map(p => p.m).sort().pop() || first,
    address: [b.unitCode, b.propertyName, prop.info?.address].filter(Boolean).join(', '),
    deposit: r2(depositOf(b)),
    agentName: b.agentName || agent?.name || '',
    agentBank: { holder: bank?.holder || '', bank: agent?.bankName || bank?.bank || '', no: bank?.accountNo || '' }
  };
}

// The dates the picked month covers ("12 Dec 2026 – 11 Jan 2027"), as on the Payments tab; '' for a stay under 30 nights
export function monthSpan(data, month) {
  const x = leaseMonths(data.booking, data.booking.monthlyRent).find(m => m.m === month);
  return x ? leaseSpan(x) : '';
}

// The month's rent (a booking without a monthly rent: its rental), and the agent fee that belongs to that month
// (a one-off line belongs to the check-in month)
export function monthFigures(data, month) {
  const first = String(data.booking.arrival || '').slice(0, 7);
  return {
    rental: r2(data.booking.monthlyRent || data.booking.rental),
    agentFee: sum(data.lines.filter(l => (l.monthNo ? String(l.monthFrom || '').slice(0, 7) : first) === month), l => l.amount)
  };
}

// ---------- what was typed, saved per booking and month (rentalForms/{bookingId}_{YYYY-MM}, rules Draft 1.57) ----------
// Only what differs from the PMS's own figures is saved (plus the case no., remark and first submission date), so later
// changes to the booking or the agent still come through on the rest.
const formRef = (bookingId, month) => doc(db, 'rentalForms', `${bookingId}_${month}`);
export async function loadSavedForm(bookingId, month) {
  const s = await getDoc(formRef(bookingId, month));
  return s.exists() ? s.data().values || {} : {};
}
export function saveForm(me, bookingId, month, values) {
  return setDoc(formRef(bookingId, month), { bookingId, month, values, updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name || '' });
}

// ---------- the PDF ----------
// Positions measured on the template: [x, y of the line] in 925-pixel-wide page pixels; K turns them into PDF points
const K = 0.6426;
const AT = {
  submissionDate: [238, 169], caseNo: [655, 169],
  deposit: [344, 312], totalRental: [752, 312],
  agencyFee: [344, 357], agentFee: [752, 357],
  rentalMonth: [342, 401],
  agentName: [342, 446],
  balanceTop: [342, 491],
  collected: [338, 581], stamping: [338, 618], tenancy: [338, 654], totalAgentFee: [338, 691], totalManagement: [338, 728], otherCost: [338, 765], balance: [338, 802],
  pic: [356, 888],
  agentHolder: [230, 1103], agentBank: [230, 1136], agentNo: [230, 1168]
};
// Most pixels a value may take on its line
const WIDTH = { agentName: 515, rentalMonth: 515, balanceTop: 515, collected: 100, stamping: 100, tenancy: 100, totalAgentFee: 100, totalManagement: 100, otherCost: 100, balance: 100,
  deposit: 112, agencyFee: 112, pic: 500, agentHolder: 210, agentBank: 210, agentNo: 210 };

export async function buildRentalFormPdf(v) {
  const [{ lib, fontkit, fonts }, tpl] = await Promise.all([loadPdfKit(), fetch('/templates/rental-submission.pdf').then(async res => {
    const bytes = new Uint8Array(await res.arrayBuffer());
    // A missing file comes back as the app's page, not a PDF
    if (!res.ok || String.fromCharCode(...bytes.slice(0, 4)) !== '%PDF') throw new Error('The Rental Submission Form template is missing. Restart the app and try again.');
    return bytes;
  })]);
  const pdf = await lib.PDFDocument.load(tpl);
  pdf.registerFontkit(fontkit);
  // Helvetica = the same shapes and widths as the form's Arial. It only has Latin letters, so anything else (a name in
  // Chinese characters, say) is written with the app's Roboto instead of failing.
  const arial = await pdf.embedFont(lib.StandardFonts.Helvetica), other = await pdf.embedFont(fonts.regular, { subset: true });
  const fontFor = s => { try { arial.encodeText(s); return arial; } catch { return other; } };
  pdf.setTitle(`Rental Submission Form ${v.caseNo}`); pdf.setAuthor('Widebed PMS');
  const page = pdf.getPage(0), H = page.getHeight();
  const wide = (s, size) => fontFor(s).widthOfTextAtSize(s, size);
  const draw = (s, px, py, size = 9) => page.drawText(s, { x: px * K, y: H - (py - 5) * K, size, font: fontFor(s), color: lib.rgb(0, 0, 0) });
  // One line that must fit: shrinks, never below 6 pt
  const fit = (s, px, py, w = 110) => {
    s = String(s ?? '').trim(); if (!s) return;
    let size = 9;   // the labels' size
    while (size > 6 && wide(s, size) > w * K) size -= 0.5;
    draw(s, px, py, size);
  };
  // Word wrap into lines of at most w pixels
  const wrap = (s, w, size) => String(s || '').split('\n').flatMap(part => part.split(/\s+/).filter(Boolean).reduce((out, word) => {
    const next = out.length ? `${out[out.length - 1]} ${word}` : word;
    if (out.length && wide(next, size) <= w * K) out[out.length - 1] = next; else out.push(word);
    return out;
  }, []));

  // A long agent name goes onto two lines, the second one on the line; only a longer one still is shrunk
  const name = (s, x, y, w) => {
    const rows = wrap(s, w, 9);
    if (rows.length < 2) return fit(s, x, y, w);
    fit(rows[0], x, y - 16, w);
    fit(rows.slice(1).join(' '), x, y, w);
  };
  Object.entries(AT).forEach(([key, [x, y]]) => (key === 'agentName' ? name : fit)(v[key], x, y, WIDTH[key]));
  wrap(v.address, 625, 9).slice(0, 2).forEach((l, i) => fit(l, 240, 223 + i * 35, 625));
  wrap(v.remark, 400, 8.5).slice(0, 12).forEach((l, i) => draw(l, 457, 574 + i * 18, 8.5));
  return pdf.save();
}
