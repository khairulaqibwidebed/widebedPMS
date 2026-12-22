// Tutorial Guide (14 Dec 2026, Phase 1): every tutorial is data. The walkthrough engine (stores/tour.js,
// components/tour/TourOverlay.vue) plays any tutorial from this list, so adding one = adding one object here.
//
// Tutorial fields
//   id          stable key: it is the progress key in tutorialProgress/{uid}. Never rename a live one.
//   version     bump when the steps change a lot: unfinished progress then starts again (finished stays finished)
//   dept        a DEPARTMENTS id below (the sidebar groups in nav.js, plus Getting Started)
//   route       the page the tutorial is about. Who sees the tutorial = who may open this route (canOpen in lib/access.js)
//   minutes, level ('beginner' | 'intermediate' | 'advanced'), title, description
//   steps       in order. Each step:
//     target       a CSS selector for the element to highlight ("a, b": a if it is on screen, else b), or a list
//                  of selectors to light up together (one box around them). A form control lights up its whole field.
//                  'nav:<sidebar label>' for a sidebar item, or null for a card in the middle of the screen
//     route        optional: the page to open first. Default: the tutorial's route (none for 'nav:' steps)
//     title, body  what the tooltip says; tip (optional) a grey hint underneath; image (optional) a picture url
//     placement    optional preferred side: 'top' | 'bottom' | 'left' | 'right' (it flips when there's no room)
//     clickOnNext  Next also clicks the highlighted element (opens a form or goes to the next page for the person)
//     more         ['…', '…'] the "Learn more" points under the step
//     example      { title, table?: { columns, rows }, image?, notes?: [[name, meaning]], files?: [{ href, name, label }] }
//                  "See an example". Example files and pictures are made up and live in public/tutorials/examples.
//     next         [{ sys: 'pms'|'tms'|'drive'|'notify'|'sheet'|'pdf'|'whatsapp', text, mock?: [a, b] }] "What happens next";
//                  mock: tms [column, card title] · drive [folder, folder, …] · others [heading, line]
//     stay         stay on the page an earlier Next opened (a link: one master file, one record); Back returns to it
//     closeOnBack  the first step inside a popup an earlier clickOnNext opened (a tutorial left there resumes at that
//                  clickOnNext step). The popup itself closes on Back past that step, on exit, and on a new tutorial.
// The last step never clicks anything: the person saves or sends their own work.
//
// Selectors: prefer data-tour="…" attributes (added next to the buttons they name) and stable ids / aria-labels.

import { PAGE_TUTORIALS } from './tutorials-pages.js';

export const DEPARTMENTS = [
  { id: 'start', label: 'Getting Started', icon: 'dashboard' },
  { id: 'self', label: 'Self Service', icon: 'userCircle' },
  { id: 'portfolio', label: 'Portfolio', icon: 'layers' },
  { id: 'sales', label: 'Sales & Leasing', icon: 'handshake' },
  { id: 'siteops', label: 'Site Ops', icon: 'wrench' },
  { id: 'accounting', label: 'Accounting', icon: 'calculator' },
  { id: 'performance', label: 'Performance', icon: 'chart' },
  { id: 'staff', label: 'Staff Center', icon: 'idCard' },
  { id: 'settings', label: 'Company Settings', icon: 'settings' }
];

export const LEVELS = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' };

// Between 601 and 860px there is no Search button to point at (AppShell.vue hides the top bar's, and the phone tab bar
// starts at 600px): the step is left out. KEEP IN STEP with those two widths.
const hasSearchButton = () => typeof window === 'undefined' || !window.matchMedia('(min-width: 601px) and (max-width: 860px)').matches;

const CORE = [
  {
    id: 'dashboard-tour', version: 2, dept: 'start', route: '/Dashboard', minutes: 4, level: 'beginner',
    title: 'Find your way around the PMS',
    description: 'The sidebar, search, notifications and your account menu: everything you need on day one.',
    steps: [
      { target: 'nav:Dashboard', title: 'Your Dashboard', body: 'Dashboard is your home page. It opens after you sign in and shows the numbers for your role.' },
      { target: 'main.content .page-head', title: 'Your numbers at a glance', body: 'The heading shows whose dashboard this is. Some dashboards let you pick a property and a month on the right.', placement: 'bottom' },
      { target: 'aside.sidebar nav, aside.sidebar', title: 'The sidebar', body: 'Every page you can open, grouped by department (Self Service, Sales, Site Ops, Accounting…). Click a group to open or close it. You only see the pages your role has.', placement: 'right',
        more: ['Missing a page you need? Ask your manager or HR to add it to your account.', 'Collapse sidebar at the bottom gives more room.'] },
      { need: hasSearchButton, target: '.topbar .search-btn, .tabbar button.tab-it', title: 'Find any page fast', body: 'Search (Ctrl K) opens a list of every page you can use. Type a few letters and press Enter.', placement: 'bottom' },
      { target: '.topbar .notification-bell', title: 'Notifications', body: 'The bell shows new notifications: a ticket tagged to you, a claim approved, a new announcement. Click one to open what it is about.', placement: 'bottom' },
      { target: '.topbar .user-id', title: 'Your account', body: 'Profile & Appearance (your photo, light or dark mode), Refresh saved data (if something looks out of date) and Log out are in this menu.', placement: 'bottom' },
      { target: 'nav:Tutorial Guide', title: 'Come back any time', body: 'Tutorial Guide is in Staff Center. Your progress is saved, so you can stop and continue later. Start with the tutorials for your department.' }
    ]
  },
  {
    id: 'submit-claim', version: 3, dept: 'self', route: '/Claims', minutes: 7, level: 'beginner',
    title: 'Submit a claim',
    description: 'Claim back money you spent for the company: your payment details, one card per expense, the receipt and e-Invoice, and how it gets paid.',
    steps: [
      { target: 'nav:My Claims', title: 'Open My Claims', body: 'My Claims is in Self Service in your sidebar. Every claim you send is listed here with its status, from Sent to Paid.' },
      { target: 'main.content .table-wrap thead, main.content .card', title: 'Your claims and their status', body: 'Each row is one claim: its reference, the date you spent it, what it was for, the amount and where it is now. Click Open on a row to see its progress.', placement: 'bottom',
        more: ['Sent: Finance has it but has not opened it yet.', 'Pending: Finance has opened it and will pay it or turn it down.', 'Paid: the money has been sent. Open it to see the proof of payment.', 'Not approved: open it to read why. Fix the problem and send a new claim.', 'Waiting for Director: shown first when Director approval is switched on.', 'In a payment group: Finance will pay it together with your other claims.'] },
      { target: '[data-tour="claims-new"]', title: 'Click New claim', body: 'This opens the claim form. Next opens it for you.', placement: 'bottom', clickOnNext: true },
      { target: 'form[aria-label="New claim"] .claim-steps, form[aria-label="New claim"] .payrow', title: 'Your payment details', body: 'Your first claim has two stages: 1. Payment details, then 2. Expenses. After that your details are remembered and shown as one line at the top; click Edit there to change them.', closeOnBack: true, placement: 'right',
        more: ['Got a draft saved? “Continue draft” at the top brings it back; Discard clears it.'] },
      { target: 'form[aria-label="New claim"] > div > .grid2, form[aria-label="New claim"] .claim-steps .ss-card:nth-child(1), form[aria-label="New claim"] .payrow', title: 'Company, I/C and bank', body: 'Pick the company you work under, then your I/C no., the account holder name, bank name (for example Maybank) and account number, exactly as on your bank account. Finance pays into this account.', placement: 'right',
        more: ['A wrong account number means the payment bounces and is delayed. Check it twice.'] },
      { target: 'form[aria-label="New claim"] .claim-steps .ss-card:nth-child(2), form[aria-label="New claim"] .payrow', title: 'Then 2. Expenses', body: 'When your details are filled in, click Save and continue at the bottom to go to 2. Expenses. Next opens it now so you can see it. (Details saved before? You are on the expenses already.)', placement: 'bottom', clickOnNext: true,
        more: ['Save draft keeps the claim on your account (only you see it) so you can finish later.'] },
      { target: 'form[aria-label="New claim"] .ex.open .ex-sec:nth-of-type(1)', title: '1. What was bought', body: 'Each receipt is one expense card. Fill in the date you spent it, the amount in RM exactly as on the receipt (for example 45.50), what was bought, and the business reason. The date can’t be in the future.', placement: 'right',
        more: ['Unit no. (optional): the unit it was for, or HQ for the office.', 'Cost of owner / tenant (optional): pick Owner or Tenant if one of them should pay it back, for example a repair they are charged for, or 1WSS if the company bears it.', 'Good purpose: “Grab from office to DM 21-08 for the handover”. Not enough: “Grab”.'] },
      { target: 'form[aria-label="New claim"] .ex.open .ex-sec:nth-of-type(2)', title: '2. Supplier', body: 'Who you paid: pick a supplier used before or type a new name. Then say if they are local or foreign, and type the invoice or receipt number printed on it.', placement: 'right' },
      { target: 'form[aria-label="New claim"] .ex.open .ex-sec:nth-of-type(3)', title: '3. Documents', body: 'Attach a clear photo or PDF of the receipt. Then say if there is an e-Invoice. If Yes: whose name it is under, its date, the supplier’s TIN (optional) and the e-Invoice file.', placement: 'right',
        more: ['An e-Invoice is the official LHDN invoice the supplier sends. Ask for it under the company name when you can.', 'Photos and PDFs both work, and you can add several files.'],
        example: { title: 'A receipt Finance can accept (made-up example)', image: 'tutorials/examples/receipt-EXAMPLE.svg',
          notes: [['Must show', 'the date, the total paid, who was paid and what it was for'], ['Not enough', 'a bank statement line on its own, or a blurry photo']] } },
      { target: ['text:form[aria-label="New claim"] button::+ Add expense', 'form[aria-label="New claim"] .total'], title: 'More receipts? + Add expense', body: 'Several receipts for one trip go in the same claim: click + Add expense for each one. Click a card’s title to open or close it. The total of all expenses is shown here.', placement: 'right' },
      { target: 'form[aria-label="New claim"] .modal-foot', title: 'Send claim', body: 'When every expense card is complete and each receipt is attached, click Send claim. Finance sees it under Accounting › Staff Claims.', placement: 'top',
        more: ['Finance checks the receipt, pays and adds the proof of payment. A Director approves first when that is switched on.', 'Changed your mind? Open the claim and click Withdraw. Not possible once it is paid or in a payment group.'],
        next: [{ sys: 'drive', text: 'The receipts are saved in the company Google Drive, in the claim’s folder.', mock: ['Widebed Drive', 'Claims', 'CL-0412', 'Receipt'] },
          { sys: 'notify', text: 'Finance (everyone who can edit claims) is told about the new claim.', mock: ['New claim', 'RM 45.50'] },
          { sys: 'notify', text: 'You are told when it is approved, rejected or paid.', mock: ['Claim paid', 'CL-0412 · RM 45.50'] }] }
    ]
  },
  {
    id: 'offline-booking', version: 2, dept: 'portfolio', route: '/Portfolio/bookings', minutes: 8, level: 'beginner',
    title: 'Add an offline booking',
    description: 'Log a walk-in or returning tenant step by step: tenant, stay, rent, invoice, payment and handover.',
    steps: [
      { target: 'nav:Bookings', title: 'Open Bookings', body: 'Bookings is in Portfolio in your sidebar. Every booking, from eZee or entered here, is listed on this page.' },
      { target: 'input[aria-label="Search booking"]', title: 'Check it isn’t booked already', body: 'Search the tenant’s name, phone or the unit first, so the same booking isn’t entered twice.', placement: 'bottom',
        more: ['Bookings from Booking.com, Airbnb and other OTAs come in through the eZee upload. Enter only bookings that are not in eZee, such as walk-ins, direct WhatsApp bookings and returning tenants.'] },
      { target: '[data-tour="bookings-new"]', title: 'Click New booking', body: 'This opens the Reservation Lodgment Form on its own page. Next opens it for you.', placement: 'bottom', clickOnNext: true },
      { target: '.step-strip', route: '/Portfolio/bookings/new', title: 'The steps, in order', body: 'Tenant → Stay → Rent & deposit → Review & save. The rental status you pick adds more: Unpaid adds Invoice; Paid adds Payment and Handover. Each step shows a tick when it is complete, and you can jump back to any step.', placement: 'bottom',
        more: ['The form saves a draft as you go. If you leave, your answers are still here next time; “Discard draft” clears them.', 'A red mark on a step tells you what is missing there.'] },
      { target: '.rf-body', route: '/Portfolio/bookings/new', title: '1. Tenant', body: 'Name, phone and IC or passport are required; add email, nationality and gender too. More than one tenant? Add co-tenants, each with their name, phone and IC.', placement: 'right',
        more: ['Type names exactly as on the IC or passport. They are printed on the invoice and agreement.', 'A tenant who stayed before is found as you type. Pick them to fill everything in.'] },
      { target: '.rf-body', route: '/Portfolio/bookings/new', title: '2. Stay', body: 'Pick the property and unit, the type of rent (daily, monthly…), and the check-in and check-out dates. A clash with another booking on that unit is shown here before you can go on.', placement: 'right',
        more: ['Several units for one group? Add more units, even in another property, in the same booking.', 'Check-out can’t be before check-in. Nights are worked out for you.'] },
      { target: '.rf-body', route: '/Portfolio/bookings/new', title: '3. Rent & deposit', body: 'Booking source (walk-in, agent…), the sales person, the rental status and, for long stays, the monthly rent. Booked through an agent? Pick the agent and type their commission.', placement: 'right',
        more: ['The agent must be in the Agent Database first (Sales & Leasing › Agent Database).', 'The deposit and fees set for the property are filled in; change them only if this tenant agreed different terms.'] },
      { target: '.rf-body', route: '/Portfolio/bookings/new', title: 'Invoice or Payment', body: 'Unpaid: Invoice shows what the tenant will be billed, and the booking is saved as awaiting payment. Paid: in Payment, enter the amount, how they paid, what it was for, and attach the receipt or bank slip.', placement: 'right',
        more: ['Paid later? Open the booking in Bookings and click Continue to payment.', 'OTA bookings don’t need a receipt.'],
        example: { title: 'Proof of payment (made-up example)', image: 'tutorials/examples/transfer-slip-EXAMPLE.svg',
          files: [{ href: 'templates/rental-submission.pdf', name: 'rental-submission.pdf', label: 'Rental submission form (PDF)' }] } },
      { target: '.rf-body', route: '/Portfolio/bookings/new', title: 'Handover (paid bookings)', body: 'The door passcodes for the stay. If you enter a main or next door passcode, give it an expiry date too, so it stops working when the stay ends.', placement: 'right' },
      { target: '.bottom-actions', route: '/Portfolio/bookings/new', title: 'Review & save', body: 'Next moves through the steps. The last step lists everything; read it once, then click Save booking (Save & download invoice when unpaid).', placement: 'top',
        next: [{ sys: 'pms', text: 'The booking appears in Bookings, marked “Not in eZee yet” until its eZee reservation number is added.', mock: ['Bookings', 'DM 21-08 · Not in eZee yet'] },
          { sys: 'drive', text: 'Files you attach are saved in the company Google Drive, in the booking’s folder.', mock: ['Widebed Drive', 'Offline Payments', 'Nov 2026', 'DM 21-08'] },
          { sys: 'notify', text: 'Finance and Directors are told about the new offline booking.', mock: ['New offline booking', 'DM 21-08 · 1 Nov – 1 Dec 2026'] },
          { sys: 'pms', text: 'The tenant is saved as a customer, so next time they are found as you type.' }] }
    ]
  },
  {
    id: 'tenant-lead', need: me => me.role === 'director' || me.role === 'branchDirector', version: 2, dept: 'sales', route: '/Operations/offline-inquiries', minutes: 6, level: 'beginner',
    title: 'Log and follow up a tenant lead',
    description: 'Log a walk-in or phone inquiry, assign it, follow it up, and turn it into a booking when they pay.',
    steps: [
      { target: 'nav:Tenant Leads', title: 'Open Tenant Leads', body: 'Tenant Leads is in Sales & Leasing in your sidebar. Every offline inquiry (walk-in, phone, WhatsApp) is tracked here until it becomes a booking or is dropped.' },
      { target: 'input[aria-label="Search tenant leads"]', title: 'Search first', body: 'Search the name, phone or what they are looking for, in case the inquiry is already logged.', placement: 'bottom' },
      { target: '[data-tour="leads-list"]', title: 'The list', body: 'Each inquiry with its number, what they want, the source, who it is assigned to, its status, when it came in and when we reached out.', placement: 'bottom',
        more: ['New: just logged, not followed up yet.', 'Considering: interested but hasn’t decided.', 'Interested (Pending payment): agreed, waiting for payment.', 'Booked: paid and turned into a booking.', 'Uninterested: not going ahead (kept for the record).'] },
      { target: '[data-tour="leads-new"]', title: 'Click Log inquiry', body: 'This opens the inquiry form. Next opens it for you.', placement: 'bottom', clickOnNext: true },
      { target: ['#lName', '#lPhone', '#lEmail'], title: 'Customer', body: 'Step 1 of 3. Their name and phone (needed to follow up), and email if they gave it. A returning tenant is found as you type.', closeOnBack: true, placement: 'left',
        more: ['Contact details are hidden from roles that don’t need them; Directors, Branch Directors and Finance see all.'] },
      { target: 'aside[aria-label="Log inquiry"] .drawer-foot .btn-primary', title: 'Next step', body: 'Next moves to the enquiry step. Next clicks it for you.', placement: 'top', clickOnNext: true },
      { target: '#lLooking', title: 'Inquiry', body: 'Step 2 of 3. What they are looking for (for example “Monthly rental, 2 bedrooms, Ampang”), the property if they named one, their budget, when they want to view, and the source (walk-in, phone, Facebook…).', placement: 'left' },
      { target: 'aside[aria-label="Log inquiry"] .drawer-foot .btn-primary', title: 'Next step', body: 'Next moves to the follow-up step. Next clicks it for you.', placement: 'top', clickOnNext: true },
      { target: 'text:aside[aria-label="Log inquiry"] h2::Status', title: 'Assign, status and note', body: 'Step 3 of 3. Pick the Operations member who will follow it up, set the status, and add a note such as “Walked in, wants to view this weekend”.', placement: 'left' },
      { target: 'aside[aria-label="Log inquiry"] .drawer-foot', title: 'Save', body: 'Click Save and assign. The assigned person sees it in their list.', placement: 'top',
        more: ['Follow up: open the inquiry, change its status and write a follow-up note after every call or viewing (for example “Viewing booked for Saturday”). The history keeps every update.', 'When they pay: open it and click Create booking. It saves them as a tenant and opens the booking form already filled in.', 'Once keyed into eZee, add the eZee reservation number on the inquiry.'],
        next: [{ sys: 'notify', text: 'The assigned Operations member is told about the new lead.', mock: ['New tenant lead', 'Monthly rental, 2 bedrooms, Ampang'] }, { sys: 'pms', text: 'Create booking turns it into a booking in Portfolio › Bookings and marks it Booked.' }] }
    ]
  },
  {
    id: 'raise-ticket', version: 2, dept: 'siteops', route: '/Operations/issues', minutes: 6, level: 'beginner',
    title: 'Report an issue',
    description: 'Raise a ticket for a problem at a unit or in the office, with the right details, tags and photos.',
    steps: [
      { target: 'nav:Issues', title: 'Open Issues', body: 'Issues is at the top of your sidebar. Everyone can raise a ticket here: a broken aircon, a leak, a guest complaint, an office problem.' },
      { target: 'main.content .kpis', title: 'Open, in progress and done', body: 'These counts show the tickets you can see. Click one to filter the list.', placement: 'bottom',
        more: ['Open: raised, nobody working on it yet. In progress: a tagged team is on it. Completed this month: done; they lock and archive at month-end.'] },
      { target: '[data-tour="issues-raise"]', title: 'Click Raise a ticket', body: 'This opens the ticket form. Next opens it for you.', placement: 'bottom', clickOnNext: true },
      { target: 'form[aria-label="Raise a ticket"] .type-pick', title: 'On-site or office', body: 'On-site: a problem at a unit (tenant, owner or housekeeping). It asks for the property and unit. Office: the HQ office, staff or company matters, with no unit.', closeOnBack: true, placement: 'right',
        more: ['On-site tickets go to the task system for the maintenance team; office tickets stay in the PMS.'] },
      { target: '#rTitle', title: 'A clear title', body: 'One line that says what is wrong and where, for example “Aircond leaking in master bedroom”.', placement: 'right',
        more: ['Good: “Water heater not working, bathroom 2”. Not enough: “Problem”.'] },
      { target: ['#rProp', '#rUnit', '#rArea'], title: 'Property, unit and area', body: 'Pick the property (as named on its task system board), the unit and the area (bedroom, kitchen…). On-site tickets only.', placement: 'right' },
      { target: '#rBody', title: 'What happened', body: 'Describe the problem, when it started, what you have tried, and whether a guest is staying. Add the people involved if it helps.', placement: 'right',
        more: ['Say if it is urgent (no water, no power, guest checking in today).'] },
      { target: 'text:form[aria-label="Raise a ticket"] .field::Tag the roles', title: 'Tag the roles', body: 'Tag the departments who should handle it, for example Maintenance for a repair or IT for a laptop. Only they (and Directors) are told.', placement: 'right' },
      { target: 'text:form[aria-label="Raise a ticket"] .field::Files', title: 'Photos and videos', body: 'Add photos or a short video of the problem. They help the team bring the right parts the first time.', placement: 'right' },
      { target: 'form[aria-label="Raise a ticket"] .modal-foot', title: 'Raise ticket', body: 'Click Raise ticket. Follow it in the list; the team replies in the ticket’s conversation.', placement: 'top',
        next: [{ sys: 'notify', text: 'The roles you tagged are told about the new ticket.', mock: ['New ticket T-0815', 'Aircon leaking in master bedroom'] },
          { sys: 'tms', text: 'An on-site ticket becomes a card in the task system’s Maintenance workspace. Comments and photos are added to the card.', mock: ['TO DO', 'DM 07-10 · Aircon leaking in master bedroom'] },
          { sys: 'drive', text: 'Photos are saved in the unit’s Maintenance folder in Owner Files on Google Drive.', mock: ['Owner Files', 'DM', '07-10', 'Maintenance'] }] }
    ]
  },
  {
    id: 'ezee-upload', version: 2, dept: 'accounting', route: '/Finance/upload', minutes: 7, level: 'intermediate',
    title: 'Upload the monthly eZee report',
    description: 'Export the right eZee report, upload it for the right property and month, check the preview, then save.',
    steps: [
      { target: 'nav:eZee Upload', title: 'Open eZee Upload', body: 'eZee Upload is the first page in Accounting, because month-end starts here: owner statements are built from these bookings.' },
      { target: null, title: 'Before you start: export from eZee', body: 'In eZee, export the Detail Revenue report (Reservation report) for the month, as CSV or Excel. Don’t change, delete or rename any column.',
        more: ['One file per eZee account. A file with several properties is fine: use Multi-Property.', 'Export by check-out date for the whole month (1st to last day).'] },
      { target: 'main.content .page-head .head-tools', title: 'Pick the property and month', body: 'Choose the property (or Multi-Property for a report with several) and the month. The month is the month the stays end in: a stay from 28 Nov to 3 Dec belongs to December.', placement: 'bottom',
        more: ['Uploading the same month again replaces that month’s eZee bookings; the page shows how many will be replaced before you save.'] },
      { target: '.dropzone', title: 'Drop in the file', body: 'Drag the eZee report (.csv or .xlsx) here, or click Choose file. Accounting’s Rental Income Statement for a past month works too, as a reference.', placement: 'right',
        more: ['The file must have these columns: Reservation No, Source, Arrival, Dept., Nights, Room, Rate Type, All Room Charges (RM) (Exclusive of Tax) and Total (RM) (Inclusive of Tax). If one is missing, the page names it.', 'Room must be the unit code, for example “DM 07-10”. A row with only a room type and no unit number is read as cancelled.', 'Guest names are kept private, stored apart from the booking.'],
        example: { title: 'eZee Detail Revenue report (made-up example, first columns)',
          table: { columns: ['Reservation No', 'Source', 'Arrival', 'Dept.', 'Nights', 'Room', 'Rate Type', 'All Room Charges (RM) (Exclusive of Tax)', 'Total (RM) (Inclusive of Tax)'],
            rows: [['DMRS100231', 'Booking.com', '02/11/2026', '05/11/2026', '3', 'DM 07-10', 'Daily', '480.00', '608.40'],
              ['DMRS100238', 'Airbnb', '04/11/2026', '11/11/2026', '7', 'DM 12-03', 'Weekly', '1050.00', '1214.00'],
              ['DMRS100244', 'Walk In', '01/11/2026', '01/12/2026', '30', 'DM 21-08', 'Monthly', '2400.00', '2672.00'],
              ['DMRS100250', 'Agoda', '09/11/2026', '10/11/2026', '1', 'Studio Deluxe', 'Daily', '0.00', '0.00']] },
          notes: [['Room', '“DM 07-10” = property DM, unit 07-10. “Studio Deluxe” has no unit number, so that row counts as cancelled.'], ['Dept.', 'Check-out date. It decides the month the booking belongs to.'], ['Source', 'Booking.com, Airbnb, Agoda… used to work out the OTA commission.'], ['Total (RM)', 'What the guest paid, tax included.']],
          files: [{ href: 'tutorials/examples/ezee-detail-revenue-EXAMPLE.csv', name: 'ezee-detail-revenue-EXAMPLE.csv', label: 'Download this example (.csv)' }] } },
      { target: null, title: 'Check the preview', body: 'The page reads the file, matches each building to a property and each room to a unit, and shows every row to be saved. Check the totals and that each building goes to the right property.',
        more: ['Wrong property? Click Change where they go.', 'Units in the file that the PMS doesn’t know are listed; Set up the new units adds them.', 'Bookings entered by hand that match an eZee reservation are linked, so they are not counted twice.'] },
      { target: null, title: 'Save to the PMS', body: 'Click Save to the PMS (or Save as reference for an Accounting statement). Then Open Month-end payout to build the statements.',
        next: [{ sys: 'pms', text: 'The bookings are saved under Portfolio › Bookings for that property and month.', mock: ['Bookings · Nov 2026', '3 active, 1 cancelled'] },
          { sys: 'pms', text: 'Owner Payouts uses them to make each unit’s statement for the month.', mock: ['Owner Payouts', 'DM 07-10 · RM 608.40 income'] }] },
      { target: 'text:main.content .card::Previous uploads, text:main.content h2::Previous uploads', title: 'Previous uploads', body: 'Every file uploaded, its month, how many bookings and units, and who uploaded it. Use it to check a month was done.', placement: 'top' }
    ]
  },
  {
    id: 'my-performance', version: 2, dept: 'performance', route: '/Performance/my', minutes: 5, level: 'beginner',
    title: 'Check my performance',
    description: 'How your quarter score is made of COH, KPI and TMS, and what you need to do for each.',
    steps: [
      { target: 'nav:My Performance', title: 'Open My Performance', body: 'My Performance is the first page in Performance. Everyone has it.' },
      { target: 'main.content .page-head .head-tools select, main.content .page-head', title: 'Pick a quarter', body: 'Choose the quarter you want to see. The latest one opens first. Results show once the quarter is finalized.', placement: 'bottom' },
      { target: 'main.content .kpis, main.content > .card', title: 'Your score', body: 'Overall is out of 100: your COH, KPI and TMS scores added up, using the quarter’s weights (usually COH 30, KPI 40, TMS 30). If you are not in this quarter, a note here says so.', placement: 'bottom',
        more: ['COH (Code of Honour): the average rating your colleagues gave you, out of 5, scaled to the COH weight. Too few ratings shows “Not enough evaluations yet”.', 'KPI: each KPI’s approved rating (1–5) times its weight.', 'TMS: tasks completed on time in the task system, out of the tasks counted for you.'] },
      { target: null, title: 'What you need to do each quarter', body: '1 Rate your colleagues in COH Reviews. 2 Rate yourself on each KPI in KPI Management, with the date you finished it. 3 Keep your TMS tasks up to date and close them on time.',
        more: ['Your supervisor reviews your KPI self-rating and approves, re-rates or sends it back with a message.', 'A Director or HR has a one-to-one with you during the quarter.'] }
    ]
  },
  {
    id: 'add-staff', version: 2, dept: 'settings', route: '/Settings/staff', minutes: 6, level: 'intermediate',
    title: 'Add a staff account',
    description: 'Give a new person a PMS account with the right role and pages, and know what to do when they leave.',
    steps: [
      { target: 'nav:Staff Accounts', title: 'Open Staff Accounts', body: 'Staff Accounts is in Company Settings. Every account in the PMS is listed here.' },
      { target: 'input[aria-label="Search staff"]', title: 'Check they don’t have one', body: 'Search their name or email first, so nobody gets two accounts.', placement: 'bottom' },
      { target: '[data-tour="staff-add"]', title: 'Click Add staff', body: 'This opens the Add staff form. Next opens it for you.', placement: 'bottom', clickOnNext: true },
      { target: '#sName', title: 'Full name', body: 'Type their full name as it should show across the PMS (on tickets, claims, reviews).', closeOnBack: true },
      { target: '.signin-seg', title: 'Email or username', body: 'Office staff get an email invite with a link to set their password. Housekeepers sign in with a username and password you give them instead.',
        more: ['Use their work email. The invite link expires, so ask them to open it soon.'] },
      { target: 'aside[aria-label="Add staff"] .sp-tabs', title: 'Role and page access', body: 'On the Permissions tab, pick their role. Each role starts with its usual pages; you can add or remove pages for this one person.',
        more: ['Give only the pages they need. Extra pages can be added later.', 'Roles themselves are changed in Company Settings › Roles.'] },
      { target: 'aside[aria-label="Add staff"] .drawer-foot', title: 'Send invite', body: 'Click Send invite (or Add housekeeper). Role and access changes are saved in the audit log.', placement: 'top',
        more: ['When someone leaves: open their account and disable it the same day. Their records stay; they just can’t sign in.'],
        next: [{ sys: 'notify', text: 'Office staff get an email to set their password and sign in.', mock: ['Welcome to Widebed PMS', 'Set your password'] }] }
    ]
  }
];

// Phase 1's tutorials plus one for every other page (data/tutorials-pages.js), grouped by department in sidebar order
export const TUTORIALS = [...CORE, ...PAGE_TUTORIALS]
  .map((t, i) => [t, i]).sort((a, b) => DEPARTMENTS.findIndex(d => d.id === a[0].dept) - DEPARTMENTS.findIndex(d => d.id === b[0].dept) || a[1] - b[1]).map(x => x[0]);

export const tutorialById = id => TUTORIALS.find(t => t.id === id) || null;
export const deptById = id => DEPARTMENTS.find(d => d.id === id) || null;
