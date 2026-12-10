// The rejection email to an applicant (9 Dec 2026): the standard wording, and how {name} and {position} are filled in.
// Shared by the settings page (pages/HR/ApplicationEmail.vue), the Reject popup (pages/HR/Applications.vue) and the server (api/apply.js).
// HR can change the subject and message in HR > Applications > Email settings; it is saved in applicationSettings/rejectEmail.
// Plain data and functions: no imports.

export const DEFAULT_REJECT = {
  subject: 'Your application to Widebed',
  body: [
    'Dear {name},',
    '',
    'Thank you for applying for the {position} role at Widebed, and for the time you took to apply.',
    '',
    'After careful consideration, we will not be taking your application further at this time.',
    '',
    'We wish you all the best.',
    '',
    'HR Team',
    'Widebed'
  ].join('\n')
};
export const MAIL_LIMITS = { subject: 150, body: 3000 };
export const PLACEHOLDERS = [['{name}', "the applicant's name"], ['{position}', 'the position they applied for']];

const one = v => String(v ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 120);

// What the person gets: the saved wording (or the standard one) with their name and position put in
export function fillTemplate(text, who = {}) {
  return String(text ?? '')
    .replace(/\{name\}/gi, () => one(who.name) || 'Applicant')
    .replace(/\{position\}/gi, () => one(who.position) || 'advertised');
}
export const rejectMail = (settings, who) => ({
  subject: fillTemplate(settings?.subject || DEFAULT_REJECT.subject, who).replace(/[\r\n]+/g, ' ').slice(0, MAIL_LIMITS.subject),
  text: fillTemplate(settings?.body || DEFAULT_REJECT.body, who).slice(0, MAIL_LIMITS.body)
});
// The signature card is an uploaded picture, kept as a data URL (made small in the browser before saving)
export const SIGNATURE_MAX = 400000;   // characters; the rules allow the same
export function signatureParts(url) {
  const m = /^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(String(url || ''));
  return m && String(url).length <= SIGNATURE_MAX ? { type: m[1], data: m[2] } : null;
}
const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// A simple email that wraps to fit any screen: the message, then the card. cid:card is the picture attached by the Apps Script.
export function mailHtml(text, withCard) {
  const paras = String(text).split(/\n{2,}/).map(p => `<p style="margin:0 0 16px">${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
  const card = withCard ? '<img src="cid:card" alt="Widebed HR contact card" width="480" style="display:block;width:100%;max-width:480px;height:auto;margin-top:24px;border:0">' : '';
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#1c2430;max-width:560px">${paras}${card}</div>`;
}
export const validEmail = v => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(String(v || '').trim());
