// Staff claims (30 Nov 2026, Khairul, rules Draft 1.22). Reimbursement of money staff spent for the company.
// Salary advances stay in HR (pages/HR/advances.js); this is a separate collection.
//
// claims/{id}  { ref CL-0001, uid, name, type, amount, date 'YYYY-MM-DD', description, receiptsLink (Drive folder, kind 'claims'),
//                status, history [...], createdAt, updatedAt, + each step's fields }
//   Flow: submitted (staff) -> checking (Director approved) -> paid (Finance: date, method, reference, payment slip in Drive 'claim-slips').
//   Director approval can be switched off (config/claims { directorApproval: false }): new claims then start at checking.
//   Staff withdraw while submitted or checking. Director rejects at submitted, Finance at checking, each with a reason.
//   Nothing is deleted. Audit entries and notifications hold the ref and status only, never the amount.
// counters/claims { next }   numbers CL-0001...
// config/claims { directorApproval, limits? }   limits is left for later (a per-type cap); not used yet.
import { db } from '@/lib/firebase.js';
import { collection, doc, getDoc, query, where, writeBatch, runTransaction, serverTimestamp, Timestamp } from 'firebase/firestore';
import { audit } from '@/lib/finance-data.js';
import { listen } from '@/lib/use-live.js';
import { notifyGroup, notifyUser } from '@/services/notificationService';

export const TYPES = { transport: 'Transport / parking', medical: 'Medical', meals: 'Meals', entertainment: 'Client entertainment', supplies: 'Office supplies', other: 'Other' };
export const PAY_METHODS = { bank: 'Bank transfer', tng: "Touch 'n Go", cash: 'Cash' };
// [label for Finance and the Director, label for the staff member, pill colour]
export const STATUS = {
  submitted: ['Waiting for Director', 'Waiting for Director', 'amber'],
  checking: ['Waiting for Finance', 'Approved, Finance is checking', 'blue'],
  paid: ['Paid', 'Paid', 'green'],
  rejected: ['Rejected', 'Not approved', 'red'],
  withdrawn: ['Withdrawn', 'Withdrawn', 'grey']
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
export const watchAllClaims = (onRows, onError) => listen(collection(db, 'claims'), r => onRows([...r].sort(byNewest)), { onError });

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

// ---- Staff
export async function createClaim(me, id, { type, amount, date, description, receiptsLink }) {
  const a = money(amount), d = clean(description);
  if (!TYPES[type]) throw new Error('Pick what the claim is for.');
  if (!(a > 0)) throw new Error('Enter the amount.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw new Error('Pick the date you spent it.');
  if (date > todayIso()) throw new Error('The date cannot be in the future.');
  if (!d) throw new Error('Describe what it was for.');
  if (!receiptsLink) throw new Error('Upload the receipt first.');
  const { directorApproval } = await getClaimSettings();
  const status = directorApproval ? 'submitted' : 'checking';
  const ref = doc(db, 'claims', id);
  const no = await runTransaction(db, async tx => {
    const counter = doc(db, 'counters', 'claims');
    const cs = await tx.get(counter);
    const n = cs.exists() ? cs.data().next || 1 : 1;
    const no = 'CL-' + String(n).padStart(4, '0');
    tx.set(counter, { next: n + 1 });
    tx.set(ref, { ref: no, uid: me.user.uid, name: me.name || '', type, amount: a, date, description: d, receiptsLink: String(receiptsLink), status,
      history: [step(me, 'submitted')], createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    audit(tx, me, { action: 'claim.create', entity: `claims/${id}`, changes: [{ field: 'ref', old: null, new: no }] });
    return no;
  });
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
