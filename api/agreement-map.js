// POST /api/agreement-map   Authorization: Bearer <PMS Firebase ID token>
//   { pages: [{ n, w, h, image (JPEG base64), text: [{ s, x, y, w }] }], fields: [{ id, label, type, options }] }
//   -> { placements: [{ fieldId, page, x, y, w, h, mark, matchValue, multiline, confidence, reason }] }   (points, top-left)
// Gemini looks at the agreement pages and says where each field's answer should print. Nothing is saved here: the
// designer shows the suggestions and the person accepts them. Only people with Agreement Setup may use it.
// Vercel variables (never in git or chat):
//   GEMINI_API_KEY   the Google AI Studio key
//   GEMINI_MODEL     optional, defaults to gemini-2.5-pro (set e.g. gemini-2.5-flash for cheaper/faster runs)
//   FIREBASE_API_KEY already set for api/drive.js
import { PRESETS } from '../src/lib/access.js';

export const config = { maxDuration: 300 };   // a long agreement can take a minute or two
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }

async function caller(req) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  if (!m) throw new HttpError(401, 'Sign in again.');
  const project = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || 'widebed-pmsdashboard';
  const apiKey = process.env.FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY;
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`, { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: m[1] }) });
  const uid = (await r.json().catch(() => ({}))).users?.[0]?.localId;
  if (!r.ok || !uid) throw new HttpError(401, 'Sign in again.');
  // Read their own staff record with their own sign-in, so the Firestore rules apply
  const d = await fetch(`https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/users/${uid}`, { headers: { Authorization: `Bearer ${m[1]}` } });
  const f = d.ok ? (await d.json()).fields || {} : {};
  const role = f.active?.booleanValue === false ? '' : f.role?.stringValue || '';
  const perms = f.perms?.arrayValue?.values?.map(v => v.stringValue) || PRESETS[role] || [];
  if (!role || (role !== 'director' && !perms.includes('agreementSetup.view'))) throw new HttpError(403, 'Only people with Agreement Setup can use auto-place.');
}

const SYSTEM = `You place form fields on a printed tenancy / service agreement (often English and Chinese side by side).
For each form field, find the blank space where its ANSWER should be printed: the empty cell next to its label in a table,
the line after "Name:", the space above a signature line, etc. Never cover printed words.
Coordinates are PDF points measured from the TOP-LEFT of the page. Each page gives its width and height, a picture, and
its printed words with positions (x, y = top of the words, w = width). Use the words for exact positions, the picture to
see table lines and blank space.
Rules:
- Text fields: height about 14 (one line at 10pt). Width = the blank space available (stop before the next table line).
- Long text / lists: set multiline true and make the box tall enough for the space.
- Signatures and images: about 160 x 60, over or just above the signature line.
- Tick boxes and choices printed as boxes ("[ ] Residential  [ ] Commercial", "☐"): one placement PER printed box,
  12 x 12 on the box, mark "X", matchValue = the option it stands for (empty for a plain tick box).
- A field may be placed more than once if the document asks for the same answer in several places.
- Each field has a short code as its id (F1, F2…): copy it exactly into fieldId.
- Only the pages given to you can be used; skip fields whose place is on another page.
- Skip fields that have no clear place. Do not invent places. confidence: 0 to 1.`;

// Gemini's response schema (OpenAPI subset): makes it answer with exactly this JSON
const S = t => ({ type: t });
const SCHEMA = { type: 'OBJECT', required: ['placements'], properties: { placements: { type: 'ARRAY', items: {
  type: 'OBJECT',
  required: ['fieldId', 'page', 'x', 'y', 'w', 'h', 'mark', 'matchValue', 'multiline', 'confidence', 'reason'],
  properties: { fieldId: S('STRING'), page: S('INTEGER'), x: S('NUMBER'), y: S('NUMBER'), w: S('NUMBER'), h: S('NUMBER'),
    mark: S('STRING'), matchValue: S('STRING'), multiline: S('BOOLEAN'), confidence: S('NUMBER'), reason: S('STRING') } } } } };

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') throw new HttpError(405, 'POST only.');
    await caller(req);
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new HttpError(500, 'GEMINI_API_KEY is not set on the server.');
    const { pages = [], fields = [] } = req.body || {};
    if (!pages.length || !fields.length) throw new HttpError(400, 'Nothing to place.');

    const parts = [];
    for (const p of pages) {
      parts.push({ text: `PAGE ${p.n} (width ${p.w}, height ${p.h}). Printed words: ${JSON.stringify(p.text)}` });
      parts.push({ inline_data: { mime_type: 'image/jpeg', data: p.image } });
    }
    parts.push({ text: `Form fields to place: ${JSON.stringify(fields)}` });

    const model = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },   // key in a header, never in the URL
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{ role: 'user', parts }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA, temperature: 0.1, maxOutputTokens: 32000 }
      })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new HttpError(502, `AI service error (${r.status}): ${j.error?.message?.slice(0, 200) || 'no details'}`);
    const cand = j.candidates?.[0];
    if (!cand || cand.finishReason === 'SAFETY' || j.promptFeedback?.blockReason) throw new HttpError(422, 'The AI declined this document.');
    if (cand.finishReason === 'MAX_TOKENS') throw new HttpError(422, 'Too many fields at once. Try fewer pages.');
    const text = (cand.content?.parts || []).map(p => p.text || '').join('') || '{}';
    let out;
    try { out = JSON.parse(text); } catch { throw new HttpError(502, 'The AI answer could not be read. Try again.'); }
    const code = s => String(s ?? '').trim().toUpperCase();
    const ids = new Set(fields.map(f => code(f.id))), nPages = new Set(pages.map(p => Number(p.n)));
    const raw = Array.isArray(out.placements) ? out.placements : [];
    const placements = raw.map(p => ({ ...p, fieldId: code(p.fieldId), page: Number(p.page) }))
      .filter(p => ids.has(p.fieldId) && nPages.has(p.page) && [p.x, p.y, p.w, p.h].every(Number.isFinite));
    // answered = what Gemini gave back before checks, so the designer can say why nothing was placed
    res.status(200).json({ placements, answered: raw.length, finish: cand.finishReason || '' });
  } catch (e) {
    res.status(e.status && e.status < 600 ? e.status : 500).json({ error: e.message });
  }
}
