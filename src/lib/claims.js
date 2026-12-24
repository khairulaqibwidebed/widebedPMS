// Staff claims (30 Nov 2026, Khairul, rules Draft 1.22). Reimbursement of money staff spent for the company.
// Salary advances stay in HR (pages/HR/advances.js); this is a separate collection.
//
// claims/{id}  { ref CL-0001, uid, name, type, amount, date 'YYYY-MM-DD', description, receiptsLink (Drive folder, kind 'claims'),
//                status, history [...], createdAt, updatedAt, + each step's fields }
//   14 Dec 2026 (rules Draft 1.60): the Excel "Staff Claim Form". company, payee { ic, holder, bank, account } and
//   items [{ date, supplier, origin, invoiceNo, description, unit (optional), cost (optional: 'owner' | 'tenant' | '1wss' | ''; an amount on claims sent before 22 Dec 2026), purpose, amount, einvoice,
//   einvoiceUnder, einvoiceDate, tin, receipts [file], einvoiceFiles [file] }], file = { id, name, url, mimeType } in the
//   claim's Drive folder. amount = the items' total, type = 'other' (the form no longer asks), date = the latest, description = a summary,
//   so older screens and claims without items keep working.
//   Flow: submitted (staff) -> checking (Director approved) -> paid (Finance: date, method, reference, payment slip in Drive 'claim-slips').
//   Director approval can be switched off (config/claims { directorApproval: false }): new claims then start at checking.
//   Staff withdraw while submitted or checking. Director rejects at submitted, Finance at checking, each with a reason.
//   Nothing is deleted. Audit entries and notifications hold the ref and status only, never the amount.
// counters/claims { next }   numbers CL-0001...
// claimPayees/{uid} { company, ic, holder, bank, account, updatedAt }   the person's saved payment details, theirs only (Draft 1.61)
// config/claims { directorApproval, limits? }   limits is left for later (a per-type cap); not used yet.
import { db } from '@/lib/firebase.js';
import { collection, doc, getDoc, setDoc, updateDoc, deleteDoc, query, where, writeBatch, runTransaction, serverTimestamp, Timestamp, orderBy, limit } from 'firebase/firestore';
import { audit } from '@/lib/finance-data.js';
import { listen } from '@/lib/use-live.js';
import { rememberSuppliers } from '@/lib/claim-suppliers.js';
import { notifyGroup, notifyUser } from '@/services/notificationService';
import { watchMerged } from '@/lib/merged-live.js';

export const TYPES = { transport: 'Transport / parking', medical: 'Medical', meals: 'Meals', entertainment: 'Client entertainment', supplies: 'Office supplies', other: 'Other' };
export const PAY_METHODS = { bank: 'Bank transfer', tng: "Touch 'n Go", cash: 'Cash' };
// [label for Finance and the Director, label for the staff member, pill colour]
export const STATUS = {
  submitted: ['Waiting for Director', 'Waiting for Director', 'amber'],
  checking: ['New', 'Sent', 'blue'],   // 18 Dec 2026: becomes Pending once Finance has opened it (see statusOf)
  paid: ['Paid', 'Paid', 'green'],
  rejected: ['Rejected', 'Not approved', 'red'],
  withdrawn: ['Withdrawn', 'Withdrawn', 'grey']
};
// 18 Dec 2026 (Khairul): Finance sees New > Pending > Paid, the staff member Sent > Pending > Paid. A claim at 'checking' turns Pending
// when someone with the Claims Full tick first opens it (financeSeenAt, set by markSeen). Same shape as STATUS.
export const isPending = c => c.status === 'checking' && !!c.financeSeenAt;
export const statusOf = c => (isPending(c) ? ['Pending', 'Pending', 'amber'] : STATUS[c.status] || STATUS.submitted);
// Filter key for Finance's status box
export const statusKey = c => (isPending(c) ? 'pending' : c.status);
// When the claim was sent, in Malaysia time, e.g. "18/12/2026 14:30"
export const addedAt = c => {
  const d = c.createdAt?.toDate ? c.createdAt.toDate() : null;
  if (!d) return '';
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuala_Lumpur', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d).map(x => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year} ${p.hour === '24' ? '00' : p.hour}:${p.minute}`;
};
export const STEP = { submitted: 'Submitted', approved: 'Approved by Director', paid: 'Paid', rejected: 'Rejected', withdrawn: 'Withdrawn' };
const TEXT_MAX = 1000;
const clean = t => String(t || '').trim().slice(0, TEXT_MAX);
const ms = t => (t?.toMillis ? t.toMillis() : 0);
const money = n => Math.round((Number(n) || 0) * 1000) / 1000;   // 3 decimals kept, 2 shown
const tell = p => p.catch(e => console.warn('Notification not sent:', e));
const step = (me, action, note = '') => ({ at: Timestamp.now(), by: me.user.uid, byName: me.name || '', action, ...(note ? { note } : {}) });
const byNewest = (a, b) => ms(b.createdAt) - ms(a.createdAt) || String(b.ref).localeCompare(String(a.ref));
export const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

const financeLink = id => `/Finance/claims?id=${id}`, myLink = id => `/Claims?id=${id}`;
// 9 Dec 2026: 'director' = Directors and the Branch Directors of the claimant's branch; 'finance' = whoever can check and pay
// claims (the Staff Claims Full tick, Finance by default)
const tellRole = (role, c, title, message = 'Open the claim for the details.') =>
  tell(notifyGroup({ ...(role === 'director' ? { roles: ['director'], branchOf: c.uid || null } : { perm: 'claims.edit' }), type: 'claim', refId: c.id, link: financeLink(c.id), title, message }));
const tellStaff = (c, title, message = 'Open My claims for the details.') =>
  tell(notifyUser({ recipientUid: c.uid, type: 'claim', refId: c.id, link: myLink(c.id), title, message }));

// ---- Live lists. Returns stop().
export const watchMyClaims = (uid, onRows, onError) =>
  listen(query(collection(db, 'claims'), where('uid', '==', uid)), r => onRows([...r].sort(byNewest)), { onError });
// Finance (22 Dec 2026, Firestore reads): the newest n claims, plus every one still open however old. onRows(rows, hasOlder).
export const watchAllClaims = (onRows, onError, n = 100) => watchMerged([
  [query(collection(db, 'claims'), orderBy('createdAt', 'desc'), limit(n))],
  [query(collection(db, 'claims'), where('status', 'in', ['submitted', 'checking']))]
], (rows, parts) => onRows(rows.sort(byNewest), parts[0].length >= n), onError,
  id => doc(db, 'claims', id));

// ---- Settings
export async function getClaimSettings() {
  const d = await getDoc(doc(db, 'config', 'claims'));
  return { directorApproval: d.exists() ? d.data().directorApproval !== false : true };
}
export async function saveClaimSettings(me, { directorApproval }) {
  const b = writeBatch(db);
  b.set(doc(db, 'config', 'claims'), { directorApproval: !!directorApproval, updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name || '' });
  audit(b, me, { action: 'claim.settings', entity: 'config/claims', changes: [{ field: 'directorApproval', old: null, new: !!directorApproval }] });
  await b.commit();
}
// A new claim's id is made first, so receipts can go into its Drive folder before it is sent.
export const newClaimId = () => doc(collection(db, 'claims')).id;

// ---- Expense lines (14 Dec 2026)
// Which company pays the claim (the Excel form's "Company Name")
export const COMPANIES = ['1 World Short Stay Sdn. Bhd.', 'Widebed Sdn. Bhd.'];
export const MAX_ITEMS = 30;
export const ORIGINS = { local: 'Local', foreign: 'Foreign' };
export const UNDER = { company: 'Company', staff: 'Staff' };
// Who the expense is charged to (22 Dec 2026: a choice, was an amount). Older claims keep their number.
export const COST_OF = { owner: 'Owner', tenant: 'Tenant', '1wss': '1WSS' };
export const costText = (v, money) => COST_OF[v] || (Number(v) ? money(Number(v)) : '');
export const blankItem = () => ({ key: Math.random().toString(36).slice(2, 10), date: '', supplier: '', origin: 'local', invoiceNo: '',
  description: '', unit: '', cost: '', purpose: '', amount: '', einvoice: false, einvoiceUnder: 'company', einvoiceDate: '',
  tin: '', receipts: [], einvoiceFiles: [] });
export const itemTotal = items => money((items || []).reduce((t, x) => t + (Number(x.amount) || 0), 0));
// For the lists and filters. A claim with lines has no type (the form stopped asking), so it shows its supplier instead.
export const claimTypes = c => (c.items?.length ? [] : [c.type]);
export const claimMonths = c => [...new Set((c.items?.length ? c.items.map(x => x.date) : [c.date]).map(d => String(d || '').slice(0, 7)))];
export const typeLabel = c => (c.items?.length ? c.items[0].supplier + (c.items.length > 1 ? ` +${c.items.length - 1}` : '') : TYPES[c.type] || c.type || '');

const short = (v, n) => String(v || '').trim().slice(0, n);
const fileRef = f => ({ id: short(f.id, 200), name: short(f.name, 200), url: short(f.url, 500), mimeType: short(f.mimeType, 100) });
// What is wrong with one expense line, '' when it is complete
export function itemError(x) {
  const a = money(x.amount), isDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
  if (!isDate(x.date)) return 'Pick the date you spent it.';
  if (x.date > todayIso()) return 'The date cannot be in the future.';
  if (!(a > 0)) return 'Enter the amount.';
  if (!short(x.supplier, 120)) return "Enter the supplier's name.";
  if (!ORIGINS[x.origin]) return 'Pick a local or foreign supplier.';
  if (!short(x.invoiceNo, 60)) return 'Enter the invoice or receipt no.';
  if (!short(x.description, 300)) return 'Describe what was bought.';
  if (!short(x.purpose, 300)) return 'Enter the purpose or remark.';
  if (!x.receipts?.length) return 'Upload the receipt.';
  if (x.einvoice) {
    if (!UNDER[x.einvoiceUnder]) return 'Pick whose name the e-Invoice is under.';
    if (!isDate(x.einvoiceDate)) return 'Pick the e-Invoice date.';
    if (!x.einvoiceFiles?.length) return 'Upload the e-Invoice.';
  }
  return '';
}
const cleanItem = x => ({ date: x.date, supplier: short(x.supplier, 120), origin: x.origin, invoiceNo: short(x.invoiceNo, 60),
  description: short(x.description, 300), unit: short(x.unit, 40), cost: COST_OF[x.cost] ? x.cost : '',
  purpose: short(x.purpose, 300), amount: money(x.amount), einvoice: !!x.einvoice, einvoiceUnder: x.einvoice ? x.einvoiceUnder : '',
  einvoiceDate: x.einvoice ? x.einvoiceDate : '', tin: x.einvoice ? short(x.tin, 40) : '', receipts: x.receipts.map(fileRef),
  einvoiceFiles: x.einvoice ? x.einvoiceFiles.map(fileRef) : [] });

// ---- Saved payment details: typed once, filled into every new claim
export async function loadPayee(uid) {
  const d = await getDoc(doc(db, 'claimPayees', uid));
  return d.exists() ? d.data() : null;
}
export const savePayee = (me, company, p) => setDoc(doc(db, 'claimPayees', me.user.uid),
  { company, ic: short(p.ic, 30), holder: short(p.holder, 120), bank: short(p.bank, 60), account: short(p.account, 40), updatedAt: serverTimestamp() });

// ---- Draft: one unsent claim per person, saved on their account (users/{uid}/drafts, the store New booking uses)
const draftDoc = uid => doc(db, 'users', uid, 'drafts', 'claim');
// { claimId, f (the form), label, savedAt } or null
export async function loadClaimDraft(uid) {
  const d = await getDoc(draftDoc(uid));
  if (!d.exists()) return null;
  const { claimId, bk, label, savedAt } = d.data();
  return { claimId, f: JSON.parse(bk), label: label || '', savedAt: savedAt?.toDate ? savedAt.toDate() : null };
}
export function saveClaimDraft(uid, claimId, f) {
  const first = f.items.find(x => x.supplier)?.supplier, bk = JSON.stringify(f);
  if (bk.length >= 60000) throw new Error('This claim is too big to save as a draft. Send it, or split it into two claims.');
  return setDoc(draftDoc(uid), { form: 'claim', claimId, label: [first, `RM ${itemTotal(f.items).toFixed(2)}`].filter(Boolean).join(' · '), bk, savedAt: serverTimestamp() });
}
export const deleteClaimDraft = uid => deleteDoc(draftDoc(uid));

// ---- Staff
export async function createClaim(me, id, { company, payee, items, receiptsLink }) {
  if (!COMPANIES.includes(company)) throw new Error('Pick the company.');
  const p = { ic: short(payee?.ic, 30), holder: short(payee?.holder, 120), bank: short(payee?.bank, 60), account: short(payee?.account, 40) };
  if (!p.ic) throw new Error('Enter your I/C no.');
  if (!p.holder) throw new Error('Enter the account holder name.');
  if (!p.bank) throw new Error('Enter the bank name.');
  if (!p.account) throw new Error('Enter the account number.');
  if (!items?.length) throw new Error('Add an expense.');
  if (items.length > MAX_ITEMS) throw new Error(`One claim holds ${MAX_ITEMS} expenses at most.`);
  items.forEach((x, i) => { const e = itemError(x); if (e) throw Object.assign(new Error(`Expense ${i + 1}: ${e}`), { item: i }); });
  if (!receiptsLink) throw new Error('Upload the receipt first.');
  const lines = items.map(cleanItem), total = itemTotal(lines), date = lines.map(x => x.date).sort().pop(), type = 'other';   // the rules still need a type
  const d = clean(lines.map(x => `${x.supplier}: ${x.description}`).join('; '));
  const { directorApproval } = await getClaimSettings();
  const status = directorApproval ? 'submitted' : 'checking';
  const ref = doc(db, 'claims', id);
  const no = await runTransaction(db, async tx => {
    const counter = doc(db, 'counters', 'claims');
    const cs = await tx.get(counter);
    const n = cs.exists() ? cs.data().next || 1 : 1;
    const no = 'CL-' + String(n).padStart(4, '0');
    tx.set(counter, { next: n + 1 });
    tx.set(ref, { ref: no, uid: me.user.uid, name: me.name || '', type, amount: total, date, description: d, receiptsLink: String(receiptsLink), status,
      company, payee: p, items: lines,
      history: [step(me, 'submitted')], createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    audit(tx, me, { action: 'claim.create', entity: `claims/${id}`, changes: [{ field: 'ref', old: null, new: no }] });
    return no;
  });
  rememberSuppliers(me, lines);   // best effort, the claim is already sent
  const c = { id, uid: me.user.uid };
  if (status === 'submitted') tellRole('director', c, `New claim ${no}`, `${me.name || 'A staff member'} sent a claim. Open it to approve.`);
  else tellRole('finance', c, `New claim ${no}`, `${me.name || 'A staff member'} sent a claim. Open it to check.`);
  return no;
}

// Common shape of every step: status, one history line, the step's own fields, an audit entry.
function move(me, c, to, action, extra, note = '') {
  const b = writeBatch(db);
  b.update(doc(db, 'claims', c.id), { status: to, history: [...(c.history || []), step(me, action, note)], updatedAt: serverTimestamp(), ...extra });
  audit(b, me, { action: `claim.${action}`, entity: `claims/${c.id}`, changes: [{ field: 'status', old: c.status, new: to }] });
  return b;
}

export async function withdrawClaim(me, c) {
  if (!['submitted', 'checking'].includes(c.status)) throw new Error('This claim can no longer be withdrawn.');
  await move(me, c, 'withdrawn', 'withdrawn', { withdrawnAt: serverTimestamp() }).commit();
  // 9 Dec 2026: whoever was going to act on it next is told
  tellRole(c.status === 'submitted' ? 'director' : 'finance', c, `Claim ${c.ref} was withdrawn`, `${me.name || 'The staff member'} withdrew it. Nothing more to do.`);
}

// ---- Finance: first look. Best effort, only once, only at 'checking'; the claim's status and history do not change.
export async function markSeen(me, c) {
  if (c.status !== 'checking' || c.financeSeenAt) return;
  await updateDoc(doc(db, 'claims', c.id), { financeSeenAt: serverTimestamp(), financeSeenBy: me.user.uid, financeSeenByName: me.name || '' });
}

// ---- Director
export async function approveClaim(me, c) {
  if (c.status !== 'submitted') throw new Error('This claim is not waiting for the Director.');
  await move(me, c, 'checking', 'approved', { approvedAt: serverTimestamp(), approvedBy: me.user.uid, approvedByName: me.name || '' }).commit();
  tellRole('finance', c, `Claim ${c.ref} approved`, 'The Director approved it. Open it to check and pay.');
  tellStaff(c, `Claim ${c.ref} approved by the Director`, 'Finance will check and pay it.');
}

// ---- Director (at submitted) or Finance (at checking)
export async function rejectClaim(me, c, reason) {
  const r = clean(reason);
  if (!r) throw new Error('Give a reason.');
  if (!['submitted', 'checking'].includes(c.status)) throw new Error('This claim can no longer be rejected.');
  await move(me, c, 'rejected', 'rejected', { rejectReason: r, rejectedAt: serverTimestamp(), rejectedBy: me.user.uid, rejectedByName: me.name || '' }, r).commit();
  tellStaff(c, `Claim ${c.ref} was not approved`, 'Open it to see the reason. You can send a new claim.');
}

// ---- Finance
export async function payClaim(me, c, { payDate, payMethod, payRef, paySlipLink }) {
  if (c.status !== 'checking') throw new Error('This claim is not waiting for Finance.');
  if (!PAY_METHODS[payMethod]) throw new Error('Pick how it was paid.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(payDate || '')) throw new Error('Pick the payment date.');
  if (!paySlipLink) throw new Error('Upload the proof of payment slip first.');
  await move(me, c, 'paid', 'paid', { payDate, payMethod, payRef: clean(payRef).slice(0, 120), paySlipLink: String(paySlipLink),
    paidAt: serverTimestamp(), paidBy: me.user.uid, paidByName: me.name || '' }).commit();
  tellStaff(c, `Claim ${c.ref} paid`, 'Your claim has been paid. The payment slip is on the claim.');
}
