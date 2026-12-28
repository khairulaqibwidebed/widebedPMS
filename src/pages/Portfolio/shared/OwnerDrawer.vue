<template>
  <div>
    <div class="drawer-back" @click="$emit('close')"></div>
    <aside class="drawer wide tab-fixed" role="dialog" aria-label="Owner" v-esc="() => $emit('close')">
      <div class="drawer-head"><h2>{{ o.isNew ? 'Add owner' : (jointName(o.fullName, o.coOwners) || 'Owner') }}</h2><button class="icon-btn" @click="$emit('close')" aria-label="Close">×</button></div>
      <form class="drawer-body" id="ownerForm" @submit.prevent="save()">
        <div class="notice error" v-show="o.error">{{ o.error }}</div>
        <p class="help from-listing" v-if="o.fromListing">{{ `Filled in from new owner listing ${o.fromListing.listingId}. Check the details, then Add owner.` }}</p>
        <div class="notice warn" v-show="o.active === false">{{ `Deactivated${o.deactivatedReason ? ': ' + o.deactivatedReason : ''}. Their history stays; they can't be linked to new units.` }}</div>
        <!-- 20 Nov 2026 (Khairul): the form is split into tabs: Contact info, Credentials (IC, birth date, address, bank) and Units & payouts. Save owner saves every tab. -->
        <div class="tabs od-tabs" role="tablist">
          <button type="button" v-for="t in odTabs" :key="t.key" role="tab" :aria-selected="String(odTab === t.key)" :class="{ on: odTab === t.key }" @click="odTab = t.key">{{ t.label }}</button>
        </div>
        <template v-if="showPayouts">
          <div v-show="odTab === 'units'">
            <div class="summary-grid">
              <div><b>{{ myUnits.length }}</b><span>Units</span></div>
              <div><b :class="{ 'neg-amt': carriedAmt < 0 }">{{ `RM ${amt(carriedAmt)}` }}</b><span>{{ `Carried forward (${shortName(asOf)})` }}</span></div>
              <div><b>{{ o.payouts.length }}</b><span>Payouts on record</span></div>
            </div>
            <div class="form-sec">Properties and units</div>
            <div class="rows">
              <template v-for="x in myUnits" :key="x.id"><div class="row"><span>{{ `${x.unitCode} · ${propertyNameOf(x.propertyId)}` }}</span><span class="r">{{ arrLabel(x.terms?.arrangement) }}</span></div></template>
              <div class="empty" v-show="!myUnits.length">No units linked. Link them from a property's Units tab.</div>
            </div>
            <div class="form-sec">Payout history</div>
            <div class="rows od-pay">
              <!-- 25 Nov 2026 (Khairul): grouped by year, each year folds (the latest open) -->
              <template v-for="g in payoutYears" :key="g.y">
                <button type="button" class="row od-year" :aria-expanded="String(!yearShut(g.y))" @click="toggleYear(g.y)">
                  <span><span class="od-caret" aria-hidden="true">{{ yearShut(g.y) ? '▸' : '▾' }}</span><b>{{ g.y }}</b>{{ ` · ${g.list.length} payout${g.list.length === 1 ? '' : 's'}` }}</span><span class="r" :class="{ neg: g.total < 0 }">{{ `RM ${amt(g.total)}` }}</span></button>
                <template v-if="!yearShut(g.y)"><div class="row od-pline" v-for="h in g.list" :key="h.id"><span>{{ `${shortName(h.month)} · ${h.unitCode}` }}</span><span class="r" :class="{ neg: h.payout < 0 }">{{ `RM ${amt(h.payout)}` }}</span></div></template>
              </template>
              <div class="empty" v-show="!o.payouts.length">No payouts yet.</div>
            </div>
          </div>
        </template>
        <div v-show="odTab === 'contact'">
        <!-- 16 Nov 2026: Owners Base see names and contact only, read only; Marketing still edit names and contact -->
        <fieldset style="display:contents" :disabled="readOnly">
        <div class="grid-fields">
          <div class="field"><label for="oName" class="req">{{ o.coOwners.length ? 'Full name (owner 1)' : 'Full name' }}</label><input class="input" id="oName" v-model="o.fullName" placeholder="Full name as on IC / passport"></div>
          <div class="field"><label for="oEmail">Email</label><input class="input" id="oEmail" type="email" v-model="o.email" :disabled="!coEditable" placeholder="name@email.com">
            <p class="help" v-if="!coEditable && !readOnly">Changing an owner's email or joint owners needs the Credentials tick.</p></div>
          <div class="field"><label for="oPhone">Phone number</label><input class="input" id="oPhone" v-model="o.phone" placeholder="e.g. 012-345 6789"></div>
          <div class="field"><label for="oWa">WhatsApp</label><input class="input" id="oWa" v-model="o.whatsapp" placeholder="e.g. 012-345 6789"></div>
          <div class="field"><label for="oWc">WeChat ID</label><input class="input" id="oWc" v-model="o.wechat" placeholder="WeChat ID"></div>
        </div>
        <!-- Joint owners: same owner code, bank and units; each extra person has their own name and contact -->
        <fieldset style="display:contents" :disabled="!coEditable">
        <template v-for="(c, i) in o.coOwners" :key="c.key">
          <div class="co-owner-head"><span class="form-sec" style="margin:0">{{ `Owner ${i + 2}` }}</span><button type="button" class="btn btn-sm" v-if="coEditable" @click="removeCoOwner(i)">Remove</button></div>
          <div class="grid-fields">
            <div class="field"><label :for="`coName${i}`" class="req">Full name</label><input class="input" :id="`coName${i}`" v-model="c.fullName" placeholder="Full name as on IC / passport"></div>
            <div class="field"><label :for="`coEmail${i}`">Email</label><input class="input" :id="`coEmail${i}`" type="email" v-model="c.email" placeholder="name@email.com"></div>
            <div class="field"><label :for="`coPhone${i}`">Phone number</label><input class="input" :id="`coPhone${i}`" v-model="c.phone" placeholder="e.g. 012-345 6789"></div>
          </div>
        </template>
        </fieldset>
        <div class="od-add"><button type="button" class="btn" v-if="coEditable" @click="addCoOwner()">+ Add another owner</button>
          <p class="help" style="margin-top:6px" v-if="o.coOwners.length">Joint owners share this owner code, bank account and units. Lists show the names joined with "&amp;".</p></div>
        </fieldset>
        <p class="help" style="margin-top:12px" v-if="!showSensitive">IC, date of birth, address and bank details need the Owners · Credentials access.</p>
        </div>
        <div v-show="odTab === 'creds'" v-if="showSensitive">
          <p class="help" style="margin:0 0 12px">{{ o.isNew ? 'Private: once saved, only Owners Full can see or change these.' : 'Private: Owners Full only.' }}</p>
          <div class="grid-fields">
            <div class="field"><label for="oIc">{{ o.coOwners.length ? 'IC / passport (owner 1)' : 'IC / passport' }}</label><input class="input" id="oIc" v-model="o.ic" placeholder="e.g. 900101-14-5678 or A12345678"></div>
            <div class="field"><label for="oDob">Date of birth</label><DateInput id="oDob" v-model="o.dob" /></div>
            <div class="field" style="grid-column:1/-1"><label for="oAddr">Correspondence address</label><textarea class="input" id="oAddr" v-model="o.address" placeholder="Street, postcode, city, state"></textarea></div>
            <div class="field" v-for="(c, i) in o.coOwners" :key="c.key"><label :for="`coIc${i}`">{{ `IC / passport (owner ${i + 2}${c.fullName ? ' · ' + c.fullName : ''})` }}</label><input class="input" :id="`coIc${i}`" v-model="c.ic" :disabled="!coEditable" placeholder="e.g. 900101-14-5678 or A12345678"></div>
          </div>
        <template v-if="full">
          <div class="form-sec">Bank</div>
          <div class="grid-3">
            <div class="field"><label for="oBank">Bank name</label><input class="input" id="oBank" v-model="o.bankName" placeholder="e.g. Maybank"></div>
            <div class="field"><label for="oHolder">Account holder name</label><input class="input" id="oHolder" v-model="o.accountHolder" placeholder="Name as on the bank account"></div>
            <!-- 25 Nov 2026 (Khairul): a saved number shows only its last 4 digits until View -->
            <div class="field"><label for="oAcc" class="od-acc-lbl">Bank account<button type="button" class="link" v-if="bankStart" @click="showAcct = !showAcct">{{ showAcct ? 'Hide' : 'View' }}</button></label>
              <input class="input" id="oAcc" v-if="showAcct || !bankStart" v-model="o.bankAccount" inputmode="numeric" placeholder="Account number">
              <input class="input od-mask" id="oAcc" v-else readonly :value="masked" title="Press View to see or change the number"></div>
          </div>
        </template>
        </div>
        <div class="field od-reason" v-show="!o.isNew && !readOnly && odTab !== 'units'"><label for="oWhy" class="req">Reason (audit log)</label><input class="input" id="oWhy" v-model="o.reason" placeholder="e.g. Owner changed bank"></div>
        <template v-if="!o.isNew && o.active !== false && full">
          <div class="confirm-box" v-show="o.deactivating">
            <div class="field" style="margin-bottom:10px"><label for="oDeact" class="req">Why deactivate this owner?</label><input class="input" id="oDeact" v-model="o.deactivateReason" placeholder="e.g. Sold the unit"></div>
            <button type="button" class="btn btn-primary" @click="deactivate()" :disabled="busy || !o.deactivateReason.trim()">Deactivate owner</button> <button type="button" class="btn" @click="o.deactivating = false">Keep active</button>
          </div>
        </template>
      </form>
      <div class="drawer-foot">
        <button class="icon-btn trash od-trash" style="margin-right:auto" v-if="canRemove && !o.isNew" @click="remove()" :disabled="busy" title="Delete this owner from the system" aria-label="Delete owner"><Icon name="trash" /></button>
        <button class="btn" v-show="full && !o.isNew && o.active !== false && !o.deactivating" @click="startDeactivate()">Deactivate</button>
        <button class="btn btn-primary" v-show="full && !o.isNew && o.active === false" @click="reactivate()" :disabled="busy">Reactivate</button>
        <button class="btn" @click="$emit('close')">{{ readOnly ? 'Close' : 'Cancel' }}</button>
        <button class="btn btn-primary" type="submit" form="ownerForm" v-if="!readOnly" v-show="odTab !== 'units'" :disabled="busy">{{ o.isNew ? 'Add owner' : 'Save owner' }}</button>
      </div>
    </aside>
  </div>
</template>

<script>
import { can } from '@/lib/access.js';
import DateInput from '@/components/DateInput.vue';
// Owner drawer: view, add or edit an owner, deactivate / reactivate, and delete (Directors, only with no units).
// Used by the Owners page and a property's Owners tab. Tells the page "saved" with the message to show; the page
// closes it and loads again.
import { amt } from '@/lib/format.js';
import { friendlyError } from '@/lib/finance-data.js';
import { useSession } from '@/stores/session.js';
import { askConfirm, showNotice } from '@/lib/confirm.js';
import { PRIVATE, BANK, CONTACT, CO_OWNER_FIELDS, jointName, shortName, arrLabel, ownerUnits, carried, nextOwnerCode, freshOwnerCode, loadPayouts, hasRefs, refreshOwner, noteOnListing,
  saveOwner, deleteOwner, deactivateOwner, reactivateOwner } from '@/lib/portfolio-data.js';

const me = useSession();
let coKey = 0;
const blankCo = c => ({ key: ++coKey, ...Object.fromEntries(CO_OWNER_FIELDS.map(k => [k, String(c?.[k] || '')])) });
// Saved form of the joint owners: trimmed, rows with nothing typed dropped
const cleanCo = list => (list || []).map(c => Object.fromEntries(CO_OWNER_FIELDS.map(k => [k, String(c?.[k] || '').trim()]))).filter(c => CO_OWNER_FIELDS.some(k => c[k]));

export default {
  components: { DateInput },
  props: {
    owner: { type: Object, default: null },        // the owner row, or null to add one
    prefill: { type: Object, default: null },      // fields from a new owner listing (Create owner)
    owners: { type: Array, required: true },
    units: { type: Array, required: true },        // units loaded on the page (each owner's units come from these)
    properties: { type: Array, required: true },
    bfLines: { type: Array, required: true },
    asOf: { type: String, required: true },
    propertyId: { type: String, required: true },  // 'all' or the property the page is on (audit log)
    acc: { type: Object, required: true }
  },
  emits: ['close', 'saved', 'busy'],
  // 4 Dec 2026 (lib/drafts.js, form mode): what was typed and the tab come back after a reload or update; dropped with a
  // warning if the owner was saved by someone else meanwhile. The owner's own IC and bank account number are never kept
  // in the browser (typed changes to those two are lost on a reload). OwnersPage / PropertyPage reopen this drawer.
  draft: {
    name() { return 'owner:' + (this.owner?.id || 'new'); },
    label: 'the owner', form: 'o', omit: ['payouts', 'ic', 'bankAccount', 'isNew', 'id'], extra: ['odTab'],
    sending() { return this.busy; },
    stamp() { const t = this.owner?.updatedAt; return this.owner ? String(t?.toMillis?.() || t?.seconds || '') : ''; }
  },
  data() {
    const own = this.owner, p = own?.private || {};
    return {
      busy: false,
      odTab: 'contact',
      yearsShut: {},   // 25 Nov 2026: payout years folded or open (the latest year starts open)
      showAcct: false, bankStart: String(p.bankAccount || ''),   // 25 Nov 2026: bank number hidden until View   // 20 Nov 2026: which tab of the form is showing
      o: { isNew: !own, id: own?.id || null, code: own?.code || own?.id || '', active: own ? own.active !== false : true,
        deactivatedReason: own?.deactivatedReason || '', original: own, payouts: [], reason: '', error: '', deactivating: false, deactivateReason: '',
        ...Object.fromEntries(PRIVATE.map(k => [k, p[k] ?? (k === 'fullName' ? (own?.name || '') : '')])), coOwners: (p.coOwners || []).map(blankCo), ...(this.prefill || {}) }
    };
  },
  computed: {
    canRemove() { return can(useSession(), 'ownerDelete.view'); },
    myUnits() { return this.o.id ? ownerUnits(this.units, this.o.id) : []; },
    carriedAmt() { return this.o.id ? carried(this.units, this.bfLines, this.o.id) : 0; },
    pagePropertyId() { return this.propertyId === 'all' ? null : this.propertyId; },
    // Access levels (16 Nov 2026): Owners Full see and change everything; Owners Base only read names and contact.
    // 23 Dec 2026: only Owners Full add or change an owner.
    full() { return this.acc.ownerFull; },
    // 23 Nov 2026: changing IC, address and bank needs Owners Full AND the Credentials tick
    credsEdit() { return this.full && this.acc.ownerCreds; },
    readOnly() { return !this.o.isNew && !this.full; },
    masked() { const n = String(this.o.bankAccount || '').replace(/\s/g, ''); return n ? `···· ${n.slice(-4)}` : ''; },
    payoutYears() {
      const by = {};
      this.o.payouts.forEach(h => { const y = String(h.month || '').slice(0, 4) || '—'; (by[y] ||= []).push(h); });
      return Object.keys(by).sort().reverse().map(y => ({ y, list: by[y], total: Math.round(by[y].reduce((t, h) => t + (Number(h.payout) || 0), 0) * 100) / 100 }));
    },
    showSensitive() { return this.acc.ownerCreds || this.o.isNew; },   // Credentials tab (20 Nov 2026: own permission, = Owners Full for now)
    showPayouts() { return !this.o.isNew && this.acc.ownerPayouts && !this.acc.viewOnly; },   // Units & payouts tab
    coEditable() { return this.credsEdit || this.o.isNew; },   // also the email: it opens the Owner Portal
    odTabs() { return [{ key: 'contact', label: 'Contact info' }, ...(this.showSensitive ? [{ key: 'creds', label: 'Credentials' }] : []), ...(this.showPayouts ? [{ key: 'units', label: 'Units & payouts' }] : [])]; }
  },
  async created() {
    // Accounting and Directors see the owner's payouts
    if (this.owner && this.showPayouts) this.o.payouts = await loadPayouts(this.myUnits.map(x => x.id));
  },
  methods: {
    yearShut(y) { return y in this.yearsShut ? this.yearsShut[y] : y !== this.payoutYears[0]?.y; },
    toggleYear(y) { this.yearsShut = { ...this.yearsShut, [y]: !this.yearShut(y) }; },
    amt, shortName, arrLabel, jointName,
    addCoOwner() {
      this.o.coOwners.push(blankCo());
      const i = this.o.coOwners.length - 1;
      this.$nextTick(() => document.getElementById(`coName${i}`)?.focus());
    },
    removeCoOwner(i) { this.o.coOwners.splice(i, 1); },
    propertyNameOf(id) { return this.properties.find(p => p.id === id)?.name || ''; },
    setBusy(v) { this.busy = v; this.$emit('busy', v); },
    async done(msg, removed = false) {
      await refreshOwner(this.o.id, this.acc.viewOnly, this.acc.ownerNames, removed);
      this.$emit('saved', msg);
    },
    async save() {
      const o = this.o; o.error = '';
      if (!o.fullName.trim()) return o.error = 'Enter the owner\'s full name.';
      if (o.email && !/^\S+@\S+\.\S+$/.test(o.email)) return o.error = 'That email doesn\'t look right.';
      const co = cleanCo(o.coOwners);
      if (co.some(c => !c.fullName)) return o.error = 'Enter a full name for every extra owner, or remove the empty one.';
      if (co.some(c => c.email && !/^\S+@\S+\.\S+$/.test(c.email))) return o.error = "One of the extra owners' emails doesn't look right.";
      if (this.readOnly) return;
      // Owners Full: everything. Adding without Full: no bank details. Marketing editing: names and contact only.
      const keys = this.credsEdit ? PRIVATE : o.isNew ? PRIVATE.filter(k => !BANK.includes(k)) : CONTACT;
      const priv = Object.fromEntries(keys.map(k => [k, String(o[k] || '').trim()]));
      const before = o.original?.private || {};
      const changed = Object.keys(priv).filter(k => (before[k] ?? (k === 'fullName' ? o.original?.name || '' : '')) !== priv[k]);
      // Joint owners are written only when there are some (or there were), so single owners save exactly as before.
      if (co.length || before.coOwners?.length) {
        priv.coOwners = co;
        if (JSON.stringify(cleanCo(before.coOwners)) !== JSON.stringify(co)) changed.push('coOwners');
      }
      if (!o.isNew && !changed.length) { this.$emit('close'); return; }
      if (!o.isNew && !o.reason.trim()) return o.error = 'Add a short reason. It goes in the audit log.';
      let id = o.id;
      try { id ||= await freshOwnerCode(this.owners); }   // a code nobody uses, also outside my properties
      catch (e) { return o.error = friendlyError(e, 'pick an owner code'); }
      const digits = (priv.bankAccount || '').replace(/\D/g, '');
      this.setBusy(true);
      try {
        await saveOwner(me, { id, isNew: o.isNew, keepMain: !this.credsEdit && !o.isNew, full: this.credsEdit, active: o.active, bankLast4: digits ? digits.slice(-4) : null,
          priv, changed, reason: o.reason.trim() || 'Added on Portfolio', propertyId: this.pagePropertyId });
        const noted = o.isNew ? await noteOnListing(me, o.fromListing, 'ownerId', id, 'owner') : '';
        o.id = id;
        await this.done(`${jointName(priv.fullName, priv.coOwners) || 'Owner'} saved.${noted}`);
      } catch (e) { o.error = friendlyError(e, 'save the owner'); }
      this.setBusy(false);
    },
    // Safe delete (Directors only): works only when nothing refers to the owner. Otherwise deactivate keeps the history.
    async remove() {
      const o = this.o; o.error = '';
      if (this.busy) return;
      this.setBusy(true);
      try {
        const used = await hasRefs([['units', 'ownerId'], ['agreements', 'ownerId'], ['payoutHistory', 'ownerId']], o.id);
        if (used) { this.setBusy(false); await showNotice(`${o.fullName || 'This owner'} can't be deleted`, `They are still linked to ${used === 'units' ? 'one or more units' : used}. Move the units to another owner first, or use Deactivate to keep the history.`); return; }
        if (!await askConfirm({ title: `Delete ${o.fullName || 'this owner'}?`, message: 'Their record and personal details will be removed from the system for good. This cannot be undone.', confirmText: 'Delete owner', danger: true })) { this.setBusy(false); return; }
        await deleteOwner(me, o, this.pagePropertyId);
        await this.done(`${o.fullName || 'Owner'} deleted.`, true);
      } catch (e) { o.error = friendlyError(e, 'delete the owner'); }
      this.setBusy(false);
    },
    startDeactivate() {
      this.o.deactivating = true;
      this.$nextTick(() => { const el = document.getElementById('oDeact'); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.focus({ preventScroll: true }); } });
    },
    async deactivate() {
      const o = this.o; o.error = '';
      if (!o.deactivateReason.trim()) return o.error = 'Say why the owner is being deactivated.';
      this.setBusy(true);
      try {
        await deactivateOwner(me, o.id, o.deactivateReason.trim());
        await this.done(`${o.fullName || 'Owner'} deactivated. Nothing was deleted.`);
      } catch (e) { o.error = friendlyError(e, 'deactivate the owner'); }
      this.setBusy(false);
    },
    async reactivate() {
      const o = this.o; o.error = '';
      if (!o.reason.trim()) o.reason = 'Reactivated';
      this.setBusy(true);
      try {
        await reactivateOwner(me, o.id, o.reason.trim());
        await this.done(`${o.fullName || 'Owner'} is active again.`);
      } catch (e) { o.error = friendlyError(e, 'turn the owner back on'); }
      this.setBusy(false);
    }
  }
};
</script>

<style scoped>
.od-year { width: 100%; background: var(--bg, #f6f7f9); border: 0; border-bottom: 1px solid var(--border); font: inherit; color: inherit; text-align: left; cursor: pointer; padding-left: 8px; padding-right: 8px; }
.od-year:hover { background: var(--accent-soft); }
.od-caret { display: inline-block; width: 14px; color: var(--muted); }
.od-pline { padding-left: 22px; }
.od-acc-lbl { display: flex; justify-content: space-between; align-items: baseline; }
.od-acc-lbl .link { font-size: 12px; }
.od-mask { letter-spacing: .05em; cursor: default; }
/* 25 Nov 2026 (Khairul): popups with tabs keep one height on every tab (the body scrolls) */
@media (min-width: 861px) { .drawer.tab-fixed { height: 90vh; height: 90dvh; } }
.od-tabs { margin: -20px 0 18px; padding-top: 14px; overflow: visible; }
/* 20 Nov 2026 (Khairul): the tab bar always shows; it stays at the top while the form scrolls */
.od-tabs { position: sticky; top: -20px; z-index: 3; background: var(--surface); }
.od-tabs button { padding: 10px 14px; }
/* 20 Nov 2026 (Khairul): room around + Add another owner, and the reason set apart below a line */
.od-add { margin: 6px 0 4px; }
/* 20 Nov 2026 (Khairul): quieter delete (red outline, solid red on hover); no double line under the last payout; Save hidden on the read-only Units & payouts tab */
.drawer-foot .od-trash { background: transparent; color: var(--danger); border: 1px solid color-mix(in srgb, var(--danger) 45%, transparent); box-shadow: none; }
.drawer-foot .od-trash:hover:not(:disabled) { background: var(--danger); color: #fff; border-color: var(--danger); }
.od-pay > .row:nth-last-child(2), .od-pay > .row:last-child { border-bottom: 0; }
.od-reason { margin-top: 20px; padding-top: 18px; border-top: 1px solid var(--border); }
</style>
