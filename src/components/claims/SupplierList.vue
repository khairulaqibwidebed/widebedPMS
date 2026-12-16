<template>
  <div>
    <div class="notice error" v-show="loadErr">{{ loadErr }}</div>
    <div class="notice ok" v-show="okMsg">{{ okMsg }}</div>
    <div class="loading-bar" v-show="loading"></div>

    <div class="toolbar tb-split">
      <input class="input sl-search" type="search" placeholder="Search name or TIN" v-model="search" aria-label="Search suppliers">
      <button class="btn btn-primary" type="button" v-if="canEdit" @click="openEdit(null)">+ Add supplier</button>
    </div>

    <section class="card">
      <div class="card-head"><h2>Suppliers</h2><span class="help">{{ `${list.length} with a TIN` }}</span></div>
      <Paged :items="shown" v-slot="{ pageRows }">
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Supplier</th><th>TIN</th><th>Local / Foreign</th><th>Last updated</th><th></th></tr></thead>
            <tbody>
              <tr class="m-row" :class="{ clickable: canEdit }" v-for="s in pageRows" :key="s.id" @click="canEdit && openEdit(s)">
                <td>{{ s.name }}</td><td>{{ s.tin }}</td><td>{{ ORIGINS[s.origin] }}</td><td>{{ updated(s) }}</td>
                <td class="num"><button class="editlink" type="button" v-if="canEdit" @click.stop="openEdit(s)">Edit</button></td>
                <td class="ct-m"><div class="mc-body">
                  <div class="mc-title">{{ s.name }}</div>
                  <div class="mc-line"><span>{{ s.tin }}</span><span class="muted">{{ ORIGINS[s.origin] }}</span></div>
                  <div class="mc-sub">{{ `Updated ${updated(s)}` }}</div>
                </div></td>
              </tr>
              <SkeletonRows v-if="loading && !list.length" table :cols="5" />
              <tr v-show="!loading && !shown.length"><td colspan="5" class="muted">{{ search ? 'No suppliers match the search.' : 'No suppliers yet. They are added when a claim is sent with an e-Invoice and a TIN.' }}</td></tr>
            </tbody>
          </table>
        </div>
      </Paged>
    </section>

    <div class="modal-back" v-if="edit" @click.self="close()" v-esc="close">
      <form class="modal" role="dialog" aria-label="Supplier" style="max-width:420px" @submit.prevent="save()">
        <h2>{{ edit.old ? 'Edit supplier' : 'Add supplier' }}</h2>
        <div class="field"><label for="slName" class="req">Supplier's name</label><input class="input" id="slName" maxlength="120" v-model="edit.name"></div>
        <div class="field"><label for="slTin" class="req">TIN</label><input class="input" id="slTin" maxlength="40" v-model="edit.tin" placeholder="e.g. C1234567890"></div>
        <div class="field"><label for="slOrigin" class="req">Local or foreign</label>
          <select class="input" id="slOrigin" v-model="edit.origin"><option v-for="(l, k) in ORIGINS" :key="k" :value="k">{{ l }}</option></select></div>
        <div class="help">Past claims keep what they were sent with.</div>
        <div class="notice error" v-show="err">{{ err }}</div>
        <div class="modal-foot">
          <button class="btn btn-danger sl-del" type="button" v-if="edit.old" :disabled="busy" @click="remove()">Delete</button>
          <button class="btn" type="button" :disabled="busy" @click="close()">Cancel</button>
          <button class="btn btn-primary" type="submit" :disabled="busy">{{ busy ? 'Saving…' : 'Save' }}</button>
        </div>
      </form>
    </div>
  </div>
</template>

<script>
// Finance > Staff Claims > Suppliers (16 Dec 2026). Everyone with the Claims tick sees the list; Claims Full adds, edits, deletes.
import { watchSuppliers, saveSupplier, deleteSupplier } from '@/lib/claim-suppliers.js';
import { ORIGINS } from '@/lib/claims.js';
import { can } from '@/lib/access.js';
import { friendlyError } from '@/lib/finance-data.js';
import { askConfirm } from '@/lib/confirm.js';
import { dmy } from '@/lib/format.js';
import { useSession } from '@/stores/session.js';
import { liveMixin } from '@/lib/use-live.js';

const me = useSession();
// The saved time as a Malaysia-time date
const day = t => (t?.toDate ? new Date(t.toDate().getTime() + 8 * 3600e3).toISOString().slice(0, 10) : '');

export default {
  mixins: [liveMixin],
  data() { return { ORIGINS, list: [], loading: true, loadErr: '', okMsg: '', search: '', edit: null, err: '', busy: false, canEdit: can(me, 'claims.edit') }; },
  computed: {
    shown() {
      const q = this.search.trim().toLowerCase();
      return q ? this.list.filter(s => [s.name, s.tin].some(v => String(v || '').toLowerCase().includes(q))) : this.list;
    }
  },
  mounted() {
    this.liveUse('suppliers', watchSuppliers(rows => { this.list = rows; this.loading = false; },
      e => { this.loadErr = e.friendly || friendlyError(e, 'load the suppliers'); this.loading = false; }));
  },
  methods: {
    updated(s) { return [day(s.updatedAt) && dmy(day(s.updatedAt)), s.updatedByName].filter(Boolean).join(', '); },
    openEdit(s) { this.err = ''; this.okMsg = ''; this.edit = { old: s, name: s?.name || '', tin: s?.tin || '', origin: s?.origin || 'local' }; },
    close() { if (!this.busy) this.edit = null; },
    async run(fn, done) {
      this.busy = true; this.err = '';
      try { await fn(); this.okMsg = done; this.edit = null; }
      catch (e) { this.err = e.code ? friendlyError(e, 'save it') : e.message; }
      this.busy = false;
    },
    save() {
      const e = this.edit;
      return this.run(() => saveSupplier(me, e.old, e), `${e.name.trim()} saved.`);
    },
    async remove() {
      const s = this.edit.old;
      if (!await askConfirm({ title: 'Delete supplier?', message: `${s.name} is taken off the list. Past claims are not changed.`, confirmText: 'Delete', danger: true })) return;
      return this.run(() => deleteSupplier(me, s), `${s.name} deleted.`);
    }
  }
};
</script>

<style scoped>
.sl-search { flex: 1 1 14rem; }
.modal-foot .sl-del { margin-right: auto; }
</style>
