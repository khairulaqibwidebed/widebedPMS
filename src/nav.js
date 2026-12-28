// Sidebar per role. Folding groups: only the group of the current page is open (agreed 19 Oct for all roles).
// to = null means the page is not built yet. icon = key from components/navIcons.js.
// P = a page (label, route, icon). G = a department group (label, icon, pages); the group icon is what shows in the collapsed rail.
// The sidebar a person actually sees comes from navFor() at the bottom: their role's list, minus pages they
// were unticked from, plus pages they were ticked for on Staff accounts (lib/access.js).
//
// 3 Dec 2026 (Khairul): one group order for every role: Dashboard and Issues on top, then Self Service, Performance, Portfolio, Sales & Leasing,
// Site Ops, Accounting, Staff Center, Company Settings. 7 Dec 2026 (Khairul): Performance moved down to sit under Accounting (was 6 Nov 2026: Portfolio, Leads, Accounting, Performance, Playbook, HR, ...).
// Tickable pages a role can't view are dropped by navFor(), so one list can serve several roles.
import { can, navPerm, canStaffAccounts, canAuditLog } from './lib/access.js';
import { canAircon, AIRCON_PATH } from './lib/aircon.js';
import { canHousekeeping, isHousekeeper, HK_PATH, MY_TASKS_PATH } from './lib/cleaning-access.js';   // 2 Dec 2026: Cleaning Requests is a Housekeeping tab

const P = (label, to = null, icon = 'dot') => ({ label, to, icon });
const G = (label, icon, items) => ({ label, icon, items });

// 3 Dec 2026 (Khairul): group and page names changed later the same day: My Work > Self Service, Leads &
// Agreements > Sales & Leasing, HR > Staff Center (Company Settings kept its name; Portfolio stays Portfolio: a Properties group with a Properties page clashed); pages renamed in router.js too (the sidebar lights an item
// by matching its label to the route's meta.label, so KEEP THE TWO IN STEP). Comments below may still use the old names.
// 3 Dec 2026 (Khairul, sidebar review step 1): shorter sidebar. My Claims moved from the top into My Work. One-item and
// two-item groups are gone: Procurement and Facilities are now Operations, Marketing's Agent Database sits in Leads &
// Agreements, Playbook's pages sit in HR, Branch Management moved to Portfolio, and My Account was dropped (Profile &
// Appearance is in the user menu and in Ctrl K). Pages and access are unchanged: every item still follows its tick or role.
// Step 2 (not built) turns related pages into tabs: see docs/sidebar-review-2026-12-03.md.
const TOP = { items: [P('Dashboard', '/Dashboard', 'dashboard'), P('Issues', '/Operations/issues', 'alert')] };
// My Work: what every staff member does for themselves. My Claims (30 Nov 2026: staff send claims; Finance pays them under
// Accounting > Claims) and Leave (26 Nov 2026: staff see their own; HR and Directors also the HR tabs, the page decides). My Cleaning Tasks: housekeepers only (lib/cleaning-access.js).
// Leave opens on My leave (3 Dec 2026); plain /HR/leave still opens Requests for HR and Directors (notifications, Attendance).
const MY_WORK = G('Self Service', 'userCircle', [{ ...P('My Cleaning Tasks', MY_TASKS_PATH, 'listChecks'), only: isHousekeeper },
  P('My Claims', '/Claims', 'receipt'), P('Leave', '/HR/leave?tab=mine', 'calendar')]);
// Performance (3 Dec 2026: its own group again, right after My Work; Khairul found it too long inside My Work).
// Everyone evaluates and is evaluated; Directors and HR also get Quarterly Management and Final Approval (performance tick)
// and One To One Session (Directors and HR only).
const PERFORMANCE = G('Performance', 'chart', [P('My Performance', '/Performance/my', 'trendingUp'), P('COH Reviews', '/Performance/coh', 'userCheck'),
  P('KPI Management', '/Performance/kpi', 'target'), P('TMS Performance', '/Performance/tms', 'listChecks')]);
const PERFORMANCE_ADMIN = G('Performance', 'chart', [P('My Performance', '/Performance/my', 'trendingUp'), P('Quarters', '/Performance/quarters', 'calendarRange'),
  P('COH Reviews', '/Performance/coh', 'userCheck'), P('KPI Management', '/Performance/kpi', 'target'), P('TMS Performance', '/Performance/tms', 'listChecks'),
  P('Final Approval', '/Performance/approval', 'badgeCheck'), P('One-to-One', '/Performance/one-to-one', 'fileText')]);
// Owners, Properties and Bookings follow the Portfolio tick; Offline Payments, Bulk Upload and Branch Management their own ticks.
// Branch Management (23 Nov 2026, was Google Drive Folders) follows the driveFolders tick (Operations have it by default).
const PORTFOLIO = G('Portfolio', 'layers', [P('Owners', '/Portfolio/owners', 'user'), P('Properties', '/Portfolio/properties', 'building'),
  P('Bookings', '/Portfolio/bookings', 'calendar'), P('Fees & Rates', '/Portfolio/fees-rates', 'percent'),
  P('Offline Payments', '/Finance/offline-payments', 'creditCard'), P('Bulk Upload', '/Portfolio/bulk-upload', 'table'), P('Branch Management', '/Settings/branches', 'network')]);
// Leads, Agreements and Renewals follow their ticks (Agreements and Renewals since 25 Nov 2026). Owner Leads (13 Nov 2026: Owner
// Leads and Listing Flow are one page) follows the Owner Leads View tick. Agent Database (20 Nov 2026) its own tick (Marketing).
const LEADS = G('Sales & Leasing', 'handshake', [P('Owner Leads', '/Procurement/listing-flow', 'home'), P('Tenant Leads', '/Operations/offline-inquiries', 'message'),
  P('Agent Database', '/Marketing/agents', 'users'), P('Agreements', '/Agreements', 'fileText'), P('Renewals', '/Agreements/renewals', 'refresh')]);
const LEADS_DIR = G('Sales & Leasing', 'handshake', [...LEADS.items, P('Agreement Setup', '/Agreements/setup', 'filePen')]);
// Site Ops (3 Dec 2026: was Operations, before that Facilities and Procurement). Item Requests moved here from Self Service
// (it is Procurement's page); it is open to everyone, so every role has this group. Each item shows only to its people: Housekeeping: Directors, Branch Directors and
// Operations (lib/cleaning-access.js); Aircon Service: Directors, Branch Directors, Operations and "Maintenance" (lib/aircon.js);
// Utility Lodgment Form and Inventory: their ticks. A role with none of them gets no group.
const OPERATIONS = G('Site Ops', 'wrench', [{ ...P('Housekeeping', HK_PATH, 'brush'), only: canHousekeeping }, { ...P('Aircon Service', AIRCON_PATH, 'wind'), only: canAircon },
  P('Utility Forms', '/Operations/booking-forms', 'clipboard'), P('Inventory', '/Procurement/inventory', 'package'),
  P('Item Requests', '/Procurement/request-items', 'listChecks')]);
// Month-end order.
const ACCOUNTING = G('Accounting', 'calculator', [P('eZee Upload', '/Finance/upload', 'upload'), P('Expenses & Others', '/Finance/expenses', 'receipt'),
  P('Owner Payouts', '/Finance/month-end', 'banknote'), P('Invoices & Receipts', '/Finance/invoices', 'files'), P('Staff Claims', '/Finance/claims', 'coins'), P('Reports', '/Reports', 'pieChart')]);
const ACCOUNTING_DIR = G('Accounting', 'calculator', [P('eZee Upload', '/Finance/upload', 'upload'), P('Expenses & Others', '/Finance/expenses', 'receipt'),
  P('Statement Approvals', '/Finance/statement-approvals', 'fileCheck'), P('Owner Payouts', '/Finance/month-end', 'banknote'),
  P('Invoices & Receipts', '/Finance/invoices', 'files'), P('Staff Claims', '/Finance/claims', 'coins'), P('Reports', '/Reports', 'pieChart')]);
// HR: Announcements first, then the HR desk pages, then the reading pages (SOPs: one page for every SOP, 6 Nov 2026; Playbook).
// Tutorial Guide (14 Dec 2026): step-by-step walkthroughs of the PMS, every role (pages/Playbook/TutorialGuide.vue)
const READING = [P('SOPs', '/HR/sops', 'scrollText'), P('Onboarding', '/Playbook/onboarding', 'book'), P('Business Model', '/Playbook/business-model', 'briefcase'),
  P('Tutorial Guide', '/Playbook/tutorials', 'graduationCap')];
// 30 Nov 2026: staff ask for a salary advance on My Claims (tab); HR and Directors keep Salary Advance below
const HR_STAFF = G('Staff Center', 'idCard', [P('Announcements', '/HR/announcements', 'megaphone'), P('Raise a Complaint', '/HR/raise-complaint', 'flag'), ...READING]);
// Attendance (11 Nov 2026): Directors and HR only, never tickable.
const ATTENDANCE = P('Attendance', '/HR/attendance', 'clock');
// Company property given to staff (16 Dec 2026): Directors and HR only, never tickable.
const COMPANY_PROPERTY = P('Company Property', '/HR/company-property', 'clipboard');
// Applications (9 Dec 2026): job applications. Directors and HR only, never tickable.
const APPLICATIONS = P('Applications', '/HR/applications', 'filePlus');
// QC Site Inspection (14 Dec 2026): tickable (qcInspection). HR has it to start; others get it here through navFor() when ticked.
const QC_INSPECTION = P('QC Site Inspection', '/HR/qc-inspection', 'clipboard');
const HR_DIR = G('Staff Center', 'idCard', [P('Announcements', '/HR/announcements', 'megaphone'), ATTENDANCE, APPLICATIONS, COMPANY_PROPERTY, P('Salary Advance', '/HR/salary-advance', 'coins'), P('Raise a Complaint', '/HR/raise-complaint', 'flag'),
  P('Director Complaints', '/HR/director-complaints', 'shieldAlert'), QC_INSPECTION, ...READING]);
const HR_HR = G('Staff Center', 'idCard', [P('Announcements', '/HR/announcements', 'megaphone'), ATTENDANCE, APPLICATIONS, COMPANY_PROPERTY, P('Salary Advance', '/HR/salary-advance', 'coins'),
  P('Staff Complaints', '/HR/staff-complaints', 'messageAlert'), P('Director Complaints', '/HR/director-complaints', 'shieldAlert'), QC_INSPECTION, ...READING]);

// Director-only pages (never for Branch Directors). KEEP IN STEP WITH meta.topOnly in router.js.
export const TOP_ONLY = ['/Settings/roles', '/Settings/brand-logos', '/Settings/webhooks', '/Settings/audit-log'];

export const NAV = {
  finance: [TOP, MY_WORK, PORTFOLIO, LEADS, OPERATIONS, ACCOUNTING, PERFORMANCE, HR_STAFF],
  director: [TOP, MY_WORK, PORTFOLIO, LEADS_DIR, OPERATIONS, ACCOUNTING_DIR, PERFORMANCE_ADMIN, HR_DIR,
    G('Company Settings', 'settings', [{ ...P('Staff Accounts', '/Settings/staff', 'users'), only: canStaffAccounts }, P('Roles', '/Settings/roles', 'userCog'), P('Brand Logos', '/Settings/brand-logos', 'image'), P('Webhooks', '/Settings/webhooks', 'settings'), { ...P('Audit Log', '/Settings/audit-log', 'history'), only: canAuditLog }])],
  // Portfolio is view-only for Operations, Procurement and Marketing (no fees, payouts or owner contact details).
  operations: [TOP, MY_WORK, PORTFOLIO, LEADS, OPERATIONS, PERFORMANCE, HR_STAFF],
  // IT and HR: no Agreements (6 Nov 2026). Pages ticked for them still show (navFor below).
  it: [TOP, MY_WORK, OPERATIONS, PERFORMANCE, HR_STAFF],
  hr: [TOP, MY_WORK, OPERATIONS, PERFORMANCE_ADMIN, HR_HR,
    G('Company Settings', 'settings', [{ ...P('Staff Accounts', '/Settings/staff', 'users'), only: canStaffAccounts }, { ...P('Audit Log', '/Settings/audit-log', 'history'), only: canAuditLog }])],
  procurement: [TOP, MY_WORK, PORTFOLIO, LEADS, OPERATIONS, PERFORMANCE, HR_STAFF],
  marketing: [TOP, MY_WORK, PORTFOLIO, LEADS, OPERATIONS, PERFORMANCE, HR_STAFF],
  // Housekeeping (17 Nov 2026): like IT to start; pages ticked for them are added by navFor()
  housekeeping: [TOP, MY_WORK, OPERATIONS, PERFORMANCE, HR_STAFF]
};

// Roles made on the Roles page start from this list (Agreements kept, as before); the pages they were ticked for are added by navFor().
NAV.custom = [TOP, MY_WORK, LEADS, OPERATIONS, PERFORMANCE, HR_STAFF];
const navOf = role => NAV[role] || NAV.custom;

// Where a role lands after signing in: the Dashboard if they have one, otherwise the first page in their sidebar.
export function homeFor(role) {
  if (role === 'branchDirector') role = 'director';
  const pages = navOf(role).flatMap(g => g.items).filter(it => it.to);
  if (pages.some(it => it.to === '/Dashboard')) return '/Dashboard';
  if (pages.length) return pages[0].to;
  return '/Dashboard';
}

// The sidebar for one person. Starts from their role's list (so the order they know stays), takes out tickable pages
// they can't view, then adds tickable pages they were given from the full (Director) sidebar: into the group with the
// same name, or as a new group just above My Account. NAV itself is never changed.
export function navFor(me) {
  const role = (me && me.role) || '';
  // Directors: everything, minus items only for another role (30 Nov 2026: My Cleaning Tasks is for housekeepers)
  if (role === 'director') return NAV.director.map(g => ({ ...g, items: g.items.filter(it => !it.only || it.only(me)) })).filter(g => g.items.length);
  // an `only` item decides by itself (role or tick); the rest follow their tick
  const allowed = it => { if (it.only) return it.only(me); const perm = navPerm(it.to); return !perm || can(me, perm); };
  // Branch Directors (24 Nov 2026): the Director's sidebar minus the company-wide pages (and ticks they don't get)
  if (role === 'branchDirector') return NAV.director.map(g => ({ ...g, items: g.items.filter(it => !TOP_ONLY.includes(it.to) && allowed(it)) })).filter(g => g.items.length);

  // Interns (Staff accounts > HR details) have no Salary Advance page (5 Nov 2026)
  const out = navOf(role).map(g => ({ ...g, items: g.items.filter(it => allowed(it) && !(me.intern && it.to === '/HR/salary-advance')) })).filter(g => g.items.length);
  const seen = new Set(out.flatMap(g => g.items.map(it => it.to)));

  for (const group of NAV.director) {
    for (const it of group.items) {
      const perm = navPerm(it.to);
      if (!perm || seen.has(it.to) || !can(me, perm)) continue;
      seen.add(it.to);
      const same = out.find(g => g.label && g.label === group.label);
      if (same) { same.items.push(it); continue; }
      // A new group goes where it sits in the Director's sidebar (3 Dec 2026; was just above My Account, now gone)
      const order = g => NAV.director.findIndex(d => d.label === g.label);
      const at = out.findIndex(g => g.label && order(g) > order(group));
      out.splice(at === -1 ? out.length : at, 0, { ...group, items: [it] });
    }
  }
  return out;
}
