// Data for HR > Applications (9 Dec 2026). applications/{id} is created by api/apply.js only; HR and Directors change
// status, notes and history here (rules Draft 1.50). Audit entries hold the ref and status only, never the applicant.
import { db, auth } from '@/lib/firebase.js';
import { collection, doc, getDoc, setDoc, query, orderBy, limit, writeBatch, serverTimestamp, Timestamp } from 'firebase/firestore';
import { DEFAULT_FORM, cleanForm } from '@/lib/application-form.js';
import { listen } from '@/lib/use-live.js';
import { audit } from '@/lib/finance-data.js';

export const watchApplications = (onRows, onError, n = 200) =>
  listen(query(collection(db, 'applications'), orderBy('receivedAt', 'desc'), limit(n)), onRows, { onError });

const stamp = me => ({ updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name || '' });

// extra: { reason, reasonNote } for a rejection. The audit entry keeps the reason title only, never the free text.
export async function setStatus(me, a, status, extra = {}) {
  const b = writeBatch(db);
  const more = {};
  if (extra.reason) more.reason = String(extra.reason).slice(0, 80);
  if (extra.reasonNote) more.reasonNote = String(extra.reasonNote).slice(0, 300);
  b.update(doc(db, 'applications', a.id), { status, ...stamp(me),
    history: [...(a.history || []), { status, at: Timestamp.now(), by: me.user.uid, byName: me.name || '', ...more }] });
  audit(b, me, { action: 'application.status', entity: `applications/${a.id}`,
    changes: [{ field: 'status', old: a.status, new: status }, ...(more.reason ? [{ field: 'reason', old: null, new: more.reason }] : [])] });
  await b.commit();
}
export async function saveNotes(me, a, notes) {
  const b = writeBatch(db);
  b.update(doc(db, 'applications', a.id), { notes: notes.slice(0, 4000), ...stamp(me) });
  audit(b, me, { action: 'application.notes', entity: `applications/${a.id}`, changes: [{ field: 'ref', old: null, new: a.ref }] });
  await b.commit();
}

// The questions an application was answered against (version 0 or none = the original Fillout form). Saved versions never change, so they are kept.
const formCache = new Map([[0, DEFAULT_FORM]]);
// strict (printing): a saved version that is gone is an error, not the original form
export async function loadForm(version, strict = false) {
  const v = Number(version) || 0;
  if (formCache.has(v)) return formCache.get(v);
  const d = await getDoc(doc(db, 'applicationForms', String(v)));
  if (!d.exists()) {
    if (strict) throw Object.assign(new Error(`Version ${v} of the form, which this application was answered on, was not found. No PDF was made.`), { plain: true });
    return DEFAULT_FORM;
  }
  const form = cleanForm(d.data().form);
  formCache.set(v, form);
  return form;
}
// The rejection email's wording and on/off switch (null until HR saves it once; the standard wording is used then)
export async function loadEmailSettings() {
  const d = await getDoc(doc(db, 'applicationSettings', 'rejectEmail'));
  return d.exists() ? d.data() : null;
}
// The audit entry says the email wording changed, never what it says
export async function saveEmailSettings(me, data) {
  const b = writeBatch(db);
  b.set(doc(db, 'applicationSettings', 'rejectEmail'), { enabled: data.enabled === true, subject: data.subject, body: data.body, signature: data.signature || '', ...stamp(me) });
  audit(b, me, { action: 'application.emailSettings', entity: 'applicationSettings/rejectEmail', changes: [{ field: 'rejectEmail', old: null, new: 'changed' }] });
  await b.commit();
}
// The changed design of the rejection email; '' = the standard one (lib/application-email.js)
export async function loadDesign() {
  const d = await getDoc(doc(db, 'applicationSettings', 'rejectDesign'));
  return d.exists() ? d.data().html || '' : '';
}
export async function saveDesign(me, html) {
  const b = writeBatch(db);
  b.set(doc(db, 'applicationSettings', 'rejectDesign'), { html, ...stamp(me) });
  audit(b, me, { action: 'application.emailDesign', entity: 'applicationSettings/rejectDesign', changes: [{ field: 'design', old: null, new: html ? 'changed' : 'standard' }] });
  await b.commit();
}
export const testDesign = html => call({ html }, 'testDesign');
// Emails the applicant of a rejected application (the server checks everything again)
// mail: { subject, text } edited for this applicant; left out = the template
export const sendRejectEmail = (id, mail) => call({ id, ...mail }, 'rejectEmail');
// What passes and what does not for the two email scripts (the server tries each one and says which step fails)
export const checkEmailConnections = () => call({}, 'checkEmail');

// The form HR edits: { version, form }
export async function loadCurrentForm() {
  const d = await getDoc(doc(db, 'applicationForms', 'current'));
  return d.exists() ? { version: d.data().version || 0, form: cleanForm(d.data().form) } : { version: 0, form: DEFAULT_FORM };
}

async function call(body, action = 'import') {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in again.');
  const r = await fetch('/api/apply', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` },
    body: JSON.stringify({ action, ...body }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `It stopped (${r.status}).`);
  return j;
}
const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, (i + 1) * n));

// Which rows of the file are saved already: { filloutId: { id, pending, total } }
export async function checkImported(rows) {
  const out = {};
  for (const part of chunks(rows, 20)) for (const it of (await call({ step: 'check', filloutIds: part.map(r => r.filloutId) })).items) out[it.filloutId] = it;
  return out;
}

// Saves the new rows 5 at a time, then copies the files one call each, so no call runs long.
// A file that fails is counted and left with its Fillout link; running the import again tries it again.
export async function runImport(rows, done, onProgress) {
  const fresh = rows.filter(r => !done[r.filloutId]);
  const items = Object.values(done);
  const p = { saved: rows.length - fresh.length, total: rows.length, files: items.reduce((n, i) => n + i.total - i.pending.length, 0),
    fileTotal: rows.reduce((n, r) => n + r.files.length, 0), failed: 0, lastError: '' };
  onProgress({ ...p });
  for (const part of chunks(fresh, 5)) {
    const saved = (await call({ step: 'rows', rows: part })).items;
    items.push(...saved);
    p.saved += saved.length;
    onProgress({ ...p });
  }
  for (const item of items) for (const index of item.pending) {
    try { await call({ step: 'file', id: item.id, index }); p.files++; }
    catch (e) { p.failed++; p.lastError = e.message; }
    onProgress({ ...p });
    // Several failures with nothing copied: the setup is wrong, so stop instead of trying hundreds
    if (p.failed >= 5 && !p.files) throw new Error(`No file could be copied. ${p.lastError}`);
  }
  return p;
}

// Saves a new version of the form (the server checks it again); new applications use it from then on
export async function saveForm(form) {
  const j = await call({ form }, 'saveForm');
  formCache.set(j.version, j.form);
  return j;
}
