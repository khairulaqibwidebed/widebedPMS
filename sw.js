// Widebed PMS service worker. Built by vite.config.js (pwaServiceWorker), which fills in the version and the file list.
// It keeps ONLY the app's own files (code, styles, icons) so the app opens fast and shows the offline notice.
// It never touches Firestore, Firebase Auth, Google Drive, fonts or /api: those are other hosts or are skipped below,
// so nobody is ever shown old or someone else's data.
// A new version waits until the person presses Reload on the "New version available" bar (lib/pwa.js).
const VERSION = '20261228062719';
const CACHE = 'wb-app-' + VERSION;
const PRECACHE = ["/index.html","/manifest.webmanifest","/icons/icon-192.png","/assets/index-H-c8aaWM.js","/assets/AccessEditor-y-XMNack.css","/assets/AgentDatabase-BTibcmyu.css","/assets/AgreementGuide-zGRsGdV4.css","/assets/AirconService-meaIvSJo.css","/assets/AllBills-E3FiybtG.css","/assets/Announcements-Bt93GCs7.css","/assets/Appearance-Brm-JHI_.css","/assets/ApplicationDesign-Csykl8OD.css","/assets/ApplicationEmail-D7TDakR7.css","/assets/Applications-DVvmDirD.css","/assets/ApplyForm-ByAWOJMC.css","/assets/Approval-D1_dLofd.css","/assets/Attendance-DKh4Y1Dy.css","/assets/AuditLog-DyPoM_ej.css","/assets/BookingSettings-ZIBh4qIO.css","/assets/BookingsPage-z_C-JwRA.css","/assets/BranchManagement-D5RsGr_M.css","/assets/BrandLogos-BJ_LIu8s.css","/assets/BulkConverter-B6EFRQnP.css","/assets/BulkUpload-Ij_vhFrQ.css","/assets/BusinessModel-BZScgfQU.css","/assets/COHEvaluate-Nm_UP9JL.css","/assets/CameraPhotos-D5rtdr_i.css","/assets/CheckoutList-DUAsh_99.css","/assets/ClaimFiles-DXmW9fiM.css","/assets/ClaimSheetDialog-CzfUhhrM.css","/assets/Claims-C_bXGkhR.css","/assets/ComboInput-COlsg6Oi.css","/assets/CompanyProperty-DjDKXoim.css","/assets/ComplaintChat-YdVVSyHo.css","/assets/ConfirmDialog-CwBUR0ED.css","/assets/ConfirmReason-DpUcOvBW.css","/assets/DashboardHome-DCm73QKO.css","/assets/DateInput-DYK3XSxu.css","/assets/DateRange-DdpiW_Hw.css","/assets/Designer-B5T3fqXY.css","/assets/DirectorComplaints-DuM1ipII.css","/assets/DriveFiles-DyJ6sfd2.css","/assets/DriveStates-BAU28UeC.css","/assets/Expenses-LLpaWjUl.css","/assets/FeesRatesPage-BTkdaV68.css","/assets/FieldInput-CbDso_83.css","/assets/FileViewer-BHUebzeh.css","/assets/FormBuilder-DH6Uyx9_.css","/assets/FormBuilder-GXq5JwDU.css","/assets/FormSaved-BBmoVSdH.css","/assets/FormulaInfo-BuBnWigk.css","/assets/GenerateDialog-CNhisDCH.css","/assets/Housekeeping-SOEyzvxU.css","/assets/Inventory-Bpd2Bvfj.css","/assets/InventoryCount-BwZSUQRJ.css","/assets/InventoryItem-CPHPvOlL.css","/assets/InventoryUpload-CUfx6kJ8.css","/assets/InvoiceDialog-V5-S3tx_.css","/assets/Invoices-Bcn8SX1V.css","/assets/Issues-BJXV5fQt.css","/assets/ItemForm-CEkRQit0.css","/assets/KPI-DHisvv-d.css","/assets/LeadDefaults-Dg1sLewI.css","/assets/Leave-BZV7eTbI.css","/assets/LinksDialog-Cms85mst.css","/assets/ListingFlow-BwALLVZ0.css","/assets/LiveStatus-BVu_E7Am.css","/assets/LoadOlder-CpxSHoOg.css","/assets/Login-D64cvYjH.css","/assets/MasterFile-CKip6WWV.css","/assets/MonthEnd-DDmKnHx7.css","/assets/MonthPicker-u843YsQZ.css","/assets/MyClaims-B6nqyA0O.css","/assets/MyCleaning-CxRoWScJ.css","/assets/Notifications-BLuXCzeX.css","/assets/OfflinePayments-Bj3k7MsJ.css","/assets/Onboarding-B5fC3Lcb.css","/assets/OneToOne-BeKlp0T4.css","/assets/OptionPicker-DsDQBLG6.css","/assets/OwnerDrawer-BmcAmhMX.css","/assets/PeoplePicker-DWHF1hIs.css","/assets/PeoplePicker-VvchS2rV.css","/assets/PhotoThumbs-feQIfrPE.css","/assets/PhotoViewer-BNdCK1g3.css","/assets/PropertiesRoute-CBLa2f1U.css","/assets/PropertyInspectionForm-Cg1CNsCv.css","/assets/PropertyMap-DhDcTzP9.css","/assets/PropertyPicker-C4fiH_Mz.css","/assets/PublicForm-E_TV1HUX.css","/assets/QcInspection-CvKQybes.css","/assets/Quarters-CJFLTOLv.css","/assets/RaiseComplaint-CBWpngHK.css","/assets/RatesTab-G2qoVxms.css","/assets/RatingPicker-CTT8sdEl.css","/assets/RecordEdit-8mAlF2GT.css","/assets/Records-BC64ME9x.css","/assets/RefreshButton-BseFGCcV.css","/assets/Renewals-BOr3bAIG.css","/assets/RentalFormDialog-DEIVxI0C.css","/assets/Reports-B6HKjLaT.css","/assets/RequestItems-BflmcKWl.css","/assets/ReservationForm-D-VyAHuz.css","/assets/Roles-CQ1lfcm4.css","/assets/SalaryAdvance-CffqtQLr.css","/assets/SalesLeads-DCUYfMnX.css","/assets/SetLocations-vLqwqQwZ.css","/assets/SetPassword-B14HLrXs.css","/assets/Setup-DemNBnxW.css","/assets/Sops-CNOZeEPp.css","/assets/Staff-ClOZWPb3.css","/assets/StaffComplaints-jfwGQ5cR.css","/assets/StaffHR-CpREEszB.css","/assets/StatementApprovals-BsfvYtC2.css","/assets/StepStrip-DHYa9sND.css","/assets/TMS-y3MoZWuW.css","/assets/TenantRequests-Afn62Ph4.css","/assets/ThankYou-DmeIWARO.css","/assets/TutorialGuide-jrEH0jBm.css","/assets/Upload-BFopLq4e.css","/assets/UploadFile-DV6OewRi.css","/assets/UtilityForm-zwOrSOkm.css","/assets/Webhooks-k3jiny4a.css","/assets/WhatsNew-9YNt8RG-.css","/assets/agreements-CTxX_tGf.css","/assets/application-email-BssQK0K2.css","/assets/chat-sources-BRvkXaJ1.css","/assets/index-CyuYVWuQ.css","/assets/leaflet-vh-t_kPv.css","/assets/portfolio-CauWrRDz.css"];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE)).catch(() => {}));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('wb-app-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;   // Firestore, Auth, Drive, fonts: straight to the network
  if (url.pathname.startsWith('/api/')) return;                               // Drive function: never cached
  if (url.pathname.startsWith('/templates/')) return;                         // Excel templates (e.g. owner list): always the real file, never index.html
  // Pages: always the network first, so a deploy shows at once. The saved page is only used offline.
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(async () => (await caches.match('/index.html', { cacheName: CACHE })) || Response.error()));
    return;
  }
  // Built files have a hash in their name, so a saved copy is always the right one. Others go to the network.
  if (['/assets/', '/icons/', '/fonts/'].some(p => url.pathname.startsWith(p))) {
    e.respondWith((async () => {
      const hit = await caches.match(req, { cacheName: CACHE });
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) { const c = await caches.open(CACHE); c.put(req, res.clone()); }
      return res;
    })());
  }
});

// ---- Push (3 Nov 2026): api/push.js sends a data message through Firebase Cloud Messaging ----
// Shown as a pop-up whether the PMS is open or closed. The tag (the notification id) stops one notice showing twice.
self.addEventListener('push', e => {
  let msg = {};
  try { msg = e.data ? e.data.json() : {}; } catch (_) { msg = {}; }
  const d = msg.data || msg;
  e.waitUntil(self.registration.showNotification(d.title || 'Widebed PMS', {
    body: d.body || '', tag: d.tag || undefined, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', data: { link: d.link || '/Notifications' }
  }));
});

// Click: bring an open PMS window to the front on that page, or open a new one
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const link = new URL(e.notification.data?.link || '/Notifications', self.location.origin).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (new URL(w.url).origin !== self.location.origin) continue;
      await w.focus();
      try { await w.navigate(link); } catch (_) { w.postMessage({ type: 'open', link }); }
      return;
    }
    await self.clients.openWindow(link);
  })());
});
