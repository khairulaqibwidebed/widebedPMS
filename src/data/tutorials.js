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
//     closeOnBack  Back from this step first closes the popup on top (sends Escape), undoing an earlier clickOnNext
// The last step never clicks anything: the person saves or sends their own work.
//
// Selectors: prefer data-tour="…" attributes (added next to the buttons they name) and stable ids / aria-labels.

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

export const TUTORIALS = [
  {
    id: 'dashboard-tour', version: 1, dept: 'start', route: '/Dashboard', minutes: 3, level: 'beginner',
    title: 'Find your way around the PMS',
    description: 'Your Dashboard, quick search, notifications and your account menu.',
    steps: [
      { target: 'nav:Dashboard', title: 'Your Dashboard', body: 'Dashboard is your home page. It opens after you sign in and shows the numbers for your role.' },
      { target: 'main.content .page-head', title: 'Your numbers at a glance', body: 'The heading shows whose dashboard this is. Some dashboards let you pick a property and a month on the right.', placement: 'bottom' },
      { target: '.topbar .search-btn, .tabbar button.tab-it', title: 'Find any page fast', body: 'Search opens a list of every page you can use. Type a few letters and press Enter.', tip: 'Shortcut: press Ctrl K anywhere in the PMS.', placement: 'bottom' },
      { target: '.topbar .notification-bell', title: 'Notifications', body: 'The bell shows new notifications for you. Click one to open what it is about.', placement: 'bottom' },
      { target: '.topbar .user-id', title: 'Your account', body: 'Profile & Appearance, Refresh saved data and Log out are in this menu.', placement: 'bottom' },
      { target: 'nav:Tutorial Guide', title: 'Come back any time', body: 'Tutorial Guide is in Staff Center. Your progress is saved, so you can stop and continue later.' }
    ]
  },
  {
    id: 'submit-claim', version: 1, dept: 'self', route: '/Claims', minutes: 4, level: 'beginner',
    title: 'Submit a claim',
    description: 'Claim back money you spent for the company, with its receipt, for Finance to pay.',
    steps: [
      { target: 'nav:My Claims', title: 'Open My Claims', body: 'My Claims is in Self Service in your sidebar. Every claim you send is listed here with its status.' },
      { target: '[data-tour="claims-new"]', title: 'Click New claim', body: 'This opens the claim form. Next opens it for you.', placement: 'bottom', clickOnNext: true },
      { target: '#cType', title: 'What it is for', body: 'Pick the kind of claim, for example travel or meals.', closeOnBack: true, placement: 'bottom' },
      { target: ['#cAmt', '#cDate'], title: 'Amount and date', body: 'Type the amount in RM, then the date you spent it.', placement: 'bottom' },
      { target: '#cWhy', title: 'Describe it', body: 'Say what it was for so Finance can check it, for example the trip and the unit.', tip: 'Attach the receipt in the Receipt(s) box below before you send.', placement: 'top' },
      { target: 'form[aria-label="New claim"] .modal-foot', title: 'Send claim', body: 'When everything is filled in and the receipt is attached, click Send claim. Finance sees it under Accounting › Staff Claims.', placement: 'top' }
    ]
  },
  {
    id: 'offline-booking', version: 1, dept: 'portfolio', route: '/Portfolio/bookings', minutes: 6, level: 'beginner',
    title: 'Add an offline booking',
    description: 'Record a walk-in or phone booking with the Reservation Lodgment Form.',
    steps: [
      { target: 'nav:Bookings', title: 'Open Bookings', body: 'Bookings is in Portfolio in your sidebar. Every booking, from eZee or entered here, is listed on this page.' },
      { target: 'input[aria-label="Search booking"]', title: 'Check it isn’t booked already', body: 'Search the tenant’s name or the unit first, so the same booking isn’t entered twice.', placement: 'bottom' },
      { target: '[data-tour="bookings-new"]', title: 'Click New booking', body: 'This opens the Reservation Lodgment Form on its own page. Next opens it for you.', placement: 'bottom', clickOnNext: true },
      { route: '/Portfolio/bookings/new', target: '.step-strip', title: 'Work through the steps', body: 'The form is split into steps. Each one shows whether it is finished. You can jump back to any step.', placement: 'bottom' },
      { route: '/Portfolio/bookings/new', target: '.rf-body', title: 'Fill in each step', body: 'Enter the tenant, the stay, and the rent and deposit. Required fields are checked before you can move on.', tip: 'Leaving the page asks first, so nothing you typed is lost by accident.', placement: 'top' },
      { route: '/Portfolio/bookings/new', target: '.bottom-actions', title: 'Next, then Save booking', body: 'Use Next to move through the steps. On the last step, Save booking saves it and it shows in Bookings.', placement: 'top' }
    ]
  },
  {
    id: 'tenant-lead', version: 1, dept: 'sales', route: '/Operations/offline-inquiries', minutes: 3, level: 'beginner',
    title: 'Log a tenant lead',
    description: 'Record an inquiry from a call or WhatsApp so it gets followed up.',
    steps: [
      { target: 'nav:Tenant Leads', title: 'Open Tenant Leads', body: 'Tenant Leads is in Sales & Leasing in your sidebar. Every offline inquiry is tracked here.' },
      { target: 'input[aria-label="Search tenant leads"]', title: 'Search first', body: 'Search the name or what they are looking for, in case the inquiry is already logged.', placement: 'bottom' },
      { target: '[data-tour="leads-new"]', title: 'Click Log inquiry', body: 'This opens the inquiry form. Next opens it for you.', placement: 'bottom', clickOnNext: true },
      { target: '#lLooking', title: 'What they are looking for', body: 'Describe what they want, for example “Monthly rental, 2 bedrooms, Ampang”. Then fill in the property, source and contact details.', closeOnBack: true, placement: 'bottom' },
      { target: 'aside[aria-label="Log inquiry"] .drawer-foot', title: 'Save', body: 'Click Save when it’s filled in. A Director or Operations assigns it for follow-up.', placement: 'top' }
    ]
  },
  {
    id: 'raise-ticket', version: 1, dept: 'siteops', route: '/Operations/issues', minutes: 4, level: 'beginner',
    title: 'Report an issue',
    description: 'Raise a ticket for a problem at a unit or in the office, so the right team picks it up.',
    steps: [
      { target: 'nav:Issues', title: 'Open Issues', body: 'Issues is at the top of your sidebar. Everyone can raise a ticket here.' },
      { target: 'main.content .kpis', title: 'Open, in progress and done', body: 'These counts show the tickets you can see. Click one to filter the list.', placement: 'bottom' },
      { target: '[data-tour="issues-raise"]', title: 'Click Raise a ticket', body: 'This opens the ticket form. Next opens it for you.', placement: 'bottom', clickOnNext: true },
      { target: 'form[aria-label="Raise a ticket"] .type-pick', title: 'Customer or in-house', body: 'Customer is for a problem at a unit (it asks for the property and unit). In-house is for the office.', closeOnBack: true, placement: 'bottom' },
      { target: '#rTitle', title: 'Give it a clear title', body: 'One line that says what is wrong, for example “Aircond leaking in master bedroom”.', placement: 'bottom' },
      { target: '#rBody', title: 'What happened', body: 'Describe the problem and when it started. Tag the roles who should handle it and add photos below.', placement: 'top' },
      { target: 'form[aria-label="Raise a ticket"] .modal-foot', title: 'Raise ticket', body: 'Click Raise ticket when it’s filled in. The tagged roles are told about it.', placement: 'top' }
    ]
  },
  {
    id: 'ezee-upload', version: 1, dept: 'accounting', route: '/Finance/upload', minutes: 5, level: 'intermediate',
    title: 'Upload the monthly eZee report',
    description: 'Bring the month’s bookings in from eZee and check them before they are saved.',
    steps: [
      { target: 'nav:eZee Upload', title: 'Open eZee Upload', body: 'eZee Upload is the first page in Accounting, because month-end starts here.' },
      { target: 'main.content .page-head .head-tools', title: 'Pick the property and month', body: 'Choose the property (or Multi-Property for a report with several) and the month the report is for.', placement: 'bottom' },
      { target: '.dropzone', title: 'Drop in the file', body: 'Drag the eZee report (.csv or .xlsx) here, or click Choose file. A past month’s Accounting statement works too, as a reference.', placement: 'bottom' },
      { target: null, title: 'Check before saving', body: 'The page reads the file and matches the bookings, then shows them for you to check. Nothing is saved until you click Save to the PMS.' }
    ]
  },
  {
    id: 'my-performance', version: 1, dept: 'performance', route: '/Performance/my', minutes: 3, level: 'beginner',
    title: 'Check my performance',
    description: 'See your quarterly score and how COH, KPI and TMS make it up.',
    steps: [
      { target: 'nav:My Performance', title: 'Open My Performance', body: 'My Performance is the first page in Performance. Everyone has it.' },
      { target: 'main.content .page-head .head-tools select, main.content .page-head', title: 'Pick a quarter', body: 'Choose the quarter you want to see. The latest one opens first.', placement: 'bottom' },
      { target: 'main.content .kpis, main.content > .card', title: 'Your score', body: 'Overall is out of 100. It adds up your COH, KPI and TMS scores, using the weights set for the quarter. If you are not in this quarter’s evaluation, a note here says so.', placement: 'bottom' },
      { target: null, title: 'Where the scores come from', body: 'COH comes from COH Reviews, KPI from KPI Management and TMS from TMS Performance. Each page is in Performance in your sidebar.' }
    ]
  },
  {
    id: 'add-staff', version: 1, dept: 'settings', route: '/Settings/staff', minutes: 5, level: 'intermediate',
    title: 'Create a staff account',
    description: 'Invite someone, set their role and the pages they can open.',
    steps: [
      { target: 'nav:Staff Accounts', title: 'Open Staff Accounts', body: 'Staff Accounts is in Company Settings. Every account in the PMS is listed here.' },
      { target: 'input[aria-label="Search staff"]', title: 'Check they don’t have one', body: 'Search their name or email first, so nobody gets two accounts.', placement: 'bottom' },
      { target: '[data-tour="staff-add"]', title: 'Click Add staff', body: 'This opens the Add staff form. Next opens it for you.', placement: 'bottom', clickOnNext: true },
      { target: '#sName', title: 'Full name', body: 'Type their full name as it should show across the PMS.', closeOnBack: true, placement: 'bottom' },
      { target: '.signin-seg', title: 'Email or username', body: 'Office staff get an email invite. Housekeepers sign in with a username and password instead.', placement: 'bottom' },
      { target: 'aside[aria-label="Add staff"] .sp-tabs', title: 'Role and page access', body: 'On the Permissions tab, pick their role. Each role starts with its usual pages, and you can add or remove pages for this one person.', placement: 'bottom' },
      { target: 'aside[aria-label="Add staff"] .drawer-foot', title: 'Send invite', body: 'Click Send invite (or Add housekeeper). Role and access changes are saved in the audit log.', placement: 'top' }
    ]
  }
];

export const tutorialById = id => TUTORIALS.find(t => t.id === id) || null;
export const deptById = id => DEPARTMENTS.find(d => d.id === id) || null;
