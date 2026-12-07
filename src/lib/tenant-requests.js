// Tenant requests (4 Dec 2026, Khairul): a report from the tenant portal waits for review before it becomes a ticket.
//   tenantRequests/{TR-0001}: made by the Owner Portal server (OwnerPortal/api/_issues.js), status 'review'.
//   Accept: a normal On-site ticket (issues/IS-...), hidden from the owner, the review chat copied into its comments.
//   Decline: a reason the tenant sees. Either way the chat closes. Rules Draft 1.37.
import { collection, doc, getDocs, query, orderBy, runTransaction, writeBatch, updateDoc, serverTimestamp, increment } from 'firebase/firestore';
import { db, issueTagOf } from '@/lib/firebase.js';
import { audit } from '@/lib/finance-data.js';
import { myDay, localNow } from '@/lib/maintenance.js';

const plain = message => Object.assign(new Error(message), { plain: true });

// form: { title, body, area, deadline, tags [], assignees [{ uid, name }] }
export async function acceptRequest(me, r, form) {
  const myRole = issueTagOf(me.role), by = me.name || myRole;
  const tags = [...new Set([...form.tags, myRole])];
  const people = form.assignees.slice(0, 20).map(p => ({ uid: p.uid, name: String(p.name).slice(0, 80) }));
  const body = `${form.body}\n\nSent from the tenant portal by ${r.name}. Booking ${r.bookingNo}${r.phone ? `, phone ${r.phone}` : ''}. Request ${r.id}.`.slice(0, 5000);
  const issueId = await runTransaction(db, async tx => {
    const rRef = doc(db, 'tenantRequests', r.id), cRef = doc(db, 'counters', 'issues');
    const [now, c] = [await tx.get(rRef), await tx.get(cRef)];
    if (now.data()?.status !== 'review') throw plain('Someone else has already answered this request.');
    const n = c.exists() ? c.data().next || 1 : 1, id = 'IS-' + String(n).padStart(4, '0');
    tx.set(cRef, { next: n + 1 });
    tx.set(doc(db, 'issues', id), {
      type: 'customer', source: 'tenant', tenantRequestId: r.id, bookingId: r.bookingId, bookingNo: r.bookingNo || '', tenantName: r.name || '',
      title: form.title, body, area: form.area, unit: r.unit || '', unitId: r.unitId || null, property: r.property || '', propertyId: r.propertyId || null,
      ...(r.state ? { state: r.state } : {}), tags, status: 'open', hideFromOwner: true, reportDate: r.reportDate || myDay(), deadline: form.deadline,
      raisedBy: by, raisedRole: myRole, raisedByUid: me.user.uid, driveRid: r.driveRid || '', links: r.links || [], linkCount: (r.links || []).length, replyCount: 0, lastBy: by,
      assigneeUids: people.map(p => p.uid), assignees: people,
      ...(r.driveFolderId ? { driveFolderId: r.driveFolderId, driveFolderUrl: r.driveFolderUrl } : {}),
      audit: [{ at: localNow(), by, role: myRole, text: `accepted tenant request ${r.id} and made the ticket · people: ${people.map(p => p.name).join(', ')}` }],
      createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    tx.update(rRef, { status: 'accepted', issueId: id, decidedByUid: me.user.uid, decidedByName: by, decidedAt: serverTimestamp(), updatedAt: serverTimestamp() });
    audit(tx, me, { action: 'tenantRequest.accept', entity: `tenantRequests/${r.id}`, propertyId: r.propertyId || null, changes: [{ field: 'status', old: 'review', new: id }] });
    return id;
  });
  return issueId;
}

const pad = n => String(n).padStart(2, '0');
const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

// The review chat becomes the ticket's first comments, with the original names and times. Safe to run again: a message
// already copied (same id) is skipped. The comments are saved under the signed-in person (the rules require it).
export async function copyChat(me, r, issueId) {
  const [chat, have] = await Promise.all([getDocs(query(collection(db, 'tenantRequests', r.id, 'chat'), orderBy('createdAt'))), getDocs(collection(db, 'issues', issueId, 'replies'))]);
  const done = new Set(have.docs.map(d => d.id)), todo = chat.docs.filter(d => !done.has(d.id));
  for (let i = 0; i < todo.length; i += 8) {   // small steps: a message can hold a photo
    const part = todo.slice(i, i + 8), b = writeBatch(db);
    for (const d of part) {
      const m = d.data(), tenant = m.from === 'tenant';
      b.set(doc(db, 'issues', issueId, 'replies', d.id), { by: String(m.byName || (tenant ? r.name : 'Widebed')), byRole: tenant ? 'Tenant' : '', byUid: me.user.uid, fromReview: true,
        at: m.createdAt?.toDate ? isoOf(m.createdAt.toDate()) : isoOf(new Date()), text: m.text || '', links: [], ...(m.image ? { image: m.image } : {}), createdAt: m.createdAt || serverTimestamp() });
    }
    b.update(doc(db, 'issues', issueId), { replyCount: increment(part.length), updatedAt: serverTimestamp() });
    await b.commit();
  }
  await updateDoc(doc(db, 'tenantRequests', r.id), { chatCopied: true });
}

export async function declineRequest(me, r, reason) {
  const by = me.name || issueTagOf(me.role);
  await runTransaction(db, async tx => {
    const ref = doc(db, 'tenantRequests', r.id), now = await tx.get(ref);
    if (now.data()?.status !== 'review') throw plain('Someone else has already answered this request.');
    tx.update(ref, { status: 'declined', declineReason: reason.slice(0, 300), decidedByUid: me.user.uid, decidedByName: by, decidedAt: serverTimestamp(), updatedAt: serverTimestamp() });
    audit(tx, me, { action: 'tenantRequest.decline', entity: `tenantRequests/${r.id}`, propertyId: r.propertyId || null, changes: [{ field: 'status', old: 'review', new: 'declined' }], reason });
  });
}
