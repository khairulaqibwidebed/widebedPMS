// Employment applications (9 Dec 2026): the Fillout questions as plain lists. lib/application-form.js builds DEFAULT_FORM from them
// and holds the checks (the form is editable now). Plain data: no imports.

// The order here is the order of the status drop-down. The key 'interview' is kept (saved applications use it); only its words changed.
export const STATUSES = { new: ['New', 'amber'], shortlisted: ['Shortlisted', 'blue'], interview: ['Pending Interview', 'blue'], offered: ['Offered', 'blue'], hired: ['Hired', 'green'], rejected: ['Rejected', 'red'] };

export const GENDERS = ['Male', 'Female'];
export const RACES = ['Malay', 'Chinese', 'Indian', 'Other'];
export const RELIGIONS = ['Islam', 'Buddhism', 'Christianity', 'Hinduism', 'Other'];
export const MARITAL = ['Single', 'Married', 'Divorced', 'Widowed'];
export const QUALIFICATIONS = ['SPM', 'Certificate', 'Diploma', "Bachelor's degree", 'Master', 'PhD and above'];
export const LEVELS = ['Beginner', 'Intermediate', 'Expert'];

// Each table: its title, whether one row is required, and its columns [key, label, options?]
export const TABLES = {
  relatives: { title: 'Children / Siblings', columns: [['name', 'Name'], ['age', 'Age'], ['relationship', 'Relationship'], ['occupation', 'Occupation']] },
  education: { title: 'Education', required: true, columns: [['school', 'School / College / University'], ['years', 'Years attended'], ['graduated', 'Graduated year'], ['qualification', 'Highest qualification', QUALIFICATIONS]] },
  skills: { title: 'Skills', columns: [['skill', 'Skill'], ['level', 'Level', LEVELS]] },
  languages: { title: 'Languages', required: true, columns: [['language', 'Language'], ['spoken', 'Spoken', LEVELS], ['written', 'Written', LEVELS]] },
  jobs: { title: 'Employment history', required: true, columns: [['company', 'Company'], ['position', 'Position'], ['from', 'From'], ['to', 'To'], ['salary', 'Last drawn salary'], ['reason', 'Reason for leaving'], ['contact', 'May we contact?', ['Yes', 'No']]] },
  referees: { title: 'References', required: true, columns: [['name', 'Name'], ['phone', 'Contact number'], ['designation', 'Designation'], ['company', 'Company']] },
  emergency: { title: 'Emergency contact', required: true, columns: [['name', 'Name'], ['relationship', 'Relationship'], ['phone', 'Contact number'], ['address', 'Address']] }
};
export const MAX_ROWS = 30;   // the old Fillout answers hold up to 19

export const MEDICAL = [
  ['health', 'Do you have any physical or medical health issue?'],
  ['convicted', 'Have you been convicted of a crime (other than a traffic violation) or been imprisoned during the last 7 years?'],
  ['substance', 'Have you ever been involved, or are you involved, with alcohol and drugs?'],
  ['exam', 'If you are found to be involved in the use of alcohol and drugs, do you agree to a medical examination?']
];
export const DECLARATIONS = [
  ['noConvictions', 'I have no criminal convictions or pending lawsuits.'],
  ['truthful', 'All the particulars given are true and correct.'],
  ['termination', 'I understand that if any information is false, the company may end my employment at once.'],
  ['pdpa', 'I agree that Widebed may keep and use this data to assess my application (PDPA).']
];

// Plain text answers: [key, label, required, max length]
export const TEXTS = [
  ['position', 'Position applying for', true, 120],
  ['name', 'Full name as in IC / Passport', true, 120],
  ['phone', 'Phone', true, 30],
  ['email', 'Email', true, 120],
  ['ic', 'NRIC / Passport No', true, 30],
  ['gender', 'Gender', true, 10],
  ['race', 'Race', true, 20],
  ['raceOther', 'Race (other)', false, 60],
  ['religion', 'Religion', true, 20],
  ['religionOther', 'Religion (other)', false, 60],
  ['nationality', 'Nationality', true, 60],
  ['marital', 'Marital status', true, 20],
  ['epf', 'EPF No.', false, 30],
  ['taxNo', 'Income Tax No.', false, 30],
  ['street', 'Street', true, 200],
  ['street2', 'Street line 2', false, 200],
  ['city', 'City', true, 80],
  ['state', 'State', true, 80],
  ['postcode', 'Postcode', true, 12],
  ['father', 'Father name', false, 120],
  ['mother', 'Mother name', false, 120],
  ['spouse', 'Spouse name', false, 120],
  ['spouseJob', 'Spouse occupation', false, 120],
  ['heard', 'How did you hear about us?', true, 200],
  ['expectedSalary', 'Expected salary', true, 60],
  ['startDate', 'Date can start', true, 200],
  ['healthDetails', 'Health issue details', false, 1000],
  ['comments', 'Comments or remarks', false, 5000]
];

export const icKey = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
// Phone: digits only, without a leading 0 or 60, so 012-345 6789 and +60 12 345 6789 are the same number
export const phoneKey = v => { let d = String(v || '').replace(/\D/g, ''); if (d.startsWith('60') && d.length >= 10) d = d.slice(2); d = d.replace(/^0+/, ''); return d.length >= 7 ? d : ''; };
export const emailKey = v => { const e = String(v || '').trim().toLowerCase(); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : ''; };

export const FILE_KINDS = { resume: 'Resume', payslip: 'Payslip' };
export const FILE_MAX = 5, FILE_MB = 10;
export const FILE_EXT = /\.(pdf|jpe?g|png|docx?)$/i;
