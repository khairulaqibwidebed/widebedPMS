// What the Offline Payments page and its popups (components/offline/) both use. A mixin: `this` is the component using it,
// so a method only works where that component has the data it reads (activeBookings, names, templates and so on).
import { useSession } from '@/stores/session.js';
import { can } from '@/lib/access.js';
import { askConfirm } from '@/lib/confirm.js';
import { notifyGroup } from '@/services/notificationService.js';
import { monthName } from '@/lib/format.js';
import { loadAllBookings } from '@/lib/booking-search.js';
import { r2, money, loadBills, blankUtil, utilAlloc, utilMax, datesText, refillUtil, oldestFirst } from '@/lib/utility-bills.js';
import { createRenovation, saveRenovationCost } from '@/lib/renovations.js';
import { chargeSetup } from '@/lib/owner-charges.js';
import { loadTemplates } from '@/lib/receipt-templates.js';

// 25 Nov 2026: OTA (paid through the booking site), as on the booking form
const STATUSES = ['Checked', 'Pending', 'Unknown', 'Edited', 'Rejected'];   // Edited is set by saving an Unknown payment, never picked; Rejected (7 Dec 2026) asks for a reason

export default {
  computed: {
    // View and Edit are separate ticks on Staff accounts: View reads the page, Edit also creates and changes payments
    canEdit() { return can(useSession(), 'offlinePayments.edit'); },
    isDirector() { return ['director', 'branchDirector'].includes(useSession().role); },
    // Operations (no Offline Payments Edit tick) record utility payments as Pending (rules Draft 1.03)
    canPayUtil() { const me = useSession(); return can(me, 'bookingForms.view') || can(me, 'offlineInquiries.view'); },
    canAddOwner() { return this.canEdit || useSession().role === 'operations'; },
    // The Guest / tenant suggestions: every booking this person may see (23 Nov 2026), with its stay status
    bookingOptions() {
      return this.activeBookings.map(b => ({ key: b.id, value: this.names[b.id] || b.bookingNo || b.id, dim: b.stay === 'Cancelled',
        hint: [b.bookingNo, b.unitCode || b.unitId, b.propertyName, `${b.arrival} to ${b.departure}`, b.stay].filter(Boolean).join(' · ') }));
    }
  },
  methods: {
    r2,
    money,
    datesText,
    monthName,
    niceDate(d) { if (!d) return ''; const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; return `${+d.slice(8, 10)} ${M[+d.slice(5, 7) - 1] || ''} ${d.slice(0, 4)}`; },
    // 1 Dec 2026: 'YYYY-MM' -> 'December 2026'; a later lease month's key 'YYYY-MM-DD' -> 'Lease month from 31 Dec 2026'
    monthLabel(m) { return String(m || '').length > 7 ? `Lease month from ${+m.slice(8, 10)} ${monthName(m).split(' ')[0].slice(0, 3)} ${m.slice(0, 4)}` : monthName(m); },
    monthOptions(list, notes = {}) {
      if (!(list || []).length) return [{ value: '', label: 'Every month is paid' }];
      const name = m => this.$data.f?.monthLabels?.[m] && list === this.$data.f.bookingMonths ? this.$data.f.monthLabels[m] : this.monthLabel(m);   // 24 Nov 2026: lease months
      return [{ value: '', label: 'Choose month' }, ...list.map(m => ({ value: m, label: notes[m] ? `${name(m)} (${notes[m]})` : name(m) }))];
    },
    // Pickers offer the three statuses people choose; Edited only shows when the payment already has it
    // 7 Dec 2026: Rejected is offered on any payment not yet Checked (a Checked one may already be linked to bills; set it to Pending first)
    statusOptions(cur) { return [...STATUSES.slice(0, 3), ...(cur === 'Edited' ? ['Edited'] : []), ...(cur !== 'Checked' ? ['Rejected'] : [])].map(s => ({ value: s, label: s })); },
    // Operations can fill in a payment with no receipt (status Unknown)
    opsEdit(r) { return useSession().role === 'operations' && r?.status === 'Unknown'; },   // even with the Edit tick: an Operations fill-in always becomes Edited
    // 24 Nov 2026: one row per line of the payment
    viewParts(r) {
      if (!Array.isArray(r.parts) || !r.parts.length) return [];
      return r.parts.map((x, i) => (x.type === 'utilities'
        ? { k: i, label: 'Utilities', amount: r2(x.amount), bills: (x.bills || []).map(b => ({ id: b.billId, amount: r2(b.amount), name: this.viewBills?.[b.billId] ? datesText(this.viewBills[b.billId]) : 'Bill ' + String(b.billId).slice(0, 6) })) }
        : x.type === 'charges' ? { k: i, label: `Charges${x.note ? ' · ' + x.note : ''} (kept apart from the rent)`, amount: r2(x.amount) }
        : { k: i, label: `Rental${x.forMonth ? ' · ' + this.monthLabel(x.forMonth) : ''}`, amount: r2(x.amount) }));
    },
    // Every line, for the change history
    partsText(r) {
      return (r.parts || []).map(x => `${x.type === 'rental' ? `Rental${x.forMonth ? ' ' + x.forMonth : ''}` : x.type === 'charges' ? `Charges${x.note ? ' (' + x.note + ')' : ''}` : 'Utilities'} ${r2(x.amount).toFixed(2)}`).join(' · ');
    },
    // The Drive folder link is kept on the record so the table's Documents shows it
    nameOf(r) { return [r.date, r.unitCode, r.guest].filter(Boolean).join(' '); },
    // 19 Nov 2026: the error sits at the top of the popup, so bring it into view (it was missed when scrolled down to Submit)
    showError(ref) {
      this.$nextTick(() => {
        const el = this.$refs[ref]; if (!el) return;
        if (document.activeElement && el.closest('form, .modal')?.contains(document.activeElement)) document.activeElement.blur();   // a focused box would hold the scroll
        for (let p = el.parentElement; p; p = p.parentElement) if (p.scrollHeight > p.clientHeight + 1) p.scrollTop = 0;   // the popup and its backdrop, to the top
      });
    },
    // 24 Nov 2026 (Khairul): read the payment lines. Rental may repeat (one line per month), Charges may repeat, Utilities once.
    // Returns { error, parts, total, alloc, util, firstMonth }.
    readLines(lines, u, booked) {
      const L = lines.map(x => ({ ...x, amt: x.type === 'utilities' ? (booked && u ? r2(u.amount) : 0) : r2(x.amount) }));
      const rentals = L.filter(x => x.type === 'rental'), charges = L.filter(x => x.type === 'charges'), utils = L.filter(x => x.type === 'utilities');
      const util = utils.length ? utils[0].amt : 0, alloc = util > 0 ? utilAlloc(u) : [], total = r2(L.reduce((a, x) => a + x.amt, 0));
      const months = rentals.map(x => x.forMonth).filter(Boolean), dup = months.find((m, i) => months.indexOf(m) !== i);
      const error = !L.length ? 'Add a payment line.' : L.length > 8 ? 'One payment can have up to 8 lines.'
        : utils.length > 1 ? 'Utilities can be on one line only. Tick all the bills on that line.'
        : !booked && L.length > 1 ? 'Pick a booking in Guest / tenant name to put several payment types in one payment.'
        : !booked && utils.length ? 'Pick a booking in Guest / tenant name to pay its utility bills.'
        : !booked && charges.length ? 'Pick a booking in Guest / tenant name. A charge goes on its booking.'
        : rentals.some(x => !(x.amt > 0)) ? 'Enter the amount on each Rental line.'
        : booked && rentals.some(x => !/^\d{4}-\d{2}(-\d{2})?$/.test(x.forMonth || '')) ? 'Choose the month on each Rental line.'
        : dup ? `Rental for ${this.monthLabel(dup)} is on two lines. Put it on one line.`
        : charges.some(x => !(x.amt > 0)) ? 'Enter the amount on each Charges line.'
        : charges.some(x => !String(x.note || '').trim()) ? 'Write what each charge is for.'
        : utils.length && u && u.bills === null ? 'The utility bills are still loading.'
        : utils.length && !(util > 0) ? 'Tick the bills this payment pays.'
        : (util > 0 && util > utilMax(u) + 0.005) ? 'The Utilities amount is more than the ticked bills have left.'
        : (util > 0 && Math.abs(alloc.reduce((a, x) => a + x.amount, 0) - util) > 0.005) ? 'Tick the bills this Utilities amount pays.'
        : !(total > 0) ? 'Enter the amount.' : '';
      const parts = L.filter(x => x.amt > 0).map(x => (x.type === 'rental' ? { type: 'rental', amount: x.amt, forMonth: x.forMonth || '' }
        : x.type === 'charges' ? { type: 'charges', amount: x.amt, note: String(x.note || '').trim().slice(0, 1000) } : { type: 'utilities', amount: util, bills: alloc }));
      return { error, parts, total, alloc, util, firstMonth: rentals[0]?.forMonth || '' };
    },
    // One plain Rental line (or nothing) is saved as before, without parts
    needsParts(parts, had) { return had || parts.length > 1 || parts.some(x => x.type !== 'rental'); },
    // 23 Nov 2026 (Khairul): amount = Rental + Utilities. parts: [{ type: 'rental', amount, forMonth }, { type: 'utilities', amount,
    // bills: [{ billId, amount }] }], billIds, billsAt. The bills paid (and a new bill typed on the Utilities tab) change in the same batch.
    // The mouse wheel over a focused number box would change the amount: let it scroll the form instead
    noWheel(e) { if (e.target.type === 'number' && e.target === document.activeElement) e.target.blur(); },
    // What the charges and the renovation are made of, to tell whether Edit changed them
    chargeState(e) { return [e.items, e.sstOn, e.receiptTemplate, e.renoId, String(e.renoCost)]; },
    chargeText(r) { return (r.items || []).map(x => `${x.for}${x.pct ? ` ${x.pct}%` : ''}${x.note ? ` (${x.note})` : ''}: RM ${Number(x.amount).toFixed(2)}`).concat(r.sst ? [`SST: RM ${Number(r.sst).toFixed(2)}`] : []).join('\n'); },
    // Billing past the renovation cost is allowed, after a warning
    async okOverCost(form, c) {
      const over = r2((form.renoBilled || 0) + c.reno - (Number(form.renoCost) || 0));
      if (!(c.reno > 0) || over <= 0) return true;
      return askConfirm({ title: 'Over the renovation cost', confirmText: 'Submit anyway',
        message: `This takes the billing RM ${over.toFixed(2)} over the renovation cost of RM ${Number(form.renoCost).toFixed(2)}.` });
    },
    // Makes a new renovation or saves a changed cost, and returns the payment's two renovation fields
    async keepRenovation(form, c, info) {
      if (!(c.reno > 0)) return {};
      const me = useSession(), cost = r2(form.renoCost);
      if (form.renoId === 'new') form.renoId = await createRenovation(me, { ...info, cost });   // kept on the form: a retry reuses it
      else if (form.renoTouched) await saveRenovationCost(me, form.renoId, cost);
      return { renovationId: form.renoId, renoCost: cost };
    },
    templateOptions(current) {
      const list = this.templates.map(t => ({ value: t.id, label: t.name }));
      if (current && !list.some(x => x.value === current)) list.push({ value: current, label: 'Deleted template' });
      return [{ value: '', label: 'Widebed (standard)' }, ...list];
    },
    setupFor(id, storedRate) { return chargeSetup(id ? this.templates.find(t => t.id === id) : this.defaultTpl, storedRate); },
    templateName(id) { return this.templateOptions(id).find(x => x.value === (id || ''))?.label || ''; },
    // 23 Dec 2026: receipt templates, for the Owner form and an owner payment's Edit. A template since deleted stays listed.
    async loadReceiptTemplates() {
      try { const all = await loadTemplates(); this.templates = all.filter(t => t.id !== 'default'); this.defaultTpl = all.find(t => t.id === 'default') || null; } catch (e) { console.warn('Receipt templates:', e.code || e.message); }
    },
    // The booking's bills for the Utilities tab: unpaid / partly paid ones, plus the ones this payment already pays (edit)
    async loadBookingBills(b, u, tickId = '') {
      u.bills = null;
      const list = await loadBills(b);
      u.bills = list === null ? false : list.filter(x => x.status !== 'paid' || x.id in u.was).sort(oldestFirst);
      if (tickId && (u.bills || []).some(x => x.id === tickId)) u.ticks = { ...u.ticks, [tickId]: true };
      refillUtil(u);
    },
    // The Utilities tab without the old booking's bills: the amount typed (or filled) and a new bill being typed stay
    keepUtil(old) {
      const u = blankUtil();
      if (!old) return u;
      u.amount = old.amount; u.touched = r2(old.amount) > 0; u.add = { ...old.add };
      return u;
    },
    // 23 Nov 2026 (Khairul): every booking this person may see (past, current, upcoming, Awaiting payment, cancelled), names filling in
    async loadActiveBookings() {
      this.bkNote = this.activeBookings.length ? '' : 'Loading bookings…';
      try { this.activeBookings = await loadAllBookings(); this.bkNote = this.activeBookings.length ? '' : 'No bookings found. Type the name.'; }
      catch { this.bkNote = 'Bookings could not be loaded. Type the name.'; }
    },
    async tellOperations(p) {
      try { await notifyGroup({ roles: ['operations'], propertyId: p.propertyId || null, type: 'payment', refId: p.id, link: '/Finance/offline-payments', title: 'Offline payment with no receipt',
        message: `RM ${Number(p.amount || 0).toFixed(2)} from ${p.guest}${p.unitCode ? ' (' + p.unitCode + ')' : ''} on ${p.date} has no receipt. Please add the details.` }); } catch (e) { console.error('Operations notification failed', e); }
    },
    // 9 Dec 2026 (Khairul): a new payment waiting to be checked: people who can edit Offline Payments and have the property
    async tellNew(p, who) {
      try { await notifyGroup({ perm: 'offlinePayments.edit', propertyId: p.propertyId || null, type: 'payment', refId: p.id, link: '/Finance/offline-payments', title: 'New offline payment to check',
        message: `${who} added RM ${Number(p.amount || 0).toFixed(2)} from ${p.guest}${p.unitCode ? ' (' + p.unitCode + ')' : ''}${p.propertyName ? ', ' + p.propertyName : ''} on ${p.date}. Please check it.` }); } catch (e) { console.error('Notification failed', e); }
    },
    async tellFinance(p, who) {
      try { await notifyGroup({ perm: 'offlinePayments.edit', propertyId: p.propertyId || null, type: 'payment', refId: p.id, link: '/Finance/offline-payments', title: 'Offline payment changed from Unknown to Edited',
        message: `${who} filled in the details. Status changed from Unknown to Edited. RM ${Number(p.amount || 0).toFixed(2)} payment from ${p.guest}${p.unitCode ? ' (' + p.unitCode + ')' : ''}. Please check it.` }); } catch (e) { console.error('Accounting notification failed', e); }
    }
  }
};
