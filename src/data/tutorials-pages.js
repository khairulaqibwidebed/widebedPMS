// Tutorial Guide, Phase 2 (14 Dec 2026): one tutorial for every other page in the sidebar. Same step fields as
// data/tutorials.js. Targets use the pages' own labels ("btn:+ Add owner", "tab:Requests") and classes, so the pages
// need no changes. A tutorial never clicks Save, Send or Approve: it opens forms at most (clickOnNext) and Back closes them.
// need: (me, facts) on a tutorial or a step = only shown to people who can do it, the same test the page uses for its
// button (lib/tutorials.js forPerson). KEEP IN STEP with that page.
import { can, dirLike } from '../lib/access.js';
import { portfolioAccess } from '../lib/portfolio-access.js';

const acc = me => portfolioAccess(me.role, me);
const canAdd = me => acc(me).canAdd;                                        // + Add property / unit
const canAddOwner = me => acc(me).canAddOwner;                              // + Add owner (Owners Full)
const canEditProperty = me => !acc(me).viewOnly || acc(me).canEdit;
const seesFees = me => !acc(me).viewOnly;
const canEditFees = me => dirLike(me) || me.role === 'finance' || can(me, 'portfolio.edit');
const payEdit = me => can(me, 'offlinePayments.edit');
const payAdd = me => payEdit(me) || me.role === 'operations' || can(me, 'bookingForms.view') || can(me, 'offlineInquiries.view');
const branchEdit = me => can(me, 'driveFolders.edit');
const hrOrDirector = me => me.role === 'hr' || me.role === 'director';       // announcements, COH setup
const hrSide = me => me.role === 'hr' || dirLike(me);                        // salary advance review
const POP = '.modal-back .modal, aside.drawer';                          // the form a button just opened
const POP_FIELD = '.modal-back .modal .field, aside.drawer .field, ' + POP;   // its first field (the whole form if it has none)
const FOOT = '.modal-back .modal-foot, aside.drawer .drawer-foot';       // its Save / Cancel row
const HEAD = 'main.content .page-head .head-tools, main.content .page-head';
const TABLE = 'main.content .table-wrap';
const TABLE_HEAD = 'main.content .table-wrap thead, ' + TABLE;          // a long list: just its header row
const KPIS = 'main.content .kpis';
const nav = (label, body) => ({ target: 'nav:' + label, title: 'Open ' + label, body });
const opens = (btn, title, body) => ({ target: btn, title, body: body + ' Next opens it for you.', placement: 'bottom', clickOnNext: true });
const form = (title, body, extra) => ({ target: POP_FIELD, title, body, closeOnBack: true, ...extra });
const save = (title, body) => ({ target: FOOT, title, body, placement: 'top' });
const card = (heading, title, body, extra) => ({ target: `text:main.content .card::${heading}`, title, body, ...extra });

export const PAGE_TUTORIALS = [
  // ---------- Getting Started ----------
  {
    id: 'dashboard-today', version: 2, dept: 'start', route: '/Dashboard', minutes: 3, level: 'beginner',
    title: 'Use your dashboard each day',
    description: 'Start each day here: what changed, what waits for you, and shortcuts.',
    steps: [
      { need: me => dirLike(me) || me.role === 'finance', target: 'main.content .page-head .head-tools, main.content .page-head', title: 'Property and month', body: 'Pick a property and month here. Every number on the dashboard follows them.', placement: 'bottom' },
      { target: 'main.content .kpis', title: 'Your numbers', body: 'Each card is a count for your role, for example check-ins today or open tickets. Click a card to open the list behind it.', placement: 'bottom' },
      { need: dirLike, target: 'text:main.content section.card::Waiting on Director', title: 'Waiting for you', body: 'Things only a Director can act on. Clear these first each morning with the button beside each one.', placement: 'bottom' },
      { need: me => me.role === 'finance', target: 'text:main.content section.card::Needs attention', title: 'Needs attention', body: 'What still holds up the month, for example a unit that is not set up. Clear these first each morning.', placement: 'bottom' },
      { need: me => !dirLike(me) && me.role !== 'finance', target: 'main.content section.card', title: 'Your lists', body: 'The lists for your role, for example your tickets or your leads. Start each morning here and click an item to open it.', placement: 'bottom' },
      { target: 'text:main.content .card::Quick actions', title: 'Quick actions', body: 'Shortcuts to the things your role does most, such as a new booking or a new ticket.', placement: 'top' }
    ]
  },

  // ---------- Self Service ----------
  {
    id: 'salary-advance-ask', need: me => !me.intern, version: 2, dept: 'self', route: '/Claims', minutes: 5, level: 'beginner',
    title: 'Ask for a salary advance',
    description: 'How much you can ask for, how to ask, and the signing and payment steps after HR reviews it.',
    steps: [
      nav('My Claims', 'Salary advances are asked for on My Claims, in Self Service in your sidebar.'),
      { target: 'tab:Salary advance', title: 'Open the Salary advance tab', body: 'Claims and salary advances share this page. Next opens the tab for you.', placement: 'bottom', clickOnNext: true },
      { target: null, title: 'How much you can ask for', body: 'Up to 50% of your monthly salary. The form tells you if you ask for more. Interns can’t ask for salary advances.',
        more: ['If it says HR has not set up your salary details yet, ask HR to fill in your HR details first.', 'Read the Advance SOP (Staff Center › SOPs) for how often you can ask and how it is paid back.'] },
      { target: 'main.content .card', title: 'My advances', body: 'Your requests, with their reference (SA-0001…), the amount and where each one is. Click a row to see its history and to sign.', placement: 'bottom' },
      { target: 'btn:New request', title: 'New request', body: 'Click New request, type the amount (for example 500) and the reason (for example “Car repair before payday”), then send it.', placement: 'bottom',
        more: ['Be specific in the reason; HR reads it when deciding.', 'You can withdraw it while it is still Submitted.'] },
      { target: null, title: 'After you send it: the steps', body: '1 Submitted → 2 Reviewed by HR (HR sets the amount and makes the form) → 3 You sign → 4 Approved, waiting for payment → 5 Paid.',
        more: ['When HR has reviewed it, open the request and click Sign here to draw your signature, or Download form (PDF), sign it on paper and Upload signed copy.', 'After payment, HR adds the payment date and method. It is taken from your next salary as the SOP says.', 'Not approved? Open it to read HR’s reason.'],
        example: { title: 'Salary advance form', files: [{ href: 'templates/advance-form.pdf', name: 'advance-form.pdf', label: 'Salary advance form (PDF)' }] },
        next: [{ sys: 'notify', text: 'HR is told about your request.', mock: ['New salary advance request', 'SA-0012'] }, { sys: 'notify', text: 'You are told at each step: reviewed (please sign), approved, paid or not approved.', mock: ['Salary advance reviewed', 'SA-0012 · please sign'] }] }
    ]
  },
  {
    id: 'apply-leave', version: 2, dept: 'self', route: '/HR/leave?tab=mine', minutes: 4, level: 'beginner',
    title: 'Apply for leave',
    description: 'Check your balance, ask for leave or MC, and follow or withdraw your request.',
    steps: [
      nav('Leave', 'Leave is in Self Service in your sidebar. It is the same leave as in the Widebed Staff Attendance app.'),
      { need: (me, f) => !f.leaveOff, target: 'text:main.content .card::Apply for leave', title: 'Apply for leave', body: 'Fill in this card to ask for leave. If HR has turned leave requests off for now, a note here says so.', placement: 'right',
        more: ['Your leave days for the year are set by HR per type (Annual, Medical, Emergency, Unpaid, Other). The page shows what you have left.', 'Going over your balance is allowed, but HR sees a warning and decides.'] },
      { need: (me, f) => !f.leaveOff, target: '#mType, text:main.content .card::Apply for leave', title: 'Type of leave', body: 'Pick the kind: Annual, Medical (MC), Emergency, Unpaid or Other. HR may have added more, such as Compassionate or Hospitalisation.', placement: 'right' },
      { need: (me, f) => !f.leaveOff, target: '#mFrom, text:main.content .card::Apply for leave', title: 'From and to', body: 'Pick the first and last day. Only working days are counted; public holidays and your days off are left out. For one day, pick the same date in both and you can tick Half day.', placement: 'right' },
      { need: (me, f) => !f.leaveOff, target: '#mNote, text:main.content .card::Apply for leave', title: 'A note', body: 'Add anything HR should know, for example “Family trip” or “MC to follow”. For medical leave, keep your MC to give HR.', placement: 'right' },
      { need: (me, f) => !f.leaveOff, target: 'btn:Send request, text:main.content .card::Apply for leave', title: 'Send request', body: 'Click Send request. It appears under My requests as Waiting until HR approves or declines it.', placement: 'top',
        next: [{ sys: 'notify', text: 'HR is told about your request.', mock: ['New leave request', 'Annual · 2 days'] }, { sys: 'notify', text: 'You are told when it is approved or declined, with HR’s note.', mock: ['Leave approved', '22–23 Dec 2026'] }] },
      { need: (me, f) => f.leaveOff, target: 'text:main.content .card::Apply for leave', title: 'Leave requests are off', body: 'HR has turned leave requests off for now, so there is no form to fill in. Ask HR if you need leave.', placement: 'right' },
      { target: 'text:main.content .card::My requests', title: 'My requests', body: 'Every request with its status: Waiting, Approved, Declined, Withdrawn or Cancelled. Plans changed? Click Withdraw on a request that is still waiting.', placement: 'top',
        more: ['Already approved and you no longer need it? Ask HR to cancel it.', 'Pick another year at the top to see older requests.'] }
    ]
  },
  {
    id: 'cleaning-task', version: 2, dept: 'self', route: '/Housekeeping/tasks', minutes: 4, level: 'beginner',
    title: 'Finish a cleaning task',
    description: 'See the units you are cleaning, mark them done with photos, and record a cash payment.',
    steps: [
      nav('My Cleaning Tasks', 'My Cleaning Tasks is in Self Service. It lists every unit you are assigned to clean.'),
      { target: 'text:main.content .myc-head::Assigned cleanings, main.content .page-head', title: 'Assigned cleanings', body: 'Every cleaning assigned to you, with the unit, the date and time it is due, and any notes from the supervisor.', placement: 'bottom',
        more: ['Do them in order of the due time. Check-outs before a new check-in come first.', 'A cleaning you can’t do (no key, guest still inside)? Tell your supervisor straight away.'] },
      { target: 'btn:Mark done', title: 'Mark done', body: 'When the unit is clean, click Mark done. A window opens for photos, a note and, if the guest paid in cash, the cash photo.', placement: 'bottom',
        more: ['Photos of the unit: take after photos of each room, the bathroom and the bed. They prove the unit was ready.', 'Note: anything the next person should know, for example “Tenant not home, left key with guard” or a broken item.', 'Cash payment: if the cleaning was paid in cash, a photo of the cash or receipt is required before you can mark it done.'],
        next: [{ sys: 'drive', text: 'Cash photos are saved in the company Google Drive (Cleaning Cash Payments).', mock: ['Widebed Drive', 'Cleaning Cash Payments'] }, { sys: 'pms', text: 'The cleaning moves to Done recently, and Housekeeping sees the unit is ready.' }] },
      { target: 'text:main.content .myc-head::Done recently, text:main.content .myc-head::My duty', title: 'Done recently', body: 'The cleanings you finished, so you can check one was saved.', placement: 'top' },
      { target: 'text:main.content .myc-head::My duty', title: 'My duty', body: 'Your duty for the next 7 days. Tap a day to see where you are working.', placement: 'top' }
    ]
  },

  // ---------- Portfolio ----------
  {
    id: 'add-owner', need: canAddOwner, version: 2, dept: 'portfolio', route: '/Portfolio/owners', minutes: 6, level: 'beginner',
    title: 'Add an owner',
    description: 'Add a unit owner with their contact, IC and bank details, and link them to their units.',
    steps: [
      nav('Owners', 'Owners is in Portfolio. Owners are listed per property, with the units they own and how they are paid.'),
      { target: HEAD, title: 'Pick the property first', body: 'Owners belong to a property. Pick the property (and month) at the top; the list shows that property’s owners.', placement: 'bottom' },
      { target: 'tab:Active', title: 'Active and deactivated', body: 'Owners who sold or left are under Deactivated, never deleted, so old statements still show their name.', placement: 'bottom' },
      { target: 'main.content .table-wrap thead, main.content .card', title: 'Check they aren’t here already', body: 'Look through the list (Owner, Units, Arrangement, Paid to, Carried forward). The same owner must not be added twice.', placement: 'bottom',
        more: ['Arrangement: how the owner is paid, for example a percentage management fee or a fixed rent.', 'Carried forward: money still owed to or by the owner from earlier months.'] },
      opens('btn:+ Add owner', 'Click + Add owner', 'This opens the owner form.'),
      form('Contact info', 'Full name (as on the IC), email, phone number, WhatsApp and WeChat ID. Statements and notices go to this email and phone.',
        { more: ['Two owners for one unit (for example husband and wife)? Click + Add another owner to add the second.'] }),
      { target: 'tab:Credentials', title: 'Credentials: IC and bank', body: 'IC or passport, date of birth, correspondence address and the bank details: bank name, account holder name and account number. Payouts go to this account.', placement: 'bottom',
        more: ['Copy the account number carefully: a wrong digit sends the owner’s money to the wrong account.', 'The account holder name must match the bank’s records.', 'For a new owner, anyone who can add one sees and fills these in. Once saved, only people with the Owners Credentials access can open or change them.'] },
      { target: FOOT, title: 'Add owner', body: 'Click Add owner. A reason is saved for you automatically; you’ll only be asked to write one later, if the owner’s details are edited.', placement: 'top',
        next: [{ sys: 'pms', text: 'The owner is listed under this property. Link them to their units on Properties (the unit’s Owners tab).', mock: ['Owners', '+1 owner'] }] }
    ]
  },
  {
    id: 'add-property', need: canAdd, version: 2, dept: 'portfolio', route: '/Portfolio/properties', minutes: 8, level: 'intermediate',
    title: 'Add a property and set up its units',
    description: 'Add a property with its eZee details, then add units, owners and the check-in guide.',
    steps: [
      nav('Properties', 'Properties is in Portfolio. Every property and its units are here.'),
      { target: KPIS, title: 'At a glance', body: 'How many properties and units Widebed manages, this month’s statements, and Needs attention: units not fully set up yet.', placement: 'bottom' },
      { target: 'input[aria-label="Search property"]', title: 'Search first', body: 'Search the property name, in case it is already set up.', placement: 'bottom' },
      opens('btn:+ Add property', 'Click + Add property', 'This opens the new property form.'),
      form('Property details', 'Property name, short code (used in unit codes like “DM 07-10”), address, city and state. If the form asks for a Branch, pick one: it is required.',
        { more: ['The short code must match eZee exactly, or eZee bookings won’t find their units.', 'eZee account number and Name in the eZee report link this property to its eZee bookings; fill them in if it is in eZee.'] }),
      save('Add property', 'Click Add property. Then open it to add its units and owners.'),
      { target: 'btn:Open', title: 'Open a property', body: 'Click Open on a property to set it up. Next opens the first one for you.', placement: 'right', clickOnNext: true },
      { stay: true, target: 'main.content [role=tablist], main.content .tabs', title: 'The property’s tabs', body: 'Overview (numbers and the building photo), Units, Owners, Pool sharing, Audit log and Check-in guide.', placement: 'bottom',
        more: ['Pool sharing: for properties where owners share the income of all units.', 'Check-in guide: the directions and rules sent to guests.', 'Audit log: every change to this property and its units.'] },
      { stay: true, target: 'btn:+ Add unit', title: 'Add units', body: 'Add each unit with its unit number (as in eZee), unit type and booking source. A unit is “set up” when it has its owner and rent details.', placement: 'bottom',
        more: ['Many units at once? Use Bulk Upload with the owner list template instead.'] },
      { need: canEditProperty, stay: true, target: 'btn:Edit property', title: 'Edit property', body: 'Change the property’s details later here. Every change asks for a reason and is kept in the audit log.', placement: 'bottom' },
      { stay: true, target: null, title: 'Link the owners', body: 'On the Owners tab (or with “Link owners and tenants” on the Properties list), link each unit to its owner. A unit can have more than one owner.',
        more: ['The owner must be added on Owners first.', 'Owner Payouts uses this link to pay the right person each month.'] }
    ]
  },
  {
    id: 'find-booking', version: 2, dept: 'portfolio', route: '/Portfolio/bookings', minutes: 6, level: 'beginner',
    title: 'Find, change, cancel or end a booking',
    description: 'Find a booking, change its details, lodge a bill, cancel it, or end a stay early with a refund.',
    steps: [
      nav('Bookings', 'Bookings is in Portfolio.'),
      { target: KPIS, title: 'Booking counts', body: 'Daily, monthly and yearly leases for the property and month picked at the top. Click a card to filter the list.', placement: 'bottom' },
      { target: 'input[aria-label="Search booking"]', title: 'Search', body: 'Type the booking number, unit or tenant name.', placement: 'bottom' },
      { target: 'btn:Filters', title: 'Filters', body: 'Narrow the list by status, source or dates.', placement: 'bottom' },
      { target: 'main.content .table-wrap thead, main.content .table-wrap', title: 'Open a booking', body: 'Click a booking to open it on the side. Everything about the stay is there.', placement: 'bottom',
        more: ['Tenant: name, phone, email, IC. Stay: check-in and check-out, monthly rent, source, sales person and agent.', 'Rental Submission Form, eZee reservation number, remark, and the door passcodes with their expiry.'] },
      { target: null, title: 'Changing a booking', body: 'Change any detail and save; each change asks for a short reason (for example “Guest extended by two nights”), kept in the audit log.',
        more: ['Bills: + Lodge new bill adds a utility bill to the stay (with photos). Record payment opens Offline Payments for it.', 'Email sends the tenant their invoice or receipt.'] },
      { target: null, title: 'Cancel, or end early', body: 'Cancel booking (with the reason) is for a booking that won’t happen. Early termination is for a tenant leaving before the end: the move-out date, notice date, reason and their notice letter.',
        more: ['Early termination also works out the deposit refund: type the property charges taken off (for example repainting) and Save refund.', 'Cancelled by mistake? Restore booking brings it back.'] }
    ]
  },
  {
    id: 'fees-rates', need: seesFees, version: 2, dept: 'portfolio', route: '/Portfolio/fees-rates', minutes: 6, level: 'intermediate',
    title: 'Check and change fees and rates',
    description: 'Management fees by stay length, OTA commissions, tourism tax, and how a change takes effect.',
    steps: [
      nav('Fees & Rates', 'Fees & Rates is in Portfolio. It holds the fees Owner Payouts uses to work out each statement.'),
      { target: HEAD, title: 'Pick the month', body: 'One set of fees is used for every property. Fees can change over time: pick a month and the page shows the fees that applied then.', placement: 'bottom' },
      { target: 'tab:Fees & rates', title: 'Fees or OTA commissions', body: 'Fees & rates has the management fees and charges. OTA commissions has what each booking site (Booking.com, Airbnb, Agoda…) takes from a booking.', placement: 'bottom' },
      { target: 'text:main.content .card::Short term', title: 'Fees by stay length', body: 'Short, mid and long term stays each have their own fee (for example the management fee %, cleaning fee). With edit access, Edit on a row changes it.', placement: 'bottom',
        more: ['“How each fee type is worked out” explains every fee type with an example.', 'Pool Sharing: for properties where owners share the income of all units.'] },
      { need: canEditFees, target: 'text:main.content .card::Rules for every property', title: 'Rules and when they start', body: 'A change needs a start date (Applies from) and a reason. Save rules records it, so older months keep the old fee and only months from that date use the new one.', placement: 'top',
        more: ['Never backdate a change to a month whose statements are already approved; that month would no longer match what the owner was paid.', 'Tourism Tax per unit per night is set here too.'],
        next: [{ sys: 'pms', text: 'Owner Payouts uses the new fee for statements from the start date.', mock: ['Owner Payouts', 'Fee from 1 Jan 2027'] }] }
    ]
  },
  {
    id: 'offline-payment', version: 2, dept: 'portfolio', route: '/Finance/offline-payments', minutes: 7, level: 'beginner',
    title: 'Record an offline payment',
    description: 'Record money paid outside eZee (bank transfer, cash, DuitNow) with its slip, so Accounting can check it.',
    steps: [
      nav('Offline Payments', 'Offline Payments is in Portfolio. Every payment made outside eZee is recorded here.'),
      { target: KPIS, title: 'Where payments stand', body: 'Total submissions, Checked, Pending, Unknown, Edited and Rejected. Click a card to show only those.', placement: 'bottom',
        more: ['Pending: waiting for Accounting to check.', 'Unknown: money came in but there is no receipt yet.', 'Edited: Accounting corrected something. Rejected: open it to read why.'] },
      { target: 'main.content input[type="search"], main.content input[placeholder^="Search"]', title: 'Search and filter', body: 'Search by guest, property or reference, and narrow by status, month or dates. Table or Cards switches the view.', placement: 'bottom' },
      { ...opens('btn:+ New offline payment', 'Click + New offline payment', 'This opens the payment form.'), need: payAdd },
      form('Single, group or personal', 'Single booking: one tenant’s payment. Group booking: one payment for several units. Personal: not for a booking.', { target: 'tab:Single booking', placement: 'right', need: payEdit }),
      { need: payAdd, target: ['text:.modal-back .modal .field::Status', 'text:.modal-back .modal .field::Payment Date', 'text:.modal-back .modal .field::Payment method', 'text:.modal-back .modal .field::Bank reference'], title: 'Payment', body: 'Status (Pending normally; Unknown if there is no receipt), the payment date, the method (transfer, cash…) and the bank reference from the slip.', placement: 'right',
        more: ['Bank reference: the reference number printed on the bank slip. Accounting matches it with the bank statement.'],
        example: { title: 'Bank transfer slip (made-up example)', image: 'tutorials/examples/transfer-slip-EXAMPLE.svg' } },
      { need: payAdd, target: ['text:.modal-back .modal .field::Guest / tenant name', 'text:.modal-back .modal .field::Property', 'text:.modal-back .modal .field::Unit'], title: 'Booking and amount', body: 'The guest or tenant name, the property and unit, what it is for (rental, deposit, utility…) and the amount. Several things in one payment? Click + Add another payment type.', placement: 'right' },
      { need: payAdd, target: 'text:.modal-back .modal .field::Receipts / documents', title: 'Receipts / documents', body: 'Upload a clear photo or screenshot of the slip. Amount, date and reference must be readable. For a utility bill paid for the tenant, attach the bill too.', placement: 'right' },
      { ...save('Submit', 'Click Submit. Accounting checks it: Checked, Edited or Rejected.'), need: payAdd },
      { target: null, title: 'What happens next', body: 'Accounting checks the slip against the bank. Once checked, the receipt for the tenant is made from it.',
        next: [{ sys: 'drive', text: 'The slip is saved in the company Google Drive, in that month’s Offline Payments folder.', mock: ['Widebed Drive', 'Offline Payments', 'Nov 2026'] },
          { sys: 'notify', text: 'You are told when it is checked or rejected (with the reason).', mock: ['Offline payment checked', 'DM 21-08 · RM 2,672.00'] },
          { sys: 'pdf', text: 'Once checked, the receipt for the tenant is made from it.' }] }
    ]
  },
  {
    id: 'bulk-upload', version: 2, dept: 'portfolio', route: '/Portfolio/bulk-upload', minutes: 7, level: 'intermediate',
    title: 'Bulk upload owners, units and properties',
    description: 'Fill in the template correctly, upload it, check every row, then confirm.',
    steps: [
      nav('Bulk Upload', 'Bulk Upload is in Portfolio. Use it to add many owners and units, or properties, at once.'),
      { target: 'btn:Unit owners', title: 'Pick what you are uploading', body: 'Unit owners (one row per unit, with its owners and bank details), new bookings from eZee, or cancelled bookings from eZee. Each has its own template.', placement: 'bottom',
        more: ['Properties can be added in bulk too, with the property list template.', 'eZee files: the Arrival List or Detail Revenue report for new bookings; the Cancelled Reservation report for cancellations.'] },
      { target: 'btn:Download template', title: 'Download the template', body: 'Download the template and fill it in from the first empty row under the green header. Don’t rename or move the header row.', placement: 'bottom',
        more: ['Unit codes are written like eZee: short code, space, floor-unit (“DM 07-10”). “07-10” is turned into “0710” for you.', 'IC / Passport No (or email) is how an owner already in the PMS is recognised, so they are not added twice.', 'Each template has a “How to fill in” sheet explaining every column.'],
        example: { title: 'Unit owner list (made-up example)',
          table: { columns: ['Room Type/Unit List', 'Owner Name 1', 'IC / Passport No', 'Contact No 1', 'Bank Name', 'Bank Account No', 'Service Fees%', 'Owner Name 2'],
            rows: [['DM 07-10', 'EXAMPLE Owner Tan', '800101-01-0000', '012-000 0001', 'Example Bank', '0000 0000 0001', '20', ''],
              ['DM 12-03', 'EXAMPLE Owner Lim', '750505-10-0000', '013-000 0002', 'Example Bank', '0000 0000 0002', '25', 'EXAMPLE Owner Wong'],
              ['DM 21-08', 'EXAMPLE Sdn Bhd', '201901000000', '03-0000 0003', 'Example Bank', '0000 0000 0003', '20', '']] },
          notes: [['Owner Name 2', 'Fill in when two owners share a unit.'], ['Service Fees%', 'Widebed’s management fee for that unit.']],
          files: [{ href: 'templates/Widebed_Owner_List_Template.xlsx', name: 'Widebed_Owner_List_Template.xlsx', label: 'Owner template (.xlsx)' },
            { href: 'tutorials/examples/owner-list-EXAMPLE.csv', name: 'owner-list-EXAMPLE.csv', label: 'Filled-in example (.csv)' },
            { href: 'templates/Widebed_Property_List_Template.xlsx', name: 'Widebed_Property_List_Template.xlsx', label: 'Property template (.xlsx)' }] } },
      { target: 'main.content .dropzone', title: 'Drop in the file', body: 'Drag the filled-in file here, or click to choose it. A file with several sheets asks which sheet to use.', placement: 'bottom' },
      { target: null, title: 'Check every row, then confirm', body: 'Each row is shown as new, already in the PMS, or with a problem (and why). Pick the property to save the units under, fix any problem in the file and drop it again. Nothing is saved until you click Confirm & Upload to Database.',
        more: ['A new property in the file? Type its name, code and state where the page asks.', 'Rows with a problem are skipped; the rest are saved.'],
        next: [{ sys: 'pms', text: 'New owners appear on Portfolio › Owners, linked to their units.', mock: ['Owners', '+ 3 new owners'] }, { sys: 'pms', text: 'Units that were missing are added to the property on Portfolio › Properties.' }] }
    ]
  },
  {
    id: 'branches', version: 2, dept: 'portfolio', route: '/Settings/branches', minutes: 4, level: 'advanced',
    title: 'Manage branches',
    description: 'What a branch holds (state, Drive folder, bank accounts, QR) and how to add or edit one.',
    steps: [
      nav('Branch Management', 'Branch Management is in Portfolio. A branch groups the properties and staff of one area or company.'),
      { target: 'main.content .table-wrap thead, main.content .table-wrap', title: 'Your branches', body: 'Each branch with its state, Google Drive folder, links, properties and staff.', placement: 'bottom',
        more: ['The Drive folder is where that branch’s files (receipts, slips, bills) are saved.', 'Branch Directors see only their own branch’s properties and staff.'] },
      { need: branchEdit, target: 'btn:Edit', title: 'Edit a branch', body: 'Change a branch’s name, address, Drive folder, bank accounts or payment QR. Tenants see the bank account and QR on their invoices.', placement: 'bottom' },
      { need: me => branchEdit(me) && me.role !== 'branchDirector', target: 'btn:+ New branch', title: 'New branch', body: 'Click + New branch: its name, state, Google Drive folder, bank accounts and payment QR. Create branch saves it; then properties and staff can be put in it.', placement: 'bottom',
        more: ['Check the bank account twice: it is printed on every invoice of that branch.'] }
    ]
  },

  // ---------- Sales & Leasing ----------
  {
    id: 'owner-leads', version: 2, dept: 'sales', route: '/Procurement/listing-flow', minutes: 8, level: 'intermediate',
    title: 'Move an owner lead to Live',
    description: 'The eight stages from signed agreement to a live, bookable unit, and what each stage needs.',
    steps: [
      nav('Owner Leads', 'Owner Leads is in Sales & Leasing. It follows a new owner’s unit from the first talk until it is live and bookable.'),
      { target: KPIS, title: 'Where every lead stands', body: 'New, In progress, Signed, Live and Not proceeding. Click a card to see only those leads.', placement: 'bottom' },
      { target: 'input[aria-label="Search owner leads"]', title: 'Search', body: 'Find a lead by owner name, phone, property or lead number.', placement: 'bottom' },
      { target: 'main.content .toolbar', title: 'Filters and views', body: 'Filter by status, source and property. Table and Cards change the view.', placement: 'bottom' },
      { target: 'main.content .table-wrap thead, main.content .table-wrap', title: 'Open a lead', body: 'Click a lead to open its flow. Each stage has a checklist; finish it to move the lead on.', placement: 'bottom',
        more: ['1 Service Agreement Signed: the service agreement with the owner is signed (make it in Agreements).', '2 Types of service: short, mid or long term, and the services (key management, renovation, cleaning, rental collection, bill payment, maintenance package…).', '3 Renovation: inspection of defects and what needs fixing.', '4 Furniture & Amenities: big furniture, electrical items, essentials.', '5 Final quotation & payment: full payment, or deposit plus balance.', '6 Operations Setup: deep cleaning, wifi, house rules, the owner’s Google Drive and WhatsApp group.', '7 Marketing: photos and listings.', '8 Live: the unit is handed to Operations and can be booked.'] },
      { target: null, title: 'Not proceeding', body: 'If the owner backs out, mark the lead Not proceeding with the reason. It is kept, not deleted, so you can see why later.',
        next: [{ sys: 'notify', text: 'Procurement is told about each new owner lead.', mock: ['New owner lead NL-0042', 'Sky Residence · 2 units'] },
          { sys: 'tms', text: 'The lead has a card in the task system. Its checklist and notes follow the stages here.', mock: ['DOING', 'NL-0042 · Renovation'] },
          { sys: 'whatsapp', text: 'The owner’s WhatsApp group is part of Operations Setup, so the owner is kept up to date.' }] }
    ]
  },
  {
    id: 'add-agent', version: 2, dept: 'sales', route: '/Marketing/agents', minutes: 6, level: 'beginner',
    title: 'Add an agent and pay their commission',
    description: 'Add an agent with their commission rates and bank details, then record commission payments.',
    steps: [
      nav('Agent Database', 'Agent Database is in Sales & Leasing. Agents who bring tenants are kept here with their commission.'),
      { target: 'input[aria-label="Search agents"], main.content input[placeholder^="Search name"]', title: 'Search first', body: 'Search the agent’s name, company, phone or email, in case they are already here.', placement: 'bottom' },
      { target: 'btn:All ·', title: 'Agent types', body: 'Filter by property agents, travel agents, MM2H, corporate and others.', placement: 'bottom' },
      { target: 'main.content .table-wrap thead, main.content .table-wrap', title: 'The list', body: 'Each agent with their agency, contact, commission rates, unpaid commission and bank. Click an agent to see their deals and pay them.', placement: 'bottom' },
      { target: 'btn:+ Add agent', title: 'Click + Add agent', body: 'This opens the agent form. Next opens it for you.', placement: 'bottom', clickOnNext: true },
      { target: ['#agName', '#agCompany', '#agMobile', '#agEmail'], title: 'Who they are', body: 'Full name, company (for example “Bayu Properties Sdn Bhd”), mobile and email. Add the REN or licence number for property agents, and which branches they work with.', closeOnBack: true, placement: 'left' },
      { target: ['#agBank', '#agHolder', '#agAcct'], title: 'Bank details', body: 'Bank, account holder and account number. Commission is paid to this account, so check it twice.', placement: 'left' },
      { target: ['#agDaily', '#agMonthly', '#agYearly'], title: 'Commission rates', body: 'The % they earn on daily, monthly and yearly rentals, with the date it starts. When you change an existing agent’s rate, add the reason (for example “New agreement signed”).', placement: 'left',
        more: ['A new rate only applies from its Effective from date; older bookings keep the old rate.', 'Every change is kept under Commission history.'] },
      { target: FOOT, title: 'Save', body: 'Save the agent. They can now be picked in the booking form’s Rent & deposit step.', placement: 'top' },
      { target: null, title: 'Paying commission', body: 'Open the agent: their bookings and unpaid commission are listed. Click Mark paid, enter the date, amount and bank reference, and attach the pay slip.',
        more: ['Paid the wrong amount or account? Undo the payment and write why.', 'Unpaid commission on the list shows who is still owed.'] }
    ]
  },
  {
    id: 'fill-agreement', version: 2, dept: 'sales', route: '/Agreements', minutes: 9, level: 'beginner',
    title: 'Fill in an agreement and make its PDF',
    description: 'Start an agreement, let the tenant or owner fill it in, check it, then make and keep the signed PDF.',
    steps: [
      nav('Agreements', 'Agreements is in Sales & Leasing. It is where every tenancy and service agreement is filled in, signed and kept.'),
      { target: 'main.content .ag-card', title: 'One card per kind of agreement', body: 'Each card is one agreement form, for example a tenancy agreement or a service agreement. It shows how many templates it has and how many records are draft, completed or waiting for you to check.', placement: 'bottom',
        more: ['Pick the card that matches the deal: tenancy agreements for tenants, service agreements for owners. Service agreements come in fee versions (20%, 25%, custom fee) and a Chinese version.', 'A blue “to check” pill means a tenant or owner has sent one in through a link. Check those first.', 'Don’t see the agreement you need? A Director adds new forms in Agreement Setup.'] },
      { target: 'btn:+ Fill in', title: '+ Fill in starts a new one', body: 'Click + Fill in on the card to start a new agreement. It opens as a Draft and saves by itself as you type, so you can stop and come back later.', placement: 'bottom',
        more: ['You don’t need everything at once. Fill in what you know; fields marked * must be filled before it can be completed.', 'The tutorial will not click it for you, so no empty draft is made.'] },
      opens('btn:Open records', 'Open records', 'Every agreement made from this form, in one table: drafts, ones waiting for a check, completed and archived.'),
      { target: 'main.content .rec-pills', title: 'Filter by status', body: 'All open, To check, Draft, Completed, Archived. Click To check to see what tenants or owners have sent in through a link.', placement: 'bottom',
        more: ['Draft: still being filled in, not final.', 'To check: sent in through a fill-in link. Read it before marking it completed.', 'Completed: checked and final.', 'Archived: put away, can be restored.'] },
      { target: 'main.content .grid-search', title: 'Search the records', body: 'Type a name, unit or phone number to find one agreement fast.', placement: 'bottom' },
      { target: 'btn:Save as view', title: 'Columns and saved views', body: 'Choose which columns to show, sort and filter, then Save as view so the table opens the same way next time.', placement: 'bottom',
        more: ['Drag a column title to move it, drag its edge to resize it.', 'Double-click a cell to edit it straight in the table. Formula columns work themselves out.', 'Tick one row for Generate agreement; tick several to Duplicate or Archive them together.'] },
      { target: 'btn:Import / Export', title: 'Import and export', body: 'Bring in many agreements from Excel or CSV, or export the table to Excel to share it.', placement: 'bottom',
        more: ['Import: the file’s column titles must match the form’s field names. The page shows a preview before adding anything.', 'Export CSV or Excel keeps the columns you are showing.'] },
      { target: 'main.content tbody tr .grid-open', title: 'Open a record', body: 'Click Open on a row to see the whole agreement. Next opens the first one for you.', placement: 'right', clickOnNext: true },
      { stay: true, target: 'main.content .card', title: 'Fill in the answers', body: 'This is the agreement form. Type the answers; it saves by itself, and the line under the title says when it last saved. A note at the top counts what still needs attention.', placement: 'right',
        more: ['Write names exactly as on the IC, passport or company registration (SSM). The agreement prints them as typed.', 'Dates, amounts and percentages are checked as you type. Formula fields (such as the total rent) fill themselves in.', 'Signatures are drawn in the signature boxes, or come back from the fill-in link.'] },
      { stay: true, target: 'btn:Send to fill in & sign', title: 'Let them fill it in and sign', body: 'Click Send to fill in & sign to get a link and a password. Send both to the tenant or owner (for example on WhatsApp). They fill in their part and sign on their phone.', placement: 'bottom',
        more: ['Fields marked “Staff only” in the form are hidden from them.', 'When they send it in, the record shows under To check, and you are notified.', 'Read their answers, fix anything wrong, then click “Checked: mark completed”.'],
        next: [{ sys: 'pms', text: 'Their answers come back into this record, marked To check.', mock: ['Agreements', 'To check · 1'] }, { sys: 'notify', text: 'You are told when they send it in.', mock: ['Agreement sent in', 'Tenancy · DM 21-08'] }] },
      { stay: true, target: 'btn:Generate agreement', title: 'Make the agreement PDF', body: 'When the answers are right, click Generate agreement. Pick the template (for example English or Chinese), look through the preview page by page, then click “Download & save to history”.', placement: 'bottom',
        more: ['Check the preview carefully: names, IC numbers, unit, dates, rent and deposit.', 'Something printed in the wrong spot or cut off? The template needs fixing in Agreement Setup (ask whoever looks after the templates).', 'Every generated PDF is kept in the record’s history, so you can download it again later.'],
        next: [{ sys: 'pdf', text: 'The agreement PDF is made from the template with this record’s answers.', mock: ['Tenancy_DM2108.pdf', 'Agreement'] }, { sys: 'drive', text: 'A copy is kept with the record’s history in the company Google Drive.', mock: ['Widebed Drive', 'Agreements', 'Tenancy'] }] },
      { stay: true, target: 'main.content .rec-side', title: 'Renewal and history', body: 'The side panel shows when the agreement ends, who is in charge of its renewal and every PDF made from it. Download an earlier PDF from here.', placement: 'left' },
      { stay: true, target: 'btn:More ▾', title: 'Mark completed, duplicate or archive', body: 'When it is signed and final, mark it completed. More has Back to draft (to change it again), Duplicate (start a similar one) and Archive.', placement: 'bottom',
        more: ['Duplicate is the quickest way to do the next unit for the same owner: everything is copied except signatures.', 'Archive hides it without deleting it. Restore brings it back.'] }
    ]
  },
  {
    id: 'renewals', version: 2, dept: 'sales', route: '/Agreements/renewals', minutes: 6, level: 'intermediate',
    title: 'Follow up a renewal',
    description: 'See which agreements end soon, start the next term, or record that the tenant or owner is leaving.',
    steps: [
      nav('Renewals', 'Renewals is in Sales & Leasing. It lists every agreement that has an end date, so none runs out by surprise.'),
      { target: null, title: 'How the reminders work', body: 'The PMS reminds the person in charge 60, 30 and 7 days before an agreement ends, and on the day itself, by notification and email.',
        more: ['Who is reminded: whoever made the record, the people in charge of it, and the departments and people set on the form.', 'Only forms with renewal reminders turned on are listed (Agreement Setup › Forms › Renewal).', 'The end date comes from the form’s end-date field, so a wrong end date means a wrong reminder. Fix it in the record.'] },
      { target: KPIS, title: 'What ends soon', body: 'Ending in 60 days, ended and not renewed, renewing, renewed and not renewing. Click a card to show only those.', placement: 'bottom',
        more: ['“Ended, not renewed” needs action today: the agreement has run out and nobody has decided yet.'] },
      { target: '#rnSearch', title: 'Search', body: 'Find an agreement by its number, the tenant’s or owner’s name, or the unit.', placement: 'bottom' },
      { target: ['#rnForm', '#rnUnit'], title: 'Form and unit', body: 'Show one kind of agreement, or one unit. Tick Only mine to see just the agreements you are in charge of.', placement: 'bottom' },
      { target: 'btn:Start renewal, btn:Renew', title: 'Step 1: Start renewal', body: 'Talked to them and they want to stay? Click Start renewal. The agreement is marked Renewing, so everyone knows it is being handled.', placement: 'top' },
      { target: 'btn:Renew, btn:Start renewal', title: 'Step 2: Renew', body: 'Renew makes the next term as a new record with the same answers already filled in. Signatures and the end date are cleared. It opens so you can change the dates and rent, then send it to sign.', placement: 'top',
        more: ['The old agreement is kept and marked Renewed, with a link to the new term (and the new one links back).', 'Check the new rent, deposit and dates before you send it to sign.'],
        next: [{ sys: 'pms', text: 'A new record is made for the next term and opens for you.', mock: ['Agreements', 'Draft · new term'] }, { sys: 'pms', text: 'The old one is marked Renewed and its reminders stop.' }] },
      { target: 'btn:Not renewing', title: 'Not renewing', body: 'They are leaving? Click Not renewing and write why. Reminders stop for that agreement. Undo brings them back if they change their mind.', placement: 'top',
        more: ['Tell Operations early so they can plan the check-out, cleaning and the next tenant.'] }
    ]
  },
  {
    id: 'agreement-setup', version: 2, dept: 'sales', route: '/Agreements/setup', minutes: 8, level: 'advanced',
    title: 'Set up an agreement form and template',
    description: 'How master files, forms and templates fit together, and how to build a new agreement from scratch.',
    steps: [
      nav('Agreement Setup', 'Agreement Setup is in Sales & Leasing (Directors and whoever has the Agreement Setup tick). Work from top to bottom: master files, forms, templates.'),
      { target: null, title: 'How the three parts fit together', body: 'Master file = the agreement’s wording (Word / Google Docs). Form = the questions staff answer. Template = the master turned into a PDF, with the form’s answers placed on it.',
        more: ['Staff fill in the form; Generate agreement prints the answers onto the template.', 'One form can have several templates, for example the same agreement in English and Chinese.', 'Change the wording in the master file, never in the template. Then click “Update from master” on the template (see the tutorial “Change an agreement’s wording”).'] },
      { target: 'main.content section.setup-group:nth-of-type(1) .group-row', title: '1. Master files', body: 'Your original agreements, kept in the Drive folder “Master File (DO NOT EDIT)”. The Templates column shows how many templates use each one.', placement: 'bottom',
        more: ['Status “Being edited by …” means someone has a working copy open. Wait for them to finish before editing.', 'Never edit the file in that Drive folder directly. Use Open / edit › Edit in Google Docs, so there is always a safe original.'] },
      { target: 'btn:+ Add master file', title: 'Add a master file', body: 'Upload the agreement as a Word file, or paste a Google Docs link. It is copied into the master folder, so the original you uploaded stays as it is.', placement: 'bottom',
        more: ['Write the blanks you want filled as plain text (for example “Tenant name: ________”). You will place the answers there later.', 'Give it a clear name, such as “Tenancy Agreement (EN) 2027”.'] },
      { target: 'main.content section.setup-group:nth-of-type(2) .group-row', title: '2. Forms', body: 'The questions staff answer. The table shows how many fields and formulas each has, how many templates use it, and whether renewal reminders are on.', placement: 'top' },
      { target: 'btn:+ New form', title: 'Build a form', body: 'Start from a ready-made tenancy form or a blank one. Edit fields opens the form builder.', placement: 'bottom',
        more: ['Form builder, left: click or drag a field type (text, date, amount, choice, tick box, signature, formula).', 'Middle: the fields in the order staff see them. Drag ⠿ to reorder.', 'Right: the field’s settings: name, Required, choices, “Show only when” (for example the guarantor fields only when “Has guarantor” is ticked), and Staff only (hidden on fill-in links).', 'Formulas work numbers out, for example deposit = rent × 2. “Try the form” shows it as staff will see it.', 'Changes save by themselves; Undo and Redo are at the top.'] },
      { target: 'btn:Reminders on, btn:Off', title: 'Renewal reminders', body: 'Click the Renewal pill on a form to turn reminders on. Choose the field that holds the end date, and which departments or people get every reminder.', placement: 'top',
        more: ['Reminders go out 60, 30 and 7 days before the end date, and on the day.', 'Agreements made from this form then appear on the Renewals page.'] },
      { target: 'main.content section.setup-group:nth-of-type(3) .group-row', title: '3. Agreement templates', body: 'Each template is the agreement as a PDF, linked to a form. File shows which master file it came from and its version (v1, v2…). Fields placed shows how many answers are placed on it.', placement: 'top' },
      { target: 'btn:+ New template', title: 'Make a template', body: 'Pick the master file (or upload a PDF) and the form it belongs to. Then click Place fields to put each answer where it should print.', placement: 'bottom',
        more: ['Place fields: drag a field from the left onto the page, or click it, then click the page.', 'Click a placed box to move or resize it, and to change the font size or alignment.', 'Tick “Preview values” and pick a real record to check every answer lands in the right blank.', 'Preview PDF shows the finished agreement before staff use it.'] },
      { target: null, title: 'Before staff use it', body: 'Fill in a test record from the form, Generate agreement, and read the whole PDF. Then archive the test record.',
        more: ['Check long names and addresses fit in their boxes.', 'Check every page, including the signature page.', 'Archiving a form or template hides it without deleting the agreements made with it.'] }
    ]
  },
  {
    id: 'agreement-master', version: 1, dept: 'sales', route: '/Agreements/setup', minutes: 8, level: 'advanced',
    title: 'Change an agreement’s wording (master file)',
    description: 'Edit the master file safely in Google Docs, then update its templates so new agreements use the new wording.',
    steps: [
      nav('Agreement Setup', 'The wording of every agreement lives in its master file, in Agreement Setup (Sales & Leasing).'),
      { target: null, title: 'The golden rule', body: 'Change the wording in the master file, then click “Update from master” on every template made from it. Until you do, new agreements still print the old wording.',
        more: ['Templates keep their own PDF of the master. That is why they don’t change by themselves.', 'Agreements already generated are never changed. Only new ones use the new wording.'] },
      { target: 'main.content section.setup-group:nth-of-type(1) tbody tr .st-btn', title: 'Open the master file', body: 'Find the agreement in Master files and click Open / edit. Next opens the first one for you.', placement: 'right', clickOnNext: true },
      { stay: true, target: 'btn:Edit in Google Docs', title: '1. Edit in Google Docs', body: 'Click Edit in Google Docs. The PMS makes a working copy and opens it. The master itself is not touched until you save.', placement: 'bottom',
        more: ['Do not edit the file in the Drive folder “Master File (DO NOT EDIT)”. Always go through this button.', 'While you edit, the master shows “Being edited by (your name)” so nobody else edits it at the same time.', 'The tutorial will not click it for you.'] },
      { stay: true, target: null, title: '2. Change the wording', body: 'In Google Docs, change, add or delete any wording. Google Docs saves as you type. Keep the blanks (“________”) where answers print, or the fields will land in the wrong place.',
        more: ['Moving a paragraph or adding a clause can shift the text below it. You will check the field positions afterwards.', 'Not a Google account? The working copy opens for anyone with its link until you finish, so finish soon.'] },
      { stay: true, target: null, title: '3. Come back and choose', body: 'Back on this page, a panel shows three choices: Replace the master (your version becomes the master), Save as a copy (a new master file, the old one unchanged), or Discard changes.',
        more: ['Replace the master: the old version is kept in “Old versions” in Drive and listed under Earlier versions.', 'Save as a copy: use it for a new version of an agreement (for example a 2027 edition) while the old one is still in use.', 'Discard changes: the working copy goes to the Drive bin. Nothing changes.'] },
      { stay: true, target: 'btn:Download as Word', title: 'Need a Word copy?', body: 'Download as Word gives you the current master as a .docx, for example to send to a lawyer.', placement: 'bottom' },
      { stay: true, target: 'text:main.content .card::Templates made from it', title: 'Templates made from it', body: 'Every template that prints this master, with its version (v1, v2…) and the form it belongs to.', placement: 'right' },
      { stay: true, target: 'main.content .mf-grid .row .btn', title: '4. Don’t forget: Update from master', body: 'After replacing the master, click Update from master on each template here. It brings in the new wording and the template’s version goes up (v2, v3…).', placement: 'left',
        more: ['Skip this and every new agreement keeps printing the OLD wording.', 'The fields you placed stay where they were. If the new wording moved text, fix their positions next.', 'You can also click Update from master inside the template itself (next steps).'],
        next: [{ sys: 'pdf', text: 'The template’s PDF is made again from the new master. Its version goes up.', mock: ['Template', 'v1 → v2'] }] },
      { stay: true, target: 'text:main.content .card::Earlier versions', title: 'Earlier versions', body: 'Each time the master is replaced, the old one is listed here with who replaced it and when. The files are kept in “Old versions” in Drive.', placement: 'left' },
      { stay: true, target: 'main.content .mf-grid .row a', title: 'Check the template', body: 'Open the template to check the fields still sit on their blanks. Next opens it for you.', placement: 'right', clickOnNext: true },
      { stay: true, target: 'btn:Update from master', title: 'Update from master (here too)', body: 'The same button is in the template’s toolbar. If you haven’t updated it yet, click it here. The version tag next to the file name goes up.', placement: 'bottom' },
      { stay: true, target: 'main.content .ag-side', title: 'Move any field that shifted', body: 'Scroll through the pages. If a field box no longer sits on its blank, drag it back. Missing a field? Drag it from this list onto the page.', placement: 'right',
        more: ['Click a placed box to move it, resize it or change its text size and alignment.', 'Changes save by themselves. Undo (↶) and Redo (↷) are in the toolbar.'] },
      { stay: true, target: 'main.content label.ds-toggle', title: 'Preview with a real record', body: 'Tick Preview values, then pick a record. Every answer shows on the page, so you can see that long names and amounts fit.', placement: 'bottom' },
      { stay: true, target: 'btn:Preview PDF, btn:Generate agreement', title: 'Final check', body: 'Preview PDF shows the finished agreement. Read the changed clauses and the signature page once more. Then it is ready for staff.', placement: 'bottom',
        more: ['Do this for every template listed under “Templates made from it”, for example the English and the Chinese one.'] }
    ]
  },

  // ---------- Site Ops ----------
  {
    id: 'close-ticket', version: 2, dept: 'siteops', route: '/Operations/issues', minutes: 6, level: 'intermediate',
    title: 'Work on and complete a ticket',
    description: 'Find your tickets, talk in the conversation, assign people, and complete it with the solution and cost.',
    steps: [
      nav('Issues', 'Issues is at the top of your sidebar. Tickets tagged to your role show here.'),
      { target: 'tab:All', title: 'On-site or office', body: 'All, On-site (at a unit) or Office tickets.', placement: 'bottom' },
      { target: 'input[aria-label="Search tickets"], main.content input[placeholder^="Search ticket"]', title: 'Search', body: 'Find a ticket by its number, title or unit.', placement: 'bottom' },
      { target: 'main.content .table-wrap thead, main.content .table-wrap', title: 'Open a ticket', body: 'Each row shows the ticket number, type, title, unit, tags, who raised it, its status and the last update. Click one to open it.', placement: 'bottom' },
      { target: null, title: 'Inside a ticket', body: 'The Conversation is where everyone talks: write a comment, add photos. A comment on an on-site ticket is copied to its task system card.',
        more: ['Assign the Maintenance person and Operations person who will do the job.', 'Wrong team? Edit Department Tags to add or change the tagged roles.', 'Office ticket that is really at a unit? Change to On-site.', 'More › Delete ticket (with a reason) is only for mistakes, such as a ticket raised twice. Directors only.'] },
      { target: null, title: 'Mark completed', body: 'When it is fixed, click Mark completed. Write the Action / Solution (for example “Replaced the aircond drain pipe”), who fixed it, the date, the cost, and the cost breakdown (for example “Parts RM 25, labour RM 15”).',
        more: ['The cost is used in the owner’s statement as an expense, so be accurate.', 'Problem came back? A Director can reopen it with a reason, for example “Leak came back”.', 'Completed tickets lock and archive at month-end.'],
        next: [{ sys: 'tms', text: 'The task system card moves to done.', mock: ['DONE', 'DM 07-10 · Aircon leaking'] }, { sys: 'notify', text: 'The person who raised it is told it is completed.', mock: ['Ticket completed', 'T-0815'] }] }
    ]
  },
  {
    id: 'housekeeping', version: 2, dept: 'siteops', route: '/Operations/housekeeping', minutes: 7, level: 'intermediate',
    title: 'Plan housekeeping and handle cleaning requests',
    description: 'Put housekeepers on duty, assign cleanings, handle requests and see points.',
    steps: [
      nav('Housekeeping', 'Housekeeping is in Site Ops. It plans who cleans where and tracks every cleaning.'),
      { target: 'tab:Plan', title: 'Plan the duty roster', body: 'Plan shows who is on duty each day and at which properties. Week and Month change the view; ‹ › move between weeks.', placement: 'bottom',
        more: ['Click a day to see the staff on duty, the units to clean and the cleanings assigned.', 'Properties and Staff switch the view between “by property” and “by person”.'] },
      { target: 'btn:+ Add duty', title: 'Add duty', body: 'Pick the staff, the properties (and units if you like), the shift and the dates. Mon to Fri and Whole month fill the dates for you.', placement: 'bottom',
        more: ['Copy last week repeats last week’s plan. Clear month empties the month (only future days are worth clearing).'] },
      { target: 'tab:Today', title: 'Today', body: 'Today’s check-outs, make ups and requested cleanings and who is doing them, so you can see what is left.', placement: 'bottom' },
      { target: 'tab:Requests', title: 'Cleaning requests', body: 'Cleaning requests from tenants, and ones you add. Open one to set the time slot, the cleaning type and the housekeeper, or reject it with a reason the tenant sees.', placement: 'bottom',
        more: ['+ Add request: the property, unit, tenant, day, time slot, type and notes (for example “Tenant asks to focus on the kitchen”).', 'Mark done when it was done but not ticked by the housekeeper (add who did it).', 'Paid in cash: the cash photo is on the request, and the money goes to Offline Payments.'] },
      { target: 'tab:Points', title: 'Points', body: 'Each finished cleaning gives its housekeeper the points of its cleaning type. See who earned what this month.', placement: 'bottom' },
      { target: 'main.content .hk-gear', title: 'Settings (gear button)', body: 'Cleaning types and their points, time slots and how many cleanings each person can take a day.', placement: 'bottom' }
    ]
  },
  {
    id: 'aircon', version: 2, dept: 'siteops', route: '/Operations/aircon-service', minutes: 6, level: 'beginner',
    title: 'Record an aircon service',
    description: 'See which aircons are due, record a service, and keep each unit’s aircon list right.',
    steps: [
      nav('Aircon Service', 'Aircon Service is in Site Ops. Every aircon should be serviced every 6 months.'),
      { target: 'main.content .kpis', title: 'What is due', body: 'Total aircons, how many were serviced in the last 6 months, and how many are due (within 30 days) or overdue. Click a card to filter.', placement: 'bottom' },
      { target: 'main.content input[placeholder^="Search property"]', title: 'Search', body: 'Find a property or unit. Click a unit to see its service history and its aircons.', placement: 'bottom',
        more: ['Edit aircons: name each aircon (for example “Master bedroom”, “Bedroom 2”), add a new one or remove one that was taken out.'] },
      { target: 'btn:+ Add service record', title: 'Click + Add service record', body: 'This opens the service form. Next opens it for you.', placement: 'bottom', clickOnNext: true },
      { target: ['#acPropLbl', '#acUnitLbl'], title: 'Property and unit', body: 'Pick the property and the unit that was serviced.', closeOnBack: true, placement: 'right' },
      { target: '#acTickLbl', title: 'Aircons serviced', body: 'Tick each aircon that was serviced, or All. Only the ticked ones get a new next-service date.', placement: 'right' },
      { target: ['#acDate', '#acStaffLbl', '#acNotes'], title: 'Date, staff and notes', body: 'The service date, the maintenance staff who did it, and notes such as “Chemical wash, gas top-up in master bedroom”.', placement: 'right' },
      { target: FOOT, title: 'Save', body: 'Save it. Each ticked aircon’s next service is set 6 months after this date.', placement: 'top' }
    ]
  },
  {
    id: 'utility-form', version: 2, dept: 'siteops', route: '/Operations/booking-forms/utility', minutes: 6, level: 'beginner',
    title: 'Submit a utility lodgment form',
    description: 'Lodge a tenant’s utility bill against their booking, with the bill photo and any payment.',
    steps: [
      nav('Utility Forms', 'Utility Forms is in Site Ops.'),
      { target: 'tab:Utility Lodgment Form', title: 'Pick the form', body: 'Utility Lodgment Form is for bills (water, electricity, internet). Property Inspection Form is for unit inspections.', placement: 'bottom' },
      { target: 'main.content .step-strip', title: 'Three steps', body: 'Booking → Bill → Review & save. Each step shows a tick when it is complete.', placement: 'bottom' },
      { target: 'btn:Search tenant', title: '1. Find the booking', body: 'Search the tenant, booking number or unit. The bill is lodged against that stay.', placement: 'bottom' },
      { target: 'btn:Next', title: '2. The bill', body: 'Next goes to the bill: the type, the bill period (start and end), the amount, and a clear photo of the whole bill.', placement: 'top',
        more: ['The period can’t end before it starts.', 'Several bills (water and electricity)? Add each one.'],
        example: { title: 'Utility bill (made-up example)', image: 'tutorials/examples/utility-bill-EXAMPLE.svg' } },
      { target: null, title: '3. Review & save', body: 'Check the totals. If the tenant already paid, tick it and enter the amount (not more than the bill total). Then save.',
        next: [{ sys: 'drive', text: 'The bill photo is saved in the company Google Drive, in that month’s Utility Bills folder.', mock: ['Widebed Drive', 'Utility Bills', 'Nov 2026'] },
          { sys: 'pms', text: 'The amount is charged on the tenant’s booking, and Accounting sees it with the month’s payments.' }] }
    ]
  },
  {
    id: 'inventory', version: 2, dept: 'siteops', route: '/Procurement/inventory', minutes: 7, level: 'intermediate',
    title: 'Run inventory: stock, requests and handovers',
    description: 'Receive stock, hand items to staff who requested them, count stock, and set up items.',
    steps: [
      nav('Inventory', 'Inventory is in Site Ops. It tracks every item in every store room.'),
      { target: 'main.content .kpis', title: 'At a glance', body: 'Low or out of stock (below the minimum you set), requests waiting, and items that need a photo (staff can’t request those yet). Click a card to filter.', placement: 'bottom' },
      { target: 'btn:+ Receive stock', title: 'Receive stock', body: 'When a delivery arrives: pick the item and the store room, how many came in, the price paid per unit, the supplier or PO number, and a photo of the delivery order.', placement: 'bottom' },
      { target: 'text:main.content .card::Requests, main.content .table-wrap', title: 'Requests: hand items over', body: 'Item requests from staff. Open one, pick the store room to hand over from, then Give all available, owe the rest for when stock comes in, or say why not. A photo of the items is required.', placement: 'bottom',
        more: ['Staff tick “I received these” on their side, or “Something is wrong” (for example “Only 3 bath towels, not 4”). Sort it out and Mark sorted out with how it was solved.'] },
      { target: 'btn:Stock count', title: 'Stock count', body: 'Count what is really in a store room. A count waits for approval before it changes the stock.', placement: 'bottom' },
      { target: 'btn:Add item', title: 'Add item', body: 'A new item: its name, category, minimum stock and price, and a photo so staff know what they are asking for.', placement: 'bottom',
        more: ['Settings: categories and their code prefix (for example KIT for kitchen), and store rooms or outlets.'] }
    ]
  },
  {
    id: 'item-request', version: 2, dept: 'siteops', route: '/Procurement/request-items', minutes: 5, level: 'beginner',
    title: 'Request items for a unit',
    description: 'Ask the store room for items, then confirm you received them or report a problem.',
    steps: [
      nav('Item Requests', 'Item Requests is in Site Ops.'),
      { target: 'tab:New request', title: 'New request', body: 'New request asks for items. My requests shows the ones you sent and where each one is.', placement: 'bottom' },
      { target: ['#ri-prop', '#ri-unit'], title: 'Where it is for', body: 'Pick the property and unit, or Office / other (then say what for, for example “Office pantry”).', placement: 'bottom' },
      { target: '#ri-store', title: 'Store room', body: 'Pick the store room to take the items from, usually the one nearest the unit.', placement: 'bottom' },
      { target: '#ri-why', title: 'Why', body: 'Say what it is for, for example “Check-in prep, 2 guests, 3 nights”. It helps Procurement decide quickly.', placement: 'bottom' },
      { target: 'main.content .toolbar', title: 'Pick the items', body: 'Search an item by name or code, then use + and − to set how many. Then click Send to Procurement.', placement: 'bottom' },
      { target: 'tab:My requests', title: 'After it is handed over', body: 'In My requests, open it: see the handover photos, then click I received these, or Something is wrong (what is missing). Request again repeats it.', placement: 'bottom',
        next: [{ sys: 'notify', text: 'Procurement is told about your request.', mock: ['New item request', 'DM 07-10 · 6 items'] }, { sys: 'notify', text: 'You are told when the items are handed over.', mock: ['Items ready', 'Collect from the store room'] }] }
    ]
  },

  // ---------- Accounting ----------
  {
    id: 'expenses', version: 2, dept: 'accounting', route: '/Finance/expenses', minutes: 6, level: 'intermediate',
    title: 'Record expenses and reimbursements',
    description: 'Add a charge to the owner’s statement (with margin and receipt), or money added back to them.',
    steps: [
      nav('Expenses & Others', 'Expenses & Others is in Accounting.'),
      { target: 'main.content .page-head .head-tools, main.content .page-head', title: 'Property and month', body: 'Expenses are added for one property and one statement month: the month of the owner statement they should appear on.', placement: 'bottom' },
      { target: 'tab:Expense lines', title: 'Expense lines or maintenance', body: 'Expense lines are charges and reimbursements on owner statements. Maintenance lists repair costs from completed tickets.', placement: 'bottom' },
      { target: 'btn:+ Add line', title: 'Add a line', body: 'Click + Add line. Choose Expense (deduct) to take money off the owner’s payout, or Reimbursement (add) to give money back.', placement: 'bottom',
        more: ['Unit: search it, for example “DM 14-02”. Date and the statement month it belongs to.', 'Type and a clear description, for example “Replace bathroom tap”.', 'Cost: what it really cost. Margin: Widebed’s mark-up, in % or RM. The amount charged = cost + margin.', 'Receipt: attach it. The owner can ask to see it.'] },
      { target: 'main.content .table-wrap thead, main.content .table-wrap', title: 'This month’s lines', body: 'Everything added for the month: date, unit, type, description, who added it and the amount. It goes on the owner’s statement in Owner Payouts.', placement: 'top',
        more: ['Edit a line to fix it; every change asks for a reason (for example “Wrong amount typed, receipt says 543.40”) for the audit log.', 'A statement already sent for approval must be pulled back before its expenses change.'] }
    ]
  },
  {
    id: 'statement-approvals', version: 2, dept: 'accounting', route: '/Finance/statement-approvals', minutes: 6, level: 'intermediate',
    title: 'Approve owner statements',
    description: 'What to check on each statement before approving it, and how to send one back.',
    steps: [
      nav('Statement Approvals', 'Statement Approvals is in Accounting. Directors approve the statements Accounting sends.'),
      { target: 'main.content .kpis', title: 'Waiting for you', body: 'Statements Accounting sent for approval, and the history of ones already decided.', placement: 'bottom' },
      { target: 'main.content .card-head', title: 'By property and month', body: 'Statements are grouped by property and month. Each row: unit, arrangement, total receivable, payout, when it was sent and what to look at.', placement: 'bottom' },
      { target: 'btn:Review', title: 'Review one', body: 'Open a statement: every booking with what the guest paid and the owner’s share, then the fees, expenses and payout.', placement: 'bottom',
        more: ['Income matches the bookings (no missing or doubled booking).', 'The fee % matches the owner’s agreement.', 'Every expense has a reason and a receipt.', '“Look at” flags a negative payout, a statement that was reopened and resent, or bookings that were hand-edited.'] },
      { target: null, title: 'Send back if something is wrong', body: 'Click Send back and write why (for example “Cleaning fee looks wrong”). Accounting fixes it and sends it again; it shows here again marked as resent.' },
      { target: 'btn:Approve all', title: 'Approve', body: 'Approve one, or Approve all for a whole group you have checked.', placement: 'bottom',
        next: [{ sys: 'notify', text: 'Accounting is told the statement was approved, or sent back with your reason.', mock: ['Statement approved', 'DM 07-10 · November 2026'] },
          { sys: 'pms', text: 'Approved statements can be paid on Owner Payouts and are listed under Invoices & Receipts.' }] }
    ]
  },
  {
    id: 'owner-payouts', version: 2, dept: 'accounting', route: '/Finance/month-end', minutes: 9, level: 'advanced',
    title: 'Run owner payouts at month-end',
    description: 'From uploaded bookings to approved statements and paid owners, one property and month at a time.',
    steps: [
      nav('Owner Payouts', 'Owner Payouts is in Accounting. Do it after the eZee upload and expenses are in for the month.'),
      { target: null, title: 'The month-end order', body: '1 eZee Upload → 2 Offline payments checked → 3 Expenses in → 4 Owner Payouts: check each statement → 5 Send for approval → 6 Director approves → 7 Pay the owners.' },
      { target: 'main.content .page-head .head-tools, main.content .page-head', title: 'Property and month', body: 'Payouts are run for one property and month.', placement: 'bottom' },
      { target: 'text:main.content .card::Before you can complete', title: 'Needs attention: must be zero', body: 'What still blocks the month, for example a unit without an owner or arrangement, or bookings that don’t add up. Clear these first; the count must be zero to complete.', placement: 'bottom' },
      { target: 'text:main.content .card-head::Statements', title: 'Statements', body: 'One statement per unit: arrangement, bookings, income, fees and expenses, and the payout. Click a unit to open its statement.', placement: 'bottom',
        more: ['Inside: every booking with what the guest paid, the platform’s cut and the owner’s share, plus the cleaning fee.', 'Manage bookings: edit, add or remove a booking (with a reason, for example “eZee price was wrong, corrected from the invoice”).', 'Unit settings: arrangement (fee % or fixed rent), service fee %, utility fee %, SST, and the month it applies from.', 'Send to Director sends it to Statement Approvals. Pull back takes it back if you spot a mistake.'],
        example: { title: 'One unit’s statement (made-up numbers)', table: { columns: ['Line', 'RM'], rows: [['Room income (3 bookings)', '3,930.00'], ['OTA commission', '− 229.50'], ['Management fee (20%)', '− 740.10'], ['Expenses (cleaning, repairs)', '− 180.00'], ['Payment to owner', '2,780.40']] } } },
      { target: 'btn:Download, btn:Statements (.xlsx)', title: 'Download', body: 'Download the statements as Excel or PDF, for checking or to send to owners.', placement: 'bottom' },
      { target: 'text:main.content .card::Payment to owner', title: 'Payment to owner', body: 'Totals for the month, including the balance to pay. After approval, record each owner’s payment on Invoices & Receipts with Mark as paid.', placement: 'top',
        next: [{ sys: 'pms', text: 'Completed statements go to Statement Approvals for a Director.', mock: ['Statement Approvals', 'DM 07-10 · Nov 2026 · waiting'] },
          { sys: 'pdf', text: 'The owner statement PDF is made, with the brand logo from Company Settings.', mock: ['Statement_DM0710_Nov2026.pdf', 'Owner statement'] },
          { sys: 'notify', text: 'If a statement is reopened, the person who sent it is told, with the reason.', mock: ['Statement reopened', 'DM 07-10 · November 2026'] }] }
    ]
  },
  {
    id: 'invoices', version: 2, dept: 'accounting', route: '/Finance/invoices', minutes: 4, level: 'beginner',
    title: 'Find invoices and receipts',
    description: 'Find any owner statement, tenant invoice or receipt, and download them.',
    steps: [
      nav('Invoices & Receipts', 'Invoices & Receipts is in Accounting. Every document the PMS makes is here.'),
      { target: 'main.content .page-head .head-tools, main.content .page-head', title: 'Property and month', body: 'Documents are shown for one property and month.', placement: 'bottom' },
      { target: 'main.content .kpis', title: 'Kinds of document', body: 'Owner statements and what was paid to owners are live here now. Tenant invoices and receipts show “None yet” — they come with leases, a feature still being built.', placement: 'bottom',
        more: ['Owner statements come from approved payouts on Owner Payouts.', 'Once leases and rent invoices are built, tenant invoices and receipts will start appearing here too.'] },
      { target: 'main.content .toolbar', title: 'Search and filter', body: 'Search by document number or unit, and filter by payment status (Pending Payment, Paid, Nothing to pay).', placement: 'bottom' },
      { target: 'btn:Download all PDFs', title: 'Download', body: 'Download every PDF shown as one ZIP, or export the list to Excel. Click a row to open or email one document.', placement: 'bottom' }
    ]
  },
  {
    id: 'staff-claims', version: 2, dept: 'accounting', route: '/Finance/claims', minutes: 5, level: 'intermediate',
    title: 'Check, approve and pay a staff claim',
    description: 'Check the receipt, approve or reject, then pay and attach the proof.',
    steps: [
      nav('Staff Claims', 'Staff Claims is in Accounting. Claims staff send from My Claims arrive here.'),
      { target: 'main.content .toolbar', title: 'Filter', body: 'Filter by status, type and month, or search a ref, name or description.', placement: 'bottom' },
      { target: 'main.content .table-wrap thead, main.content .table-wrap', title: 'All claims', body: 'Every claim: ref, staff, date spent, what for, amount and status.', placement: 'bottom' },
      { target: 'btn:Open', title: 'Open a claim', body: 'Open it to see the description, the receipts and its history.', placement: 'bottom',
        more: ['Check: the receipt shows the date, total, who was paid and what for; the amount matches; it is a work expense.', 'Reject: write the reason; the staff member sees it.'] },
      { target: null, title: 'Approve, then pay', body: 'A claim waiting for a Director needs their approval first. When you have paid, fill in the payment date, method and reference, upload the proof of payment slip and mark it paid.',
        more: ['Statuses: New, Pending (opened, not paid yet), Paid.', 'Select (above the list) ticks several claims: one Claim form (Excel), their attachments, or Group selected to pay one person’s claims together.'],
        next: [{ sys: 'notify', text: 'The staff member is told at each step: approved, rejected or paid.', mock: ['Claim paid', 'CL-0412 · RM 38.50'] }, { sys: 'drive', text: 'The proof of payment is saved with the claim in Google Drive.', mock: ['Widebed Drive', 'Claims', 'CL-0412'] }] }
    ]
  },
  {
    id: 'reports', version: 2, dept: 'accounting', route: '/Reports', minutes: 4, level: 'beginner',
    title: 'Download a report',
    description: 'Property and unit reports for any dates, and the daily finance export.',
    steps: [
      nav('Reports', 'Reports is in Accounting.'),
      { target: 'tab:Property report', title: 'Property or unit report', body: 'A property report covers every unit of a property. A unit report covers one unit.', placement: 'bottom',
        more: ['Columns: bookings, gross rental, service fees, utility fees, expenses, SST and the nett total for the owner.'] },
      { target: ['#rFrom', '#rTo'], title: 'The dates', body: 'Pick the first and last day, or use a shortcut such as Last month.', placement: 'bottom' },
      { target: 'btn:Excel (.xlsx), btn:Download', title: 'Download', body: 'Download as Excel (.xlsx) or CSV for the dates you picked.', placement: 'bottom' },
      { target: 'text:main.content .card::Daily finance export', title: 'Daily finance export', body: 'A CSV of the day’s check-outs, for Accounting’s daily check.', placement: 'top' }
    ]
  },

  // ---------- Performance ----------
  {
    id: 'quarters', need: me => can(me, 'performance.edit'), version: 2, dept: 'performance', route: '/Performance/quarters', minutes: 6, level: 'advanced',
    title: 'Open and run a quarter',
    description: 'Create a quarter, set its weights and participants, and move it from Draft to Active to Finalized.',
    steps: [
      nav('Quarters', 'Quarters is in Performance (Directors and HR). Every performance review belongs to a quarter.'),
      { target: 'main.content .table-wrap thead, main.content .table-wrap', title: 'Quarters', body: 'Every quarter with its dates, participants and status. Details shows its settings; Edit changes them.', placement: 'bottom',
        more: ['Draft: being set up; staff can’t see it yet.', 'Active: KPIs are assigned, COH and KPI self-rating are open, and results are worked out.', 'Finalized: results are locked and shown to staff. Changes only through “Request correction” on Final Approval.'] },
      { target: 'btn:+ New quarter', title: 'Click + New quarter', body: 'This opens the new quarter form. Next opens it for you.', placement: 'bottom', clickOnNext: true },
      form('Quarter details', 'Name it (for example “Q3 2026”), set the start and end dates, and the weights for COH, KPI and TMS. The three must add up to 100.'),
      { target: FOOT, title: 'Create', body: 'Create the quarter as a Draft.', placement: 'top' },
      { target: null, title: 'Then, in order', body: '1 Pick the participants (search by name or department). 2 Assign KPIs in KPI Management, set COH raters and questions, choose TMS tasks. 3 Set it Active. 4 At the end, check Final Approval and finalize.',
        more: ['Deleting a quarter is only for one made by mistake.'] }
    ]
  },
  {
    id: 'coh-review', version: 2, dept: 'performance', route: '/Performance/coh', minutes: 5, level: 'beginner',
    title: 'Rate your colleagues (COH)',
    description: 'Rate each colleague on every Code of Honour question, fairly and in confidence.',
    steps: [
      nav('COH Reviews', 'COH Reviews is in Performance. COH means Code of Honour: how colleagues see each other’s conduct.'),
      { need: (me, f) => !f.cohClosed, target: 'tab:Evaluate', title: 'Evaluate', body: 'The colleagues you are asked to rate this quarter. Each shows Done once you have submitted.', placement: 'bottom' },
      { need: (me, f) => !f.cohClosed, target: 'main.content .card, main.content h2', title: 'Rate each person', body: 'Pick a colleague, then give a star rating (1–5) for each question, for example “Demonstrates responsibility and accountability”. Previous and Next move between questions.', placement: 'bottom',
        more: ['Rate what you have seen this quarter, not one good or bad day.', 'Your ratings are not shown to them by name; they see only their average.', 'Undo clears a rating; you can change answers until you submit.', 'Submit evaluation, then Confirm & submit. After that it can’t be changed.'] },
      { need: (me, f) => f.cohClosed, target: 'text:main.content p::No COH evaluation period, main.content .page-head', title: 'No review is open', body: 'There is no open Code of Honour quarter right now, so there is nobody to rate. When HR or a Director opens one, your colleagues are listed here.', placement: 'bottom' },
      { need: hrOrDirector, target: 'tab:Team overview', title: 'For HR and Directors', body: 'Team overview: who has been rated by how many, who hasn’t rated yet, and averages. Manage questions: the questions for each quarter (copy from an earlier one). Assigned raters: who rates whom. Settings: the quarter’s COH options.', placement: 'bottom' }
    ]
  },
  {
    id: 'kpi', version: 2, dept: 'performance', route: '/Performance/kpi', minutes: 6, level: 'intermediate',
    title: 'Rate and review KPIs',
    description: 'Rate yourself on your KPIs, and, as a supervisor, review your team’s ratings.',
    steps: [
      nav('KPI Management', 'KPI Management is in Performance.'),
      { target: 'btn:My KPIs', title: 'My KPIs: rate yourself', body: 'Your KPIs for the quarter, each with its weight and deadline. Open KPI Details, fill in the date you completed it and your self-rating (1–5), then submit.', placement: 'bottom',
        more: ['1 = far below target, 3 = met it, 5 = well above. Be honest; your supervisor compares it with what they saw.', 'Sent back? Read the message, change your rating or details, and submit again.'] },
      { need: dirLike, target: 'btn:Review KPIs', title: 'Review KPIs (supervisors)', body: 'Submissions from your team. Open one: read their self-assessment and give your rating (1–5). A new submission gets Approve Rating or Send Back with a message; reopening one already approved instead gives Just Re-rate or Reopen & Send Back.', placement: 'bottom' },
      { need: dirLike, target: 'main.content .table-wrap thead, main.content .table-wrap', title: 'Pending and approved', body: 'Submissions waiting for review, then approved KPIs with the self-rating, your rating and the final score.', placement: 'top' },
      { need: dirLike, target: 'btn:All employees', title: 'All employees (Directors and HR)', body: 'Everyone’s KPIs: how many are assigned, total weightage (should be 100) and how many wait for review. View KPIs to add, edit or delete one.', placement: 'bottom',
        more: ['KPI score = the weighted average of the approved ratings (out of 5), as a share of 5, then scaled to the quarter’s KPI weight. It shows once every KPI has an approved rating.'] }
    ]
  },
  {
    id: 'tms', version: 2, dept: 'performance', route: '/Performance/tms', minutes: 6, level: 'intermediate',
    title: 'Review TMS performance',
    description: 'How the TMS score is worked out, and how to choose and approve the tasks that count.',
    steps: [
      nav('TMS Performance', 'TMS Performance is in Performance. It scores how many task system (TMS) tasks were completed.'),
      { target: 'main.content .page-head .head-tools, main.content .page-head', title: 'Quarter', body: 'Pick the quarter.', placement: 'bottom' },
      { target: 'text:main.content .card::Your TMS score, main.content .table-wrap', title: 'How the score works', body: 'Score = completed counted tasks ÷ all counted tasks (cancelled ones left out) × the quarter’s TMS weight. Every task counts the same.', placement: 'bottom',
        more: ['Only the tasks chosen for you count, from the workspaces that are your job.', 'Tasks in super-private TMS workspaces never come to the PMS.'] },
      { need: dirLike, target: 'btn:Choose tasks', title: 'Choose tasks (Directors)', body: 'For each person, pick the workspaces that count, then tick their tasks for this quarter. “Tick all due this quarter” is a quick start; “Hide tasks used in another quarter” avoids counting a task twice.', placement: 'bottom' },
      { need: dirLike, target: 'btn:Refresh all from TMS', title: 'Refresh, then approve', body: 'Refresh fetches the latest results from TMS. When a person’s tasks are right, click Approve to fix their score for the quarter (Undo approval if needed).', placement: 'bottom' }
    ]
  },
  {
    id: 'final-approval', version: 2, dept: 'performance', route: '/Performance/approval', minutes: 5, level: 'advanced',
    title: 'Give final approval',
    description: 'Check every score is complete, finalize the quarter, and correct a result after.',
    steps: [
      nav('Final Approval', 'Final Approval is in Performance (Directors).'),
      { target: 'main.content input[aria-label="Search employee name"], main.content input[placeholder="Search employee name"]', title: 'Find someone', body: 'Search a name.', placement: 'bottom' },
      { target: 'main.content .table-wrap thead, main.content .table-wrap', title: 'Every score', body: 'COH, KPI, TMS and the total for each person, whether they are Ready, and when they were scored. Recalculate after any change upstream.', placement: 'bottom' },
      { target: 'btn:Export Excel', title: 'Export', body: 'Download the scores to Excel, for example to discuss bonuses.', placement: 'bottom' },
      { target: 'text:main.content .card::Before you finalize', title: 'Before you finalize', body: 'What still needs doing: missing COH reviews, KPIs not rated, TMS not approved. When it is clear, click Finalize quarter. Results are then locked and shown to staff.', placement: 'top',
        more: ['Found a mistake after finalizing? Request correction, write the reason (for example “KPI rating for one employee was entered wrongly”), fix it, and finalize again. History shows every revision.'] }
    ]
  },
  {
    id: 'one-to-one', version: 2, dept: 'performance', route: '/Performance/one-to-one', minutes: 6, level: 'intermediate',
    title: 'Record a one-to-one',
    description: 'Fill in the one-to-one form during the meeting and save or print it.',
    steps: [
      nav('One-to-One', 'One-to-One is in Performance.'),
      { target: 'main.content .page-head .head-tools, main.content .page-head', title: 'Quarter and search', body: 'Pick the quarter and search a name.', placement: 'bottom' },
      { target: 'btn:All', title: 'Saved or not', body: 'See everyone, or only those whose one-to-one is not saved yet.', placement: 'bottom' },
      { target: 'btn:Not saved', title: 'Open a person', body: 'Click a person to open their form. Name, position and IC come from HR details.', placement: 'bottom',
        more: ['Session: date, venue (pick or add one) and topic.', 'Leave taken this year and their Code of Honour marks are filled in for you.', 'Write-in boxes: self and superior rating /10, what is working, what is not working, behaviour, and the action agreed.', 'Recommendation for confirmation (for new staff) and the quarterly review, with who attended and acknowledged.'] },
      { target: null, title: 'Save, print or PDF', body: 'Click Save to keep what you typed: it does not save by itself. Print or Download PDF gives the copy to sign for the staff file.' }
    ]
  },

  // ---------- Staff Center ----------
  {
    id: 'announcements', version: 2, dept: 'staff', route: '/HR/announcements', minutes: 5, level: 'beginner',
    title: 'Read and post announcements',
    description: 'Read company news, and (HR and Directors) post one to the right people and check who has read it.',
    steps: [
      nav('Announcements', 'Announcements is in Staff Center. Company news, office closures and new rules are posted here.'),
      { target: 'tab:All', title: 'Unread and viewed', body: 'See all, only the ones you haven’t read, or the ones you have. A new one is also in your notifications bell.', placement: 'bottom' },
      { target: 'main.content input[placeholder^="Search title"], main.content input[placeholder="Search announcements"], input[aria-label="Search announcements"]', title: 'Search', body: 'Search a title, a word in the message, or who posted it.', placement: 'bottom' },
      { target: 'btn:Pinned, main.content .card', title: 'Open one', body: 'Pinned announcements stay at the top. Click one to read it and download its attachments. Opening it marks it as viewed.', placement: 'bottom' },
      { need: hrOrDirector, target: 'btn:+ Post announcement', title: 'Post one (HR and Directors)', body: 'Write a clear title (for example “Office closed on Friday”), the message, pick who it is for, and attach files if needed.', placement: 'bottom',
        more: ['Pin to top keeps it above newer ones until you unpin it.', 'After posting, open it: “Who has viewed it” lists who read it and who hasn’t; Remind tells those who haven’t.', 'Edit fixes a mistake. Delete asks for a reason (for example “Posted to the wrong team”) for the audit log.'],
        next: [{ sys: 'notify', text: 'Everyone it is for is told about it.', mock: ['New announcement', 'Office closed on Friday'] }] }
    ]
  },
  {
    id: 'attendance', version: 2, dept: 'staff', route: '/HR/attendance', minutes: 6, level: 'intermediate',
    title: 'Check attendance',
    description: 'Read the daily report, find late and absent staff, and set working days, holidays and the office location.',
    steps: [
      nav('Attendance', 'Attendance is in Staff Center (HR). Staff clock in and out from the PMS on their phone.'),
      { target: 'tab:Records', title: 'Records', body: 'Clock-ins for the dates you pick. The other tabs set working days, public holidays and the office.', placement: 'bottom' },
      { target: 'main.content .kpis', title: 'At a glance', body: 'Days present, late arrivals, absent or no clock-out, and hours worked for the dates picked.', placement: 'bottom' },
      { target: 'main.content input[aria-label^="Search by name"], main.content input[placeholder^="Search by name"], main.content input[type="search"]', title: 'Search and dates', body: 'Search a name or position, filter by department or status, and pick Today, This week, This month or Custom range (From and To, then Apply).', placement: 'bottom' },
      { target: 'main.content .table-wrap thead, main.content .table-wrap', title: 'Daily report', body: 'Each person: clock in → out, minutes worked, minutes late, absent or on leave, and the status. Open all shows everyone’s days.', placement: 'top',
        more: ['“How these are counted” at the bottom explains late and absent.', 'Hide rest days and holidays removes days nobody is expected to work.', 'Approved leave shows as leave, not absent.'] },
      { target: 'btn:Export to Excel', title: 'Export', body: 'Download the records to Excel, for payroll.', placement: 'bottom' },
      { target: 'tab:Office settings', title: 'Working days, holidays, office', body: 'Working days: each person’s rest days. Public holidays: add them for the year and who gets them (or paste a list). Office settings: the address, map position and allowed distance for clocking in.', placement: 'bottom' }
    ]
  },
  {
    id: 'applications', version: 2, dept: 'staff', route: '/HR/applications', minutes: 6, level: 'intermediate',
    title: 'Handle job applications',
    description: 'Read applications, move them through the stages, note calls, and reject with an email.',
    steps: [
      nav('Applications', 'Applications is in Staff Center (HR). Job applications from the online form arrive here.'),
      { target: 'main.content input[placeholder^="Search name"]', title: 'Search', body: 'Search a name, position, phone or IC.', placement: 'bottom' },
      { target: 'btn:All stages', title: 'Filter', body: 'Filter by stage (new, interview, offer…), position and month.', placement: 'bottom' },
      { target: 'main.content .table-wrap thead, main.content .table-wrap', title: 'Open one', body: 'Each row: ref, name, position, phone, when it was received and its stage. Click one to read it.', placement: 'top',
        more: ['Inside: every answer, their files (CV, IC), and earlier applications from the same person.', 'Move it to the next stage; some stages email the applicant for you (it shows “Email sent to the applicant”).', 'HR notes: for example “Called on 10 Dec, can attend next week”, then Save notes.', 'Reject: pick a reason and choose whether to send a rejection email. Reopen brings it back.'] },
      { target: 'btn:⚙ Settings, btn:Copy form link', title: 'Settings and form link', body: 'Settings has Edit the form, email settings (the emails sent at each stage) and importing older applications from Fillout. Copy form link gives the link to post on job sites.', placement: 'bottom' }
    ]
  },
  {
    id: 'salary-advance', need: hrSide, version: 2, dept: 'staff', route: '/HR/salary-advance', minutes: 6, level: 'intermediate',
    title: 'Approve a salary advance',
    description: 'Check a request against the SOP, approve or reject it, and get the form signed.',
    steps: [
      nav('Salary Advance', 'Salary Advance is in Staff Center. HR checks and approves the requests staff send.'),
      { target: 'tab:Requests', title: 'Requests', body: 'Requests from staff. Signature holds HR’s signature for the forms; Signature log shows when it was used.', placement: 'bottom' },
      { target: 'main.content input[placeholder="Search ref or name"]', title: 'Search', body: 'Search a reference or a name.', placement: 'bottom' },
      { target: 'main.content .table-wrap thead, main.content .table-wrap', title: 'All requests', body: 'Every request with when it was sent, the amount and its status.', placement: 'top' },
      { target: 'btn:Open', title: 'Open and decide', body: 'Open one: read the amount and reason. Check it against the Advance SOP (link at the top), then approve (you may approve a lower amount) or reject with HR’s reason.', placement: 'bottom',
        more: ['The SOP sets the limits: how much, how often, and how it is taken back from salary.', 'After approval the staff member signs the form (on screen or a signed paper copy). The fully signed copy appears on the request.'],
        next: [{ sys: 'notify', text: 'The staff member is told it was approved or rejected, with your reason.', mock: ['Salary advance approved', 'SA-0042 · RM 500'] }, { sys: 'pdf', text: 'The signed advance form is made as a PDF and kept with the request.', mock: ['SA-0042.pdf', 'Salary advance form'] }] }
    ]
  },
  {
    id: 'raise-complaint', version: 2, dept: 'staff', route: '/HR/raise-complaint', minutes: 4, level: 'beginner',
    title: 'Raise a complaint to HR',
    description: 'Tell HR about a problem in confidence, with evidence, and follow their replies.',
    steps: [
      nav('Raise a Complaint', 'Raise a Complaint is in Staff Center. Only HR sees what you send.'),
      { target: '#cSubj', title: 'Subject', body: 'One line, for example “Unfair shift changes without notice”.', placement: 'bottom' },
      { target: '#cDet', title: 'What happened', body: 'What happened, when, where and who was involved. Facts help HR act: dates, times, what was said.', placement: 'bottom',
        more: ['Add photos or documents (screenshots of messages, rosters) below the details.'] },
      { target: 'btn:Send to HR', title: 'Send to HR', body: 'Send it when you are ready.', placement: 'top',
        next: [{ sys: 'notify', text: 'HR is told about your complaint.', mock: ['New complaint', 'CP-0019'] }] },
      { target: 'btn:My complaints', title: 'My complaints', body: 'Your complaints and their status. Open one and use Chat to talk with HR; you’ll see HR’s closing note when it is resolved.', placement: 'bottom' }
    ]
  },
  {
    id: 'staff-complaints', version: 2, dept: 'staff', route: '/HR/staff-complaints', minutes: 5, level: 'intermediate',
    title: 'Handle staff complaints',
    description: 'Read, reply, keep private notes and close a complaint with a note the sender sees.',
    steps: [
      nav('Staff Complaints', 'Staff Complaints is in Staff Center. Only HR has it.'),
      { target: 'input[aria-label="Search ref, name or subject"], main.content input[placeholder="Search ref, name or subject"]', title: 'Search', body: 'Search a reference, name or subject.', placement: 'bottom' },
      { target: 'main.content .table-wrap thead, main.content .table-wrap', title: 'Open one', body: 'Each row: ref, date, from, subject and status. Click Open.', placement: 'top',
        more: ['Details: what they wrote and their files.', 'Chat: reply to the sender; they see it in My complaints.', 'HR notes: only HR sees these, for example “Spoke to the supervisor on 5 Nov”.', 'Close complaint with a closing note the sender sees, for example “We spoke to the supervisor and changed the roster from next week.”'] }
    ]
  },
  {
    id: 'director-complaints', version: 2, dept: 'staff', route: '/HR/director-complaints', minutes: 4, level: 'intermediate',
    title: 'Handle complaints to Directors',
    description: 'Complaints sent to the Directors: read, reply and close them.',
    steps: [
      nav('Director Complaints', 'Director Complaints is in Staff Center (Directors). Complaints about HR, or meant for Directors, come here.'),
      { target: 'main.content input[placeholder="Search ref, name or subject"]', title: 'Search', body: 'Search a reference, name or subject.', placement: 'bottom' },
      { target: 'main.content .table-wrap thead, main.content .table-wrap', title: 'Open one', body: 'Open a complaint to read it. Reply in Chat, keep private notes, then close it with a note the sender sees.', placement: 'top' }
    ]
  },
  {
    id: 'sops', version: 2, dept: 'staff', route: '/HR/sops', minutes: 3, level: 'beginner',
    title: 'Read the SOPs',
    description: 'Find the standard operating procedures for your job and confirm you have read them.',
    steps: [
      nav('SOPs', 'SOPs is in Staff Center. SOPs say how each job is done at Widebed.'),
      { target: 'main.content input[placeholder="Search SOPs"], input[aria-label="Search SOPs"]', title: 'Search', body: 'Search an SOP by its title, for example “check-in” or “advance”.', placement: 'bottom' },
      { target: null, title: 'Open an SOP', body: 'Open an SOP to read its numbered steps and any attached documents (view or download). The Change log at the bottom shows what was changed and when.',
        more: ['Everyone can read and download; only HR and Directors can edit, and every change is logged with a reason.'] }
    ]
  },
  {
    id: 'onboarding', version: 2, dept: 'staff', route: '/Playbook/onboarding', minutes: 5, level: 'beginner',
    title: 'Use the onboarding checklist',
    description: 'Your first days at Widebed: what to do, who to ask, and the PMS walkthrough for your role.',
    steps: [
      nav('Onboarding', 'Onboarding is in Staff Center. Start here in your first week.'),
      { target: 'tab:Checklist', title: 'Checklist', body: 'Your onboarding steps: before day 1, day 1 and week 1. Tick each one as you finish it.', placement: 'bottom' },
      { target: 'text:main.content .card::Your progress', title: 'Your progress', body: 'How many of the checklist items you have done. HR can see it too.', placement: 'bottom' },
      { target: 'tab:Who to ask', title: 'Who to ask', body: 'Which team to ask for what, and the accounts and tools to request on day 1.', placement: 'bottom',
        more: ['Other tabs along the top: How Widebed works (the business in short), PMS walkthrough (the pages your role uses, step by step), FAQ and Glossary (common questions and the words we use, like OTA, COH, TMS…).', 'HR and Directors can add items, stages, teams and questions here.'] }
    ]
  },

  // ---------- Company Settings ----------
  {
    id: 'roles', version: 2, dept: 'settings', route: '/Settings/roles', minutes: 5, level: 'advanced',
    title: 'Set up roles',
    description: 'Decide which pages each role opens, create a new role, and change one safely.',
    steps: [
      nav('Roles', 'Roles is in Company Settings. A role is a set of pages, for example Accounting or Maintenance.'),
      { target: 'main.content .table-wrap thead, main.content .table-wrap', title: 'Every role', body: 'Each role and the pages it opens by default. Edit changes them; Disable stops new accounts using it.', placement: 'bottom',
        more: ['Changing a role changes the pages of everyone with it, so check who has the role first (Staff Accounts, filter by role).'] },
      { target: 'btn:+ Create role', title: 'Click + Create role', body: 'This opens the role form. Next opens it for you.', placement: 'bottom', clickOnNext: true },
      form('Role details', 'Name the role and tick the pages it opens. Staff Accounts can still add or remove pages per person.'),
      { target: FOOT, title: 'Save', body: 'Save the role. It can then be picked when adding staff. The change is in the audit log.', placement: 'top' }
    ]
  },
  {
    id: 'brand-logos', version: 2, dept: 'settings', route: '/Settings/brand-logos', minutes: 3, level: 'beginner',
    title: 'Change the brand logos',
    description: 'The logos on statements, receipts and the PMS, and how to check them.',
    steps: [
      nav('Brand Logos', 'Brand Logos is in Company Settings.'),
      { target: 'text:main.content .card::Logo on light background', title: 'Logo on a light background', body: 'Used on white documents such as owner statements, invoices and receipts. Upload a new file to replace it.', placement: 'bottom',
        more: ['Use a PNG or SVG with a transparent background, wide rather than tall.'] },
      { target: 'text:main.content .card::Logo on dark background', title: 'Logo on a dark background', body: 'Used in dark mode.', placement: 'bottom' },
      { target: 'text:main.content .card::How it looks', title: 'Check how it looks', body: 'A preview of a statement PDF with the logo. Check it is sharp and not squashed before you leave.', placement: 'top' }
    ]
  },
  {
    id: 'audit-log', version: 2, dept: 'settings', route: '/Settings/audit-log', minutes: 4, level: 'intermediate',
    title: 'Check the audit log',
    description: 'Find who changed what and when, with the reason they gave.',
    steps: [
      nav('Audit Log', 'Audit Log is in Company Settings. Important changes (fees, statements, roles, deletions) are recorded here and can’t be edited.'),
      { target: 'main.content .toolbar', title: 'Search and filter', body: 'Search a name, record (for example a unit code or ref) or word, and pick an Area.', placement: 'bottom' },
      { target: 'main.content .table-wrap thead, main.content .table-wrap', title: 'Newest first', body: 'Each row shows when, who, the action, the record, what changed and the reason they typed.', placement: 'top',
        more: ['That is why many forms ask “Reason for the change”: it is shown here.'] },
      { target: 'btn:Load older entries', title: 'Older entries', body: 'Load more, further back in time.', placement: 'top' }
    ]
  }
];
