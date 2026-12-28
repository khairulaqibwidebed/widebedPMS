// POST /api/issue-webhook   Authorization: Bearer <Firebase ID token>   body { id: 'IS-0001', event: 'new' | 'done' }  or  { test: true }
// 28 Dec 2026: tells the automation app about On-site tickets; it sends the emails. Settings > Webhooks saves
// secureConfig/issueWebhook (Director only). The browser sends only the ticket id: everything else is worked out here.
import { createHmac } from 'node:crypto';
import { HttpError, adminKey, googleToken, caller, getDoc, listAll } from './push.js';

const FRESH_MS = 5 * 60 * 1000;   // only just after the ticket was saved
const PATH = 'secureConfig/issueWebhook';

// Sent: { event, id, to }. 'to' is the Maintenance addresses (new tickets only).
export function maintenanceTo(t, users, maintRoleId, mode) {
  if (!maintRoleId || !t.propertyId || (mode === 'unassigned' && (t.assigneeUids || []).length)) return [];
  return users.filter(u => u.role === maintRoleId && u.active !== false && (u.properties || []).includes(t.propertyId))
    .map(u => u.email).filter(Boolean);
}

export const sign = (body, secret) => 'sha256=' + createHmac('sha256', secret).update(body).digest('hex');

async function send(cfg, payload) {
  const body = JSON.stringify(payload);
  try {
    const r = await fetch(cfg.url, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(8000), body,
      headers: { 'Content-Type': 'application/json', ...(cfg.secret ? { 'X-Widebed-Signature': sign(body, cfg.secret) } : {}) } });
    return { ok: r.ok, note: r.ok ? 'accepted' : `refused (${r.status})` };
  } catch { return { ok: false, note: 'no answer' }; }
}

// Best effort: the Webhooks page shows how the last call went.
async function remember(key, tok, r) {
  const mask = ['lastAt', 'lastOk', 'lastNote'].map(f => `updateMask.fieldPaths=${f}`).join('&');
  await fetch(`https://firestore.googleapis.com/v1/projects/${key.project_id}/databases/(default)/documents/${PATH}?${mask}`, {
    method: 'PATCH', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { lastAt: { stringValue: new Date().toISOString() }, lastOk: { booleanValue: r.ok }, lastNote: { stringValue: r.note } } })
  }).catch(() => {});
}

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') throw new HttpError(405, 'POST only.');
    const uid = await caller(req);
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const key = adminKey(), tok = await googleToken(key);
    const [me, cfg] = await Promise.all([getDoc(key, tok, `users/${uid}`), getDoc(key, tok, PATH)]);
    if (!me || me.active === false) throw new HttpError(403, 'Not allowed.');
    const ready = /^https:\/\//.test(cfg?.url || '');
    let payload;
    if (b.test) {
      if (me.role !== 'director') throw new HttpError(403, 'Directors only.');
      if (!ready) throw new HttpError(409, 'Save a webhook address first.');
      payload = { event: 'test', id: 'IS-0000', to: [] };   // the workflow ignores 'test', so nobody is emailed
    } else {
      const id = String(b.id || ''), event = b.event;
      if (!/^IS-\d{1,8}$/.test(id) || !['new', 'done'].includes(event)) throw new HttpError(400, 'Which ticket?');
      if (!cfg?.on || !ready) return res.status(200).json({ ok: true, skipped: true });
      const t = await getDoc(key, tok, `issues/${id}`);
      if (!t || t.type !== 'customer') throw new HttpError(403, 'Not allowed.');
      const [users, roles] = await Promise.all([listAll(key, tok, 'users'), listAll(key, tok, 'roles')]);
      const maint = roles.find(r => String(r.name || '').trim().toLowerCase() === 'maintenance')?.id || '';
      const mayAsk = ['director', 'branchDirector', 'operations'].includes(me.role) || t.raisedByUid === uid || t.doneByUid === uid
        || (t.assigneeUids || []).includes(uid) || (me.role === maint && (me.properties || []).includes(t.propertyId));
      const fits = event === 'done' ? t.status === 'done' : t.status !== 'done';
      if (!mayAsk || !fits || Date.now() - Date.parse(t.updatedAt || '') > FRESH_MS) throw new HttpError(403, 'Not allowed.');
      payload = { event, id, to: event === 'new' ? maintenanceTo(t, users, maint, cfg.maintenanceTo) : [] };
    }
    const r = await send(cfg, payload);
    await remember(key, tok, r);
    if (!r.ok) throw new HttpError(502, `The webhook ${r.note === 'no answer' ? 'did not answer' : r.note}.`);
    res.status(200).json({ ok: true });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.status ? e.message : 'The webhook was not called.' });
  }
}
