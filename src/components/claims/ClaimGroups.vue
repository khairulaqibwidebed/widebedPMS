<template>
  <div>
    <div class="modal-back" v-if="g" @click.self="close()" v-esc="() => close()">
      <div class="modal" role="dialog" :aria-label="g.ref" style="max-width:680px;width:calc(100% - 32px)">
        <h2>{{ g.ref }} <span class="pill" :class="g.status === 'paid' ? 'green' : 'amber'">{{ g.status === 'paid' ? 'Paid' : 'Unpaid' }}</span></h2>
        <div class="help">{{ [g.name, g.note, `made ${when(g.createdAt)}${g.createdByName ? ' by ' + g.createdByName : ''}`].filter(Boolean).join(' · ') }}</div>
        <div class="gsum"><span>{{ g.status === 'paid' ? 'Paid' : 'Total to pay' }}</span><b>{{ rm(g.total) }}</b></div>

        <div class="glist">
          <div v-for="c in members" :key="c.id">
            <span><button type="button" class="editlink" @click="$emit('open-claim', c)">{{ c.ref }}</button> · {{ typeLabel(c) }}</span>
            <span><b>{{ rm(c.amount) }}</b><button type="button" class="gi" :aria-label="'Excel claim form for ' + c.ref" :title="'Excel claim form for ' + c.ref" @click="sheetFor = [c]"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z M14 3v5h5 M9.5 12.5l5 5 M14.5 12.5l-5 5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></button><button type="button" class="gi gi-red" v-if="g.status === 'open'" :disabled="busy" :aria-label="'Remove ' + c.ref + ' from the group'" :title="'Remove ' + c.ref + ' from the group'" @click="remove(c)"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M8 12h8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></button></span>
          </div>
          <div class="muted" v-if="!members.length">Loading the claims…</div>
        </div>

        <div class="gbtns">
          <button class="btn" type="button" :disabled="!members.length" @click="sheetFor = members">Combined Excel</button>
          <button class="btn" type="button" :disabled="!!zipping || !members.length" @click="download()">{{ zipping || 'Download attachments' }}</button>
          <button class="btn" type="button" v-if="g.status === 'open'" :disabled="busy" @click="adding = !adding; addPick = []; addErr = ''">Add claims</button>
          <button class="btn gdanger" type="button" v-if="g.status === 'open'" :disabled="busy" @click="disband()">Disband group</button>
        </div>
        <div class="help" v-if="zipNote" role="status">{{ zipNote }}</div>

        <div class="gbox" v-if="adding">
          <b>{{ `Add ${g.name}'s claims that are waiting for Finance` }}</b>
          <div class="glist" style="margin-top:8px">
            <label v-for="c in addable" :key="c.id" class="gadd"><input type="checkbox" :value="c.id" v-model="addPick"><span>{{ c.ref }} · {{ typeLabel(c) }}</span><b>{{ rm(c.amount) }}</b></label>
            <div class="muted" v-if="!addable.length">No other claims from {{ g.name }} are waiting for Finance.</div>
          </div>
          <div class="notice error" v-if="addErr">{{ addErr }}</div>
          <div class="gfoot"><button class="btn" type="button" @click="adding = false">Cancel</button>
            <button class="btn btn-primary" type="button" :disabled="!addPick.length || busy" @click="add()">{{ addPick.length ? `Add ${addPick.length}` : 'Add' }}</button></div>
        </div>

        <div class="gbox" v-if="payee">
          <span class="lbl">Pay to</span>
          <div class="grow"><div><b>{{ payee.holder }}</b> · {{ payee.bank }} <b class="acct">{{ payee.account }}</b></div>
            <button type="button" class="btn btn-sm" @click="copy()">{{ copied ? 'Copied' : 'Copy' }}</button></div>
        </div>

        <!-- Open group: one payment for all of it -->
        <div class="gbox pay" v-if="g.status === 'open' && canPay">
          <h3>{{ `Pay ${rm(g.total)} to ${g.name}` }}</h3>
          <div class="grid2">
            <div class="field"><label for="gDate" class="req">Payment date</label><DateInput id="gDate" v-model="pay.payDate" /></div>
            <div class="field"><label for="gMeth" class="req">Method</label>
              <select class="input" id="gMeth" v-model="pay.payMethod"><option value="" disabled>Pick one</option><option v-for="(l, k) in PAY_METHODS" :key="k" :value="k">{{ l }}</option></select></div>
          </div>
          <div class="field"><label for="gRef">Reference <span class="muted">(optional)</span></label><input class="input" id="gRef" maxlength="120" v-model="pay.payRef" placeholder="Bank reference or transaction no."></div>
          <div class="field"><label class="req">Proof of payment slip (one file for the whole group)</label>
            <DriveFiles kind="claim-slips" :record-id="g.id" :label="g.ref" :key="'s' + g.id" @loaded="(n, l) => pay.paySlipLink = n ? l : ''" /></div>
          <label class="gtick"><input type="checkbox" v-model="amountOk"> <span>{{ `The slip shows ${rm(g.total)}` }}</span></label>
        </div>
        <!-- Paid group: locked -->
        <div class="field" v-if="g.status === 'paid'"><label>Proof of payment</label>
          <div class="help">{{ [`Paid on ${dmy(g.payDate)}`, PAY_METHODS[g.payMethod] || g.payMethod, g.payRef, g.paidByName ? 'by ' + g.paidByName : ''].filter(Boolean).join(' · ') }}</div>
          <DriveFiles kind="claim-slips" :record-id="g.id" :label="g.ref" readonly :key="'p' + g.id" /></div>

        <div class="notice error" v-show="actErr" style="margin:12px 0 0">{{ actErr }}</div>
        <div class="modal-foot">
          <button class="btn" type="button" @click="close()">Close</button>
          <button class="btn btn-primary" type="button" v-if="g.status === 'open' && canPay" :disabled="busy || !payReady" @click="doPay()">{{ busy ? 'Saving…' : 'Mark group as paid' }}</button>
        </div>
      </div>
    </div>
    <ClaimSheetDialog v-if="sheetFor" :claims="sheetFor" @close="sheetFor = null" />
  </div>
</template>

<script>
// Finance > Staff Claims, a payment group's page (18 Dec 2026, rules Draft 1.68; opened from the group row in the Claims list): its claims, the
// downloads, adding and taking out claims, and one payment (one slip) for the whole group. Logic in lib/claim-groups.js.
import DateInput from '@/components/DateInput.vue';
import DriveFiles from '@/components/DriveFiles.vue';
import ClaimSheetDialog from '@/components/claims/ClaimSheetDialog.vue';
import { addToGroup, disbandGroup, groupBlock, payGroup, removeFromGroup } from '@/lib/claim-groups.js';
import { PAY_METHODS, todayIso, typeLabel } from '@/lib/claims.js';
import { zipClaimFiles } from '@/lib/claim-attachments.js';
import { downloadBytes } from '@/lib/agreements/bytes.js';
import { friendlyError } from '@/lib/finance-data.js';
import { askConfirm } from '@/lib/confirm.js';
import { rm, dmy } from '@/lib/format.js';
import { useSession } from '@/stores/session.js';

const me = useSession();
const blankPay = () => ({ payDate: todayIso(), payMethod: '', payRef: '', paySlipLink: '' });

export default {
  components: { DateInput, DriveFiles, ClaimSheetDialog },
  props: { groups: { type: Array, default: () => [] }, claims: { type: Array, default: () => [] }, openId: { type: String, default: '' }, canPay: { type: Boolean, default: false } },
  emits: ['open-claim', 'done', 'opened'],
  data() {
    return { PAY_METHODS, gid: '', busy: false, actErr: '', sheetFor: null, zipping: '', zipNote: '', copied: false,
      adding: false, addPick: [], addErr: '', pay: blankPay(), amountOk: false };
  },
  computed: {
    g() { return this.gid ? this.groups.find(x => x.id === this.gid) || null : null; },
    members() { return this.g ? this.g.claimIds.map(id => this.claims.find(c => c.id === id)).filter(Boolean) : []; },
    payee() { return this.members.find(c => c.payee)?.payee || null; },
    // The same person's claims at New or Pending that are in no group
    addable() { return this.g ? this.claims.filter(c => c.uid === this.g.uid && c.status === 'checking' && !c.groupId) : []; },
    payReady() { return !!(this.pay.payDate && this.pay.payMethod && this.pay.paySlipLink && this.amountOk); }
  },
  watch: {
    // A claim popup's "Open group" asks for a group by id
    openId: { immediate: true, handler(id) { if (id) { this.open({ id }); this.$emit('opened'); } } },
    // Someone else paid or disbanded it while it was open
    g(now, was) { if (was && !now && this.gid) { this.gid = ''; this.actErr = ''; } }
  },
  methods: {
    rm, dmy, typeLabel,
    when(t) { const d = t?.toDate ? t.toDate() : null; return d ? dmy(d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' })) : ''; },
    open(x) { this.gid = x.id; this.pay = blankPay(); this.amountOk = false; this.adding = false; this.actErr = ''; this.zipNote = ''; },
    close() { this.gid = ''; this.sheetFor = null; },
    async run(fn) {
      this.busy = true; this.actErr = '';
      try { await fn(); return true; }
      catch (e) { this.actErr = e.code ? friendlyError(e, 'save it') : e.message; return false; }
      finally { this.busy = false; }
    },
    async remove(c) {
      const last = this.members.length === 1;
      if (!await askConfirm({ title: `Take ${c.ref} out of ${this.g.ref}?`, message: last ? 'It is the last claim, so the group will be disbanded.' : 'It goes back to Claims as New or Pending and can be paid or rejected by itself.', confirmText: 'Remove' })) return;
      await this.run(() => removeFromGroup(me, this.g, c.id));
    },
    async disband() {
      if (!await askConfirm({ title: `Disband ${this.g.ref}?`, message: `The ${this.members.length} claims go back to Claims, each on its own. Nothing is paid.`, confirmText: 'Disband' })) return;
      const ref = this.g.ref;
      if (await this.run(() => disbandGroup(me, this.g))) { this.gid = ''; this.$emit('done', `${ref} disbanded.`); }
    },
    async add() {
      const rows = this.addable.filter(c => this.addPick.includes(c.id));
      const why = groupBlock(rows, this.members);
      if (why) { this.addErr = why; return; }
      this.addErr = '';
      if (!await askConfirm({ title: `Add ${rows.length} to ${this.g.ref}?`, message: `${rows.map(c => c.ref).join(', ')} join this group. The total becomes ${rm(this.g.total + rows.reduce((t, c) => t + c.amount, 0))}.`, confirmText: 'Add' })) return;
      if (await this.run(() => addToGroup(me, this.g, rows))) { this.adding = false; this.addPick = []; }
    },
    async doPay() {
      const x = this.g, p = this.pay;
      if (!await askConfirm({ title: `Mark ${x.ref} as paid?`, message: `Pay ${rm(x.total)} to ${x.name} for ${x.claimIds.length} claims by ${PAY_METHODS[p.payMethod]} on ${dmy(p.payDate)}. All the claims become Paid together. This can't be undone.`, confirmText: 'Mark group as paid' })) return;
      let n = 0;
      if (await this.run(async () => { n = await payGroup(me, x, p); })) { this.gid = ''; this.$emit('done', `${x.ref} paid: ${n} claims marked as paid.`); }
    },
    async download() {
      this.zipping = 'Finding files…'; this.zipNote = '';
      try {
        const r = await zipClaimFiles(this.members, (n, of) => { this.zipping = `Downloading ${n} of ${of}…`; });
        if (r.zip) downloadBytes(r.zip, `${this.g.ref} attachments ${todayIso()}.zip`, 'application/zip');
        this.zipNote = r.failed.length ? `${r.failed.length} could not be downloaded${r.zip ? ', listed in the zip' : ''}: ${r.failed[0]}` : r.zip ? `${r.count} files downloaded.` : 'These claims have no files.';
      } catch (e) { this.zipNote = `The zip could not be made: ${e.message || e}`; }
      this.zipping = '';
    },
    async copy() {
      try { await navigator.clipboard.writeText(this.payee.account); this.copied = true; setTimeout(() => { this.copied = false; }, 1500); }
      catch { this.actErr = 'Could not copy. Select the number and copy it by hand.'; }
    }
  }
};
</script>

<style scoped>
.gsum { display: flex; justify-content: space-between; align-items: baseline; margin: 12px 0; padding: 12px 14px; border-radius: 10px; background: var(--accent-soft); }
.gsum b { font-size: 1.375rem; }
.glist { border: 1px solid var(--border); border-radius: 10px; margin-bottom: 12px; max-height: 14rem; overflow: auto; }
.glist > div, .glist > label { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 8px 12px; border-bottom: 1px solid var(--border); font-size: 0.8125rem; }
.glist > :last-child { border-bottom: 0; }
.gi { display: inline-flex; align-items: center; justify-content: center; width: 2rem; height: 2rem; margin-left: 0.25rem; padding: 0; border: 0; border-radius: 0.5rem; background: none; color: var(--accent, #c2410c); cursor: pointer; transition: background var(--fast), transform 0.12s ease; }
.gi:first-of-type { margin-left: 0.75rem; }
.gi:hover:not(:disabled) { background: var(--accent-soft); }
.gi:active:not(:disabled) { transform: scale(0.92); }
.gi-red { color: var(--red, #b42318); }
.gi-red:hover:not(:disabled) { background: color-mix(in srgb, var(--red, #b42318) 12%, transparent); }
.gi:disabled { opacity: 0.5; cursor: default; }
.gi:focus-visible { outline: 2px solid var(--accent, #c2410c); outline-offset: 1px; }
@media (prefers-reduced-motion: reduce) { .gi { transition: none; } }
.gadd { cursor: pointer; }
.gadd span { flex: 1; }
.gbtns { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
.gdanger { margin-left: auto; color: var(--red, #b42318); }
.gbox { margin-top: 12px; padding: 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--hover); }
.gbox h3 { font-size: 14px; margin: 0 0 8px; }
.grow { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-top: 4px; }
.acct { margin-left: 6px; }
.gfoot { display: flex; justify-content: flex-end; gap: 8px; margin-top: 10px; }
.gtick { display: flex; gap: 8px; align-items: center; margin-top: 8px; }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0 16px; }
@media (max-width: 640px) { .grid2 { grid-template-columns: 1fr; } .gdanger { margin-left: 0; } .gbtns .btn { flex: 1; } }
</style>
