// The payment methods of Offline Payments and Utility Forms (22 Dec 2026): config/paymentMethods { list }.
// Staff read it; only a Director writes it (the config/{docId} rule), so no rules change. Payments keep the method as text,
// so removing one here changes nothing already saved.
import { db } from '@/lib/firebase.js';
import { doc, getDoc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { audit } from '@/lib/finance-data.js';

export const DEFAULT_METHODS = ['OTA', 'Bank transfer', 'Cash', 'Card', 'Online banking / QR', 'Cheque', 'Other'];
// Cannot be removed: Cash hides the bank reference box, and the tenant portal saves the other two itself
export const LOCKED_METHODS = ['Bank transfer', 'Cash', 'Online banking / QR'];
export const METHOD_MAX = 30, METHOD_LEN = 40;

export function cleanMethods(list) {
  const out = [], seen = new Set();
  for (const v of [...(Array.isArray(list) && list.length ? list : DEFAULT_METHODS), ...LOCKED_METHODS]) {
    const name = String(v || '').trim().replace(/\s+/g, ' ').slice(0, METHOD_LEN), k = name.toLowerCase();
    if (name && !seen.has(k)) { seen.add(k); out.push(name); }
  }
  return out;
}
// Drop-down options. current: a method a record already has, kept choosable even after it was removed from the list.
export const methodOptions = (list, current = '') => [{ value: '', label: 'Choose method' },
  ...(current && !list.includes(current) ? [...list, current] : list).map(x => ({ value: x, label: x }))];

// The saved list, or the standard one when none is saved yet or it cannot be read
export async function loadPayMethods() {
  try { const s = await getDoc(doc(db, 'config', 'paymentMethods')); return cleanMethods(s.data()?.list); }
  catch (e) { console.warn('Payment methods:', e.code || e.message); return cleanMethods(); }
}
export async function savePayMethods(me, before, list) {
  const next = cleanMethods(list), b = writeBatch(db);
  b.set(doc(db, 'config', 'paymentMethods'), { list: next, updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name || '' });
  audit(b, me, { action: 'offlinePayment.methods', entity: 'config/paymentMethods', changes: [{ field: 'list', old: before.join(', '), new: next.join(', ') }] });
  await b.commit();
  return next;
}
