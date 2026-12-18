// Claim payment groups (18 Dec 2026, Khairul, rules Draft 1.68). Finance groups the New or Pending claims of ONE staff member, then
// downloads and pays the group as one unit with one payment slip. So nothing is paid or left out by accident.
//
// claimGroups/{id} { ref CG-0001, uid + name (the staff member), note (optional), claimIds [], claimRefs [] (for the lists),
//                    total, status 'open' | 'paid', createdAt/By/ByName, updatedAt/By/ByName,
//                    paid: payDate, payMethod, payRef, paySlipLink, paidAt, paidBy, paidByName }
// claims/{id} gets groupId + groupRef while in a group (kept after the group is paid, so the claim can show "Paid with CG-0001").
//   Finance pays or rejects a grouped claim only through the group: a claim is taken out of the group first to reject it.
// counters/claimGroups { next }   numbers CG-0001...
// The slip is one Drive file in Claims / CG-0001 (xxxxx) / Payslip (kind 'claim-slips', record id = the group id).
import { db } from '@/lib/firebase.js';
import { collection, doc, runTransaction, serverTimestamp, deleteField, Timestamp } from 'firebase/firestore';
import { audit } from '@/lib/finance-data.js';
import { listen } from '@/lib/use-live.js';
import { notifyUser } from '@/services/notificationService';
import { PAY_METHODS, statusOf } from '@/lib/claims.js';

export const MAX_GROUP = 20;   // one batch of writes; the rules' lookup limit for a batch is 20
const money = n => Math.round((Number(n) || 0) * 1000) / 1000;
const ms = t => (t?.toMillis ? t.toMillis() : 0);
const note = t => String(t || '').trim().slice(0, 200);
const sum = rows => money(rows.reduce((t, c) => t + (Number(c.amount) || 0), 0));
const gDoc = id => doc(db, 'claimGroups', id), cDoc = id => doc(db, 'claims', id);
const list = a => (a.length > 3 ? `${a.slice(0, 3).join(', ')} +${a.length - 3}` : a.join(', '));
const bankKey = c => (c.payee ? [c.payee.holder, c.payee.bank, c.payee.account].join('|').toLowerCase() : '');

// Why these claims can't be grouped (or added to a group), '' when they can. `existing` = the claims already in the group.
export function groupBlock(rows, existing = []) {
  if (!rows.length) return 'Tick the claims first.';
  const all = [...existing, ...rows];
  if (all.length > MAX_GROUP) return `A group holds up to ${MAX_GROUP} claims. Untick ${all.length - MAX_GROUP}.`;
  const people = [...new Set(all.map(c => c.name || c.uid))];
  if (new Set(all.map(c => c.uid)).size > 1) return `These claims are from ${people.length} people (${list(people)}). A group is for one person. Untick the others, or group them separately.`;
  const notFin = rows.filter(c => c.status !== 'checking');
  if (notFin.length) return `${list(notFin.map(c => `${c.ref} (${statusOf(c)[0]})`))} ${notFin.length > 1 ? 'are' : 'is'} not waiting for Finance. Untick ${notFin.length > 1 ? 'them' : 'it'} to continue.`;
  const grouped = rows.filter(c => c.groupId);
  if (grouped.length) return `${list(grouped.map(c => `${c.ref} (in ${c.groupRef})`))} ${grouped.length > 1 ? 'are' : 'is'} already in a group. Untick ${grouped.length > 1 ? 'them' : 'it'}, or take ${grouped.length > 1 ? 'them' : 'it'} out of that group first.`;
  if (new Set(all.map(bankKey).filter(Boolean)).size > 1) return 'These claims have different bank details. A group is paid to one account.';
  return '';
}

// ---- Live list, newest first. Returns stop().
export const watchGroups = (onRows, onError) =>
  listen(collection(db, 'claimGroups'), r => onRows([...r].sort((a, b) => ms(b.createdAt) - ms(a.createdAt) || String(b.ref).localeCompare(String(a.ref)))), { onError });

const changedMsg = c => `${c?.ref || 'A claim'} has changed since you opened this. Reload the page and try again.`;

// Reads each claim fresh inside the transaction, so a claim paid, withdrawn or grouped by someone else a moment ago is caught.
async function fresh(tx, ids, ok) {
  const snaps = await Promise.all(ids.map(id => tx.get(cDoc(id))));
  return snaps.map(s => { const d = s.exists() ? { id: s.id, ...s.data() } : null; if (!d || !ok(d)) throw new Error(changedMsg(d)); return d; });
}

export async function createGroup(me, rows, noteText) {
  const why = groupBlock(rows);
  if (why) throw new Error(why);
  const gref = doc(collection(db, 'claimGroups'));
  return runTransaction(db, async tx => {
    const cs = await fresh(tx, rows.map(c => c.id), d => d.status === 'checking' && !d.groupId);
    const counter = doc(db, 'counters', 'claimGroups'), snap = await tx.get(counter);
    const n = snap.exists() ? snap.data().next || 1 : 1, no = 'CG-' + String(n).padStart(4, '0');
    tx.set(counter, { next: n + 1 });
    tx.set(gref, { ref: no, uid: cs[0].uid, name: cs[0].name || '', note: note(noteText), claimIds: cs.map(c => c.id), claimRefs: cs.map(c => c.ref), total: sum(cs), status: 'open',
      createdAt: serverTimestamp(), createdBy: me.user.uid, createdByName: me.name || '', updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name || '' });
    cs.forEach(c => tx.update(cDoc(c.id), { groupId: gref.id, groupRef: no, updatedAt: serverTimestamp() }));
    audit(tx, me, { action: 'claimGroup.create', entity: `claimGroups/${gref.id}`, changes: [{ field: 'ref', old: null, new: no }, { field: 'claims', old: null, new: cs.map(c => c.ref).join(', ') }] });
    return { id: gref.id, no };
  });
}

async function openGroup(tx, g) {
  const s = await tx.get(gDoc(g.id));
  if (!s.exists() || s.data().status !== 'open') throw new Error(`${g.ref} is no longer open. Reload the page.`);
  return { id: s.id, ...s.data() };
}

// Takes one claim out; the group is disbanded when it was the last one.
export async function removeFromGroup(me, g, claimId) {
  await runTransaction(db, async tx => {
    const cur = await openGroup(tx, g);
    if (!cur.claimIds.includes(claimId)) throw new Error('That claim is not in this group any more.');
    const keep = cur.claimIds.filter(id => id !== claimId);
    const cs = keep.length ? await fresh(tx, keep, d => d.status === 'checking' && d.groupId === g.id) : [];
    const gone = cur.claimRefs[cur.claimIds.indexOf(claimId)] || '';
    if (!keep.length) tx.delete(gDoc(g.id));
    else tx.update(gDoc(g.id), { claimIds: cs.map(c => c.id), claimRefs: cs.map(c => c.ref), total: sum(cs), updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name || '' });
    tx.update(cDoc(claimId), { groupId: deleteField(), groupRef: deleteField(), updatedAt: serverTimestamp() });
    audit(tx, me, { action: keep.length ? 'claimGroup.remove' : 'claimGroup.disband', entity: `claimGroups/${g.id}`, changes: [{ field: 'claim', old: gone, new: null }] });
  });
}

export async function addToGroup(me, g, rows) {
  await runTransaction(db, async tx => {
    const cur = await openGroup(tx, g);
    const why = groupBlock(rows, cur.claimIds.map((id, i) => ({ id, uid: cur.uid, name: cur.name, ref: cur.claimRefs[i], status: 'checking' })));
    if (why) throw new Error(why);
    if (rows.some(c => c.uid !== cur.uid)) throw new Error(`Only ${cur.name}'s claims can join ${cur.ref}.`);
    const add = await fresh(tx, rows.map(c => c.id), d => d.status === 'checking' && !d.groupId && d.uid === cur.uid);
    const old = await fresh(tx, cur.claimIds, d => d.status === 'checking' && d.groupId === g.id), all = [...old, ...add];
    tx.update(gDoc(g.id), { claimIds: all.map(c => c.id), claimRefs: all.map(c => c.ref), total: sum(all), updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name || '' });
    add.forEach(c => tx.update(cDoc(c.id), { groupId: g.id, groupRef: cur.ref, updatedAt: serverTimestamp() }));
    audit(tx, me, { action: 'claimGroup.add', entity: `claimGroups/${g.id}`, changes: [{ field: 'claims', old: null, new: add.map(c => c.ref).join(', ') }] });
  });
}

export async function disbandGroup(me, g) {
  await runTransaction(db, async tx => {
    const cur = await openGroup(tx, g);
    tx.delete(gDoc(g.id));
    cur.claimIds.forEach(id => tx.update(cDoc(id), { groupId: deleteField(), groupRef: deleteField(), updatedAt: serverTimestamp() }));
    audit(tx, me, { action: 'claimGroup.disband', entity: `claimGroups/${g.id}`, changes: [{ field: 'ref', old: cur.ref, new: null }] });
  });
}

// One payment for the whole group: every claim becomes Paid with the same date, method, reference and slip, or none does.
export async function payGroup(me, g, { payDate, payMethod, payRef, paySlipLink }) {
  if (!PAY_METHODS[payMethod]) throw new Error('Pick how it was paid.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(payDate || '')) throw new Error('Pick the payment date.');
  if (!paySlipLink) throw new Error('Upload the proof of payment slip first.');
  const pay = { payDate, payMethod, payRef: String(payRef || '').trim().slice(0, 120), paySlipLink: String(paySlipLink) };
  const first = await runTransaction(db, async tx => {
    const cur = await openGroup(tx, g);
    const cs = await fresh(tx, cur.claimIds, d => d.status === 'checking' && d.groupId === g.id);
    const who = { paidAt: serverTimestamp(), paidBy: me.user.uid, paidByName: me.name || '' };
    tx.update(gDoc(g.id), { status: 'paid', ...pay, ...who, updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name || '' });
    cs.forEach(c => tx.update(cDoc(c.id), { status: 'paid', ...pay, ...who, updatedAt: serverTimestamp(),
      history: [...(c.history || []), { at: Timestamp.now(), by: me.user.uid, byName: me.name || '', action: 'paid', note: `With ${cur.ref}` }] }));
    audit(tx, me, { action: 'claimGroup.paid', entity: `claimGroups/${g.id}`, changes: [{ field: 'status', old: 'open', new: 'paid' }, { field: 'claims', old: null, new: cs.map(c => c.ref).join(', ') }] });
    return { id: cs[0].id, n: cs.length, uid: cur.uid, ref: cur.ref };
  });
  // One notice for the group (best effort): the claims are already paid
  notifyUser({ recipientUid: first.uid, type: 'claim', refId: first.id, link: `/Claims?id=${first.id}`,
    title: `${first.n} claims paid (${first.ref})`, message: 'Your claims were paid together. The payment slip is on each claim.' })
    .catch(e => console.warn('Notification not sent:', e));
  return first.n;
}
