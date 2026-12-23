// POST /api/password   Staff password emails and the set-password page (23 Dec 2026)
//   { action: 'send', email }            no sign-in needed (Forgot password, new staff, resets). Emails a Widebed
//        "set your password" link when the address belongs to an active staff account. The answer is the same when it
//        doesn't, so nobody can test which emails have accounts. 5 emails an hour for one address.
//   { action: 'set', code, password }    the set-password page. The server checks the strong rule, uses the code with
//        Firebase, then clears that email's sign-in lockout and the "password too simple" mark.
// The email goes through the company Apps Script (action 'portalMail', apps-script-uploads/Code.gs).
// Vercel variables (all set already): FIREBASE_ADMIN_JSON, FIREBASE_API_KEY, DRIVE_SCRIPT_URL, DRIVE_SCRIPT_KEY.
// PMS_SITE_URL is optional: the address the link opens; without it, the address the request came to.
import { createSign, createHash } from 'node:crypto';
import { strongPassword } from './login-guard.js';

export const MAX_MAIL = 5, MAIL_WINDOW_MS = 3600e3;
const HK_DOMAIN = 'housekeeping.widebed.com';   // same as lib/housekeeping.js: no mailbox there
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const b64 = v => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');
const hash = s => createHash('sha256').update(String(s)).digest('hex').slice(0, 40);   // as login-guard.js
const lower = s => String(s || '').trim().toLowerCase();
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function serviceKey() {
  try { const k = JSON.parse(process.env.FIREBASE_ADMIN_JSON || ''); if (k.client_email && k.private_key && k.project_id) return k; } catch { /* below */ }
  throw new HttpError(500, 'FIREBASE_ADMIN_JSON is missing or not valid on the server.');
}
function apiKey() {
  const k = process.env.FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY;
  if (!k) throw new HttpError(500, 'FIREBASE_API_KEY is not set on the server.');
  return k;
}
let cached = { token: '', exp: 0 };
async function googleToken(key) {
  if (cached.token && cached.exp > Date.now() + 60000) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'RS256', typ: 'JWT' });
  const body = b64({ iss: key.client_email, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
    scope: 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/identitytoolkit' });
  const sig = createSign('RSA-SHA256').update(`${head}.${body}`).sign(key.private_key, 'base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${body}.${sig}` }) });
  const j = await r.json();
  if (!r.ok) throw new HttpError(500, `Google sign-in failed: ${j.error_description || j.error || r.status}`);
  cached = { token: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  return cached.token;
}

// ---------- Firestore and Auth (service account) ----------
async function fsCall(key, path, init = {}) {
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${key.project_id}/databases/(default)/documents/${path}`,
    { ...init, headers: { Authorization: `Bearer ${await googleToken(key)}`, 'Content-Type': 'application/json' } });
  if (r.status === 404) return null;
  if (!r.ok) throw new HttpError(502, `Firestore refused (${r.status}).`);
  return r.json().catch(() => ({}));
}
async function authCall(key, what, body) {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${key.project_id}/${what}`, { method: 'POST',
    headers: { Authorization: `Bearer ${await googleToken(key)}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new HttpError(502, `Firebase refused (${j.error?.message || r.status}).`);
  return j;
}
// The staff account for an address: { uid, name }, or null (no account, switched off, or no staff record)
async function staffFor(key, email) {
  const u = (await authCall(key, 'accounts:lookup', { email: [email] })).users?.[0];
  if (!u?.localId || u.disabled) return null;
  const f = (await fsCall(key, `users/${u.localId}`))?.fields;
  if (!f || f.active?.booleanValue === false || !f.role?.stringValue) return null;
  return { uid: u.localId, name: f.displayName?.stringValue || '' };
}

async function countMail(key, email) {
  const path = `loginGuard/m_${hash(email)}`, now = Date.now(), f = (await fsCall(key, path))?.fields || {};
  const firstAt = Number(f.firstAt?.integerValue || 0), fresh = !firstAt || now - firstAt > MAIL_WINDOW_MS;
  const count = (fresh ? 0 : Number(f.count?.integerValue || 0)) + 1;
  if (count > MAX_MAIL) throw new HttpError(429, 'Too many emails to this address. Try again in an hour.');
  await fsCall(key, `${path}?updateMask.fieldPaths=count&updateMask.fieldPaths=firstAt`, { method: 'PATCH',
    body: JSON.stringify({ fields: { count: { integerValue: String(count) }, firstAt: { integerValue: String(fresh ? now : firstAt) } } }) });
}

// Never from x-forwarded-host: a caller can set that, and the link carries the password code
function siteOf(req) {
  if (process.env.PMS_SITE_URL) return process.env.PMS_SITE_URL.replace(/\/+$/, '');
  const host = String(req.headers.host || '');
  if (!/^[A-Za-z0-9.-]+(:\d+)?$/.test(host)) throw new HttpError(500, 'PMS_SITE_URL is not set on the server.');
  return `${/^(localhost|127\.|192\.168\.|10\.)/.test(host) ? 'http' : 'https'}://${host}`;
}

const LOGO = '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';
function passwordMail(name, link) {
  const hello = `Hello${name ? ' ' + String(name).replace(/[\r\n\t]+/g, ' ').trim().slice(0, 80) : ''},`;
  const ask = 'Use the button below to choose a password for the Widebed PMS.';
  const note = 'The link works once and expires after 1 hour. If you did not ask for this, you can ignore this email.';
  return {
    subject: 'Set your Widebed PMS password',
    text: [hello, '', 'Open this link to choose a password for the Widebed PMS:', link, '', note].join('\n'),
    html: `<div style="background:#f3f4f6;padding:24px 14px;font-family:Arial,Helvetica,sans-serif;color:#1b2330">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:16px;padding:28px 24px;font-size:15px;line-height:1.6">
<img src="cid:logo" alt="Widebed" width="56" height="56" style="display:block;margin:0 auto 16px;border:0">
<h1 style="font-size:21px;text-align:center;margin:0 0 16px">Set your password</h1>
<p style="margin:0 0 16px">${esc(hello)}</p><p style="margin:0">${ask}</p>
<a href="${esc(link)}" style="display:block;background:#c2452b;color:#ffffff;text-align:center;text-decoration:none;font-weight:700;padding:14px;border-radius:12px;margin:22px 0">Set my password</a>
<p style="font-size:12.5px;color:#6b7280;margin:0">${note}</p></div>
<p style="text-align:center;font-size:12px;color:#8b8f96;margin:16px 0 0">Widebed Property Management</p></div>`
  };
}
async function mailScript(to, mail) {
  const url = process.env.DRIVE_SCRIPT_URL;
  if (!url) throw new HttpError(500, 'DRIVE_SCRIPT_URL is not set on the server.');
  let j;
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, signal: AbortSignal.timeout(20000),
      body: JSON.stringify({ action: 'portalMail', key: process.env.DRIVE_SCRIPT_KEY || '', to, ...mail, image: { type: 'image/png', data: LOGO } }) });
    j = await r.json();
  } catch (e) { console.error('[password mail]', e.message); throw new HttpError(502, 'Could not send the email. Please try again.'); }
  if (!j.ok) { console.error('[password mail]', j.error); throw new HttpError(502, 'Could not send the email. Please try again.'); }
}

async function send(req, body) {
  const email = lower(body.email);
  if (!/^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$/.test(email) || email.length > 200) throw new HttpError(400, 'That email address does not look right.');
  if (email.endsWith('@' + HK_DOMAIN)) return { ok: true };
  const key = serviceKey(), site = siteOf(req);
  await countMail(key, email);
  const staff = await staffFor(key, email);
  if (!staff) return { ok: true };
  const j = await authCall(key, 'accounts:sendOobCode', { requestType: 'PASSWORD_RESET', email, returnOobLink: true });
  const code = new URL(j.oobLink).searchParams.get('oobCode');
  await mailScript(email, passwordMail(staff.name, `${site}/set-password?oobCode=${encodeURIComponent(code)}`));
  return { ok: true };
}

async function set(body) {
  const code = String(body.code || ''), password = String(body.password || '');
  if (!strongPassword(password)) throw new HttpError(400, 'The password needs 8 or more characters with a capital letter, a small letter, a number and a symbol.');
  if (!code || code.length > 1000) throw new HttpError(410, 'This link has ended.');
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:resetPassword?key=${apiKey()}`, { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ oobCode: code, newPassword: password }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const why = String(j.error?.message || '');
    if (/OOB_CODE/.test(why)) throw new HttpError(410, 'This link has ended.');
    if (/WEAK_PASSWORD|PASSWORD_DOES_NOT_MEET/.test(why)) throw new HttpError(400, 'Firebase says this password is too weak. Try a longer one.');
    throw new HttpError(502, 'Could not save the password. Please try again.');
  }
  // The password is saved. Clearing the lockout and the "too simple" mark must not turn that into an error.
  try {
    const key = serviceKey(), email = lower(j.email);
    await fsCall(key, `loginGuard/e_${hash(email)}`, { method: 'DELETE' });
    const staff = await staffFor(key, email);
    if (staff) await fsCall(key, `users/${staff.uid}?updateMask.fieldPaths=weakPassword`, { method: 'PATCH', body: JSON.stringify({ fields: { weakPassword: { booleanValue: false } } }) });
  } catch (e) { console.error('[password] after reset:', e.message); }
  return { ok: true };
}

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') throw new HttpError(405, 'POST only.');
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const out = body.action === 'send' ? await send(req, body) : body.action === 'set' ? await set(body)
      : (() => { throw new HttpError(400, 'Unknown action.'); })();
    res.status(200).json(out);
  } catch (e) {
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Something went wrong. Please try again.' });
    if (!e.status || e.status >= 500) console.error('[password]', e);
  }
}
