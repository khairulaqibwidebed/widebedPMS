// lib/access.js — which pages a person can open, and whether they can change things there.
//
// Each tickable page has a key and two levels: '<key>.view' and '<key>.edit' (Edit always includes View).
// The ticks are saved on the person's staff record as users/{uid}.perms (Staff accounts page).
// No perms saved = their role's preset below, so existing accounts work exactly as before.
//
// IMPORTANT: keep PRESETS in step with presetFor() in firestore.rules. The rules use the same lists
// to decide what data each person may read and write.

// Every page that can be ticked. group = heading in the tick table.
// viewOnly = only a View box (nothing to change on the page). editOnly = everyone views it; only Edit is tickable.
// editTo = pages that still open with View, but whose sidebar item shows only with Edit (navPerm below).
// Order and groups follow the sidebar (3 Dec 2026): Performance, Portfolio, Sales & Leasing, Site Ops, Accounting, Staff Center.
// The table shows groups in the order they first appear here. Moving rows changes nothing saved: the keys stay the same.
export const PAGES = [
  // 3 Dec 2026: Final Approval added to `to` (router.js already needs this tick for it; the sidebar showed it to HR without the tick)
  { key: 'performance',      label: 'Quarters',                      group: 'Performance', to: ['/Performance/quarters'] },
  // 28 Dec 2026 (Khairul): every page and special action has its own row. Rows split from older ones keep the same access
  // through upgradePerms (SPLIT5_MARK) and alias() in firestore.rules. Action rows add people: Directors (and whoever had
  // it by role) keep it. KEEP IN STEP WITH firestore.rules (Draft 1.86).
  { key: 'finalApproval',    label: 'Final Approval',                group: 'Performance', to: ['/Performance/approval'] },
  { key: 'kpiManage',        label: 'Review and assign KPIs',        group: 'Performance', to: [], viewOnly: true },
  { key: 'cohQuestions',     label: 'COH questions',                 group: 'Performance', to: [], viewOnly: true },
  // 16 Nov 2026 (Khairul): "Owners, Properties & Bookings" split into three rows, each with its own access level.
  { key: 'owners',           label: 'Owners',                        group: 'Portfolio',   to: ['/Portfolio/owners'] },
  // 23 Nov 2026 (Khairul): two tabs of the owner form get their own tick (one level each). KEEP IN STEP WITH ownerCredsOk()
  // in firestore.rules (Draft 1.04). Lists saved before this (no SPLIT3_MARK): Owners Full gives both (upgradePerms).
  { key: 'ownerCreds',       label: 'Credentials (IC, date of birth, address, bank)', group: 'Portfolio', to: [], viewOnly: true, sub: true },
  { key: 'ownerPayouts',     label: 'Units & payouts',             group: 'Portfolio',   to: [], viewOnly: true, sub: true },
  { key: 'ownerDelete',       label: 'Delete owner', group: 'Portfolio', to: [], viewOnly: true, sub: true, subOf: 'Owners' },
  { key: 'portfolio',        label: 'Properties and units',          group: 'Portfolio', to: ['/Portfolio/properties'] },
  { key: 'placeDelete',       label: 'Delete unit or property', group: 'Portfolio', to: [], viewOnly: true, sub: true, subOf: 'Properties and units' },
  { key: 'feesRates',        label: 'Fees & Rates',                  group: 'Portfolio', to: ['/Portfolio/fees-rates'] },
  { key: 'bookings',         label: 'Bookings',                      group: 'Portfolio',   to: ['/Portfolio/bookings'] },
  { key: 'offlinePayments',  label: 'Offline Payments',              group: 'Portfolio',   to: ['/Finance/offline-payments'] },
  // 2 Dec 2026 (Khairul): delete a payment for good (was Directors only). No role has it to start; also needs Offline Payments Full.
  // KEEP IN STEP WITH offlinePayments/{id} allow delete in firestore.rules (Draft 1.30).
  { key: 'offlinePayDelete', label: 'Delete payments',               group: 'Portfolio',   to: [], viewOnly: true, sub: true, subOf: 'Offline Payments' },
  // 22 Dec 2026 (Khairul): Offline Payments > Settings > Payment methods (was Directors only). No role has it to start; also needs
  // Offline Payments Full. KEEP IN STEP WITH config/paymentMethods in firestore.rules (Draft 1.74).
  { key: 'payMethods',       label: 'Payment methods',               group: 'Portfolio',   to: [], viewOnly: true, sub: true, subOf: 'Offline Payments' },
  // 23 Dec 2026 (Khairul): Offline Payments > Settings > Receipt templates. No role has it to start; also needs Offline
  // Payments Full. KEEP IN STEP WITH receiptTemplates in firestore.rules (Draft 1.77).
  { key: 'receiptTpl',       label: 'Receipt templates',             group: 'Portfolio',   to: [], viewOnly: true, sub: true, subOf: 'Offline Payments' },
  { key: 'bulkUpload',       label: 'Bulk Upload',                   group: 'Portfolio',   to: ['/Portfolio/bulk-upload'] },
  // 20 Nov 2026 (Khairul): end a stay early (Portfolio > Bookings > open a booking > Early termination). No page of its own.
  { key: 'earlyTermination', label: 'Early termination (end a stay early)', group: 'Portfolio', to: [], editOnly: true },
  { key: 'termUndo',          label: 'Undo early termination', group: 'Portfolio', to: [], viewOnly: true, sub: true, subOf: 'Bookings' },
  { key: 'rentalForm',        label: 'Rental Submission Form', group: 'Portfolio', to: [], viewOnly: true, sub: true, subOf: 'Bookings' },
  // 23 Nov 2026 (Khairul): Portfolio > Bookings > gear > Booking settings (invoice header, T&Cs, bank details). Opens with Edit only.
  // KEEP IN STEP WITH config/invoiceDefaults in firestore.rules (Draft 1.01).
  { key: 'bookingSettings',  label: 'Booking settings (invoice, sources, fees)', group: 'Portfolio', to: [], editOnly: true },
  // 2 Dec 2026 (Khairul): Booking settings > Tenant portal: how many days after check-out a tenant can still sign in to the
  // tenant portal (PMS-Assist). Directors only to start; no role has it in its preset. Saved by the Owner Portal server
  // (api/tenant.js canSettings), not Firestore rules: KEEP IN STEP there.
  { key: 'tenantPortal',     label: 'Tenant portal settings (sign-in days)', group: 'Portfolio', to: [], editOnly: true },
  // 17 Nov 2026: Google Drive Folders (Settings). Base: see the page and the link check. Full: set a state's folder, create
  // unit folders, change a property's units folder. KEEP IN STEP WITH driveFolders in firestore.rules and api/drive.js.
  { key: 'driveFolders',     label: 'Branch Management',             group: 'Portfolio', to: ['/Settings/branches'] },
  { key: 'stateFolders',     label: 'State Drive folders',           group: 'Portfolio', to: ['/Settings/states'] },   // 23 Nov 2026: was Google Drive Folders (same key)
  { key: 'branchDelete',      label: 'Delete a branch', group: 'Portfolio', to: [], viewOnly: true, sub: true, subOf: 'Branch Management' },
  { key: 'newOwnerListings', label: 'Owner Leads',                   group: 'Sales & Leasing', to: ['/Procurement/listing-flow', '/Procurement/owner-leads'] },
  { key: 'leadDelete',        label: 'Delete or reopen listings', group: 'Sales & Leasing', to: [], viewOnly: true, sub: true, subOf: 'Owner Leads' },
  { key: 'offlineInquiries', label: 'Tenant Leads',                  group: 'Sales & Leasing', to: ['/Operations/offline-inquiries'] },
  { key: 'leadAssign',        label: 'Assign leads', group: 'Sales & Leasing', to: [], viewOnly: true, sub: true, subOf: 'Tenant Leads' },
  // 20 Nov 2026 (Khairul): Marketing > Agent Database. Base: the list and agent profiles. Full: add, edit and see bank details.
  // KEEP IN STEP WITH agents/{id} in firestore.rules (Draft 0.94).
  { key: 'agents',           label: 'Agent Database',                group: 'Sales & Leasing',   to: ['/Marketing/agents'] },
  { key: 'agentDelete',       label: 'Delete agent', group: 'Sales & Leasing', to: [], viewOnly: true, sub: true, subOf: 'Agent Database' },
  // 25 Nov 2026 (Khairul): Agreements and Renewals get their own ticks (were open to every role with this group). Base: see the
  // records / renewals. Full: fill in, edit, generate, send links, archive (Agreements); start renewal, renew, not renewing,
  // people in charge (Renewals). Screen only: firestore.rules are not changed. Older lists: AGR_MARK / agreementsUpgrade().
  { key: 'agreements',       label: 'Agreements (records, fill in)', group: 'Sales & Leasing', to: ['/Agreements'] },
  { key: 'renewals',         label: 'Agreement renewals',            group: 'Sales & Leasing', to: ['/Agreements/renewals'] },
  { key: 'agreementSetup',   label: 'Agreement Setup (forms, templates, formulas)', group: 'Sales & Leasing', to: ['/Agreements/setup'], viewOnly: true },
  // 4 Dec 2026 (Khairul): reports from the tenant portal (Issues > Tenant requests). Base: read the requests and their chat.
  // Full: reply, make the ticket or decline. Always only their own properties. KEEP IN STEP WITH tenantRequests in the rules.
  // 28 Dec 2026 (Khairul): Housekeeping and Aircon Service can be given to anyone. These ticks only ADD people: Operations
  // (and Maintenance for aircon) keep their access by role (canHousekeeping / canAircon). KEEP IN STEP WITH hkAdmin(),
  // acView() and acEdit() in firestore.rules (Draft 1.87), api/checkouts.js and api/drive.js.
  { key: 'housekeeping',     label: 'Housekeeping',                  group: 'Site Ops', to: ['/Operations/housekeeping'], viewOnly: true },
  { key: 'aircon',           label: 'Aircon Service',                group: 'Site Ops', to: ['/Operations/aircon-service'] },
  { key: 'airconDelete',      label: 'Delete service records', group: 'Site Ops', to: [], viewOnly: true, sub: true, subOf: 'Aircon Service' },
  { key: 'tenantRequests',   label: 'Tenant Requests',               group: 'Site Ops',   to: ['/Operations/tenant-requests'] },
  { key: 'bookingForms',     label: 'Utility Forms',                 group: 'Site Ops',   to: ['/Operations/booking-forms'], viewOnly: true },
  { key: 'newBooking',       label: 'New booking',                   group: 'Site Ops',   to: [], viewOnly: true },
  // 30 Nov 2026: Procurement > Inventory. Base: stock, item pages and the movement log. Full: receive stock, hand items
  // over (photo), stock counts, add and edit items. Everyone requests items without this (Request Items page).
  // KEEP IN STEP WITH presetFor() in firestore.rules (Draft 1.20).
  { key: 'inventory',        label: 'Inventory',                     group: 'Site Ops', to: ['/Procurement/inventory'] },
  { key: 'ezeeUpload',       label: 'eZee Upload',            group: 'Accounting',     to: ['/Finance/upload'] },
  { key: 'expenses',         label: 'Expenses & Others',             group: 'Accounting',     to: ['/Finance/expenses'] },
  { key: 'monthEnd',         label: 'Owner Payouts',              group: 'Accounting',     to: ['/Finance/month-end'] },
  { key: 'statementRecall',   label: 'Recall statements', group: 'Accounting', to: [], viewOnly: true, sub: true, subOf: 'Owner Payouts' },
  { key: 'invoices',         label: 'Invoices & Receipts',           group: 'Accounting',     to: ['/Finance/invoices'] },
  { key: 'payUndo',           label: 'Undo a payment', group: 'Accounting', to: [], viewOnly: true, sub: true, subOf: 'Invoices & Receipts' },
  // 30 Nov 2026 (Khairul): staff claims. Base: read every claim. Full: check, pay and attach the payment slip. The Director approves
  // (Directors only, not a tick). KEEP IN STEP WITH claims/{id} in firestore.rules (Draft 1.22).
  { key: 'claims',           label: 'Staff Claims (check and pay)',        group: 'Accounting',     to: ['/Finance/claims'] },
  { key: 'claimApprove',      label: 'Approve claims', group: 'Accounting', to: [], viewOnly: true, sub: true, subOf: 'Staff Claims' },
  { key: 'reports',          label: 'Reports',                       group: 'Accounting',     to: ['/Reports'] },
  { key: 'playbook',         label: 'Edit Onboarding',               group: 'Staff Center', to: [], editOnly: true },
  { key: 'businessModel',    label: 'Edit Business Model',           group: 'Staff Center', to: [], editOnly: true },
  { key: 'sops',             label: 'SOP pages',                  group: 'Staff Center',     to: [], editOnly: true },
  // 18 Nov 2026 (Khairul): post, edit and delete What's New updates (was Directors only). No role has it to start.
  // KEEP IN STEP WITH updates/{id} in firestore.rules.
  { key: 'whatsNew',         label: "What's New (post, edit, delete updates)", group: 'Staff Center', to: [], editOnly: true },
  // 14 Dec 2026: Staff Center > QC Site Inspection. Fill in the paper QC form on screen and download it as a PDF. Nothing is
  // saved (no Firestore data), so firestore.rules need no change. HR has it to start; Directors always; anyone else when ticked.
  { key: 'qcInspection',     label: 'QC Site Inspection',            group: 'Staff Center', to: ['/HR/qc-inspection'], viewOnly: true },
  // 24 Dec 2026 (Khairul): the HTML layout of the rejection email (HR > Applications > Email settings > Edit design). No role
  // has it to start; Directors always. Needs an HR account: the page is HR and Directors only.
  // KEEP IN STEP WITH applicationSettings/rejectDesign in firestore.rules (Draft 1.84) and api/apply.js testDesign.
  { key: 'mailDesign',       label: 'Rejection email design',        group: 'Staff Center',     to: [], viewOnly: true },
  // 28 Dec 2026 (Khairul): Roles and Brand Logos (were Directors only). Off for every role until a Director ticks someone;
  // only a Director gives out Roles. KEEP IN STEP WITH roles/{rid}, users/{uid} rolesSafe() and brandLogos in the rules.
  { key: 'staffAccounts',    label: 'Staff Accounts',                group: 'Company Settings', to: ['/Settings/staff'] },
  { key: 'auditLog',         label: 'Audit Log',                     group: 'Company Settings', to: ['/Settings/audit-log'], viewOnly: true },
  { key: 'roles',            label: 'Roles',                         group: 'Company Settings', to: ['/Settings/roles'] },
  { key: 'brandLogos',       label: 'Brand Logos',                   group: 'Company Settings', to: ['/Settings/brand-logos'], viewOnly: true },
  // 17 Nov 2026: shown only on the AI Agent role (aiOnly). Everyone else reads these through their role.
  { key: 'aiIssues',         label: 'Issues (tickets and replies)',  group: 'AI Agent only', to: [], viewOnly: true, aiOnly: true },
  { key: 'aiAnnouncements',  label: 'Announcements',                 group: 'AI Agent only', to: [], viewOnly: true, aiOnly: true },
  { key: 'aiContent',        label: 'Playbook and SOP pages',        group: 'AI Agent only', to: [], viewOnly: true, aiOnly: true }
];

// One row per page on Roles and Staff accounts (16 Nov 2026): a dropdown of access levels instead of a tick.
// The saved names stay '<key>.view' (Base) and '<key>.edit' (Full), so the sidebar and security rules read them as before.
// sub: shown indented under the row above (23 Nov 2026: the owner form's Credentials and Units & payouts under Owners)
// 3 Dec 2026 (Khairul): one short line under each row in the access table (was one long note per group).
// Shown on Roles and Staff accounts; not on the AI Agent's rows.
export const ROW_HELP = {
  performance: 'Base: see quarters. Full: set them up.',
  finalApproval: 'Base: see results. Full: rate, finalise and approve. Everyone still sees their own results.',
  kpiManage: 'Review KPIs, rate them and assign them to anyone.',
  cohQuestions: 'Add and change the COH questions. No access to other people\'s reviews.',
  owners: 'Base: names and contact. Full: add and edit owners.',
  ownerCreds: 'See IC, date of birth, address and bank details. With Owners Full, change them and the owner\'s email.',
  ownerPayouts: 'The owner\'s units, carried forward and payout history.',
  portfolio: 'Base: see properties and units. Full: change them.',
  feesRates: 'Base: see fees and rates. Full: change them.',
  placeDelete: 'Needs Properties Full, and an Accounting page for the history check.',
  ownerDelete: 'Needs Owners Full, Credentials, and an Accounting page for the history check.',
  termUndo: 'Restore the original check-out. Needs Bookings Full.',
  rentalForm: 'Fill in and print the form for an agent booking.',
  stateFolders: 'Each state\'s Drive folder. Base: see. Full: change.',
  branchDelete: 'Delete a branch with no properties. Needs Branch Management Full.',
  leadDelete: 'Delete a listing, or reopen one that was not proceeding. Needs Owner Leads Full.',
  leadAssign: 'Give any tenant lead to any person. Needs Tenant Leads Full.',
  agentDelete: 'Needs Agent Database Full.',
  airconDelete: 'Needs Aircon Service.',
  statementRecall: 'Reopen a completed statement. Needs Owner Payouts Full.',
  payUndo: 'Undo an owner or agent commission payment. Needs that page Full.',
  claimApprove: 'Approve or reject claims waiting for the Director. Needs Staff Claims.',
  newBooking: 'The New booking button and form.',
  businessModel: 'Change the Business Model text.',
  playbook: 'Change the Onboarding text.',
  staffAccounts: 'Base: see accounts. Full: add and edit them, except Director and HR accounts. Never HR details. Only a Director can give this out.',
  auditLog: 'Every recorded change, including staff account changes. Only a Director can give this out.',
  bookings: 'Base: stay dates, deposit and payments. Full: change them and see guest details.',
  offlinePayments: 'Full also lets them change the finance data.',
  offlinePayDelete: 'Remove a payment for good. Needs Offline Payments Full too.',
  payMethods: 'Add, remove and reorder the payment methods. Needs Offline Payments Full too.',
  receiptTpl: 'Upload and arrange PDF receipt templates. Needs Offline Payments Full too.',
  earlyTermination: 'End a booking early and record the deposit refund. Needs Bookings too. Only Directors can undo it.',
  bookingSettings: 'The gear on Bookings: invoice header, default T&Cs and bank details.',
  tenantPortal: 'How many days before check-in and after check-out tenants can sign in to the tenant portal.',
  driveFolders: 'Base: see branches, their links, staff and Drive folders. Full: edit them.',
  offlineInquiries: 'Base: see every lead. Full: also take leads nobody has yet. Tenant Leads > Settings sets who can assign to others.',
  agents: 'Base: agents and their contact details. Full: add and edit agents, see bank account numbers.',
  agreements: 'Base: see the records. Full: fill in, edit, generate and send agreements.',
  renewals: 'Base: see the renewals list. Full: renew, mark not renewing, set who is in charge.',
  agreementSetup: 'Change forms, formulas, templates and where fields print.',
  tenantRequests: 'Base: read tenant requests and chats. Full: reply, make tickets and decline. Own properties only.',
  bookingForms: 'Fill in the utility and property inspection forms, and add new bookings.',
  inventory: 'Base: stock, item pages and the movement log. Full: receive, hand over, count and edit items.',
  qcInspection: 'Fill in the QC site inspection form and download it as a PDF. Nothing is saved.',
  mailDesign: 'Edit the HTML layout of the rejection email. Only works for HR accounts.',
  housekeeping: 'Plan, requests and settings. Own properties only.',
  aircon: 'Base: see units and service history. Full: record and edit services. Own properties only. Only Directors delete.',
  roles: 'Base: see roles. Full: create and edit roles, never their own. Only a Director can give this out.',
  brandLogos: 'Change the logos used in the app and on PDFs.'
};
export const ACCESS_ROWS = PAGES.filter(p => !p.aiOnly).map(p => ({ id: p.key, label: p.label, group: p.group, keys: [p.key], sub: !!p.sub, help: ROW_HELP[p.key] || '' }));
// The AI Agent's rows (17 Nov 2026): every page that has a view level (not the Content edit-only rows), plus the AI-only rows.
// The AI only ever gets None or Base (view).
// Left out for the AI: payments and finance (Khairul 17 Nov 2026: not needed), people's work or personal records, and
// pages that would let it act (forms, uploads). The rules accept only AI_VIEW_PERMS on roles/ai.
const AI_SKIP = ['agreements', 'renewals', 'ownerCreds', 'ownerPayouts', 'agents', 'bookingForms', 'bulkUpload', 'offlineInquiries', 'agreementSetup', 'performance', 'driveFolders',
  'offlinePayments', 'offlinePayDelete', 'payMethods', 'receiptTpl', 'ezeeUpload', 'expenses', 'monthEnd', 'invoices', 'reports', 'inventory', 'tenantRequests', 'qcInspection', 'mailDesign', 'housekeeping', 'aircon', 'roles', 'brandLogos',
  'finalApproval', 'kpiManage', 'cohQuestions', 'feesRates', 'placeDelete', 'ownerDelete', 'termUndo', 'rentalForm', 'stateFolders', 'branchDelete', 'leadDelete', 'leadAssign',
  'agentDelete', 'airconDelete', 'statementRecall', 'payUndo', 'claimApprove', 'newBooking', 'staffAccounts', 'auditLog'];   // inventory: 30 Nov 2026 (not in aiViewPerms)
const aiPage = p => !p.editOnly && !AI_SKIP.includes(p.key);
export const AI_ROWS = PAGES.filter(aiPage).map(p => ({ id: p.key, label: p.label, group: p.group, keys: [p.key], ai: true }));
export const AI_GROUP_NOTES = {
  Portfolio: 'Owners Base: names, email and phone (never IC, address or bank). Bookings Base: booking details and the tenant\'s name, phone and email (never IC, passcodes or payments).',
  'AI Agent only': 'Read only. Staff list, notifications of other people, salary advances, complaints and attendance stay blocked.'
};

// Access levels. A page may later get its own extra levels (e.g. a Medium level on Owners) through PAGES[].levels.
export const LEVEL_LABEL = { none: 'None', view: 'Base (view)', edit: 'Full (edit)' };
// A page with one level (viewOnly: the booking forms, Agreement Setup): opening it is full use, so it reads "Full (use it)".
export function levelLabel(row, lv) {
  const p = PAGES.find(x => x.key === row.keys[0]);
  return p?.viewOnly && lv === 'view' && !row.ai ? 'Full (use it)' : LEVEL_LABEL[lv];
}
export function levelsOf(row) {
  if (row.ai) return ['none', 'view'];
  const p = PAGES.find(x => x.key === row.keys[0]);
  return p.levels || (p.viewOnly ? ['none', 'view'] : p.editOnly ? ['none', 'edit'] : ['none', 'view', 'edit']);
}
// The level a tick list gives a row: 'edit', 'view' or 'none'.
export function rowLevel(perms, row) {
  const k = row.keys[0], list = perms || [];
  return list.includes(k + '.edit') ? 'edit' : list.includes(k + '.view') ? 'view' : 'none';
}
// The tick list with a row set to a level.
export function setRowLevel(perms, row, level) {
  const k = row.keys[0], p = PAGES.find(x => x.key === k);
  const set = new Set((perms || []).filter(x => x !== k + '.view' && x !== k + '.edit'));
  if (level === 'view' || (level === 'edit' && !p.editOnly)) set.add(k + '.view');
  if (level === 'edit') set.add(k + '.edit');
  return cleanPerms([...set]);
}
export const rowPerms = row => row.keys.flatMap(k => { const p = PAGES.find(x => x.key === k); return p.viewOnly ? [k + '.view'] : p.editOnly ? [k + '.edit'] : [k + '.view', k + '.edit']; });

// One line under some groups in the access table, for what applies to the whole group (3 Dec 2026: page details moved to ROW_HELP).
export const GROUP_NOTES = {
  'Site Ops': 'Everyone can request items without Inventory access.',
  Accounting: 'Any Accounting page lets them read the finance data. Any Accounting Full lets them change it.',
  'Staff Center': 'Everyone can read these. Full lets them change the text.',
  'Company Settings': 'Directors and HR have Staff Accounts and Audit Log by their role.'
};
// Only a Director gives these out (rules directorOnly()).
export const DIRECTOR_GIVEN = ['roles', 'staffAccounts', 'auditLog'];
export const directorGivenLocks = me => (me?.role === 'director' ? {} : Object.fromEntries(DIRECTOR_GIVEN.map(k => [k, 'Only a Director can change this'])));
// What a role has by its name, whatever is ticked. Row id > level.
export function includedByRole(role, maintenance = false) {
  return {
    ...(role === 'operations' ? { housekeeping: 'view', rentalForm: 'view' } : {}),
    ...(role === 'finance' ? { rentalForm: 'view' } : {}),
    ...(role === 'operations' || maintenance ? { aircon: 'edit' } : {}),
    ...(role === 'hr' ? { staffAccounts: 'edit', auditLog: 'view', cohQuestions: 'view' } : {})
  };
}
// Staff Accounts and Audit Log: Directors and HR by role, others by tick (router.js and nav.js).
export const canStaffAccounts = me => !!me?.role && (me.role === 'hr' || can(me, 'staffAccounts.view'));
export const canEditStaff = me => !!me?.role && (me.role === 'hr' || can(me, 'staffAccounts.edit'));
export const canAuditLog = me => !!me?.role && (me.role === 'hr' || can(me, 'auditLog.view'));
// The rows whose level differs between two tick lists (the "n changes not saved" count).
export const changedRows = (rows, a, b) => rows.filter(r => rowLevel(a, r) !== rowLevel(b, r)).length;

const both = key => [key + '.view', key + '.edit'];

// Saved in every tick list made since the Portfolio split (16 Nov 2026). A list without it is older: its Portfolio
// ticks are read as Owners and Bookings too (upgradePerms). firestore.rules reads it the same way (can()).
export const SPLIT_MARK = 'split.v2';
// 23 Nov 2026: saved in every tick list made since the owner Credentials / Units & payouts ticks. A list without it is older:
// Owners Full (or Bulk Upload Full) there also gives both ticks. firestore.rules reads it the same way (ownerCredsOk()).
export const SPLIT3_MARK = 'split.v3';
// 25 Nov 2026: saved in every tick list made since the Agreements and Renewals ticks. A list without it is older: roles that had
// Agreements and Renewals in their sidebar (everyone except HR, IT, Housekeeping and the AI Agent) get both at Full.
export const AGR_MARK = 'split.v4';
const AGR_NONE = ['hr', 'it', 'housekeeping', 'ai'];
export function agreementsUpgrade(list, role) {
  const l = Array.isArray(list) ? list : [];
  if (l.includes(AGR_MARK) || role === 'director' || role === 'branchDirector') return l;
  return [...l, ...(AGR_NONE.includes(role) ? [] : ['agreements.view', 'agreements.edit', 'renewals.view', 'renewals.edit']), AGR_MARK];
}
// 28 Dec 2026: rows split from an older one. A list saved before this takes the new row from the old one.
export const SPLIT5_MARK = 'split.v5';
const SPLIT5 = { 'finalApproval.view': 'performance.view', 'finalApproval.edit': 'performance.edit', 'feesRates.view': 'portfolio.edit', 'feesRates.edit': 'portfolio.edit',
  'businessModel.edit': 'playbook.edit', 'newBooking.view': 'bookingForms.view', 'stateFolders.view': 'driveFolders.view', 'stateFolders.edit': 'driveFolders.edit' };
const MARKS = [SPLIT_MARK, SPLIT3_MARK, AGR_MARK, SPLIT5_MARK];

// AI Agent (16 Nov 2026, Khairul): a login for an AI agent (Grok). Read-only and locked: no page ticks, can't open the
// PMS screens, and the security rules let it read only what they list for it (properties). Not a BUILTIN_ROLES role, so it
// never gets announcements, tickets or role-wide notifications.
export const AI_ROLE = 'ai';

// What each role gets before any ticks are changed (today's sidebar for that role).
// Directors are not listed: they can do everything. KEEP IN STEP WITH presetFor() in firestore.rules.
export const PRESETS = {
  finance: [...both('reports'), ...both('ezeeUpload'), ...both('expenses'), ...both('monthEnd'), ...both('invoices'), ...both('claims'),
    ...both('offlinePayments'), ...both('owners'), ...both('portfolio'), ...both('bookings'), ...both('bulkUpload'), ...both('offlineInquiries'),
    ...both('agreements'), ...both('renewals'), SPLIT_MARK, 'split.v4'],
  // 13 Nov 2026: Operations work owner listings too (Owner Leads Edit; Operations Setup is theirs)
  // 23 Nov 2026: Booking settings (invoice, T&Cs)
  operations: ['owners.view', 'portfolio.view', ...both('bookings'), ...both('offlineInquiries'), 'bookingForms.view', ...both('newOwnerListings'), 'offlinePayments.view', ...both('driveFolders'), 'bookingSettings.edit',
    ...both('tenantRequests'), ...both('agreements'), ...both('renewals'), SPLIT_MARK, 'split.v4'],
  it: [SPLIT_MARK, 'split.v4'],
  hr: ['playbook.edit', 'sops.edit', 'qcInspection.view', SPLIT_MARK, 'split.v4'],   // qcInspection: 14 Dec 2026 (screen only, no rules data)
  procurement: ['owners.view', 'portfolio.view', 'bookings.view', ...both('newOwnerListings'), ...both('agreements'), ...both('renewals'), ...both('inventory'), SPLIT_MARK, 'split.v4'],   // inventory: 30 Nov 2026
  marketing: ['owners.view', 'portfolio.view', 'bookings.view', ...both('newOwnerListings'), ...both('agents'), ...both('agreements'), ...both('renewals'), SPLIT_MARK, 'split.v4'],   // agents: 20 Nov 2026
  // Housekeeping (17 Nov 2026): the always-open pages only to start; HR or the Director add pages per person or on Roles.
  housekeeping: [SPLIT_MARK, 'split.v4'],
  // AI Agent: Properties Base to start; the Director changes it on Roles (Base only). KEEP IN STEP WITH aiViewPerms() in the rules.
  ai: ['portfolio.view', SPLIT_MARK]
};

const ALL_PERMS = new Set([...PAGES.flatMap(p => p.viewOnly ? [p.key + '.view'] : p.editOnly ? [p.key + '.edit'] : both(p.key)), ...MARKS]);

// An older tick list (no SPLIT_MARK): Portfolio View/Edit also gives Owners and Bookings View/Edit, and Tenant Leads
// (which used to edit offline bookings) gives Bookings Full. Same reading as legacyHas() in firestore.rules.
export function upgradePerms(list) {
  const l = list || [];
  let out = [...l];
  if (!l.includes(SPLIT_MARK)) {
    out.push(SPLIT_MARK);
    if (l.includes('portfolio.view')) out.push('owners.view', 'bookings.view');
    if (l.includes('portfolio.edit')) out.push('owners.edit', 'bookings.edit');
    if (l.includes('offlineInquiries.view')) out.push('bookings.view', 'bookings.edit');
  }
  if (!out.includes(SPLIT3_MARK)) {   // 23 Nov 2026: before the owner tab ticks, Owners Full saw both tabs
    if (out.includes('owners.edit') || out.includes('bulkUpload.edit')) out.push('ownerCreds.view', 'ownerPayouts.view');
    out.push(SPLIT3_MARK);
  }
  if (!out.includes(SPLIT5_MARK)) {
    for (const [to, from] of Object.entries(SPLIT5)) if (out.includes(from)) out.push(to);
    out.push(SPLIT5_MARK);
  }
  return out;
}

// The AI Agent's list: view levels only (never edit), whatever is saved.
export const cleanAiPerms = list => cleanPerms(list).filter(p => AI_VIEW_PERMS.includes(p));
// Every name the AI Agent may hold (the rules accept only these on roles/ai).
export const AI_VIEW_PERMS = [...PAGES.filter(aiPage).map(p => p.key + '.view'), SPLIT_MARK];

// A person's ticks: their saved list, or their role's preset. The AI Agent: its role's view levels only.
export function permsOf(me) {
  if (!me || !me.role) return [];
  if (me.role === AI_ROLE) return cleanAiPerms(PRESETS[AI_ROLE] || []);
  return upgradePerms(agreementsUpgrade(Array.isArray(me.perms) ? me.perms : (PRESETS[me.role] || []), me.role));
}

// Branch Directors (24 Nov 2026, Khairul): a Director's view and edit, but only for their own branches (users/{uid}.branches;
// their property list is worked out from those branches, lib/firebase.js profileOf). Company-wide settings stay with
// Directors (view only for Branch Directors, may change later). KEEP IN STEP WITH bdDenied() in firestore.rules.
export const BRANCH_DIRECTOR = 'branchDirector';
export const DIRECTOR_ROLES = ['director', BRANCH_DIRECTOR];
export const BD_DENIED = ['bookingSettings.edit', 'agreementSetup.view', 'whatsNew.edit', 'playbook.edit', 'sops.edit', 'tenantPortal.edit', 'payMethods.view', 'receiptTpl.view', 'mailDesign.view', 'roles.view', 'roles.edit', 'brandLogos.view', 'businessModel.edit', 'branchDelete.view', 'auditLog.view'];   // tenantPortal: 2 Dec 2026 (screen and Owner Portal server only, not in bdDenied() in the rules)
// dirLike: Director or Branch Director (Director powers; what they see is limited by lib/property-scope.js).
// isTopDirector: the real Director only (Roles, company-wide settings, making Directors, every branch).
export const dirLike = me => !!me && DIRECTOR_ROLES.includes(me.role);
export const isTopDirector = me => !!me && me.role === 'director';
export const isBranchDirector = me => !!me && me.role === BRANCH_DIRECTOR;

// Can this person do this? e.g. can(me, 'expenses.edit'). Directors can do everything; Branch Directors everything
// except the company-wide ticks in BD_DENIED.
export function can(me, perm) {
  if (!me || !me.role) return false;
  if (me.role === 'director') return true;
  if (me.role === BRANCH_DIRECTOR) return !BD_DENIED.includes(perm);
  return permsOf(me).includes(perm);
}

// The tickable page a route belongs to, or null (always-on and role-only pages).
export function pageKeyFor(path) {
  const page = PAGES.find(p => p.to.includes(path));
  return page ? page.key : null;
}

// The tick a sidebar item needs: '<key>.edit' for a page in its editTo list, else '<key>.view'. null = not tickable.
// e.g. Listing Flow opens with Owner Leads View (a notification link for Operations) but shows in the sidebar only with Edit.
export function navPerm(path) {
  const page = PAGES.find(p => p.to.includes(path));
  return page ? page.key + ((page.editTo || []).includes(path) ? '.edit' : '.view') : null;
}

// Can this person open a route? Tickable pages need their View tick; every other page follows the role list.
export function canOpen(meta, me, allRoles = []) {
  if (!me || !me.role) return false;
  if (meta.allow) return !!meta.allow(me);   // 30 Nov 2026: a fixed test, e.g. Aircon Service (lib/aircon.js canAircon)
  if (meta.need) return can(me, meta.need);   // 23 Nov 2026: one exact tick, e.g. 'bookingSettings.edit' (an Edit-only tick)
  if (meta.perm) return can(me, meta.perm + '.view');
  const roles = meta.roles || allRoles;
  // Branch Directors open every Director page except the company-wide ones (meta.topOnly)
  if (me.role === BRANCH_DIRECTOR && !meta.topOnly && roles.includes('director')) return true;
  return roles.includes(me.role);
}

// Tidy a tick list: older lists upgraded, known keys only, Edit adds View, fixed order, no duplicates, SPLIT_MARK kept.
export function cleanPerms(list) {
  const set = new Set(upgradePerms(list).filter(p => ALL_PERMS.has(p)));
  for (const p of PAGES) if (!p.editOnly && set.has(p.key + '.edit')) set.add(p.key + '.view');
  return [...ALL_PERMS].filter(p => set.has(p));
}

export const samePerms = (a, b) => cleanPerms(a).join() === cleanPerms(b).join();
// How many pages a list opens (Roles page "Pages ticked").
export const pageCount = list => new Set(cleanPerms(list).filter(p => !MARKS.includes(p)).map(p => p.split('.')[0])).size;

// "Expenses & Others (Full)" — used in the audit log text. '' for SPLIT_MARK.
export function permLabel(perm) {
  if (MARKS.includes(perm)) return '';
  const [key, level] = perm.split('.');
  const page = PAGES.find(p => p.key === key);
  return (page ? (page.sub ? (page.subOf || 'Owners') + ' · ' : '') + page.label : key) + (level === 'edit' || page?.viewOnly ? ' (Full)' : ' (Base)');
}
