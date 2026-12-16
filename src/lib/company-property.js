// Company property given to staff (16 Dec 2026, Khairul, rules Draft 1.63). HR and Directors only (it holds the NRIC).
// companyProperty/{id} { uid ('' when the name was typed), name, ic, department, position, company (a COMPANIES key),
//   items [{ name, serial, received 'YYYY-MM-DD' }], createdAt, createdBy, createdByName, updatedAt, updatedBy, updatedByName }
// The PDF (lib/company-property-pdf.js) leaves Date of Returned, the signature dates and the signatures empty: signed on paper.
import { db } from '@/lib/firebase.js';
import { collection, doc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { audit } from '@/lib/finance-data.js';
import { listen } from '@/lib/use-live.js';

export const COMPANIES = {
  oneworld: { name: '1 WORLD SHORT STAY SDN BHD', under: '(Wholly-owned Subsidiary of Widebed Sdn Bhd)' },
  widebed: { name: 'WIDEBED SDN BHD', under: '' }
};
export const MAX_ITEMS = 30;
export const blankItem = (received = '') => ({ name: '', serial: '', received });
const short = (v, n) => String(v || '').trim().slice(0, n);
const ms = t => (t?.toMillis ? t.toMillis() : 9e15);   // just saved, not stamped yet: newest

export const watchForms = (onRows, onError) =>
  listen(collection(db, 'companyProperty'), r => onRows([...r].sort((a, b) => ms(b.createdAt) - ms(a.createdAt))), { onError });

// A new id is made by the caller's first save; old = the saved form being edited. Returns the saved data with its id.
export async function saveForm(me, old, f) {
  const items = f.items.map(x => ({ name: short(x.name, 120), serial: short(x.serial, 80), received: x.received || '' })).filter(x => x.name || x.serial);
  const data = { uid: f.uid || '', name: short(f.name, 120), ic: short(f.ic, 40), department: short(f.department, 80), position: short(f.position, 100),
    company: COMPANIES[f.company] ? f.company : 'oneworld', items };
  if (!data.name) throw new Error("Enter the staff member's name.");
  if (!items.length) throw new Error('Add an item.');
  const bad = items.findIndex(x => !x.name || !/^\d{4}-\d{2}-\d{2}$/.test(x.received));
  if (bad >= 0) throw new Error(`Item ${bad + 1}: enter the name and the date received.`);
  const ref = old ? doc(db, 'companyProperty', old.id) : doc(collection(db, 'companyProperty'));
  const stamp = { updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name || '' };
  const b = writeBatch(db);
  if (old) b.update(ref, { ...data, ...stamp });
  else b.set(ref, { ...data, createdAt: serverTimestamp(), createdBy: me.user.uid, createdByName: me.name || '', ...stamp });
  // Accounting and IT read the audit log, so it never holds the NRIC
  audit(b, me, { action: old ? 'companyProperty.edit' : 'companyProperty.add', entity: `companyProperty/${ref.id}`,
    changes: [{ field: 'staff', old: null, new: data.name }, { field: 'items', old: null, new: items.map(x => x.name).join(', ').slice(0, 500) }] });
  await b.commit();
  return { ...data, id: ref.id };
}

export async function deleteForm(me, f) {
  const b = writeBatch(db);
  b.delete(doc(db, 'companyProperty', f.id));
  audit(b, me, { action: 'companyProperty.delete', entity: `companyProperty/${f.id}`, changes: [{ field: 'staff', old: f.name, new: null }] });
  await b.commit();
}
