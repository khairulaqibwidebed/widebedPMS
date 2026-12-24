// Receipt templates (23 Dec 2026, Khairul): a PDF of your own with the receipt's values placed on it, picked per owner payment
// (offlinePayments.receiptTemplate; '' = the standard Widebed receipt drawn in lib/receipt-pdf.js).
//   receiptTemplates/{id}          { name, fileId, fileName, fields, prefix, numbered, digits, payFor, sstRate, maxLines, updatedAt, updatedBy, updatedByName }
//   counters/rt_{id}               { next }  only for a template with its own numbering (else receipts print RC-xxxx)
//   receiptTemplateFiles/{fileId}  { data, name, createdAt, createdBy }  the PDF itself. Never changed or deleted: a receipt
//                                  keeps the fileId and fields it was made with, so it reprints the same.
// Directors, or the "Receipt templates" tick plus Offline Payments Full, write them (rules Draft 1.77).
import { collection, doc, getDoc, getDocs, writeBatch, serverTimestamp, Bytes } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { audit } from '@/lib/finance-data.js';
import { readPages } from '@/lib/agreements/pdf.js';

export const NAME_MAX = 80, FIELD_MAX = 80, FILE_MAX = 700 * 1024;   // the file is kept in one Firestore document

export async function loadTemplates() {
  const s = await getDocs(collection(db, 'receiptTemplates'));
  return s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.name.localeCompare(b.name));
}

const files = new Map();
export async function loadTemplateFile(fileId) {
  if (!files.has(fileId)) {
    const s = await getDoc(doc(db, 'receiptTemplateFiles', fileId));
    if (!s.exists()) throw new Error("The receipt template's PDF is missing.");
    files.set(fileId, s.data().data.toUint8Array());
  }
  return files.get(fileId);
}

// A chosen file, checked: { bytes, name, pages: [{ w, h }] }. Throws with a message for the person.
export async function readUpload(file) {
  if (!/\.pdf$/i.test(file.name)) throw new Error('Choose a PDF file.');
  if (file.size > FILE_MAX) throw new Error(`That PDF is ${Math.round(file.size / 1024)} KB. The most is ${FILE_MAX / 1024} KB: use a smaller logo or picture, or save it as a smaller PDF.`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const { PDFDocument } = await import('pdf-lib');
  try { await PDFDocument.load(bytes); }
  catch { throw new Error('That PDF cannot be written on (it may be password protected or damaged). Save it again as a new PDF.'); }
  return { bytes, name: file.name.slice(0, 120), pages: await readPages(bytes) };
}

// The template's next own number, or null
export async function loadNextNo(id) {
  const s = await getDoc(doc(db, 'counters', `rt_${id}`));
  return s.data()?.next || null;
}

// t = { id?, name, fileId?, fileName, fields, prefix, numbered, digits }; upload = a new PDF from readUpload, or null to keep
// the file; setNext = a number typed just now (null leaves the running count alone)
export async function saveTemplate(me, t, upload, setNext = null) {
  const batch = writeBatch(db), ref = t.id ? doc(db, 'receiptTemplates', t.id) : doc(collection(db, 'receiptTemplates'));
  let fileId = t.fileId, fileName = t.fileName;
  if (upload) {
    const f = doc(collection(db, 'receiptTemplateFiles'));
    batch.set(f, { data: Bytes.fromUint8Array(upload.bytes), name: upload.name, createdAt: serverTimestamp(), createdBy: me.user.uid });
    fileId = f.id; fileName = upload.name;
  }
  const data = { name: t.name.trim().slice(0, NAME_MAX), fileId, fileName, fields: t.fields,
    prefix: t.numbered ? (t.prefix || '').trim() : '', numbered: !!t.numbered, digits: t.numbered ? t.digits || 1 : 1,
    payFor: (t.payFor || []).map(o => ({ name: String(o.name || '').trim().slice(0, 120), sst: !!o.sst, reno: !!o.reno, pct: o.reno ? Math.min(Math.max(Number(o.pct) || 0, 0), 100) : 0 })).filter(o => o.name),
    sstRate: Math.min(Math.max(Number(t.sstRate) || 0, 0), 100), maxLines: Math.min(Math.max(Math.round(Number(t.maxLines)) || 5, 1), 8) };
  if (t.numbered && setNext) batch.set(doc(db, 'counters', `rt_${ref.id}`), { next: setNext });
  batch.set(ref, { ...data, updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name || '' });
  audit(batch, me, { action: 'offlinePayment.template', entity: `receiptTemplates/${ref.id}`, changes: [{ field: 'name', old: t.id ? t.name : null, new: data.name }] });
  await batch.commit();
  if (upload) files.set(fileId, upload.bytes);
  return { id: ref.id, ...data };
}

export async function deleteTemplate(me, t) {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'receiptTemplates', t.id));
  audit(batch, me, { action: 'offlinePayment.templateDelete', entity: `receiptTemplates/${t.id}`, changes: [{ field: 'name', old: t.name, new: null }] });
  await batch.commit();
}
