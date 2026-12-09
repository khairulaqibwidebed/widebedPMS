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
export const validEmail = v => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(String(v || '').trim());
