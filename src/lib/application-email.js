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
    'Yours sincerely,',
    'Widebed HR Team'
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
// ---- The design around HR's message (24 Dec 2026) ----
// The standard one is below; a changed one is saved in applicationSettings/rejectDesign (page: HR > Applications > Email settings >
// Edit design). Tables and inline styles, because mail apps ignore much of normal CSS.
export const DESIGN_MAX = 20000;   // characters; the rules allow the same
export const HTML_MAX = 30000;     // the Apps Script cuts anything longer
export const DESIGN_TAGS = [['{message}', "HR's message (required)"], ['{name}', "the applicant's name"], ['{position}', 'the position'],
  ['{appliedOn}', 'the date they applied'], ['{signatureCard}', 'the signature card picture']];
// The logo is loaded from the live site (public/logo-mark.png); some mail apps hide it until the reader allows pictures
export const STANDARD_DESIGN = `<div style="background:#f1f4f9;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#1c2430">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e3e8f0;border-top:6px solid #e8714f;border-collapse:separate;border-radius:10px;overflow:hidden">
  <tr><td style="padding:22px 30px;border-bottom:1px solid #e8ecf2">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td style="padding-right:13px"><img src="https://widebed-pms.vercel.app/logo-mark.png" alt="" width="48" height="48" style="display:block;border:0"></td>
      <td><div style="color:#c65536;font-size:20px;font-weight:bold;letter-spacing:6px;line-height:1.2">WIDEBED</div>
        <div style="color:#66707e;font-size:11px;letter-spacing:1px">HAPPY HOME AWAY FROM HOME</div></td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:22px 30px;background:#fdf4f0;border-bottom:1px solid #f3d9d0">
    <span style="display:inline-block;background:#b23f1d;color:#ffffff;border-radius:99px;font-size:11px;font-weight:bold;letter-spacing:1px;padding:4px 12px">APPLICATION UPDATE</span>
    <div style="font-size:22px;font-weight:bold;margin-top:12px">Your Job Application</div>
    <div style="font-size:14px;color:#56606f;margin-top:4px">{position}</div>
  </td></tr>
  <tr><td style="padding:28px 30px;font-size:14px;line-height:1.6">
    {message}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border-top:1px solid #e5e9f0;margin-top:22px;font-size:14px">
      <tr><td width="120" style="padding:10px 0;border-bottom:1px solid #e5e9f0;color:#6b7484">Position</td><td style="padding:10px 0;border-bottom:1px solid #e5e9f0">{position}</td></tr>
      <tr><td style="padding:10px 0;border-bottom:1px solid #e5e9f0;color:#6b7484">Applied on</td><td style="padding:10px 0;border-bottom:1px solid #e5e9f0">{appliedOn}</td></tr>
    </table>
    {signatureCard}
  </td></tr>
  <tr><td align="center" style="background:#f9fafc;border-top:1px solid #e5e9f0;padding:18px;font-size:12px;color:#66707e">Widebed &middot; hr@widebed.com</td></tr>
</table>
</div>`;
// Why a design cannot be saved; '' = it can
export function designProblem(html) {
  const s = String(html || '');
  if (!/\{message\}/i.test(s)) return 'The design needs {message}, where the message goes.';
  if (s.length > DESIGN_MAX) return `The design is too long (${DESIGN_MAX} characters at most).`;
  return '';
}
// A saved design that cannot be used falls back to the standard one
export const designOf = saved => (saved && !designProblem(saved) ? saved : STANDARD_DESIGN);

const dayText = v => {
  const d = v?.toDate ? v.toDate() : v;
  return d instanceof Date && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' }) : '-';
};
// The finished email. who: the application (name, position, receivedAt). cid:card is the picture attached by the Apps Script.
export function mailHtml(text, { design, who = {}, withCard = false } = {}) {
  const values = {
    message: String(text).split(/\n{2,}/).map(p => `<p style="margin:0 0 16px">${esc(p).replace(/\n/g, '<br>')}</p>`).join(''),
    name: esc(one(who.name) || 'Applicant'),
    position: esc(one(who.position) || '-'),
    appliedon: dayText(who.receivedAt),
    signaturecard: withCard ? '<img src="cid:card" alt="Widebed HR contact card" width="480" style="display:block;width:100%;max-width:480px;height:auto;margin-top:24px;border:0">' : ''
  };
  // One pass, so a tag typed inside the message stays as it is
  return designOf(design).replace(/\{(message|name|position|appliedOn|signatureCard)\}/gi, (m, k) => values[k.toLowerCase()]);
}
export const validEmail = v => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(String(v || '').trim());
