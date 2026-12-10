// lib/checkouts.js (10 Dec 2026, Khairul): units checking out on a day, and giving one to a housekeeper.
// A check-out job is an ordinary cleaningRequests record (source 'staff', slotId 'checkout'), so My Cleaning Tasks,
// Mark done and Points work as before. 'checkout' is not a tenant session, so it never uses up a bookable one.
// Nothing is saved until someone is assigned. No rules change: the same create then assign Operations already do.
import { collection, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '@/lib/firebase.js';
import { assignRequest, BASE_TYPE, MY_TASKS_PATH } from '@/lib/cleaning.js';
import { notifyUser } from '@/services/notificationService.js';

// kind (also the job's slotId) -> what it is called. 'makeup' = touch-up the day before a guest arrives.
export const JOBS = { checkout: { label: 'Check-out', type: 'Check-out cleaning' }, makeup: { label: 'Make up', type: 'Make up' } };

export async function loadCheckouts(date) {
  const token = await auth.currentUser.getIdToken();
  const r = await fetch('/api/checkouts', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ date }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Could not load the check-outs.');
  return sortCheckouts(j.checkouts || []);
}

// The order of units inside one property. The server sends them by unit code.
// Each row: { unitCode, kind 'checkout' | 'makeup', status '' | 'assigned' | 'done', assignedName, source }
export function sortCheckouts(rows) {
  // TODO(human): return the rows in the order the PIC and housekeepers should see them
  return rows;
}

// c = a row from loadCheckouts, who = { uid, name }, old = the unit's earlier job that day, if any
export async function assignCheckout(c, date, who, old, cfg, me) {
  const job = JOBS[c.kind];
  const type = cfg.types.find(t => t.id === BASE_TYPE) || cfg.types[0];
  if (old && ['pending', 'assigned'].includes(old.status)) {
    await assignRequest(old, { uid: who.uid, name: who.name, date, slotId: c.kind }, cfg, me);
  } else {
    // A fixed id, so two people assigning at once cannot make two jobs (a new one only after a cancelled job)
    const ref = old ? doc(collection(db, 'cleaningRequests')) : doc(db, 'cleaningRequests', `${c.kind === 'makeup' ? 'mu' : 'co'}_${date}_${c.unitId || c.propertyId + '_' + c.unitCode}`.replace(/\//g, '-'));
    const data = {
      linkId: '', source: 'staff', status: 'pending', propertyId: c.propertyId, propertyName: c.propertyName.slice(0, 120), unitId: c.unitId, unitCode: c.unitCode.slice(0, 60),
      tenantName: '', date, slotId: c.kind, slotLabel: job.label, slotTime: '', typeId: type.id, typeLabel: job.type, points: Number(type.points) || 0,
      notes: c.kind === 'makeup' ? 'A guest arrives the next day.' : '',
      createdBy: me.user.uid, createdByName: (me.name || '').slice(0, 120), createdAt: serverTimestamp(),
      updatedBy: me.user.uid, updatedByName: (me.name || '').slice(0, 120), updatedAt: serverTimestamp()
    };
    await setDoc(ref, data);
    await assignRequest({ ...data, id: ref.id }, { uid: who.uid, name: who.name, date, slotId: c.kind }, cfg, me);
  }
  if (who.uid !== me.user.uid && old?.assignedUid !== who.uid) {
    notifyUser({ recipientUid: who.uid, type: 'cleaning', link: MY_TASKS_PATH, refId: date, title: `${job.type}: ${c.unitCode}`,
      message: `${me.name || 'Operations'} gave you ${c.unitCode} at ${c.propertyName} on ${date}.` }).catch(e => console.warn('Notification not sent:', e));
  }
}
