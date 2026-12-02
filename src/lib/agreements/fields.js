// lib/agreements/fields.js — the field types a form can have, and helpers for values, visibility and checks.
import { todayISO } from './formula.js';

export const FIELD_TYPES = [
  { type: 'section', label: 'Section heading', hint: 'A title between groups of fields' },
  { type: 'note', label: 'Text block', hint: 'Text to read only, no answer: house rules, terms. Show it on the form or as a link to open' },
  { type: 'text', label: 'Text' },
  { type: 'textarea', label: 'Long text' },
  { type: 'list', label: 'List (add more)', hint: 'Boxes filled one by one with an "+ Add" button, e.g. Special Conditions' },
  { type: 'email', label: 'Email' },
  { type: 'phone', label: 'Phone' },
  { type: 'number', label: 'Number' },
  { type: 'currency', label: 'Money (RM)' },
  { type: 'date', label: 'Date' },
  { type: 'dropdown', label: 'Dropdown' },
  { type: 'radio', label: 'Choice buttons' },
  { type: 'property', label: 'Property (Portfolio)', hint: 'Picked from the real Portfolio property list' },
  { type: 'unit', label: 'Unit (Portfolio)', hint: 'Picked from the real Portfolio unit list' },
  { type: 'checkbox', label: 'Tick box' },
  { type: 'signature', label: 'Signature' },
  { type: 'image', label: 'Image' },
  { type: 'file', label: 'File attachment', hint: 'PDFs or photos, e.g. IC front and back. Add as many as needed. Kept with the record, not printed.' },
  { type: 'formula', label: 'Formula', hint: 'Worked out from other fields' }
];
export const TYPE_LABEL = Object.fromEntries(FIELD_TYPES.map(t => [t.type, t.label]));
export const RESULT_TYPES = [
  { value: 'number', label: 'Number' }, { value: 'currency', label: 'Money (RM)' }, { value: 'date', label: 'Date' },
  { value: 'text', label: 'Text' }, { value: 'boolean', label: 'Yes / No' }
];

// Record statuses. "submitted" = sent in through a fill-in link, waiting for staff to check.
export const STATUS = { draft: 'Draft', submitted: 'To check', completed: 'Completed', archived: 'Archived' };
export const STATUS_PILL = { draft: 'amber', submitted: 'blue', completed: 'green', archived: 'grey' };

// Section headings and text blocks are only shown, never answered.
export const NO_VALUE = ['section', 'note'];
export const hasValue = f => !NO_VALUE.includes(f.type);
// Can be placed on an agreement page (attachments are kept with the record, not printed).
export const placeable = f => hasValue(f) && f.type !== 'file';
export const hasOptions = f => f.type === 'dropdown' || f.type === 'radio';
// A field's choices, tidied for saving and for the form: trimmed, no empty ones, no repeats (the form builder keeps the
// list as typed while you edit it).
export function cleanOptions(list) {
  const seen = new Set(), out = [];
  for (const o of list || []) {
    const t = String(o ?? '').trim(), k = t.toLowerCase();
    if (!t || seen.has(k)) continue;
    seen.add(k); out.push(t);
  }
  return out;
}
// Where a choice is used: the field's own default, and other fields' "Show only when" rules.
export function choiceUsers(fields, field, choice) {
  const c = String(choice ?? '').trim();
  if (!c) return [];
  return [
    ...(field.default === c ? ['It is this field\'s default value'] : []),
    ...fields.filter(x => x.showIf?.fieldId === field.id && x.showIf.op !== 'filled' && x.showIf.value === c).map(x => `"${x.label}" shows only when it is picked`)
  ];
}
// A choice was renamed: the default and the rules that used the old text follow it.
export function renameChoice(fields, field, from, to) {
  if (field.default === from) field.default = to;
  for (const x of fields) if (x.showIf?.fieldId === field.id && x.showIf.value === from) x.showIf.value = to;
}
// Where the dragged thing goes: before row [i] when the pointer is in its top half, else after it.
export const dropIndex = (i, pointerY, rowTop, rowHeight) => (pointerY < rowTop + rowHeight / 2 ? i : i + 1);
// Move list[from] so it ends up at insertion point [to] (0..list.length, counted before the move). Returns a new list.
export function moveTo(list, from, to) {
  const out = [...list];
  if (from < 0 || from >= out.length) return out;
  const [x] = out.splice(from, 1);
  out.splice(from < to ? to - 1 : to, 0, x);
  return out;
}
export const isEditableInGrid = f => !['section', 'note', 'formula', 'signature', 'image', 'file', 'list'].includes(f.type);
// Files of an attachment field as an array (older records saved a single { id, name, mime }).
export const fileList = v => (Array.isArray(v) ? v : v ? [v] : []).filter(x => x && x.id);
export const MAX_FILES = 10;
// A list field's answers as an array (an older single text answer counts as one item).
export const listValue = v => (Array.isArray(v) ? v.map(s => String(s ?? '')) : v === '' || v === null || v === undefined ? [] : [String(v)]);
export const onForm = f => f.onForm !== false;

export function newId(prefix = 'f_') {
  return prefix + Math.random().toString(36).slice(2, 7) + Date.now().toString(36).slice(-4);
}

// Labels must be unique (formulas refer to them by name) and can't contain [ or ].
export function labelProblem(label, fields, selfId) {
  const l = String(label || '').trim();
  if (!l) return 'Give the field a name.';
  if (/[[\]]/.test(l)) return 'A name can\'t contain [ or ].';
  if (fields.some(f => f.id !== selfId && String(f.label).trim().toLowerCase() === l.toLowerCase())) return 'Another field already has this name.';
  return '';
}

export function newField(type, fields = [], label) {
  const base = label || TYPE_LABEL[type] || 'Field';
  let name = base, n = 2;
  while (fields.some(f => String(f.label).toLowerCase() === name.toLowerCase())) name = `${base} ${n++}`;
  return {
    id: newId(), type, label: name, placeholder: '', default: '', help: '', required: false, onForm: true,
    options: hasOptions({ type }) ? ['Option 1', 'Option 2'] : [], allowOther: false,
    showIf: null, format: {}, expr: '', resultType: 'number',
    ...(type === 'note' ? { content: '', display: 'inline' } : {}),
    ...(type === 'checkbox' ? { checkText: '' } : {})
  };
}

// Starting values for a new record (a date default of TODAY becomes today's date).
export function defaultValues(fields) {
  const out = {};
  for (const f of fields) {
    if (!hasValue(f) || f.type === 'formula') continue;
    let v = f.default ?? '';
    if (f.type === 'date' && String(v).toUpperCase() === 'TODAY') v = todayISO();
    else if (f.type === 'number' || f.type === 'currency') v = v === '' ? '' : Number(v);
    else if (f.type === 'checkbox') v = v === true || v === 'true';
    else if (['signature', 'image', 'file'].includes(f.type)) v = '';
    else if (f.type === 'list') v = [];
    out[f.id] = v;
  }
  return out;
}

// Believable values for the designer preview when no record is picked.
export function sampleValues(fields) {
  const out = {};
  for (const f of fields) {
    if (!hasValue(f) || f.type === 'formula') continue;
    if (f.default !== '' && f.default !== undefined) { Object.assign(out, defaultValues([f])); continue; }
    out[f.id] = {
      number: 12, currency: 1500, date: todayISO(), checkbox: true, email: 'name@example.com', phone: '012-345 6789',
      dropdown: f.options?.[0] || '', radio: f.options?.[0] || '', signature: '', image: '', file: '',
      property: 'Sample Property', unit: 'SP-0101', list: [`${f.label} sample 1`, `${f.label} sample 2`]
    }[f.type] ?? f.label;
  }
  return out;
}

// Whether a field shows on the form right now (its "Show only when" rule).
export function isShown(f, values) {
  if (!onForm(f)) return false;
  const c = f.showIf;
  if (!c || !c.fieldId) return true;
  const v = values[c.fieldId];
  const s = v === true ? 'true' : v === false ? 'false' : String(v ?? '');
  if (c.op === 'filled') return s !== '' && s !== 'false';
  if (c.op === 'notEquals') return s !== String(c.value ?? '');
  return s === String(c.value ?? '');
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[\d\s()-]{7,20}$/;
// Problems that stop a record being marked completed: { fieldId: message }.
export function validate(fields, values) {
  const errors = {};
  for (const f of fields) {
    if (!hasValue(f) || f.type === 'formula' || !isShown(f, values)) continue;
    const v = values[f.id];
    const empty = v === '' || v === null || v === undefined || (f.type === 'checkbox' && !v) || (f.type === 'file' && !fileList(v).length) || (f.type === 'list' && !listValue(v).some(s => s.trim()));
    if (empty) { if (f.required) errors[f.id] = 'This is required.'; continue; }
    if (f.type === 'email' && !EMAIL.test(v)) errors[f.id] = 'This email address doesn\'t look right.';
    if (f.type === 'phone' && !PHONE.test(v)) errors[f.id] = 'This phone number doesn\'t look right.';
    if ((f.type === 'number' || f.type === 'currency') && !Number.isFinite(Number(v))) errors[f.id] = 'Enter a number.';
  }
  return errors;
}

// The name a record shows under: the first filled text field.
export function recordTitle(fields, values) {
  for (const f of fields) if (['text', 'email'].includes(f.type) && String(values[f.id] ?? '').trim()) return String(values[f.id]).trim().slice(0, 80);
  return 'Untitled';
}
