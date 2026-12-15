<template>
  <div class="cs">
    <ol class="track" :style="{ '--n': progress.length }" aria-label="Progress">
      <li v-for="p in progress" :key="p.label" :class="p.state"><span>{{ p.label }}</span><small v-if="p.sub">{{ p.sub }}</small></li>
    </ol>
    <div class="notice error" v-if="claim.status === 'rejected'" style="margin-bottom:10px">{{ `Reason: ${claim.rejectReason || ''}` }}</div>
    <div class="pbox top">
      <div><span class="lbl">{{ mine ? 'My claim' : `Claim from ${claim.name}` }}</span><b class="big">{{ rm(claim.amount) }}</b></div>
      <span class="pill" :class="status[2]">{{ status[mine ? 1 : 0] }}</span>
    </div>
    <div class="pbox" v-if="claim.payee">
      <span class="lbl">Pay to</span>
      <div class="pay-row">
        <div class="min0"><b>{{ claim.payee.holder }}</b> · {{ claim.payee.bank }}<b class="acct">{{ claim.payee.account }}</b></div>
        <button type="button" class="btn btn-sm" v-if="!mine" @click="copyAccount()">{{ copied ? 'Copied' : 'Copy' }}</button>
      </div>
      <div class="help" v-if="copyFailed">Could not copy. Select the number and copy it by hand.</div>
      <div class="two"><div><span class="lbl">Company</span><b>{{ claim.company }}</b></div><div><span class="lbl">I/C no.</span><b>{{ claim.payee.ic }}</b></div></div>
    </div>
    <!-- Finance's pay form, or the proof of payment -->
    <slot></slot>
    <div class="pbox" v-if="!claim.items">
      <div class="two flat"><div><span class="lbl">For</span><b>{{ TYPES[claim.type] || claim.type }}</b></div><div><span class="lbl">Date spent</span><b>{{ dmy(claim.date) }}</b></div></div>
      <span class="lbl" style="margin-top:10px">Description</span><div class="desc">{{ claim.description }}</div>
    </div>
  </div>
</template>

<script>
// The left column of a claim popup (14 Dec 2026): progress bar, amount, where it is paid to. Used by My Claims (mine) and
// Finance > Staff Claims. Give it :key="claim.id" so "Copied" does not carry over to another claim.
import { TYPES, STATUS } from '@/lib/claims.js';
import { rm, dmy } from '@/lib/format.js';

export default {
  props: { claim: { type: Object, required: true }, mine: { type: Boolean, default: false } },
  data() { return { TYPES, copied: false, copyFailed: false }; },
  computed: {
    status() { return STATUS[this.claim.status] || STATUS.submitted; },
    // A step of the bar: { label, state: done | now | bad | off | '', sub }
    progress() {
      const c = this.claim;
      const at = a => (c.history || []).find(h => h.action === a), sub = h => (h ? `${this.when(h.at)} · ${h.byName}` : '');
      const ap = at('approved'), out = [{ label: 'Submitted', state: 'done', sub: sub(at('submitted')) }];
      if (ap) out.push({ label: 'Approved', state: 'done', sub: sub(ap) });
      else if (c.status === 'submitted') out.push({ label: 'Director approval', state: 'now', sub: 'Waiting' });
      if (c.status === 'rejected') out.push({ label: 'Rejected', state: 'bad', sub: sub(at('rejected')) });
      else if (c.status === 'withdrawn') out.push({ label: 'Withdrawn', state: 'off', sub: sub(at('withdrawn')) });
      else out.push({ label: 'Paid', state: c.status === 'paid' ? 'done' : c.status === 'checking' ? 'now' : '', sub: c.status === 'paid' ? sub(at('paid')) : c.status === 'checking' ? 'Waiting' : '' });
      return out;
    }
  },
  methods: {
    rm, dmy,
    when(t) { return t?.toDate ? t.toDate().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Just now'; },
    async copyAccount() {
      try { await navigator.clipboard.writeText(this.claim.payee.account); this.copied = true; this.copyFailed = false; }
      catch { this.copyFailed = true; }
    }
  }
};
</script>

<style scoped>
.cs { min-width: 0; }
.track { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 6px; list-style: none; margin: 0 0 12px; padding: 0; }
.track li { border-top: 4px solid var(--line); padding-top: 6px; font-size: 13px; color: var(--muted); overflow-wrap: anywhere; }
.track span, .track small { display: block; }
.track small { font-size: 11px; font-weight: 400; color: var(--muted); }
.track li.done { border-color: var(--green); color: var(--text); }
.track li.now { border-color: #D8A13A; color: var(--text); font-weight: 600; }
.track li.bad { border-color: var(--danger, #b3261e); color: var(--danger, #b3261e); font-weight: 600; }
.track li.off { border-color: var(--muted); color: var(--text); }
.pbox { border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; margin-bottom: 10px; }
.pbox.top, .pay-row { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.lbl { display: block; font-size: 12px; color: var(--muted); }
.big { display: block; font-size: 1.75rem; line-height: 1.2; }
.min0 { min-width: 0; overflow-wrap: anywhere; }
.acct { display: block; font-size: 1.25rem; letter-spacing: .5px; }
.two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--line); overflow-wrap: anywhere; }
.two.flat { margin-top: 0; padding-top: 0; border-top: 0; }
.desc { white-space: pre-wrap; font-size: 13px; }
</style>
