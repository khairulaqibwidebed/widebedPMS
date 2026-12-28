// Tenant Leads: contacting a lead by WhatsApp, email or phone (21 and 22 Dec 2026, Khairul).
// WhatsApp has no sending API here: the button opens wa.me with the message filled in and the person presses send there,
// so the PMS cannot know it was sent. The person confirms ("Confirm sent"), which saves the Reached out date.
// Email works the same way through the person's own email app (mailto:). A phone call is recorded by the person afterwards.
// Templates are saved in leadTemplates/whatsapp { items: [{ id, name, body }] } and leadTemplates/email { items: [{ id, name, subject, body }] }
// (Directors edit); until then the DEFAULT lists.
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase.js';

export const DEFAULT_TEMPLATES = [
  { id: 'first', name: 'First contact', body: 'Hi {name}, this is {myName} from Widebed. Thanks for your enquiry ({lookingFor}). We have a few units that may suit you. When would be a good time for a quick call?' },
  { id: 'follow', name: 'Follow-up', body: 'Hi {name}, this is {myName} from Widebed, following up on your enquiry {leadNo}. Are you still looking? Happy to share options or arrange a viewing.' },
  { id: 'view', name: 'Viewing offer', body: 'Hi {name}, {myName} from Widebed here. We can arrange a viewing of {property} for you. Which day and time suit you?' }
];
export const DEFAULT_EMAIL_TEMPLATES = [
  { id: 'first', name: 'First contact', subject: 'Your enquiry {leadNo}', body: 'Hi {name},\n\nThanks for your enquiry ({lookingFor}). We have a few units that may suit you. When would be a good time for a quick call?\n\n{myName}\nWidebed' },
  { id: 'follow', name: 'Follow-up', subject: 'Following up on your enquiry {leadNo}', body: 'Hi {name},\n\nI am following up on your enquiry. Are you still looking? Happy to share options or arrange a viewing.\n\n{myName}\nWidebed' },
  { id: 'view', name: 'Viewing offer', subject: 'Viewing for {property}', body: 'Hi {name},\n\nWe can arrange a viewing of {property} for you. Which day and time suit you?\n\n{myName}\nWidebed' }
];
const STARTERS = { whatsapp: DEFAULT_TEMPLATES, email: DEFAULT_EMAIL_TEMPLATES };
export const CALL_RESULTS = ['Answered', 'No answer', 'Call back later', 'Wrong number'];
// Where a lead came from (the Source box on Log inquiry). Saved in leadTemplates/sources { items: [text] } (Directors edit); until then DEFAULT_SOURCES.
// 'Website chat' is written by Shortzy's chat box, so it always stays in the list.
export const DEFAULT_SOURCES = ['Walk-in', 'Phone call', 'WhatsApp', 'Referral', 'Agent', 'Website chat', 'Other'];
export const LOCKED_SOURCES = ['Website chat'];
export async function loadSources() {
  try {
    const s = await getDoc(doc(db, 'leadTemplates', 'sources'));
    const items = s.exists() ? s.data().items : null;
    if (Array.isArray(items) && items.length) return items.filter(x => typeof x === 'string' && x.trim());
  } catch (e) { /* not readable: the starter list is used */ }
  return [...DEFAULT_SOURCES];
}
export async function saveSources(list, by) {
  const seen = new Set(), clean = [];
  for (const x of [...list, ...LOCKED_SOURCES]) { const t = String(x || '').trim().slice(0, 40), k = t.toLowerCase(); if (t && !seen.has(k)) { seen.add(k); clean.push(t); } }
  const items = clean.slice(0, 30);
  await setDoc(doc(db, 'leadTemplates', 'sources'), { items, updatedAt: serverTimestamp(), updatedBy: by || '' });
  return items;
}
// Who may assign tenant leads (28 Dec 2026): leadTemplates/assign { selfAssign, pics: [uid] } (Directors edit, rules Draft 1.86).
// Directors and Branch Directors always assign. pics: staff with Tenant Leads Full who may assign any lead to anyone.
// selfAssign: staff with Tenant Leads Full may take a lead nobody has yet. No document saved yet = on, no pics.
export async function loadAssigning() {
  try {
    const s = await getDoc(doc(db, 'leadTemplates', 'assign')), d = s.exists() ? s.data() : {};
    return { selfAssign: d.selfAssign !== false, pics: Array.isArray(d.pics) ? d.pics.filter(x => typeof x === 'string' && x) : [] };
  } catch (e) { return { selfAssign: false, pics: [] }; }   // not readable: nobody extra may assign
}
export async function saveAssigning({ selfAssign, pics }, by) {
  const clean = { selfAssign: !!selfAssign, pics: [...new Set(pics)].slice(0, 30) };
  await setDoc(doc(db, 'leadTemplates', 'assign'), { ...clean, updatedAt: serverTimestamp(), updatedBy: by || '' });
  return clean;
}
export const TEMPLATE_FIELDS = ['{name}', '{lookingFor}', '{property}', '{leadNo}', '{assignedTo}', '{myName}'];

export async function loadTemplates(channel = 'whatsapp') {
  try {
    const s = await getDoc(doc(db, 'leadTemplates', channel));
    const items = s.exists() ? s.data().items : null;
    if (Array.isArray(items) && items.length) return items.filter(t => t && t.id && t.name && t.body);
  } catch (e) { /* not readable: the starter templates are used */ }
  return STARTERS[channel].map(t => ({ ...t }));
}
export async function saveTemplates(items, by, channel = 'whatsapp') {
  const clean = items.map((t, i) => ({ id: String(t.id || 't' + Date.now().toString(36) + i), name: String(t.name || '').trim().slice(0, 60), body: String(t.body || '').trim().slice(0, 1500),
    ...(channel === 'email' ? { subject: String(t.subject || '').trim().slice(0, 150) } : {}) }))
    .filter(t => t.name && t.body).slice(0, 20);
  await setDoc(doc(db, 'leadTemplates', channel), { items: clean, updatedAt: serverTimestamp(), updatedBy: by || '' });
  return clean;
}

// First name of the person (WhatsApp greeting), the rest of the fields as typed on the lead
export function fillTemplate(body, { lead, myName }) {
  const full = String(lead.contactName || '').trim();
  const first = full.split(/\s+/)[0] || 'there';
  const vals = {
    '{name}': first, '{lookingFor}': String(lead.lookingFor || 'your enquiry').trim(), '{property}': lead.propertyName || 'a unit that matches your needs',
    '{leadNo}': lead.id || '', '{assignedTo}': lead.assignedTo || myName || '', '{myName}': myName || ''
  };
  return String(body || '').replace(/\{(name|lookingFor|property|leadNo|assignedTo|myName)\}/g, m => vals[m]);
}

// A phone number as WhatsApp wants it: digits only with the country code. Malaysian 01x... becomes 601x...; '+' and '00' are dropped.
// Returns '' when it cannot be read as a number (too short or too long).
export function waNumber(phone) {
  let d = String(phone || '').replace(/[^\d+]/g, '');
  if (!d) return '';
  if (d.startsWith('+')) d = d.slice(1);
  else if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = '60' + d.slice(1);
  d = d.replace(/\D/g, '');
  return d.length >= 9 && d.length <= 15 ? d : '';
}
export const waLink = (phone, text) => { const n = waNumber(phone); return n ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : ''; };
export const telLink = phone => { const n = waNumber(phone), d = String(phone || '').replace(/[^\d+]/g, ''); return n ? `tel:+${n}` : d ? `tel:${d}` : ''; };
export function mailLink(email, subject, body) {
  const to = String(email || '').trim();
  if (!/^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]+$/.test(to)) return '';
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(String(body).replace(/\r?\n/g, '\r\n'))}`;
}
