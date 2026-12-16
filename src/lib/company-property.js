// Company property given to staff (16 Dec 2026, Khairul, rules Draft 1.63). HR and Directors only (it holds the NRIC).
// companyProperty/{id} { uid ('' when the name was typed), name, ic, department, position, company (a COMPANIES key),
//   items [{ id, name, serial, received 'YYYY-MM-DD', returned '' | 'YYYY-MM-DD', returnId, photos [file] }],
//   returns [{ id, date, signed [file], byName, at }], draftReturn null | { date, ids [], photos { itemId: [file] }, signed [file] },
//   handover null | { signed [file], byName, at },
//   createdAt, createdBy, createdByName, updatedAt, updatedBy, updatedByName }   file = { id, name, url, mimeType } in HR's Drive
// Status: Pending until the signed form is uploaded (handover), then Received, then Returned once every item has a return date.
// A return closes only with a photo of each item; before that it waits in draftReturn (rules Draft 1.65). Returns made under
// the first version also keep a signed form (returns[].signed).
// The PDF (lib/company-property-pdf.js) leaves Date of Returned, the signature dates and the signatures empty: signed on paper.
import { db } from '@/lib/firebase.js';
import { collection, doc, writeBatch, serverTimestamp, Timestamp } from 'firebase/firestore';
import { audit } from '@/lib/finance-data.js';
import { listen } from '@/lib/use-live.js';

export const COMPANIES = {
  oneworld: { name: '1 WORLD SHORT STAY SDN BHD', under: '(Wholly-owned Subsidiary of Widebed Sdn Bhd)' },
  widebed: { name: 'WIDEBED SDN BHD', under: '' }
};
export const MAX_ITEMS = 30;
const newId = () => Math.random().toString(36).slice(2, 10);
export const blankItem = (received = '') => ({ id: newId(), name: '', serial: '', received, returned: '', returnId: '', photos: [] });
export const isReturned = f => !!f.items?.length && f.items.every(x => x.returned);
export const statusOf = f => (isReturned(f) ? 'Returned' : f.handover ? 'Received' : 'Pending');
export const returnedCount = f => (f.items || []).filter(x => x.returned).length;
// Forms saved before returns had no item id
const tidy = f => ({ ...f, items: (f.items || []).map((x, i) => ({ id: `i${i}`, returned: '', returnId: '', photos: [], ...x })), handover: f.handover || null, returns: f.returns || [], draftReturn: f.draftReturn || null });
const fileRef = x => ({ id: String(x.id || ''), name: String(x.name || '').slice(0, 200), url: String(x.url || '').slice(0, 500), mimeType: String(x.mimeType || '').slice(0, 100) });
const short = (v, n) => String(v || '').trim().slice(0, n);
const ms = t => (t?.toMillis ? t.toMillis() : 9e15);   // just saved, not stamped yet: newest

export const watchForms = (onRows, onError) =>
  listen(collection(db, 'companyProperty'), r => onRows(r.map(tidy).sort((a, b) => ms(b.createdAt) - ms(a.createdAt))), { onError });

// A new id is made by the caller's first save; old = the saved form being edited. Returns the saved data with its id.
export async function saveForm(me, old, f) {
  const items = f.items.map(x => ({ id: x.id || newId(), name: short(x.name, 120), serial: short(x.serial, 80), received: x.received || '',
    returned: x.returned || '', returnId: x.returnId || '', photos: (x.photos || []).map(fileRef) })).filter(x => x.name || x.serial || x.returned);
  const data = { uid: f.uid || '', name: short(f.name, 120), ic: short(f.ic, 40), department: short(f.department, 80), position: short(f.position, 100),
    company: COMPANIES[f.company] ? f.company : 'oneworld', items };
  if (!data.name) throw new Error("Enter the staff member's name.");
  if (!items.length) throw new Error('Add an item.');
  const bad = items.findIndex(x => !x.name || !/^\d{4}-\d{2}-\d{2}$/.test(x.received));
  if (bad >= 0) throw new Error(`Item ${bad + 1}: enter the name and the date received.`);
  const ref = old ? doc(db, 'companyProperty', old.id) : doc(collection(db, 'companyProperty'));
  // An unfinished return forgets items that were taken off the form
  if (old?.draftReturn) {
    const ids = old.draftReturn.ids.filter(id => items.some(x => x.id === id));
    data.draftReturn = ids.length ? { ...old.draftReturn, ids } : null;
  }
  const stamp = { updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name || '' };
  const b = writeBatch(db);
  if (old) b.update(ref, { ...data, ...stamp });
  else b.set(ref, { ...data, createdAt: serverTimestamp(), createdBy: me.user.uid, createdByName: me.name || '', ...stamp });
  // Accounting and IT read the audit log, so it never holds the NRIC
  audit(b, me, { action: old ? 'companyProperty.edit' : 'companyProperty.add', entity: `companyProperty/${ref.id}`,
    changes: [{ field: 'staff', old: null, new: data.name }, { field: 'items', old: null, new: items.map(x => x.name).join(', ').slice(0, 500) }] });
  await b.commit();
  return { handover: null, returns: [], draftReturn: null, ...old, ...data, id: ref.id };
}

const draftData = d => ({ date: d.date || '', ids: d.ids, photos: Object.fromEntries(d.ids.map(id => [id, (d.photos[id] || []).map(fileRef)])) });

// The signed form is back: the items count as received, and the form can no longer be edited
export async function confirmHandover(me, form, signed) {
  if (!signed.length) throw new Error('Upload the signed form.');
  const b = writeBatch(db);
  b.update(doc(db, 'companyProperty', form.id), { handover: { signed: signed.map(fileRef), byName: me.name || '', at: Timestamp.now() },
    updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name || '' });
  audit(b, me, { action: 'companyProperty.confirm', entity: `companyProperty/${form.id}`, changes: [{ field: 'staff', old: null, new: form.name }] });
  await b.commit();
}

// A return waiting for its photos
export async function saveReturnDraft(me, form, d) {
  const b = writeBatch(db);
  b.update(doc(db, 'companyProperty', form.id), { draftReturn: d.ids.length ? draftData(d) : null, updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name || '' });
  await b.commit();
}

export async function closeReturn(me, form, d) {
  const picked = form.items.filter(x => d.ids.includes(x.id) && !x.returned);
  if (!form.handover) throw new Error('Confirm the handover first.');
  if (!picked.length) throw new Error('Tick the items being returned.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date || '')) throw new Error('Pick the date returned.');
  if (picked.some(x => d.date < x.received)) throw new Error('The date returned cannot be before the date received.');
  if (picked.some(x => !d.photos[x.id]?.length)) throw new Error('Upload a photo of each returned item.');
  const rid = newId();
  const items = form.items.map(x => (picked.some(p => p.id === x.id) ? { ...x, returned: d.date, returnId: rid, photos: d.photos[x.id].map(fileRef) } : x));
  const returns = [...form.returns, { id: rid, date: d.date, byName: me.name || '', at: Timestamp.now() }];
  const b = writeBatch(db);
  b.update(doc(db, 'companyProperty', form.id), { items, returns, draftReturn: null, updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name || '' });
  audit(b, me, { action: 'companyProperty.return', entity: `companyProperty/${form.id}`,
    changes: [{ field: 'returned', old: null, new: picked.map(x => x.name).join(', ').slice(0, 500) }, { field: 'date', old: null, new: d.date }] });
  await b.commit();
}

export async function deleteForm(me, f) {
  const b = writeBatch(db);
  b.delete(doc(db, 'companyProperty', f.id));
  audit(b, me, { action: 'companyProperty.delete', entity: `companyProperty/${f.id}`, changes: [{ field: 'staff', old: f.name, new: null }] });
  await b.commit();
}
