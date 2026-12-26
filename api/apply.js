// POST /api/apply   Employment applications (9 Dec 2026, Khairul).
//   { action: 'submit', answers, trap }                          public -> { id, ref }
//   { action: 'upload', step: 'start', id, kind, name, mimeType, size }   public, 1 hour after submit -> { uploadUrl }
//   { action: 'upload', step: 'done', id, kind, fileId }                  saves the uploaded file on the application
//   { action: 'import', step, ... }   Authorization: Bearer <ID token>, HR or Director
//       step 'check' { filloutIds } | 'rows' { rows } -> { items: [{ filloutId, id, pending: [file numbers] }] }
//       step 'file' { id, index }   copies one old Fillout file into the applicant's folder in HR's Drive
//   { action: 'form' }                public -> { version, form }   the questions to show
//   { action: 'rejectEmail', id, subject?, text? }   HR or Director (Bearer token): emails the applicant of a rejected application (from
//       hr@widebed.com). subject + text replace the template for this applicant only; what was sent is kept on the application.
//   { action: 'checkEmail' }          HR or Director (Bearer token): what passes and what does not for the two email scripts
//   { action: 'saveForm', form }      HR or Director (Bearer token) -> { version, form }   saves a new version of the questions
//   { action: 'testDesign', html }    Director, or HR with the 'mailDesign.view' tick: emails a sample to the caller's own address
// applications/{id} is written only here, with the service account (FIREBASE_ADMIN_JSON, as api/push.js).
// Files go to HR's own Google Drive: Job Applications / AP-0001 / Resume | Payslip.
import { createSign, createHash } from 'node:crypto';
import { audienceOf } from './_audience.js';
import { applicationDrive } from './drive.js';
import { FILE_KINDS, FILE_MAX, FILE_MB, FILE_EXT } from '../src/lib/application-fields.js';
import { cleanAnswers, capsAnswers, problems, cleanForm, fileKinds, DEFAULT_FORM } from '../src/lib/application-form.js';
import { rejectMail, validEmail, mailHtml, signatureParts, designProblem, MAIL_LIMITS, HTML_MAX } from '../src/lib/application-email.js';

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const b64 = v => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');
const HOUR = 3600e3;
const SENDS_PER_HOUR = 5;      // applications from one internet address in one clock hour
const UPLOAD_STARTS = 15;      // upload attempts per application (10 files plus retries)
const OLD_HOST = 'prod-fillout-oregon-s3.s3.us-west-2.amazonaws.com';   // the only place an old file may be fetched from

function adminKey() {
  try { const k = JSON.parse(process.env.FIREBASE_ADMIN_JSON || ''); if (k.client_email && k.private_key && k.project_id) return k; } catch { /* below */ }
  throw new HttpError(500, 'The server is not set up for applications (FIREBASE_ADMIN_JSON).');
}
let cached = { token: '', exp: 0 };
async function googleToken(key) {
  if (cached.token && cached.exp > Date.now() + 60000) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'RS256', typ: 'JWT' });
  const body = b64({ iss: key.client_email, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600, scope: 'https://www.googleapis.com/auth/datastore' });
  const sig = createSign('RSA-SHA256').update(`${head}.${body}`).sign(key.private_key, 'base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${body}.${sig}` }) });
  const j = await r.json();
  if (!r.ok) throw new HttpError(500, 'Server sign-in failed.');
  cached = { token: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  return cached.token;
}

// ---- Firestore REST ----
const enc = v => v === null || v === undefined ? { nullValue: null }
  : v instanceof Date ? { timestampValue: v.toISOString() }
    : typeof v === 'boolean' ? { booleanValue: v }
      : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v })
        : typeof v === 'string' ? { stringValue: v }
          : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } }
            : { mapValue: { fields: fieldsOf(v) } };
const fieldsOf = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)]));
const dec = v => 'stringValue' in v ? v.stringValue : 'booleanValue' in v ? v.booleanValue : 'integerValue' in v ? Number(v.integerValue)
  : 'doubleValue' in v ? v.doubleValue : 'timestampValue' in v ? new Date(v.timestampValue)
    : 'arrayValue' in v ? (v.arrayValue.values || []).map(dec) : 'mapValue' in v ? plain(v.mapValue) : null;
const plain = d => Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, dec(v)]));

async function store() {
  const key = adminKey(), tok = await googleToken(key);
  const root = `projects/${key.project_id}/databases/(default)/documents`, url = `https://firestore.googleapis.com/v1/${root}`;
  const headers = { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' };
  const post = (path, body) => fetch(`${url}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
  const get = async (path, tx) => {
    const r = await fetch(`${url}/${path}${tx ? `?transaction=${encodeURIComponent(tx)}` : ''}`, { headers });
    if (r.status === 404) return null;
    if (!r.ok) throw new HttpError(r.status === 409 ? 409 : 502, 'The database did not answer. Try again.');
    return plain(await r.json());
  };
  // work(read, write) runs inside one Firestore transaction and is tried again when someone else got there first
  async function transaction(work) {
    for (let attempt = 0; ; attempt++) {
      try {
        const began = await post(':beginTransaction', {});
        if (!began.ok) throw new HttpError(502, 'The database did not answer. Try again.');
        const tx = (await began.json()).transaction, writes = [];
        // write(path, data) replaces the record; only: change just those fields
        const result = await work(path => get(path, tx), (path, data, only) => writes.push({
          update: { name: `${root}/${path}`, fields: fieldsOf(data) }, ...(only ? { updateMask: { fieldPaths: only } } : {}) }));
        const done = await post(':commit', { transaction: tx, writes });
        if (!done.ok) throw new HttpError(done.status === 409 ? 409 : 502, 'Could not save. Try again.');
        return result;
      } catch (e) {
        if (e.status !== 409 || attempt >= 4) throw e;
        await new Promise(r => setTimeout(r, 150 * (attempt + 1) + Math.random() * 200));
      }
    }
  }
  const all = async collectionId => {
    const r = await post(':runQuery', { structuredQuery: { from: [{ collectionId }], limit: 1000 } });
    if (!r.ok) throw new HttpError(502, 'The database did not answer.');
    return (await r.json()).filter(x => x.document).map(x => ({ id: x.document.name.split('/').pop(), ...plain(x.document) }));
  };
  const add = async (collectionId, data) => {
    const r = await post(`/${collectionId}`, { fields: fieldsOf(data) });
    if (!r.ok) throw new HttpError(502, 'Could not save.');
  };
  return { get, transaction, all, add };
}

// Next AP- number, taken in the same transaction that writes the application (as lib/claims.js does for CL-)
async function createApplication(db, id, data) {
  return db.transaction(async (read, write) => {
    const existing = await read(`applications/${id}`);
    if (existing) return existing;
    const n = (await read('counters/applications'))?.next || 1;
    const record = { ...data, ref: 'AP-' + String(n).padStart(4, '0') };
    write('counters/applications', { next: n + 1 });
    write(`applications/${id}`, record);
    return record;
  });
}

// ---- Public: send an application ----
async function limitSender(db, req) {
  const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
  const hour = Math.floor(Date.now() / HOUR);
  const id = createHash('sha256').update(`${ip}|${hour}|apply`).digest('hex').slice(0, 40);   // the address itself is never kept
  await db.transaction(async (read, write) => {
    const count = (await read(`applyLimits/${id}`))?.count || 0;
    if (count >= SENDS_PER_HOUR) throw new HttpError(429, 'Too many applications from this connection. Please try again in an hour.');
    write(`applyLimits/${id}`, { count: count + 1, at: new Date() });
  });
}

const newId = () => createHash('sha256').update(`${Date.now()}|${Math.random()}|${process.hrtime.bigint()}`).digest('base64url').replace(/[-_]/g, '').slice(0, 20);

// The bell notification for HR and Directors, in the shape services/notificationService.js notifyGroup writes
async function tellHr(db, id, record) {
  const [users, roles] = await Promise.all([db.all('users'), db.all('roles')]);
  const toRoles = ['hr', 'director'];
  const recipientUids = audienceOf({ toRoles }, users, Object.fromEntries(roles.map(r => [r.id, r])), null);
  await db.add('notifications', {
    recipientUid: null, recipientRole: null, recipientUids, toRoles, toPerm: null, propertyId: null, branchOf: null,
    title: `New job application ${record.ref}`, message: `${record.name} applied for ${record.position}.`.slice(0, 600),
    type: 'application', link: `/HR/applications?id=${id}`, refId: id, readBy: [], starredBy: [],
    createdByUid: null, createdByName: '', createdAt: new Date()
  });
}

// The form questions. applicationForms/current is what HR saved last; applicationForms/{n} are the saved versions (never changed),
// and an application keeps its formVersion, so it can always be read with the questions it was answered against.
// Version 0 (and no version) is the original Fillout form in lib/application-form.js.
async function formAt(db, version) {
  const v = Math.floor(Number(version));
  if (!(v > 0)) return { version: 0, form: DEFAULT_FORM };
  const d = await db.get(`applicationForms/${v}`);
  return d?.form ? { version: v, form: cleanForm(d.form) } : null;
}
async function currentForm(db) {
  const d = await db.get('applicationForms/current');
  return d?.form ? { version: Number(d.version) || 0, form: cleanForm(d.form) } : { version: 0, form: DEFAULT_FORM };
}
// Public: the form to show
async function showForm() { return currentForm(await store()); }

// HR: save a new version of the form
async function saveForm(req, b) {
  const db = await store();
  const uid = await checkHr(req, db);
  let form;
  try { form = cleanForm(b.form); } catch (e) { throw new HttpError(400, e.message); }
  const now = new Date();
  const version = await db.transaction(async (read, write) => {
    const n = ((await read('applicationForms/current'))?.version || 0) + 1;
    write(`applicationForms/${n}`, { form, savedAt: now, savedBy: uid });
    write('applicationForms/current', { version: n, form, savedAt: now, savedBy: uid });
    return n;
  });
  return { version, form };
}

// An email to HR for each new application. The company Apps Script (support@widebed.com, DRIVE_SCRIPT_*) sends it, to the addresses in
// its NOTIFY_TO property; if only HR's script is connected (DRIVE_HR_SCRIPT_*), that one sends it. Only the reference, the position
// and a link: no applicant details travel by email.
async function mailHr(id, record) {
  const company = !!(process.env.DRIVE_SCRIPT_URL && process.env.DRIVE_SCRIPT_KEY);
  const url = company ? process.env.DRIVE_SCRIPT_URL : process.env.DRIVE_HR_SCRIPT_URL, key = company ? process.env.DRIVE_SCRIPT_KEY : process.env.DRIVE_HR_SCRIPT_KEY;
  if (!url || !key) return;
  const base = String(process.env.APPLY_SITE_URL || 'https://widebed-pms.vercel.app').replace(/\/+$/, '');
  const pos = String(record.position || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 80);
  const subject = `New job application ${record.ref}${pos ? ` for ${pos}` : ''}`;
  const text = ['A new job application has come in.', '', `Reference: ${record.ref}`, pos ? `Position: ${pos}` : null, '',
    'Open it in the PMS (sign in first):', `${base}/HR/applications?id=${id}`, '', 'This email leaves out the applicant details on purpose.'].filter(l => l !== null).join('\n');
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 8000);   // the applicant is never kept waiting for long
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ action: 'mail', key, subject, text }), signal: stop.signal });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || 'the script refused');
  } finally { clearTimeout(timer); }
}

// What the Apps Script said, in words that point at the fix
function friendlyScriptError(e, who) {
  const t = String(e || '');
  if (/^Not allowed/i.test(t)) return `the ${who} Google script refused the key. The key on this server (${who === 'HR' ? 'DRIVE_HR_SCRIPT_KEY' : 'DRIVE_SCRIPT_KEY'}) is not the same as PMS_KEY in that script. Open Email settings > Check the connections.`;
  if (/Unknown action/i.test(t)) return `the ${who} Google script has the old code. Replace Code.gs and deploy a new version.`;
  return t || 'the script did not answer';
}

// Asks HR's Apps Script (hr@widebed.com) to send one email to one applicant
async function hrScriptMail(payload) {
  const url = process.env.DRIVE_HR_SCRIPT_URL, key = process.env.DRIVE_HR_SCRIPT_KEY;
  if (!url || !key) throw new HttpError(500, "HR's Google script is not connected (DRIVE_HR_SCRIPT_URL).");
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 12000);
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ action: 'applicantMail', key, ...payload }), signal: stop.signal });
    const j = await r.json().catch(() => null);
    if (!j) throw new HttpError(502, "The email was not sent: the address in DRIVE_HR_SCRIPT_URL did not answer like the script. Check that the deployment is a web app for 'Anyone'. HR > Applications > Email settings > Check the connections shows more.");
    if (!j.ok) throw new HttpError(502, `The email was not sent: ${friendlyScriptError(j.error, 'HR')}`);
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(502, 'The email was not sent: could not reach the HR script.');
  } finally { clearTimeout(timer); }
}

// HR or a Director: the rejection email to the applicant. It goes only to the address on that application, only while it is rejected,
// and once for each rejection (a second press does nothing).
async function rejectEmail(req, b) {
  const db = await store();
  const uid = await checkHr(req, db);
  const id = String(b.id || '');
  if (!/^[A-Za-z0-9_-]{6,60}$/.test(id)) throw new HttpError(400, 'Bad request.');
  const a = await db.get(`applications/${id}`);
  if (!a) throw new HttpError(404, 'Application not found.');
  if (a.status !== 'rejected') throw new HttpError(409, 'This application is not rejected.');
  const last = [...(a.history || [])].reverse().find(x => x.status === 'rejected');
  const when = last?.at instanceof Date ? last.at.getTime() : 0;
  if (a.rejectEmailAt instanceof Date && a.rejectEmailAt.getTime() >= when) return { sent: false, already: true };
  if (!validEmail(a.email)) throw new HttpError(400, 'This applicant did not give a valid email address.');
  const s = await db.get('applicationSettings/rejectEmail');
  if (s && s.enabled === false) throw new HttpError(409, 'The rejection email is switched off in the email settings.');
  let m = rejectMail(s, a);
  // Edited for this applicant in the Reject popup (23 Dec 2026). The address still comes only from the application.
  if (b.subject !== undefined || b.text !== undefined) {
    const subject = String(b.subject || '').replace(/[\r\n]+/g, ' ').trim(), text = String(b.text || '').replace(/\r\n/g, '\n').trim();
    if (!subject || !text) throw new HttpError(400, 'The email needs a subject and a message.');
    if (subject.length > MAIL_LIMITS.subject || text.length > MAIL_LIMITS.body) throw new HttpError(400, 'The subject or the message is too long.');
    m = { subject, text };
  }
  const card = signatureParts(s?.signature);
  const design = (await db.get('applicationSettings/rejectDesign'))?.html;
  let html = mailHtml(m.text, { design, who: a, withCard: !!card });
  if (html.length > HTML_MAX) html = mailHtml(m.text, { who: a, withCard: !!card });   // too long for the script: the standard design
  await hrScriptMail({ to: String(a.email).trim(), subject: m.subject, text: m.text, html, ...(card ? { image: card } : {}) });
  await db.transaction(async (read, write) => write(`applications/${id}`,
    { rejectEmailAt: new Date(), rejectEmailBy: uid, rejectEmailSent: m }, ['rejectEmailAt', 'rejectEmailBy', 'rejectEmailSent']));
  return { sent: true };
}

// "Send a test to me" on the design page: the unsaved design with a sample applicant, to the caller's own sign-in address only
async function testDesign(req, b) {
  const db = await store();
  const me = {};
  await checkHr(req, db, me);
  if (!(me.user.role === 'director' || (me.user.role === 'hr' && (me.user.perms || []).includes('mailDesign.view')))) throw new HttpError(403, 'You do not have access to the email design.');
  if (!validEmail(me.email)) throw new HttpError(400, 'Your account has no email address.');
  const design = String(b.html || '');
  const bad = designProblem(design);
  if (bad) throw new HttpError(400, bad);
  const s = await db.get('applicationSettings/rejectEmail');
  const who = { name: 'Ahmad bin Abdullah', position: 'Site Supervisor', receivedAt: new Date() };
  const m = rejectMail(s, who), card = signatureParts(s?.signature);
  const html = mailHtml(m.text, { design, who, withCard: !!card });
  if (html.length > HTML_MAX) throw new HttpError(400, 'With the message filled in, the email is too long. Shorten the design.');
  await hrScriptMail({ to: me.email, subject: `[Test] ${m.subject}`.slice(0, MAIL_LIMITS.subject), text: m.text, html, ...(card ? { image: card } : {}) });
  return { sent: true, to: me.email };
}

// ---- HR or Director: "Check the connections" on the Email settings page. Shows what passes and what does not; no secret is shown. ----
const maskedId = u => { try { const m = /\/s\/([^/]+)\/exec/.exec(new URL(u).pathname); return m ? `${m[1].slice(0, 6)}...${m[1].slice(-4)}` : 'an unusual address'; } catch { return 'not a valid address'; } };
async function probeScript(url, key) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 10000);
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ action: 'ping', key }), signal: stop.signal });
    const text = await r.text();
    let j = null; try { j = JSON.parse(text); } catch { /* a web page */ }
    if (!j) return { reached: false, detail: `It answered (HTTP ${r.status}) with a web page, not the script. In Apps Script: Deploy > Manage deployments, the web app must run as Me and be open to Anyone.` };
    if (j.ok) return { reached: true, key: true, current: true, data: j };
    if (/^Not allowed/i.test(j.error || '')) return { reached: true, key: false };
    if (/Unknown action/i.test(j.error || '')) return { reached: true, key: true, current: false };
    return { reached: true, key: true, current: true, error: j.error };
  } catch { return { reached: false, detail: 'No answer. The address may be wrong, or that deployment has been archived.' }; }
  finally { clearTimeout(timer); }
}
async function checkEmail(req) {
  const db = await store();
  await checkHr(req, db);
  const sets = [
    { who: 'HR', name: 'HR script (hr@widebed.com): sends the rejection email', url: process.env.DRIVE_HR_SCRIPT_URL, key: process.env.DRIVE_HR_SCRIPT_KEY, uv: 'DRIVE_HR_SCRIPT_URL', kv: 'DRIVE_HR_SCRIPT_KEY' },
    { who: 'company', name: 'Company script (support@widebed.com): sends the note to HR', url: process.env.DRIVE_SCRIPT_URL, key: process.env.DRIVE_SCRIPT_KEY, uv: 'DRIVE_SCRIPT_URL', kv: 'DRIVE_SCRIPT_KEY' }
  ];
  const groups = [];
  for (const s of sets) {
    const checks = [], add = (label, ok, detail = '') => checks.push({ label, ok, detail });
    add(`${s.uv} is set on this server`, !!s.url, s.url ? `Project ending ${maskedId(s.url)}` : 'Not set for this environment (Production, Preview or local).');
    add(`${s.kv} is set on this server`, !!s.key, s.key ? `${s.key.length} characters${s.key.length < 20 ? ', but the script refuses keys under 20' : ''}${s.key !== s.key.trim() ? ', and it has a space at the start or end' : ''}` : 'Not set for this environment.');
    if (s.who === 'HR' && s.url && sets[1].url && s.url === sets[1].url) add('HR and company addresses are different', false, 'Both point at the same script. DRIVE_HR_SCRIPT_URL should be HR\'s own script.');
    let probe = null;
    if (s.url && s.key) {
      probe = await probeScript(s.url, s.key);
      add('The script answers', probe.reached, probe.detail || '');
      if (probe.reached) add('The script accepts the key', probe.key, probe.key ? '' : 'The key is not the same as PMS_KEY in the script properties (or PMS_KEY is under 20 characters). In the script, the Executions log shows the lengths of both.');
      if (probe.key) add('The script has the new code', probe.current, probe.current ? `Version ${probe.data?.version || ''}` : 'It has the old Code.gs. Replace it and deploy a new version (Manage deployments > pencil > New version).');
      if (probe.data) {
        add('It can send email', probe.data.mailLeft >= 0, probe.data.mailError ? `${probe.data.mailError}. Run authorize in the script editor and approve the email permission.` : `${probe.data.mailLeft} left today`);
        add('Sends as', !!probe.data.account, probe.data.account || 'Could not read the account (not a problem).');
        if (s.who === 'company') add('NOTIFY_TO is set in the script', !!probe.data.notifyTo, probe.data.notifyTo ? '' : 'Add the property NOTIFY_TO with the HR address.');
      }
    }
    groups.push({ name: s.name, checks });
  }
  return { groups };
}

async function submit(req, b) {
  // The trap box is hidden from people; a robot that fills it gets a normal answer and nothing is saved
  if (String(b.trap || '').trim()) return { id: newId(), ref: 'AP-0000' };
  const db = await store();
  // The version the person was shown; the latest one if it is missing
  const at = (b.version !== undefined && await formAt(db, b.version)) || await currentForm(db);
  const answers = cleanAnswers(at.form, b.answers);
  const missing = problems(at.form, answers);
  if (missing.length) throw new HttpError(400, missing[0]);
  // A hard yes or no only: no typed text is kept on a new application (that is for imported answers)
  for (const m of Object.values(answers.medical)) m.raw = '';
  await limitSender(db, req);
  const id = newId(), now = new Date();
  const record = await createApplication(db, id, { ...capsAnswers(at.form, answers), status: 'new', source: 'form', formVersion: at.version, files: [], uploadStarts: 0,
    notes: '', history: [], receivedAt: now, updatedAt: now });
  await tellHr(db, id, record).catch(e => console.error('[apply] notification', e.message));
  await mailHr(id, record).catch(e => console.error('[apply] email', e.message));   // a failed email never fails the application
  return { id, ref: record.ref };
}

// ---- Public: attach files, for one hour after sending ----
async function openApplication(read, id) {
  if (!/^[A-Za-z0-9]{10,30}$/.test(id)) throw new HttpError(400, 'Bad request.');
  const a = await read(`applications/${id}`);
  if (!a || a.source !== 'form' || Date.now() - a.receivedAt?.getTime() > HOUR) throw new HttpError(403, 'The time to add files is over.');
  return a;
}
async function upload(req, b) {
  const id = String(b.id || ''), kind = String(b.kind || '');
  const db = await store();
  // The file questions are those of the form this application was answered against
  const kinds = async a => fileKinds((await formAt(db, a.formVersion))?.form || DEFAULT_FORM);

  if (b.step === 'start') {
    const name = String(b.name || '').replace(/[\\/]/g, '_').slice(-150), size = Number(b.size);
    if (!FILE_EXT.test(name)) throw new HttpError(400, 'Only PDF, Word, JPG or PNG files.');
    if (!(size > 0 && size <= FILE_MB * 1024 * 1024)) throw new HttpError(400, `Each file must be ${FILE_MB} MB or less.`);
    const a = await db.transaction(async (read, write) => {
      const a = await openApplication(read, id);
      if ((a.files || []).filter(f => f.kind === kind).length >= FILE_MAX) throw new HttpError(400, `At most ${FILE_MAX} files.`);
      if ((a.uploadStarts || 0) >= UPLOAD_STARTS) throw new HttpError(429, 'Too many uploads for this application.');
      write(`applications/${id}`, { uploadStarts: (a.uploadStarts || 0) + 1 }, ['uploadStarts']);
      return a;
    });
    const folder = (await kinds(a))[kind];
    if (!folder) throw new HttpError(400, 'Unknown file type.');
    const drive = await applicationDrive(a.ref, folder);
    return { uploadUrl: await drive.session({ name, mimeType: String(b.mimeType || 'application/octet-stream').slice(0, 100), size, appId: id, origin: req.headers.origin || '' }) };
  }

  if (b.step === 'done') {
    const a = await openApplication(db.get, id);
    const folder = (await kinds(a))[kind];
    if (!folder) throw new HttpError(400, 'Unknown file type.');
    const drive = await applicationDrive(a.ref, folder);
    const file = await drive.uploaded(String(b.fileId || ''), id);   // checks it really is this application's file
    await db.transaction(async (read, write) => {
      const files = (await openApplication(read, id)).files || [];
      if (files.some(f => f.id === file.id) || files.filter(f => f.kind === kind).length >= FILE_MAX) return;
      write(`applications/${id}`, { files: [...files, { ...file, kind }] }, ['files']);
    });
    return { ok: true };
  }
  throw new HttpError(400, 'Bad request.');
}

// ---- HR and Directors: bring in the old Fillout applications ----
// The role is read from the caller's own staff record, as api/drive.js roleOf does
async function checkHr(req, db, out) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  const apiKey = process.env.FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY;
  if (!m || !apiKey) throw new HttpError(401, 'Sign in again.');
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: m[1] }) });
  const found = r.ok ? (await r.json()).users?.[0] : null;
  const uid = found?.localId;
  if (!uid) throw new HttpError(401, 'Sign in again.');
  const u = await db.get(`users/${uid}`);
  if (!u || u.active === false || !['hr', 'director', 'branchDirector'].includes(u.role)) throw new HttpError(403, 'Only HR and Directors can do this.');
  if (out) Object.assign(out, { user: u, email: String(found.email || '') });
  return uid;
}

const OLD_ID = /^[A-Za-z0-9-]{6,60}$/;
const oldUrl = v => { try { const u = new URL(v); return u.protocol === 'https:' && u.hostname === OLD_HOST ? u.href : ''; } catch { return ''; } };
const item = (id, record) => ({ filloutId: record.filloutId, id, pending: (record.files || []).flatMap((f, i) => (f.id ? [] : [i])), total: (record.files || []).length });

async function importOld(req, b) {
  const db = await store();
  await checkHr(req, db);

  if (b.step === 'check') {
    const ids = (Array.isArray(b.filloutIds) ? b.filloutIds : []).map(String).filter(v => OLD_ID.test(v)).slice(0, 20);
    const found = await Promise.all(ids.map(async v => { const r = await db.get(`applications/fo_${v}`); return r ? item(`fo_${v}`, r) : null; }));
    return { items: found.filter(Boolean) };
  }

  if (b.step === 'rows') {
    const items = [];
    for (const row of (Array.isArray(b.rows) ? b.rows : []).slice(0, 5)) {
      const filloutId = String(row.filloutId || '');
      if (!OLD_ID.test(filloutId)) continue;
      const received = new Date(row.receivedAt);
      const files = (Array.isArray(row.files) ? row.files : []).filter(f => FILE_KINDS[f.kind] && oldUrl(f.url)).slice(0, 2 * FILE_MAX)
        .map(f => ({ kind: f.kind, name: String(f.name || 'file').replace(/[\\/]/g, '_').slice(-150), id: '', sourceUrl: oldUrl(f.url) }));
      // The id comes from the Fillout Submission ID, so the same file imported twice changes nothing
      // Imported answers always use the original Fillout questions (version 0), whatever the form is now
      const record = await createApplication(db, `fo_${filloutId}`, { ...capsAnswers(DEFAULT_FORM, cleanAnswers(DEFAULT_FORM, row.answers, { all: true })), filloutId, status: 'new', source: 'fillout', formVersion: 0,
        files, notes: '', history: [], receivedAt: Number.isNaN(received.getTime()) ? new Date() : received, updatedAt: new Date() });
      items.push(item(`fo_${filloutId}`, record));
    }
    return { items };
  }

  if (b.step === 'file') {
    const id = String(b.id || ''), index = Number(b.index);
    if (!/^fo_[A-Za-z0-9-]{6,60}$/.test(id)) throw new HttpError(400, 'Bad request.');
    const a = await db.get(`applications/${id}`), f = a?.files?.[index];
    if (!f) throw new HttpError(404, 'File not found.');
    if (f.id) return { ok: true };   // copied before
    const url = oldUrl(f.sourceUrl);
    if (!url) throw new HttpError(400, 'That file link is not a Fillout link.');
    const r = await fetch(url, { redirect: 'error' });
    if (!r.ok) throw new HttpError(502, `Fillout did not give the file (${r.status}).`);
    if (Number(r.headers.get('content-length')) > 25 * 1024 * 1024) throw new HttpError(413, 'The file is over 25 MB.');
    const bytes = Buffer.from(await r.arrayBuffer());
    const drive = await applicationDrive(a.ref, FILE_KINDS[f.kind]);
    const saved = await drive.put({ name: f.name, mimeType: r.headers.get('content-type') || 'application/octet-stream', bytes, appId: id });
    await db.transaction(async (read, write) => {
      const files = (await read(`applications/${id}`)).files;
      files[index] = { ...saved, kind: f.kind };   // the Fillout link is dropped only now that the copy exists
      write(`applications/${id}`, { files }, ['files']);
    });
    return { ok: true };
  }
  throw new HttpError(400, 'Bad request.');
}

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') throw new HttpError(405, 'POST only.');
    const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
    if (raw.length > 400000) throw new HttpError(413, 'That is too much text.');
    const b = JSON.parse(raw || '{}');
    const run = { submit, upload, import: importOld, form: showForm, saveForm, rejectEmail, checkEmail, testDesign }[b.action];
    if (!run) throw new HttpError(400, 'Unknown action.');
    res.status(200).json(await run(req, b));
  } catch (e) {
    // Visitors are not signed in: unexpected errors are logged, not shown
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Something went wrong. Please try again.' });
    if (!e.status) console.error('[apply]', e);
  }
}
