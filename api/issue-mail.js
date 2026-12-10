// POST /api/issue-mail   Authorization: Bearer <Firebase ID token>   body { id: 'IS-0001', added: [uid] }
// 10 Dec 2026 (Khairul): one email when people are put on an On-site ticket. To: everyone under People. CC: the other
// Maintenance staff who have that property. Sent by the company Apps Script (apps-script-uploads/Code.gs, 'staffMail').
// The browser sends only the ticket id: the addresses and the text are worked out here, so this cannot mail anyone else.
import { HttpError, adminKey, googleToken, caller, getDoc, listAll } from './push.js';

const FRESH_MS = 5 * 60 * 1000;   // only just after the ticket was saved

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') throw new HttpError(405, 'POST only.');
    const uid = await caller(req);
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const id = String(body.id || '');
    if (!/^IS-\d{1,8}$/.test(id)) throw new HttpError(400, 'Which ticket?');
    const url = process.env.DRIVE_SCRIPT_URL, scriptKey = process.env.DRIVE_SCRIPT_KEY;
    if (!url || !scriptKey) throw new HttpError(500, "The company Google script is not connected (DRIVE_SCRIPT_URL).");
    const key = adminKey(), tok = await googleToken(key);
    const [me, t] = await Promise.all([getDoc(key, tok, `users/${uid}`), getDoc(key, tok, `issues/${id}`)]);
    if (!me || me.active === false || !t) throw new HttpError(403, 'Not allowed.');
    const uids = Array.isArray(t.assigneeUids) ? t.assigneeUids : [];
    const [users, roles] = await Promise.all([listAll(key, tok, 'users'), listAll(key, tok, 'roles')]);
    const maint = roles.find(r => String(r.name || '').trim().toLowerCase() === 'maintenance')?.id || '';
    const onProperty = u => !!t.propertyId && (u.properties || []).includes(t.propertyId);
    const mayAsk = ['director', 'branchDirector', 'operations'].includes(me.role) || t.raisedByUid === uid || uids.includes(uid) || (me.role === maint && onProperty(me));
    const added = (Array.isArray(body.added) ? body.added : []).filter(u => uids.includes(u));
    if (!mayAsk || t.type !== 'customer' || !added.length || Date.now() - Date.parse(t.updatedAt || '') > FRESH_MS) throw new HttpError(403, 'Not allowed.');

    const people = uids.map(u => users.find(x => x.id === u)).filter(u => u && u.active !== false);
    const to = people.map(u => u.email).filter(Boolean);
    const cc = users.filter(u => maint && u.role === maint && u.active !== false && !uids.includes(u.id) && u.id !== uid && onProperty(u)).map(u => u.email).filter(Boolean);
    if (!to.length) throw new HttpError(409, 'The people on this ticket have no email address.');

    const where = [t.property, t.unit].filter(Boolean).join(' · ');
    const names = people.map(u => u.displayName || u.email).join(', ');
    const subject = `${id}: ${t.title || ''} (${where})`;
    const text = [`Assigned to: ${names}`, `Where: ${where}${t.area ? ' · ' + t.area : ''}`, `Deadline: ${t.deadline || 'none'}`, `Raised by: ${t.raisedBy || ''}`,
      '', t.body || '', '', `Open the ticket: https://${req.headers.host}/Operations/issues?id=${id}`].join('\n');
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ action: 'staffMail', key: scriptKey, to, cc, subject, text }) });
    const j = await r.json().catch(() => null);
    if (!j?.ok) throw new HttpError(502, j?.error === 'Unknown action.' ? 'The company Google script has the old code. Paste the new Code.gs and deploy a new version.' : j?.error || 'The Google script did not answer.');
    res.status(200).json({ ok: true, to: to.length, cc: cc.length });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.status ? e.message : 'The email was not sent.' });
  }
}
