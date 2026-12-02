// /api/cleaning   Tenant cleaning requests (30 Nov 2026, Khairul). No sign-in: the tenant opens /clean/<token>, a link
// Operations made on Operations > Housekeeping > Links (cleaningLinks/{token}, one per booking or tenancy).
//   GET  /api/cleaning?t=<token>                 -> the unit, the time slots, the days that can be picked and the last request
//   POST /api/cleaning  { t, date, slotId, typeId, payMethod, phone, notes }  -> adds cleaningRequests/{id} (status 'pending')
//   payMethod (2 Dec 2026): 'cash' or 'qr', required; needs rules Draft 1.33 (payMethod, amount, offlinePaymentId in rqKeys)
//   POST /api/cleaning  { action: 'slip', t, name, mimeType, size, payId?, sig? } -> { uploadUrl, payId, sig }
//       QR (2 Dec 2026): opens a Drive upload for the tenant's payment screenshot into Offline Payments/<month>/<payId>.
//       The request POST then sends { payId, sig }; the server checks the folder has a file and adds offlinePayments/{payId}
//       (Pending, "Online banking / QR", submitted by "Tenant link") for Finance to check. sig proves the payId came from here.
// Price and QR: the branch that holds the link's property (branches.propertyIds) -> branchPay/{branchId} (prices by unit type,
// account name, files/qr). Set on Settings > Branch Management > Payment (lib/branch-pay.js). Cash is paid after the cleaning.
// The server checks, with the PMS service account (bypasses the rules; the browser never touches Firestore here):
//   - the link exists, is switched on and has not ended (validUntil, Malaysia time);
//   - one request at a time: the link's last request must be done, rejected or cancelled first;
//   - the day is one of the allowed weekdays, at least noticeDays ahead, at most aheadDays ahead and not after validUntil;
//   - the slot and cleaning type are in config/housekeeping.
// The link is updated in the same write with a precondition (its update time), so two quick taps can't make two requests.
// Operations get a notification (recipientRole 'operations').
// Vercel variables (already set for api/push.js and api/hk-password.js, nothing new): FIREBASE_ADMIN_JSON.
// Local `npm run dev` runs this too (vite.config.js) when FIREBASE_ADMIN_JSON is in vercel-drive.env.local.
// KEEP IN STEP WITH src/lib/cleaning.js (DEFAULT_HK_CFG, allowedDays) and the cleaning rules in firebase/firestore.rules (Draft 1.25).
import { createSign, createHmac, randomBytes } from 'node:crypto';
import { serverUploadSession, serverFileCount } from './drive.js';

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const b64 = v => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');

// Same defaults as lib/cleaning.js DEFAULT_HK_CFG
const DEFAULTS = {
  slots: [{ id: 'am', label: 'AM', time: '9:00 AM to 1:00 PM' }, { id: 'pm', label: 'PM', time: '2:00 PM to 6:00 PM' }],
  types: [{ id: 'standard', label: 'Standard cleaning', points: 10 }],
  days: [1, 2, 3, 4, 5, 6], noticeDays: 1, aheadDays: 14, note: ''
};
const OPEN = ['pending', 'assigned'];

function serviceKey() {
  try { const k = JSON.parse(process.env.FIREBASE_ADMIN_JSON || ''); if (k.client_email && k.private_key && k.project_id) return k; } catch { /* below */ }
  throw new HttpError(500, 'The cleaning service is not set up yet. Please contact Widebed.');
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
  if (!r.ok) throw new HttpError(500, 'The cleaning service could not connect. Please try again later.');
  cached = { token: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  return cached.token;
}

// ---- Firestore REST ----
const fromValue = v => {
  if (v == null || 'nullValue' in v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromValue);
  if ('mapValue' in v) return fromFields(v.mapValue.fields);
  return null;
};
const fromFields = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, fromValue(v)]));
const toValue = v => {
  if (v == null) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toValue) } };
  if (typeof v === 'object') return { mapValue: { fields: toFields(v) } };
  return { stringValue: String(v) };
};
const toFields = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, toValue(v)]));

const base = key => `https://firestore.googleapis.com/v1/projects/${key.project_id}/databases/(default)/documents`;
const docName = (key, path) => `projects/${key.project_id}/databases/(default)/documents/${path}`;
async function getDoc(key, tok, path) {
  const r = await fetch(`${base(key)}/${path}`, { headers: { Authorization: `Bearer ${tok}` } });
  if (r.status === 404) return null;
  if (!r.ok) throw new HttpError(502, 'The cleaning service is busy. Please try again.');
  const d = await r.json();
  return { data: fromFields(d.fields), updateTime: d.updateTime };
}

// ---- Dates (Malaysia, UTC+8) ----
const today = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const addDays = (ymd, n) => new Date(Date.parse(ymd + 'T00:00:00Z') + n * 86400e3).toISOString().slice(0, 10);
const isoDow = ymd => { const d = new Date(ymd + 'T00:00:00Z').getUTCDay(); return d === 0 ? 7 : d; };
// The days a tenant may pick (same as lib/cleaning.js allowedDays)
function allowedDays(cfg, link, now = today()) {
  const out = [];
  const from = addDays(now, cfg.noticeDays), last = addDays(now, cfg.aheadDays);
  for (let d = from; d <= last; d = addDays(d, 1)) {
    if (link.validUntil && d > link.validUntil) break;
    if (link.validFrom && d < link.validFrom) continue;
    if (cfg.days.includes(isoDow(d))) out.push(d);
  }
  return out;
}
function configOf(raw) {
  const c = raw || {};
  const int = (v, lo, hi, dflt) => (Number.isInteger(v) && v >= lo && v <= hi ? v : dflt);
  return {
    slots: Array.isArray(c.slots) && c.slots.length ? c.slots.filter(s => s && s.id && s.label) : DEFAULTS.slots,
    types: Array.isArray(c.types) && c.types.length ? c.types.filter(t => t && t.id && t.label) : DEFAULTS.types,
    days: Array.isArray(c.days) && c.days.length ? c.days.filter(Number.isInteger) : DEFAULTS.days,
    noticeDays: int(c.noticeDays, 0, 14, DEFAULTS.noticeDays), aheadDays: int(c.aheadDays, 1, 60, DEFAULTS.aheadDays),
    note: typeof c.note === 'string' ? c.note.slice(0, 500) : ''
  };
}

const TOKEN = /^[A-Za-z0-9]{20,40}$/;
const newId = () => { const a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'; return [...randomBytes(20)].map(b => a[b % 62]).join(''); };
const firstName = n => String(n || '').trim().split(/\s+/)[0] || '';

// The link, its settings and its last request; throws when the link can't be used at all
async function load(key, tok, t) {
  if (!TOKEN.test(t || '')) throw new HttpError(404, 'This cleaning link is not valid. Please check the link Widebed sent you.');
  const link = await getDoc(key, tok, `cleaningLinks/${t}`);
  if (!link) throw new HttpError(404, 'This cleaning link is not valid. Please check the link Widebed sent you.');
  if (link.data.active === false) throw new HttpError(410, 'This cleaning link has been switched off. Please contact Widebed.');
  if (link.data.validUntil && link.data.validUntil < today()) throw new HttpError(410, 'This cleaning link has ended with your stay.');
  const cfg = configOf((await getDoc(key, tok, 'config/housekeeping'))?.data);
  const lastId = link.data.lastRequestId || '';
  const last = lastId ? await getDoc(key, tok, `cleaningRequests/${lastId}`) : null;
  return { link, cfg, last: last ? { id: lastId, ...last.data } : null };
}

// ---- Payment (2 Dec 2026) ----
// KEEP IN STEP with lib/branch-pay.js (typeKey, startPrice). branchPay.prices = [{ type, amount }], one per unit type;
// a unit with no type uses the "Type not set" row; a type with no saved price uses its starting price.
const typeKey = t => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '') || 'typenotset';
function startPrice(type) {
  const t = String(type || '').toLowerCase();
  if (t.includes('dual') || t.includes('penthouse')) return 150;
  const m = /(\d+)\s*-?\s*(b|br|bed|bedroom|bedrooms)\b/.exec(t);
  return m && +m[1] >= 3 ? 150 : 100;
}
async function listDocs(key, tok, coll) {
  const r = await fetch(`${base(key)}/${coll}?pageSize=300`, { headers: { Authorization: `Bearer ${tok}` } });
  if (!r.ok) throw new HttpError(502, 'The cleaning service is busy. Please try again.');
  return ((await r.json()).documents || []).map(x => ({ id: x.name.split('/').pop(), data: fromFields(x.fields) }));
}
// The link's price (by its unit's type and its branch's prices), the branch's account name and QR picture
async function payInfo(key, tok, d, withQr = true) {
  const [unit, branches] = await Promise.all([d.unitId ? getDoc(key, tok, `units/${d.unitId}`) : null, listDocs(key, tok, 'branches')]);
  const has = b => Array.isArray(b.data.propertyIds) && b.data.propertyIds.includes(d.propertyId);
  const br = branches.find(b => b.data.active !== false && has(b)) || branches.find(has);
  const bp = br ? await getDoc(key, tok, `branchPay/${br.id}`) : null;
  const type = String(unit?.data?.info?.type || '').trim(), k = typeKey(type);
  const row = (Array.isArray(bp?.data.prices) ? bp.data.prices : []).find(x => x && typeKey(x.type) === k);
  let amount = Number(row?.amount);
  if (!row || !Number.isFinite(amount) || amount < 0) amount = startPrice(type);
  const qr = withQr && bp?.data.hasQr ? String((await getDoc(key, tok, `branchPay/${br.id}/files/qr`))?.data.data || '') : '';
  return { amount: Math.round(amount * 100) / 100, accountName: bp?.data.accountName || '', qrOk: !!(bp?.data.hasQr), qr };
}
// The screenshot's record id is signed, so a tenant can only send back an id this server gave out
const PAY_ID = /^[A-Za-z0-9]{20}$/;
const signPay = (key, t, payId) => createHmac('sha256', key.private_key).update(`cleaning-pay:${t}:${payId}`).digest('base64url').slice(0, 32);

// What the tenant sees of a request (no staff names)
const showReq = r => r && {
  status: r.status, date: r.date, slotLabel: r.slotLabel || '', slotTime: r.slotTime || '', typeLabel: r.typeLabel || '', payMethod: r.payMethod || '',
  amount: Number.isFinite(r.amount) ? r.amount : null,
  rejectReason: r.status === 'rejected' ? (r.rejectReason || '') : '', open: OPEN.includes(r.status)
};

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const key = serviceKey();
    if (req.method === 'GET') {
      const t = String(req.query?.t || new URL(req.url, 'http://x').searchParams.get('t') || '');
      const tok = await googleToken(key);
      const { link, cfg, last } = await load(key, tok, t);
      const d = link.data;
      // A price lookup problem must not stop the page opening (sending checks again and says what is wrong)
      const pay = await payInfo(key, tok, d).catch(e => { console.error('[cleaning] pay info', e.message); return { amount: null, accountName: '', qrOk: false, qr: '' }; });
      return res.status(200).json({
        property: d.propertyName || '', unit: d.unitCode || '', tenant: firstName(d.tenantName), validUntil: d.validUntil || '',
        slots: cfg.slots.map(s => ({ id: s.id, label: s.label, time: s.time || '' })), types: cfg.types.map(x => ({ id: x.id, label: x.label })),
        days: allowedDays(cfg, d), note: cfg.note, last: showReq(last), pay
      });
    }
    if (req.method !== 'POST') throw new HttpError(405, 'Not allowed.');

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    // QR: open an upload for the payment screenshot (before the request is sent)
    if (body.action === 'slip') {
      const t = String(body.t || ''), tok = await googleToken(key);
      const { link, last } = await load(key, tok, t);
      if (last && OPEN.includes(last.status)) throw new HttpError(409, 'You already have a cleaning request waiting. You can ask for another once it is done.');
      const mime = String(body.mimeType || '');
      if (!/^image\/[a-z0-9.+-]+$/i.test(mime) && mime !== 'application/pdf') throw new HttpError(400, 'Upload a picture or PDF of your payment.');
      if (Number(body.size) > 10 * 1024 * 1024) throw new HttpError(400, 'That file is too big (10 MB at most).');
      // The same id again (a second try or another file) when the tenant sends back one this server signed
      const again = PAY_ID.test(String(body.payId || '')) && String(body.sig || '') === signPay(key, t, body.payId);
      const payId = again ? String(body.payId) : newId(), d = link.data;
      const s = await serverUploadSession({ kind: 'offline-payments', recordId: payId, label: `${today()} Cleaning ${d.unitCode || ''} ${d.tenantName || ''}`,
        name: String(body.name || 'payment').slice(0, 120), mimeType: mime, origin: req.headers?.origin || '' });
      return res.status(200).json({ uploadUrl: s.uploadUrl, payId, sig: signPay(key, t, payId) });
    }
    const t = String(body.t || ''), date = String(body.date || ''), slotId = String(body.slotId || ''), typeId = String(body.typeId || '');
    const phone = String(body.phone || '').trim().slice(0, 30), notes = String(body.notes || '').trim().slice(0, 500);
    if (phone && !/^[0-9+()\-\s]{6,30}$/.test(phone)) throw new HttpError(400, 'Check the phone number.');
    const payMethod = String(body.payMethod || '');
    if (!['cash', 'qr'].includes(payMethod)) throw new HttpError(400, 'Please choose how you will pay: Cash or QR.');
    const tok = await googleToken(key);
    const { link, cfg, last } = await load(key, tok, t);
    const d = link.data;
    if (last && OPEN.includes(last.status)) throw new HttpError(409, 'You already have a cleaning request waiting. You can ask for another once it is done.');
    if (!allowedDays(cfg, d).includes(date)) throw new HttpError(400, 'That day can no longer be picked. Please choose another day.');
    const slot = cfg.slots.find(s => s.id === slotId);
    if (!slot) throw new HttpError(400, 'Please choose a time slot.');
    const type = cfg.types.find(x => x.id === typeId) || (cfg.types.length === 1 ? cfg.types[0] : null);
    if (!type) throw new HttpError(400, 'Please choose the type of cleaning.');
    // 2 Dec 2026: the price (never from the browser), and for QR the uploaded screenshot
    const pay = await payInfo(key, tok, d, false);
    let payId = '', slipLink = '';
    if (payMethod === 'qr') {
      if (!pay.qrOk) throw new HttpError(400, 'QR payment is not available for this unit. Please choose Cash.');
      payId = String(body.payId || '');
      if (!PAY_ID.test(payId) || String(body.sig || '') !== signPay(key, t, payId)) throw new HttpError(400, 'Please upload the screenshot of your QR payment.');
      const f = await serverFileCount({ kind: 'offline-payments', recordId: payId, label: `${today()} Cleaning ${d.unitCode || ''} ${d.tenantName || ''}` });
      if (!f.count) throw new HttpError(400, 'Please upload the screenshot of your QR payment.');
      slipLink = f.folderLink;
    }

    const id = newId();
    const request = {
      linkId: t, source: 'link', status: 'pending',
      propertyId: d.propertyId || '', propertyName: d.propertyName || '', unitId: d.unitId || '', unitCode: d.unitCode || '',
      tenantName: d.tenantName || '', phone: phone || d.phone || '', bookingRef: d.bookingRef || '',
      date, slotId: slot.id, slotLabel: String(slot.label).slice(0, 40), slotTime: String(slot.time || '').slice(0, 60),
      typeId: type.id, typeLabel: String(type.label).slice(0, 60), points: Number.isFinite(type.points) ? type.points : 0, notes, payMethod,
      amount: pay.amount, offlinePaymentId: payId,
      createdBy: '', createdByName: 'Tenant link'
    };
    const now = f => ({ fieldPath: f, setToServerValue: 'REQUEST_TIME' });
    const noteId = newId();
    const writes = [
      { update: { name: docName(key, `cleaningRequests/${id}`), fields: toFields(request) }, currentDocument: { exists: false }, updateTransforms: [now('createdAt'), now('updatedAt')] },
      { update: { name: docName(key, `cleaningLinks/${t}`), fields: toFields({ lastRequestId: id }) }, updateMask: { fieldPaths: ['lastRequestId'] },
        updateTransforms: [now('lastRequestAt')], currentDocument: { updateTime: link.updateTime } },
      // Operations hear about it (same fields as services/notificationService.js send())
      { update: { name: docName(key, `notifications/${noteId}`), fields: toFields({
        recipientUid: null, recipientRole: 'operations', title: `Cleaning request: ${d.unitCode || 'a unit'}`.slice(0, 200),
        message: `${d.tenantName || 'A tenant'} asked for ${type.label} on ${date} (${slot.label}), ${payMethod === 'qr' ? `paid RM ${pay.amount.toFixed(2)} by QR (to be checked)` : `paying RM ${pay.amount.toFixed(2)} cash after the cleaning`}. Review it on Facilities > Cleaning Requests.`.slice(0, 600),
        type: 'cleaning', link: '/Operations/cleaning-requests/requests', refId: id, readBy: [], starredBy: [], createdByUid: null, createdByName: 'Tenant link' }) },
        currentDocument: { exists: false }, updateTransforms: [now('createdAt')] }
    ];
    // QR: the payment goes to Offline Payments as Pending for Finance to check (same fields as the page's own records)
    if (payMethod === 'qr') {
      const prop = d.propertyId ? await getDoc(key, tok, `properties/${d.propertyId}`) : null;
      const state = prop?.data.state || prop?.data.info?.state || '';
      writes.push({ update: { name: docName(key, `offlinePayments/${payId}`), fields: toFields({
        ...(state ? { state } : {}), kind: 'cleaning', cleaningRequestId: id, date: today(), amount: pay.amount,
        propertyId: d.propertyId || '', propertyName: d.propertyName || '', unitCode: d.unitCode || '', guest: d.tenantName || '',
        purpose: `Cleaning on ${date} (${slot.label})${d.bookingRef ? ', booking ' + d.bookingRef : ''}, paid by QR on the tenant link`.slice(0, 300),
        mode: 'Online banking / QR', bankRef: '', docsLink: slipLink, remarks: '', status: 'Pending', verifiedByName: '', verifiedDate: '',
        createdBy: '', submittedByName: 'Tenant link' }) }, currentDocument: { exists: false }, updateTransforms: [now('createdAt')] });
      const finId = newId();
      writes.push({ update: { name: docName(key, `notifications/${finId}`), fields: toFields({
        recipientUid: null, recipientRole: 'finance', title: `QR payment to check: cleaning ${d.unitCode || ''}`.slice(0, 200),
        message: `${d.tenantName || 'A tenant'} paid RM ${pay.amount.toFixed(2)} by QR for a cleaning on ${date}. Check it on Offline Payments.`.slice(0, 600),
        type: 'payment', link: '/Finance/offline-payments', refId: payId, readBy: [], starredBy: [], createdByUid: null, createdByName: 'Tenant link' }) },
        currentDocument: { exists: false }, updateTransforms: [now('createdAt')] });
    }
    const r = await fetch(`${base(key)}:commit`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` }, body: JSON.stringify({ writes }) });
    if (!r.ok) {
      if (r.status === 400 || r.status === 409 || r.status === 412) throw new HttpError(409, 'Your request was just sent. Please refresh the page.');
      throw new HttpError(502, 'Your request could not be sent. Please try again.');
    }
    return res.status(200).json({ ok: true, last: showReq({ ...request }) });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Something went wrong. Please try again.' });
    if (!e.status) console.error('[cleaning]', e);
  }
}
