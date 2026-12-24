// Employment application form engine (9 Dec 2026). The questions are data: HR edits them in HR > Applications > Form builder,
// the server stores them (api/apply.js), and the public form, the checks and the HR page all read the same definition.
// DEFAULT_FORM is the Fillout form the company used before; it is what everything uses until HR saves a change.
// Plain functions, no imports from Vue or Firebase, so the server can use this file too.
import { TEXTS, TABLES, MEDICAL, DECLARATIONS, GENDERS, RACES, RELIGIONS, MARITAL, MAX_ROWS, icKey } from './application-fields.js';

export const QTYPES = {
  text: 'Short text', long: 'Long text', email: 'Email', phone: 'Phone number', number: 'Number', date: 'Date',
  choice: 'Dropdown (pick one)', multi: 'Tick boxes (pick several)', yesno: 'Yes / No', check: 'Tick box (agree)',
  table: 'Table of rows', file: 'File upload', info: 'Note (text only)'
};
export const ROLES = { position: 'Position', name: 'Name', phone: 'Phone', ic: 'IC / passport number' };   // the HR list, search and "Applied before" use these
const COL_TYPES = { text: 'Text', choice: 'Dropdown', date: 'Date', number: 'Number' };
export { COL_TYPES };
const TEXTISH = ['text', 'long', 'email', 'phone', 'number', 'date'];
const MAXLEN = { text: 200, long: 5000, email: 120, phone: 30, number: 30, date: 40 };
const RESERVED = new Set(['id', 'ref', 'status', 'source', 'files', 'notes', 'history', 'receivedAt', 'updatedAt', 'updatedBy', 'updatedByName',
  'medical', 'declarations', 'icKey', 'filloutId', 'uploadStarts', 'formVersion']);
const ID = /^[A-Za-z][A-Za-z0-9]{0,29}$/;
const str = (v, n) => String(v ?? '').trim().slice(0, n);

// Checks a form definition (from HR) and returns a clean copy with every field present. Throws a plain sentence when it is wrong.
export function cleanForm(f) {
  if (!f || !Array.isArray(f.steps) || !f.steps.length) throw new Error('The form needs at least one step.');
  if (f.steps.length > 30) throw new Error('At most 30 steps.');
  const ids = new Set(), stepIds = new Set(), roles = {};
  let count = 0;
  const steps = f.steps.map((s, si) => {
    const title = str(s?.title, 100);
    if (!title) throw new Error(`Step ${si + 1} needs a title.`);
    let sid = str(s.id, 30);
    if (!ID.test(sid) || stepIds.has(sid)) sid = 's' + si + Math.random().toString(36).slice(2, 6);
    stepIds.add(sid);
    const list = Array.isArray(s.questions) ? s.questions : [];
    const questions = list.map(q => {
      if (++count > 200) throw new Error('At most 200 questions.');
      const type = QTYPES[q?.type] ? q.type : '';
      const label = str(q?.label, 300), id = str(q?.id, 30);
      if (!type) throw new Error(`"${label || id}" has an unknown type.`);
      if (!label) throw new Error(`Every question needs its words (step "${title}").`);
      if (!ID.test(id) || RESERVED.has(id) || ids.has(id)) throw new Error(`"${label}" has a bad or repeated id.`);
      if (ROLES[id] && q.role !== id) throw new Error(`"${label}" uses a reserved id.`);
      ids.add(id);
      const out = { id, type, label, help: str(q.help, 500), required: type !== 'info' && q.required === true, hidden: q.hidden === true,
        placeholder: str(q.placeholder, 100), half: false, max: 0, digits: 0, options: [], columns: [], showIf: null, role: '' };
      if (['text', 'email', 'phone', 'number', 'date', 'choice'].includes(type)) out.half = q.half === true;   // sits beside the next half-width question
      if (TEXTISH.includes(type)) out.max = Math.min(5000, Math.max(1, Math.floor(Number(q.max)) || MAXLEN[type]));
      if (type === 'text' || type === 'phone') out.digits = Math.min(20, Math.max(0, Math.floor(Number(q.digits)) || 0));
      if (type === 'choice' || type === 'multi') {
        out.options = [...new Set((Array.isArray(q.options) ? q.options : []).map(o => str(o, 100)).filter(Boolean))].slice(0, 100);
        if (!out.options.length) throw new Error(`"${label}" needs at least one choice.`);
      }
      if (type === 'table') {
        const cols = Array.isArray(q.columns) ? q.columns : [], seen = new Set();
        if (!cols.length || cols.length > 10) throw new Error(`"${label}" needs 1 to 10 columns.`);
        out.columns = cols.map((c, i) => {
          const cl = str(c?.label, 100);
          if (!cl) throw new Error(`Every column of "${label}" needs its words.`);
          let cid = str(c.id, 30);
          if (!ID.test(cid) || seen.has(cid)) cid = 'c' + i + Math.random().toString(36).slice(2, 6);
          seen.add(cid);
          const ct = COL_TYPES[c.type] ? c.type : 'text';
          const options = ct === 'choice' ? [...new Set((Array.isArray(c.options) ? c.options : []).map(o => str(o, 100)).filter(Boolean))].slice(0, 50) : [];
          if (ct === 'choice' && !options.length) throw new Error(`Column "${cl}" of "${label}" needs choices.`);
          return { id: cid, label: cl, type: ct, options, required: c.required !== false, short: c.short === true };
        });
      }
      if (q.showIf && q.showIf.id) out.showIf = { id: str(q.showIf.id, 30), value: str(q.showIf.value, 100) };
      if (q.role) {
        if (!ROLES[q.role] || roles[q.role]) throw new Error(`"${label}": the ${q.role} question is set twice.`);
        if (!(q.role === 'position' ? ['text', 'choice'] : ['text', 'phone']).includes(type) || out.hidden || out.showIf) throw new Error(`"${label}" is the ${ROLES[q.role]} question: ${q.role === 'position' ? 'short text or a dropdown' : 'short text'}, always shown.`);
        if ((q.role === 'name' || q.role === 'position') && !out.required) throw new Error(`"${label}" must stay required.`);
        out.role = roles[q.role] = q.role;
      }
      return out;
    });
    return { id: sid, title, intro: str(s.intro, 500), questions };
  });
  const all = steps.flatMap(s => s.questions);
  if (!roles.name || !roles.position) throw new Error('The form needs a Name question and a Position question.');
  for (const q of all) if (q.showIf) {
    const ref = all.find(x => x.id === q.showIf.id);
    if (!ref || ref === q || !['choice', 'multi', 'yesno', 'check'].includes(ref.type) || ref.showIf)
      throw new Error(`"${q.label}" depends on a question that is missing, or is itself conditional.`);
  }
  return { title: str(f.title, 100) || 'Employment application', thanks: str(f.thanks, 500) || 'We have received your application.', steps };
}

export const questions = form => form.steps.flatMap(s => s.questions);

// The answer to one question, from a record or from the form state. Yes/No lives in medical{}, ticks in declarations{} (the old layout).
export function answerOf(a, q) {
  if (q.type === 'yesno') return a.medical?.[q.id]?.answer || '';
  if (q.type === 'check') return a.declarations?.[q.id] === true ? 'yes' : 'no';
  if (q.type === 'multi') return Array.isArray(a[q.id]) ? a[q.id] : [];
  return a[q.id] ?? '';
}
// all: ignore "hidden" and "show only when" (the Fillout import keeps everything it finds)
export function isShown(form, q, a, all = false) {
  if (all) return true;
  if (q.hidden) return false;
  if (!q.showIf) return true;
  const ref = questions(form).find(x => x.id === q.showIf.id);
  if (!ref) return true;
  const v = answerOf(a, ref);
  return Array.isArray(v) ? v.some(x => String(x).toLowerCase() === q.showIf.value.toLowerCase()) : String(v).toLowerCase() === q.showIf.value.toLowerCase();
}

const text = (v, max) => String(v ?? '').trim().slice(0, max);
export const emptyRow = q => Object.fromEntries(q.columns.map(c => [c.id, '']));
export const filledRows = rows => (rows || []).filter(r => r && Object.values(r).some(v => String(v ?? '').trim()));

// Keeps only what the form asks, trimmed and capped. opts.all: import mode (keeps "unclear" answers and everything found).
export function cleanAnswers(form, a = {}, opts = {}) {
  const out = { medical: {}, declarations: {} };
  for (const q of questions(form)) {
    if (q.type === 'info' || q.type === 'file') continue;
    const on = isShown(form, q, a, opts.all);
    if (q.type === 'yesno') {
      const m = on ? a.medical?.[q.id] || {} : {};
      out.medical[q.id] = { answer: ['yes', 'no', ...(opts.all ? ['unclear'] : [])].includes(m.answer) ? m.answer : '', raw: text(m.raw, 200) };
    } else if (q.type === 'check') out.declarations[q.id] = on && a.declarations?.[q.id] === true;
    else if (q.type === 'multi') out[q.id] = on ? (Array.isArray(a[q.id]) ? a[q.id] : []).map(v => text(v, 100)).filter(Boolean).slice(0, 100) : [];
    else if (q.type === 'table') {
      out[q.id] = !on ? [] : filledRows(Array.isArray(a[q.id]) ? a[q.id] : []).slice(0, MAX_ROWS)
        .map(r => Object.fromEntries(q.columns.map(c => [c.id, text(r[c.id], 200)])));
    } else out[q.id] = on ? text(a[q.id], q.max || 200) : '';
  }
  for (const q of questions(form)) if (q.role && q.id !== q.role) out[q.role] = out[q.id];
  const em = questions(form).find(q => q.type === 'email');
  if (em && em.id !== 'email' && out.email === undefined) out.email = out[em.id];   // "Applied before" and the HR page read it from here
  out.icKey = icKey(out.ic);
  return out;
}

// Every answer in capitals before it is saved (22 Dec 2026), after problems() has checked the choices against the list.
// Email addresses stay as typed: "Applied before" looks them up exactly. caps: true tells the screen and PDF to do Yes / No too.
export function capsAnswers(form, answers) {
  const up = v => (typeof v === 'string' ? v.toUpperCase() : v);
  const out = { ...answers, medical: {}, caps: true };
  for (const [id, m] of Object.entries(answers.medical || {})) out.medical[id] = { ...m, raw: up(m.raw) };
  for (const q of questions(form)) {
    if (!(q.id in out) || q.type === 'email') continue;
    const v = out[q.id];
    if (q.type === 'table') out[q.id] = v.map(r => Object.fromEntries(Object.entries(r).map(([k, x]) => [k, up(x)])));
    else out[q.id] = Array.isArray(v) ? v.map(up) : up(v);
    if (q.role) out[q.role] = out[q.id];
  }
  return out;
}

// What is still missing, for answers already cleaned. stepIndex limits the check to one step; none = the whole form.
export function problemsBy(form, a, stepIndex = null) {
  const out = [], list = stepIndex == null ? questions(form) : form.steps[stepIndex].questions;
  // msg: a full sentence for the server; short: what to show right under the question
  const add = (q, msg, short) => out.push({ id: q.id, msg, short });
  for (const q of list) {
    if (q.type === 'info' || q.type === 'file' || !isShown(form, q, a)) continue;
    const label = q.label, v = a[q.id];
    if (q.type === 'yesno') { if (q.required && !['yes', 'no'].includes(a.medical[q.id]?.answer)) add(q, `Answer Yes or No: ${label}`, 'Please choose Yes or No.'); continue; }
    if (q.type === 'check') { if (q.required && !a.declarations[q.id]) add(q, `Please tick: ${label}`, 'Please tick this box to continue.'); continue; }
    if (q.type === 'multi') {
      if (q.required && !v.length) add(q, `Pick at least one: ${label}`, 'Pick at least one.');
      else if (v.some(x => !q.options.includes(x))) add(q, `Pick ${label} from the list.`, 'Pick from the list.');
      continue;
    }
    if (q.type === 'table') {
      if (q.required && !v.length) add(q, `Add at least one row under ${label}.`, 'Please add at least one.');
      else if (v.some(r => q.columns.some(c => c.required && !r[c.id]))) add(q, `Fill every box in each row under ${label}.`, 'Fill in every box of each row.');
      continue;
    }
    if (!v) { if (q.required) add(q, `${label} is needed.`, q.type === 'choice' ? 'Please choose one.' : 'Please fill this in.'); continue; }
    if (q.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) add(q, 'Check the email address.', 'Enter an email like name@example.com.');
    else if (q.type === 'number' && !/^-?\d+(\.\d+)?$/.test(v)) add(q, `${label}: type a number.`, 'Type a number.');
    else if (q.type === 'choice' && !q.options.includes(v)) add(q, `Pick ${label} from the list.`, 'Please choose from the list.');
    else if (q.digits && !new RegExp(`^\\d{${q.digits}}$`).test(v)) add(q, `${label} must be ${q.digits} digits.`, `Must be ${q.digits} digits.`);
  }
  return out;
}
export const problems = (form, a, stepIndex = null) => problemsBy(form, a, stepIndex).map(p => p.msg);

// File questions -> { questionId: folder name in HR's Drive }. The two old questions keep their old folder names.
const OLD_FOLDERS = { resume: 'Resume', payslip: 'Payslip' };
export const fileKinds = form => Object.fromEntries(questions(form).filter(q => q.type === 'file')
  .map(q => [q.id, OLD_FOLDERS[q.id] || q.label.replace(/[\\/:*?"<>|'`]/g, '').trim().slice(0, 40) || 'Files']));

// ---- The Fillout form, as it was (the starting point, and the form for every imported application) ----
const t = (key, extra = {}) => { const [, label, required, max] = TEXTS.find(x => x[0] === key); return { id: key, type: 'text', label, required, max, ...extra }; };
// short: the columns that take half a row, so two short ones sit side by side
const table = (key, short = [], extra = {}) => ({ id: key, type: 'table', label: TABLES[key].title, required: !!TABLES[key].required,
  columns: TABLES[key].columns.map(([id, label, opts]) => ({ id, label, type: opts ? 'choice' : 'text', options: opts || [], required: true, short: short.includes(id) })), ...extra });
const choice = (key, options, extra = {}) => t(key, { type: 'choice', options, ...extra });
const step = (id, title, qs, intro = '') => ({ id, title, intro, questions: qs });

export const DEFAULT_FORM = cleanForm({
  title: 'Employment application', thanks: 'We have received your application.',
  steps: [
    step('position', 'Position', [t('position', { role: 'position', placeholder: 'e.g. Property Operations Executive' })]),
    step('contact', 'Contact', [t('name', { role: 'name', placeholder: 'e.g. Ahmad bin Abdullah' }), t('phone', { type: 'phone', role: 'phone', placeholder: 'e.g. 012-345 6789' }), t('email', { type: 'email', placeholder: 'name@example.com' })]),
    step('identity', 'Identity', [t('ic', { role: 'ic', placeholder: 'e.g. 900101-14-5566' }), choice('gender', GENDERS), choice('race', RACES),
      t('raceOther', { label: 'Your race', required: true, showIf: { id: 'race', value: 'Other' } }), choice('religion', RELIGIONS),
      t('religionOther', { label: 'Your religion', required: true, showIf: { id: 'religion', value: 'Other' } }), t('nationality', { placeholder: 'e.g. Malaysian' })]),
    step('personal', 'Personal', [choice('marital', MARITAL), t('epf', { half: true, placeholder: 'e.g. 12345678' }), t('taxNo', { half: true, placeholder: 'e.g. SG 1234567890' })]),
    step('address', 'Address', [t('street', { placeholder: 'e.g. 12, Jalan Bukit Bintang' }), t('street2', { placeholder: 'e.g. Unit 12-3, Menara ABC' }), t('city', { half: true, placeholder: 'e.g. Kuala Lumpur' }), t('state', { half: true, placeholder: 'e.g. Selangor' }), t('postcode', { digits: 5, half: true, placeholder: 'e.g. 50450' })]),
    step('family', 'Family', [t('father', { half: true }), t('mother', { half: true }), t('spouse', { half: true }), t('spouseJob', { half: true }), table('relatives', ['age', 'relationship'])]),
    step('education', 'Education', [table('education', ['years', 'graduated'])]),
    step('skills', 'Skills and languages', [table('skills', ['level']), table('languages', ['spoken', 'written'])]),
    step('jobs', 'Employment history', [table('jobs', ['from', 'to', 'salary', 'contact'])]),
    step('referees', 'References', [table('referees', ['phone', 'designation'])]),
    step('emergency', 'Emergency contact', [table('emergency', ['relationship', 'phone'])]),
    step('pay', 'Pay and start date', [t('heard', { placeholder: 'e.g. Facebook, a friend, JobStreet' }), t('expectedSalary', { placeholder: 'e.g. RM 2,500', half: true }), t('startDate', { type: 'date', half: true })]),
    step('medical', 'Medical and personal history', [...MEDICAL.map(([id, label]) => ({ id, type: 'yesno', label, required: true })),
      t('healthDetails', { type: 'long', label: 'Please give details', required: true, max: 1000, showIf: { id: 'health', value: 'yes' } })]),
    step('files', 'Files', [{ id: 'resume', type: 'file', label: 'Resume', required: true, help: 'Up to 5 files, 10 MB each: PDF, Word, JPG or PNG.' },
      { id: 'payslip', type: 'file', label: 'Salary slips for the last 2 months (optional)', help: 'Please add them if you have them. Up to 5 files, 10 MB each: PDF, Word, JPG or PNG.' }]),
    step('declare', 'Declarations', DECLARATIONS.map(([id, label]) => ({ id, type: 'check', label, required: true }))),
    step('comments', 'Comments or remarks', [t('comments', { type: 'long', max: 5000, placeholder: 'e.g. I can start after one month notice' })])
  ]
});
