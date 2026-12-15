// lib/qc-inspections.js — QC Site Inspection history (14 Dec 2026). One qcInspections/{id} record per PDF made; the PDF
// itself is in Google Drive (api/drive.js kind 'qc-inspections': QC Site Inspections > <month> > "<property> <date> (<id>)").
// Rules: read and add with the qcInspection tick; records are never changed (firestore.rules qcInspections/{id}).
import { db } from '@/lib/firebase.js';
import { collection, doc, getDocs, query, orderBy, limit, runTransaction, serverTimestamp } from 'firebase/firestore';
import { uploadFile } from '@/lib/drive.js';

export const QC_KIND = 'qc-inspections';

// Newest first (the page shows the last 500)
export async function loadQcHistory() {
  const snap = await getDocs(query(collection(db, 'qcInspections'), orderBy('createdAt', 'desc'), limit(500)));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

// Uploads the PDF to Drive, then one transaction takes the next ref (QC-0001…) from counters/qcInspections and writes the
// record, so a failed upload never uses up a number. me = useSession(). info = what the History list shows.
// Returns the saved record (with ref and the Drive file).
export async function saveQcInspection(me, file, info, onProgress = () => {}) {
  const rec = doc(collection(db, 'qcInspections'));
  const up = await uploadFile(QC_KIND, rec.id, file, onProgress, `${info.property} ${info.date}`);
  const f = up.file || {};
  if (!f.id) throw new Error('Drive did not return the file. Try again.');
  const data = { ...info, fileId: f.id, fileName: f.name || file.name, fileLink: f.webViewLink || '', folderLink: String(up),
    byUid: me.user.uid, byName: me.name || '' };
  const ref = await runTransaction(db, async tx => {
    const counter = doc(db, 'counters', 'qcInspections');
    const cs = await tx.get(counter);
    const n = cs.exists() ? cs.data().next || 1 : 1;
    const ref = 'QC-' + String(n).padStart(4, '0');
    tx.set(counter, { next: n + 1 });
    tx.set(rec, { ...data, ref, createdAt: serverTimestamp() });
    return ref;
  });
  return { id: rec.id, ...data, ref, createdAt: { toDate: () => new Date() } };
}
