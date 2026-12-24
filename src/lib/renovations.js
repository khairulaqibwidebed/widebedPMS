// Renovations an owner is billed for in parts (24 Dec 2026, Khairul): renovations/{RN-0001} remembers the cost, so
// First Billing, Second Billing and so on work from the same figure. One owner may have several.
// What has been billed is not stored: it is added up from the payments carrying the renovation's id.
import { collection, doc, getDocs, query, runTransaction, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';

export async function loadRenovations(ownerId) {
  const snap = await getDocs(query(collection(db, 'renovations'), where('ownerId', '==', ownerId)));
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.id.localeCompare(a.id, undefined, { numeric: true }));
}

// Renovation lines already billed, leaving out rejected payments and the one being edited
export async function billedFor(id, exceptPaymentId = '') {
  const snap = await getDocs(query(collection(db, 'offlinePayments'), where('renovationId', '==', id)));
  const sum = snap.docs.filter(d => d.id !== exceptPaymentId && d.data().status !== 'Rejected')
    .reduce((t, d) => t + (d.data().items || []).filter(x => x.reno).reduce((s, x) => s + (Number(x.amount) || 0), 0), 0);
  return Math.round(sum * 100) / 100;
}

export function createRenovation(me, data) {
  return runTransaction(db, async tx => {
    const counter = doc(db, 'counters', 'renovations'), cs = await tx.get(counter), n = cs.exists() ? cs.data().next || 1 : 1;
    const id = 'RN-' + String(n).padStart(4, '0');
    tx.set(counter, { next: n + 1 });
    tx.set(doc(db, 'renovations', id), { ...data, createdAt: serverTimestamp(), createdBy: me.user.uid, createdByName: me.name });
    return id;
  });
}

export const saveRenovationCost = (me, id, cost) => updateDoc(doc(db, 'renovations', id), { cost, updatedAt: serverTimestamp(), updatedBy: me.user.uid });
