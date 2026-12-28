// Every page address in one list. Pages load only when first opened.
// meta.label = the sidebar item that lights up; meta.roles = who may open the page.
// meta.perm = a tickable page (lib/access.js): opening it needs its View tick on Staff accounts, not a role.
import { createRouter, createWebHistory } from 'vue-router';
import { SITE_TITLE } from '@/lib/site-title.js';
import { signOut } from 'firebase/auth';
import { auth, ALLOWED_ROLES, markSeen } from './lib/firebase.js';
import { canOpen, can, canStaffAccounts, canAuditLog } from './lib/access.js';
import { canAircon, AIRCON_PATH } from './lib/aircon.js';
import { canHousekeeping, isHousekeeper, HK_PATH, CR_PATH, MY_TASKS_PATH } from './lib/cleaning-access.js';
import { homeFor } from './nav.js';
import { useSession } from './stores/session.js';

const FD = ['director', 'finance'], D = ['director'], DH = ['director', 'hr'];
// Issues, the Playbook and the staff HR pages: every role.
const ALL = ALLOWED_ROLES;
const page = (path, load, label, roles = FD, extra = {}) => ({ path, component: load, meta: { label, title: label, roles, ...extra } });
// A tickable page: who opens it is decided by the person's ticks (roles left empty on purpose).
const ticked = (path, load, label, perm, extra = {}) => page(path, load, label, [], { perm, ...extra });

const routes = [
  { path: '/', component: () => import('./pages/Login.vue'), meta: { public: true, title: 'Sign in' } },
  // 23 Dec 2026: the link in a staff password email (api/password.js)
  { path: '/set-password', component: () => import('./pages/SetPassword.vue'), meta: { public: true, title: 'Set your password' } },

  // Every role has a Dashboard: Director and Finance their own page, the others RoleDashboard (DashboardHome picks).
  page('/Dashboard', () => import('./pages/Dashboard/DashboardHome.vue'), 'Dashboard', ALL),
  ticked('/Reports', () => import('./pages/Reports/Reports.vue'), 'Reports', 'reports'),

  // Portfolio: three separate pages (4 Nov 2026, Phase A). /Portfolio/properties?property=<id> is one property.
  ticked('/Portfolio/owners', () => import('./pages/Portfolio/Owners/OwnersPage.vue'), 'Owners', 'owners'),
  ticked('/Portfolio/properties', () => import('./pages/Portfolio/Properties/PropertiesRoute.vue'), 'Properties', 'portfolio'),
  ticked('/Portfolio/bookings', () => import('./pages/Portfolio/Bookings/BookingsPage.vue'), 'Bookings', 'bookings'),
  // New booking (Reservation Lodgment Form), moved off Booking forms 16 Nov 2026. Still the Booking Forms tick for now.
  // Booking settings (23 Nov 2026, the gear on Bookings): one address per tab (invoice | sources | fees). Needs the
  // 'bookingSettings.edit' tick (Directors and Operations to start). Was Invoice settings, Directors only (16 Nov 2026).
  // 2 Dec 2026: also the Tenant portal tab (days after check-out), opened with Booking settings or the Tenant portal settings tick
  page('/Portfolio/bookings/settings/:tab(invoice|sources|fees|portal)?', () => import('./pages/Portfolio/Bookings/BookingSettings.vue'), 'Booking settings', [], { allow: me => can(me, 'bookingSettings.edit') || can(me, 'tenantPortal.edit'), navLabel: 'Bookings', viewKey: 'booking-settings' }),
  { path: '/Portfolio/bookings/invoice-settings', redirect: '/Portfolio/bookings/settings/invoice' },
  ticked('/Portfolio/bookings/new', () => import('./pages/Portfolio/Bookings/NewBooking.vue'), 'New booking', 'newBooking', { navLabel: 'Bookings' }),
  // Fees & Rates (12 Nov 2026): one set for every property. Opens with Portfolio View (the page shows a notice); the sidebar item needs Edit (access.js editTo).
  ticked('/Portfolio/fees-rates', () => import('./pages/Portfolio/FeesRates/FeesRatesPage.vue'), 'Fees & Rates', 'feesRates'),
  ticked('/Portfolio/bulk-upload', () => import('./pages/Portfolio/BulkUpload.vue'), 'Bulk Upload', 'bulkUpload'),
  // Converter (13 Nov 2026): any Excel/CSV -> the Bulk Upload template layout. Same tick as Bulk Upload; nothing is saved to the database.
  ticked('/Portfolio/bulk-upload/converter', () => import('./pages/Portfolio/BulkConverter.vue'), 'Bulk Upload', 'bulkUpload'),
  { path: '/Portfolio', redirect: to => ({ path: `/Portfolio/${['owners', 'bookings'].includes(to.query.tab) ? to.query.tab : 'properties'}`, query: { ...to.query, tab: undefined } }) },

  ticked('/Finance/upload', () => import('./pages/Finance/Upload.vue'), 'eZee Upload', 'ezeeUpload'),
  ticked('/Finance/expenses', () => import('./pages/Finance/Expenses.vue'), 'Expenses & Others', 'expenses', { keepTabs: true }),
  page('/Finance/statement-approvals', () => import('./pages/Finance/StatementApprovals.vue'), 'Statement Approvals', D),   // Director only, never tickable
  ticked('/Finance/month-end', () => import('./pages/Finance/MonthEnd.vue'), 'Owner Payouts', 'monthEnd'),
  ticked('/Finance/invoices', () => import('./pages/Finance/Invoices.vue'), 'Invoices & Receipts', 'invoices'),
  ticked('/Finance/offline-payments', () => import('./pages/Finance/OfflinePayments.vue'), 'Offline Payments', 'offlinePayments'),
  // Claims (30 Nov 2026): the Director approves, Finance checks and pays. Claims tick (Finance and Directors). Staff send theirs on /Claims.
  ticked('/Finance/claims', () => import('./pages/Finance/Claims.vue'), 'Staff Claims', 'claims', { keepTabs: true }),

  page('/Operations/issues', () => import('./pages/Operations/Issues.vue'), 'Issues', ALL),
  // 4 Dec 2026: reports from the tenant portal, reviewed before they become tickets. The Tenant Requests tick (lib/access.js).
  ticked('/Operations/tenant-requests', () => import('./pages/Operations/TenantRequests.vue'), 'Tenant Requests', 'tenantRequests', { navLabel: 'Issues' }),   // opened from the button on Issues
  { path: '/Operations/claims', redirect: to => ({ path: '/Claims', query: to.query }) },   // old address (notifications sent before 30 Nov move)
  page('/Claims', () => import('./pages/Claims/MyClaims.vue'), 'My Claims', ALL, { keepTabs: true }),   // 30 Nov 2026: every role sends and follows their own claims
  // 30 Nov 2026 (Khairul): Directors, Branch Directors, Operations and the "Maintenance" role only (lib/aircon.js)
  page(AIRCON_PATH, () => import('./pages/Operations/AirconService.vue'), 'Aircon Service', [], { allow: canAircon }),
  // 30 Nov 2026 (Khairul): Housekeeping (duty calendar, tenant cleaning requests, points). Directors, Branch
  // Directors and Operations (lib/cleaning.js). One address per tab. Housekeepers have their own My Cleaning Tasks page.
  // 2 Dec 2026: Requests is a Housekeeping tab again (the Cleaning Requests page is gone). Old addresses redirect:
  // .../housekeeping/links (old tenant links) and /Operations/cleaning-requests[/requests|/links] -> .../housekeeping/requests.
  page(HK_PATH + '/:tab(today|plan|roster|requests|points|settings)?', () => import('./pages/Operations/Housekeeping.vue'), 'Housekeeping', [], { allow: canHousekeeping, viewKey: 'housekeeping' }),   // viewKey: switching tabs does not reload the page (2 Dec 2026)
  { path: HK_PATH + '/links', redirect: to => ({ path: `${HK_PATH}/requests`, query: to.query }) },
  { path: CR_PATH + '/:tab(requests|links)?', redirect: to => ({ path: `${HK_PATH}/requests`, query: to.query }) },
  page(MY_TASKS_PATH, () => import('./pages/Operations/MyCleaning.vue'), 'My Cleaning Tasks', [], { allow: isHousekeeper }),
  ticked('/Operations/offline-inquiries', () => import('./pages/Operations/SalesLeads.vue'), 'Tenant Leads', 'offlineInquiries'),
  { path: '/Operations/sales-leads', redirect: to => ({ path: '/Operations/offline-inquiries', query: to.query }) },
  // One address per form (tabs); the old /Operations/booking-forms opens the Utility tab. The old Reservation address goes to New booking.
  { path: '/Operations/booking-forms/reservation', redirect: to => ({ path: '/Portfolio/bookings/new', query: to.query }) },
  ticked('/Operations/booking-forms/:form(utility|property|bills)?', () => import('./pages/Operations/BookingForms.vue'), 'Utility Forms', 'bookingForms', { viewKey: 'utility-forms' }),

  // Owner Leads (13 Nov 2026: one page). Nothing open = every owner lead as a table or cards; one listing stage by stage:
  // /Procurement/listing-flow/new, /Procurement/listing-flow/NL-0001, /Procurement/listing-flow/NL-0001/payment.
  // Opens with the Owner Leads View tick. The old overview address goes to the same page.
  // Owner Leads > Defaults (16 Nov 2026): Directors only. A fixed address, so it wins over :id below.
  page('/Procurement/listing-flow/defaults', () => import('./pages/Procurement/OwnerLeads/LeadDefaults.vue'), 'Owner Leads', D, { topOnly: true }),
  ticked('/Procurement/listing-flow/:id?/:stage(agreement|services|renovation|furniture|payment|setup|marketing|live)?', () => import('./pages/Procurement/OwnerLeads/ListingFlow.vue'), 'Owner Leads', 'newOwnerListings'),
  { path: '/Procurement/owner-leads', redirect: '/Procurement/listing-flow' },
  // Old addresses (notifications and bookmarks): ?id=NL-0001 opens that listing, ?new the new-listing form, else the list.
  ...['/Procurement/new-owner-listings', '/Procurement/new-listings'].map(path => ({ path, redirect: to =>
    to.query.id ? { path: `/Procurement/listing-flow/${to.query.id}`, query: {} } : 'new' in to.query ? { path: '/Procurement/listing-flow/new', query: {} } : { path: '/Procurement/listing-flow', query: {} } })),

  // Procurement > Inventory (30 Nov 2026): stock, handovers with photos, the movement log and stock counts (Inventory tick).
  // Request Items is open to every staff member. /count is a fixed address, so it wins over :id below.
  ticked('/Procurement/inventory', () => import('./pages/Procurement/Inventory/Inventory.vue'), 'Inventory', 'inventory'),
  // Stock count (1 Dec 2026): open to everyone, so a store room's PIC can count it without the Inventory tick (the page decides)
  page('/Procurement/inventory/count', () => import('./pages/Procurement/Inventory/InventoryCount.vue'), 'Inventory', ALL, { title: 'Stock count' }),
  ticked('/Procurement/inventory/upload', () => import('./pages/Procurement/Inventory/InventoryUpload.vue'), 'Inventory', 'inventory', { title: 'Bulk upload items' }),
  ticked('/Procurement/inventory/:id', () => import('./pages/Procurement/Inventory/InventoryItem.vue'), 'Inventory', 'inventory', { title: 'Inventory item' }),
  page('/Procurement/request-items', () => import('./pages/Procurement/Inventory/RequestItems.vue'), 'Item Requests', ALL, { viewKey: 'request-items' }),

  // Marketing > Agent Database (20 Nov 2026): property agents, travel agents, MM2H and others. Agent Database tick.
  ticked('/Marketing/agents', () => import('./pages/Marketing/AgentDatabase.vue'), 'Agent Database', 'agents'),

  // Agreements: records and Renewals follow their own ticks (25 Nov 2026; were every role). Setup (forms, formulas, templates, designer) needs its tick.
  ticked('/Agreements', () => import('./pages/Agreements/Records.vue'), 'Agreements', 'agreements'),
  ticked('/Agreements/renewals', () => import('./pages/Agreements/Renewals.vue'), 'Renewals', 'renewals'),
  ticked('/Agreements/record/:id', () => import('./pages/Agreements/RecordEdit.vue'), 'Agreements', 'agreements', { title: 'Agreement' }),
  ticked('/Agreements/setup', () => import('./pages/Agreements/Setup.vue'), 'Agreement Setup', 'agreementSetup'),
  ticked('/Agreements/setup/form/:id', () => import('./pages/Agreements/FormBuilder.vue'), 'Agreement Setup', 'agreementSetup', { title: 'Form builder' }),
  ticked('/Agreements/setup/template/:id', () => import('./pages/Agreements/Designer.vue'), 'Agreement Setup', 'agreementSetup', { title: 'Place fields' }),
  ticked('/Agreements/setup/master/:id', () => import('./pages/Agreements/MasterFile.vue'), 'Agreement Setup', 'agreementSetup', { title: 'Master file' }),
  // Fill-in page for tenants and landlords: no sign-in. The Apps Script checks the link's password.
  { path: '/f/:slug', component: () => import('./pages/Agreements/PublicForm.vue'), meta: { public: true, title: 'Agreement form' } },

  page('/Playbook/onboarding', () => import('./pages/Playbook/Onboarding.vue'), 'Onboarding', ALL, { keepTabs: true }),
  page('/Playbook/business-model', () => import('./pages/Playbook/BusinessModel.vue'), 'Business Model', ALL),
  // Tutorial Guide (14 Dec 2026): every role; each tutorial on it shows only to people who may open its page
  page('/Playbook/tutorials', () => import('./pages/Playbook/TutorialGuide.vue'), 'Tutorial Guide', ALL),

  ticked('/Performance/quarters', () => import('./pages/Performance/Quarters.vue'), 'Quarters', 'performance'),
  page('/Performance/coh', () => import('./pages/Performance/COHEvaluate.vue'), 'COH Reviews', ALL, { keepTabs: true }),
  page('/Performance/kpi', () => import('./pages/Performance/KPI.vue'), 'KPI Management', ALL),
  page('/Performance/tms', () => import('./pages/Performance/TMS.vue'), 'TMS Performance', ALL),
  page('/Performance/my', () => import('./pages/Performance/MyPerformance.vue'), 'My Performance', ALL),
  ticked('/Performance/approval', () => import('./pages/Performance/Approval.vue'), 'Final Approval', 'finalApproval'),
  // One To One Session (12 Nov 2026): Directors and HR only (only they can read the COH marks), never tickable.
  page('/Performance/one-to-one', () => import('./pages/Performance/OneToOne.vue'), 'One-to-One', DH),

  // Staff accounts and Audit log: Director and HR (Khairul 21 Oct). Never tickable.
  page('/Settings/staff', () => import('./pages/Settings/Staff.vue'), 'Staff Accounts', [], { allow: canStaffAccounts }),   // 28 Dec 2026: or ticked
  page('/Settings/staff-hr', () => import('./pages/Settings/StaffHR.vue'), 'Staff Accounts', DH, { title: 'HR details' }),
  page('/Settings/roles', () => import('./pages/Settings/Roles.vue'), 'Roles', [], { perm: 'roles' }),   // Director, or ticked (28 Dec 2026)
  ticked('/Settings/branches', () => import('./pages/Settings/BranchManagement.vue'), 'Branch Management', 'driveFolders'),   // 23 Nov 2026: branches (same access tick)
  ticked('/Settings/states', () => import('./pages/Settings/DriveStates.vue'), 'Google Drive Folders', 'stateFolders'),   // 17 Nov 2026: each state's Drive folder; access tick
  page('/Settings/brand-logos', () => import('./pages/Settings/BrandLogos.vue'), 'Brand Logos', [], { perm: 'brandLogos' }),
  // 28 Dec 2026: Director only (holds the webhook secret)
  page('/Settings/webhooks', () => import('./pages/Settings/Webhooks.vue'), 'Webhooks', D, { topOnly: true }),
  page('/Settings/audit-log', () => import('./pages/Settings/AuditLog.vue'), 'Audit Log', [], { allow: canAuditLog }),
  page('/Settings/appearance', () => import('./pages/Settings/Appearance.vue'), 'Profile & Appearance', ALLOWED_ROLES),

  // HR > SOPs (6 Nov 2026): one page lists every SOP, each at /HR/sops/<key>. The four old SOP addresses redirect.
  page('/HR/sops/:key?', () => import('./pages/HR/Sops.vue'), 'SOPs', ALL),
  ...[['attendance-sop', 'attendance'], ['advance-sop', 'advance'], ['allowance-sop', 'allowance'], ['claim-socso', 'socso']].map(([old, key]) =>
    ({ path: `/HR/${old}`, redirect: `/HR/sops/${key}` })),
  // Staff complaints: HR only. Directors see only the Director complaints page. Never tickable.
  page('/HR/staff-complaints', () => import('./pages/HR/StaffComplaints.vue'), 'Staff Complaints', ['hr']),
  page('/HR/director-complaints', () => import('./pages/HR/DirectorComplaints.vue'), 'Director Complaints', DH),
  // Salary advances (5 Nov 2026): everyone asks; HR and Directors also get the Requests / Signature tabs on the same page
  // (HR moves requests on). Never tickable. /HR/advances (first address) opens the Requests tab.
  page('/HR/salary-advance', () => import('./pages/HR/SalaryAdvance.vue'), 'Salary Advance', ALL, { keepTabs: true }),
  { path: '/HR/advances', redirect: to => ({ path: '/HR/salary-advance', query: { ...to.query, tab: 'requests' } }) },
  page('/HR/raise-complaint', () => import('./pages/HR/RaiseComplaint.vue'), 'Raise a Complaint', ALL),
  // QC Site Inspection (14 Dec 2026): Directors, HR, and anyone ticked for it. Makes a PDF; nothing is saved.
  ticked('/HR/qc-inspection', () => import('./pages/HR/QcInspection.vue'), 'QC Site Inspection', 'qcInspection', { title: 'QC site inspection' }),
  // Announcements: everyone reads; HR and Directors post (5 Nov 2026). Never tickable.
  page('/HR/announcements', () => import('./pages/HR/Announcements.vue'), 'Announcements', ALL),
  // Staff Attendance (11 Nov 2026): everyone's clock-ins from the attendance app, holidays, office settings. Directors and HR only.
  page('/HR/attendance', () => import('./pages/HR/Attendance.vue'), 'Attendance', DH, { viewKey: 'attendance' }),   // switching tabs does not reload the page (3 Dec 2026)
  // Employment applications (9 Dec 2026): the public form needs no sign-in; the HR page is Directors and HR only, never tickable.
  { path: '/apply', component: () => import('./pages/HR/ApplyForm.vue'), meta: { public: true, title: 'Job application' } },
  page('/HR/company-property', () => import('./pages/HR/CompanyProperty.vue'), 'Company Property', DH),   // 16 Dec 2026
  page('/HR/applications', () => import('./pages/HR/Applications.vue'), 'Applications', DH),
  page('/HR/applications/email', () => import('./pages/HR/ApplicationEmail.vue'), 'Applications', DH),
  // 24 Dec 2026: the rejection email's HTML design. HR with the tick, and Directors.
  page('/HR/applications/design', () => import('./pages/HR/ApplicationDesign.vue'), 'Applications', DH, { allow: me => ['hr', 'director'].includes(me.role) && can(me, 'mailDesign.view') }),
  page('/HR/applications/form', () => import('./pages/HR/FormBuilder.vue'), 'Applications', DH),   // keeps "Applications" lit in the sidebar
  // Leave and MC (26 Nov 2026, rules Drafts 1.14 to 1.16): one page for everyone. Staff see only My leave; HR, Directors and
  // Branch Directors also get Requests, Add leave, Leave days and Leave types (the page decides). The attendance app's PMS
  // link (AppConstants.pmsAttendanceLink) is /HR/leave. /HR/my-leave (the first address) opens the My leave tab.
  page('/HR/leave', () => import('./pages/HR/Leave.vue'), 'Leave', ALL, { viewKey: 'leave' }),   // viewKey: switching tabs does not reload the page (3 Dec 2026)
  { path: '/HR/my-leave', redirect: '/HR/leave?tab=mine' },
  page('/Notifications', () => import('./pages/Notifications.vue'), 'Notifications', ALL, { keepTabs: true }),
  page('/whats-new', () => import('./pages/WhatsNew/WhatsNew.vue'), "What's New", ALL),

  // Old prototype addresses (…/page.html) still work.
  { path: '/index.html', redirect: to => ({ path: '/', query: to.query }) },
  { path: '/Dashboard/dashboard.html', redirect: '/Dashboard' },
  { path: '/Reports/reports.html', redirect: '/Reports' },
  { path: '/:p(.*)\\.html', redirect: to => ({ path: '/' + to.params.p, query: to.query }) },
  { path: '/:p(.*)*', redirect: '/home' },
  { path: '/home', redirect: () => homeFor(useSession().role) }
];

export const router = createRouter({ history: createWebHistory(), routes, scrollBehavior: () => ({ top: 0 }) });

router.beforeEach(async to => {
  if (to.meta.public) return true;
  const me = await useSession().check();
  if (!me.user) return { path: '/' };
  // Tickable pages need their View tick (Directors always have it); the rest follow the role list.
  if (!canOpen(to.meta, me, ALLOWED_ROLES)) {
    if (ALLOWED_ROLES.includes(me.role)) return { path: homeFor(me.role) };
    await signOut(auth);
    location.replace(me.role === 'ai' ? '/?noaccess=ai' : '/?noaccess=1');   // AI Agent: its own message (17 Nov 2026)
    return false;
  }
  return true;
});
router.afterEach(() => { document.title = SITE_TITLE; markSeen(auth.currentUser?.uid); });   // tab shows only the site name (18 Nov 2026); Last sign-in, at most every 12 h (25 Nov 2026)
