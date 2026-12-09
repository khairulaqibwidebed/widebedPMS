// The old Fillout CSV -> application answers (9 Dec 2026). Runs in HR's browser; api/apply.js saves and copies the files.
import { TABLES, RACES, RELIGIONS, MARITAL, icKey } from './application-fields.js';

// A CSV parser that handles quoted values with commas, quotes and line breaks. Also used for each table cell.
export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  const s = String(text || '').replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (s[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

// The old form took typed answers (No, NO, "No.", Tidak, "-", "NO, YES" ...). Returns 'yes', 'no', 'unclear', or '' when blank.
// The typed text is always kept next to this, so HR can read what the person really wrote.
export function yesNo(raw) {
  const t = String(raw || '').trim().toLowerCase();
  if (!t) return '';
  // Imports are kept as typed (Khairul, 9 Dec 2026): only an exact yes or no counts; HR reads the rest.
  // New applications can only be yes or no (buttons on /apply, checked again by api/apply.js).
  if (t === 'yes') return 'yes';
  if (t === 'no') return 'no';
  return 'unclear';
}

// A fixed choice, or Other with what the person typed
function choice(raw, list) {
  const v = String(raw || '').trim();
  const hit = list.find(x => x !== 'Other' && x.toLowerCase() === v.toLowerCase());
  return hit ? [hit, ''] : v ? ['Other', v] : ['', ''];
}
const marital = raw => {
  const v = String(raw || '').trim(), t = v.toLowerCase() === 'divorsed' ? 'divorced' : v.toLowerCase();
  return MARITAL.find(x => x.toLowerCase() === t) || v;
};
// A table cell is a small CSV: the column names, then one line per row, in the same order as our columns
const table = (cell, name) => parseCsv(cell).slice(1)
  .map(line => Object.fromEntries(TABLES[name].columns.map((c, i) => [c[0], (line[i] || '').trim()])));
// "Sun Oct 20 2024 15:11:00 GMT+0800 (Malaysia Time)"
const isoDate = v => { const d = new Date(String(v || '').replace(/\s*\(.*\)\s*$/, '')); return Number.isNaN(d.getTime()) ? '' : d.toISOString(); };
// Several links in one cell are separated by commas (a link may hold commas of its own)
const files = (cell, kind) => String(cell || '').split(/,\s*(?=https:\/\/)/).map(v => v.trim()).filter(v => v.startsWith('https://')).map(url => {
  let name = url.split('?')[0].split('/').pop() || 'file';
  try { name = decodeURIComponent(name); } catch { /* keep as it is */ }
  return { kind, url, name };
});

// Returns [{ filloutId, receivedAt, answers, files }], oldest first. Throws when the file is not the Fillout export.
export function readFillout(text) {
  const [head = [], ...lines] = parseCsv(text);
  const at = heading => {
    const i = head.findIndex(h => h.trim().toLowerCase().startsWith(heading.toLowerCase()));
    if (i < 0) throw new Error(`This does not look like the Fillout export: no "${heading}" column.`);
    return i;
  };
  const col = {
    id: at('Submission ID'), started: at('Submission started'), position: at('What position'), name: at('Full Name'), phone: at('Phone'),
    email: at('Email'), ic: at('NRIC'), gender: at('Gender'), race: at('Race'), religion: at('Religion'), nationality: at('Nationality'),
    street: head.findIndex(h => h.trim() === 'Street Address'), street2: at('Street Address Line 2'), city: at('City'), state: at('State / Province'),
    postcode: at('Postal'), marital: at('Marital Status'), epf: at('EPF No'), taxNo: at('Income Tax'), father: at('Father Name'), mother: at('Mother Name'),
    spouse: at('Spouse Name'), spouseJob: at('Spouse Occupation'), relatives: at('Children / Siblings'), health: at('1.Do you have'),
    healthDetails: at('If yes, kindly'), convicted: at('2.Have you been'), substance: at('3.Have you ever'), exam: at('4.If you are'),
    education: at('Education:'), skills: at('Skills:'), languages: at('Linguistic Ability'), jobs: at('Employment History'), referees: at('References:'),
    emergency: at('Emergency Contact'), heard: at('How did you hear'), expectedSalary: at('Expected Salary'), startDate: at('Date can start'),
    payslip: at('Salary Slip'), resume: at('Upload your resume'), declared: at('Type your question here'), comments: at('Do you have any comments')
  };
  const plainKeys = ['position', 'name', 'phone', 'email', 'ic', 'gender', 'nationality', 'street', 'street2', 'city', 'state', 'postcode',
    'epf', 'taxNo', 'father', 'mother', 'spouse', 'spouseJob', 'healthDetails', 'heard', 'expectedSalary', 'startDate', 'comments'];
  return lines.map(line => {
    const get = k => (line[col[k]] || '').trim();
    const answers = Object.fromEntries(plainKeys.map(k => [k, get(k)]));
    [answers.race, answers.raceOther] = choice(get('race'), RACES);
    [answers.religion, answers.religionOther] = choice(get('religion'), RELIGIONS);
    answers.marital = marital(get('marital'));
    for (const name of Object.keys(TABLES)) answers[name] = table(get(name), name);
    answers.medical = Object.fromEntries(['health', 'convicted', 'substance', 'exam'].map(k => [k, { answer: yesNo(get(k)), raw: get(k) }]));
    // The old form had the first three declarations only; it never asked for PDPA consent
    const declared = !!get('declared');
    answers.declarations = { noConvictions: declared, truthful: declared, termination: declared, pdpa: false };
    return { filloutId: get('id'), receivedAt: isoDate(get('started')), answers, files: [...files(get('resume'), 'resume'), ...files(get('payslip'), 'payslip')] };
  }).filter(r => r.filloutId).sort((a, b) => a.receivedAt.localeCompare(b.receivedAt));
}

// How many IC numbers appear more than once
export function repeatedIcs(rows) {
  const n = {};
  for (const r of rows) { const k = icKey(r.answers.ic); if (k) n[k] = (n[k] || 0) + 1; }
  return Object.values(n).filter(v => v > 1).length;
}
