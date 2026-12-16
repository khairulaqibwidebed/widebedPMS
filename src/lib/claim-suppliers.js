// Saved suppliers for staff claims (16 Dec 2026, Khairul, rules Draft 1.62): only suppliers with a TIN, shared by all staff.
// claimSuppliers/{key} { name, tin, origin 'local' | 'foreign', updatedAt, updatedBy, updatedByName }; key = the name in small
// letters without spaces or punctuation, so "MR.D.I.Y." and "mr diy" are one supplier.
// Any staff reads and adds (on sending a claim with an e-Invoice and a TIN); only Claims Full changes or deletes.
import { db } from '@/lib/firebase.js';
import { collection, doc, getDoc, getDocs, setDoc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { audit } from '@/lib/finance-data.js';
import { listen } from '@/lib/use-live.js';

export const supplierKey = name => String(name || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').slice(0, 120);
const short = (v, n) => String(v || '').trim().slice(0, n);
const byName = (a, b) => String(a.name).localeCompare(String(b.name));
const record = (me, s) => ({ name: short(s.name, 120), tin: short(s.tin, 40), origin: s.origin === 'foreign' ? 'foreign' : 'local',
  updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name || '' });

// The saved supplier with this name, or null
export const findSupplier = (list, name) => {
  const k = supplierKey(name);
  return k ? list.find(s => s.id === k) || null : null;
};

export async function loadSuppliers() {
  const snap = await getDocs(collection(db, 'claimSuppliers'));
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort(byName);
}
// Live, for the Suppliers tab. Returns stop().
export const watchSuppliers = (onRows, onError) => listen(collection(db, 'claimSuppliers'), r => onRows([...r].sort(byName)), { onError });

// After a claim is sent: keep the new suppliers that have an e-Invoice and a TIN. A saved one is never changed from a claim.
export async function rememberSuppliers(me, items) {
  const seen = new Set();
  for (const x of items) {
    const k = supplierKey(x.supplier);
    if (!x.einvoice || !short(x.tin, 40) || !k || seen.has(k)) continue;
    seen.add(k);
    try {
      const ref = doc(db, 'claimSuppliers', k);
      if (!(await getDoc(ref)).exists()) await setDoc(ref, record(me, { name: x.supplier, tin: x.tin, origin: x.origin }));
    } catch (e) { console.warn('Supplier not saved:', e); }
  }
}

// ---- Finance (Claims Full). old = the supplier being edited, null when adding.
export async function saveSupplier(me, old, s) {
  const name = short(s.name, 120), tin = short(s.tin, 40), k = supplierKey(name);
  if (!k) throw new Error("Enter the supplier's name.");
  if (!tin) throw new Error('Enter the TIN.');
  const moved = !!old && old.id !== k;
  if ((!old || moved) && (await getDoc(doc(db, 'claimSuppliers', k))).exists()) throw new Error(`"${name}" is already in the list.`);
  const b = writeBatch(db);
  b.set(doc(db, 'claimSuppliers', k), record(me, { ...s, name, tin }));
  if (moved) b.delete(doc(db, 'claimSuppliers', old.id));
  audit(b, me, { action: old ? 'claim.supplier.edit' : 'claim.supplier.add', entity: `claimSuppliers/${k}`,
    changes: ['name', 'tin', 'origin'].filter(f => !old || old[f] !== { name, tin, origin: s.origin }[f])
      .map(f => ({ field: f, old: old?.[f] ?? null, new: { name, tin, origin: s.origin }[f] })) });
  await b.commit();
}
export async function deleteSupplier(me, s) {
  const b = writeBatch(db);
  b.delete(doc(db, 'claimSuppliers', s.id));
  audit(b, me, { action: 'claim.supplier.delete', entity: `claimSuppliers/${s.id}`, changes: [{ field: 'name', old: s.name, new: null }] });
  await b.commit();
}
