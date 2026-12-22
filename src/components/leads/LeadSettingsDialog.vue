<template>
  <div class="modal-back" @click.self="$emit('close')" v-esc="() => $emit('close')">
    <div class="modal lsd" role="dialog" aria-label="Tenant leads settings">
      <div class="lsd-head"><h2>Tenant leads settings</h2><button type="button" class="lsd-x" aria-label="Close" @click="$emit('close')">✕</button></div>
      <div class="tabs lsd-tabs" role="tablist">
        <button type="button" role="tab" :class="{ on: tab === 'sources' }" :aria-selected="tab === 'sources'" @click="tab = 'sources'">Sources</button>
        <button type="button" role="tab" :class="{ on: tab === 'templates' }" :aria-selected="tab === 'templates'" @click="tab = 'templates'">Templates</button>
      </div>
      <div v-if="tab === 'sources'" class="lsd-body">
        <p class="lsd-help" style="margin-top:0">The choices in the Source box, in this order. Drag a row to move it. Renaming or removing one doesn't change leads that already have it.</p>
        <p class="muted" v-if="loading">Loading…</p>
        <template v-else>
          <ul class="src-list" @dragover.prevent>
            <li v-for="(x, i) in sources" :key="x + i" :draggable="editIdx === -1" :class="{ drag: dragFrom === i, over: dragOver === i && dragFrom !== i }"
              @dragstart="dragFrom = i; $event.dataTransfer.effectAllowed = 'move'" @dragenter.prevent="dragOver = i" @dragend="dragFrom = -1; dragOver = -1" @drop.prevent="dropOn(i)">
              <span class="src-h" aria-hidden="true">⋮⋮</span>
              <template v-if="editIdx === i">
                <input class="input src-edit" v-model="editText" maxlength="40" aria-label="Source name" @keydown.enter.prevent="commitEdit()" @keydown.esc.stop.prevent="editIdx = -1" @blur="commitEdit()" ref="edit">
              </template>
              <template v-else>
                <b class="src-name">{{ x }}<span class="src-tag" v-if="locked(x)">Locked</span></b>
                <span class="src-lock" v-if="locked(x)" title="The website chat adds leads with this source" aria-label="Used by the website chat"><Icon name="lock" /></span>
                <span class="src-tools" v-else>
                  <button type="button" class="src-btn" :aria-label="`Rename ${x}`" title="Rename" @click="startEdit(i)"><Icon name="pencil" /></button>
                  <button type="button" class="src-btn rm" :aria-label="`Remove ${x}`" title="Remove" @click="removeSource(i)">✕</button>
                </span>
              </template>
            </li>
          </ul>
          <div class="src-add">
            <input class="input" v-model="newSource" maxlength="40" placeholder="New source, e.g. Facebook" aria-label="New source" @keydown.enter.prevent="addSource()">
            <button class="btn" @click="addSource()" :disabled="!newSource.trim() || sources.length >= 30">+ Add</button>
          </div>
        </template>
        <div class="notice error" v-show="err">{{ err }}</div>
        <div class="modal-foot"><span class="grow"></span><button class="btn" @click="$emit('close')">Cancel</button><button class="btn btn-primary" @click="saveSourceList()" :disabled="saving || loading">Save sources</button></div>
      </div>
      <LeadTemplatesDialog v-else embedded :my-name="myName" @close="$emit('close')" />
    </div>
  </div>
</template>

<script>
import Icon from '@/components/Icon.vue';
import LeadTemplatesDialog from '@/components/leads/LeadTemplatesDialog.vue';
import { askConfirm } from '@/lib/confirm.js';
import { loadSources, saveSources, LOCKED_SOURCES } from '@/lib/lead-contact.js';
import { friendlyError } from '@/lib/finance-data.js';

// Settings popup for the Tenant Leads page (21 Dec 2026, Khairul): Sources and Templates as tabs (Directors and Branch Directors; the page shows the button only to them)
export default {
  components: { Icon, LeadTemplatesDialog },
  props: { myName: { type: String, default: '' } },
  emits: ['close', 'sources'],
  data() { return { tab: 'sources', sources: [], loading: true, saving: false, err: '', newSource: '', editIdx: -1, editText: '', dragFrom: -1, dragOver: -1 }; },
  async mounted() { this.sources = await loadSources(); this.loading = false; },
  methods: {
    locked(x) { return LOCKED_SOURCES.some(l => l.toLowerCase() === String(x).toLowerCase()); },
    addSource() {
      const t = this.newSource.trim().slice(0, 40); if (!t) return;
      if (this.sources.some(x => x.toLowerCase() === t.toLowerCase())) { this.err = `${t} is already in the list.`; return; }
      this.err = ''; this.sources.push(t); this.newSource = '';
    },
    startEdit(i) { this.editIdx = i; this.editText = this.sources[i]; this.err = ''; this.$nextTick(() => { const el = [].concat(this.$refs.edit || [])[0]; el?.focus(); el?.select(); }); },
    commitEdit() {
      const i = this.editIdx; if (i < 0) return;
      const t = this.editText.trim().slice(0, 40);
      this.editIdx = -1;
      if (!t || t === this.sources[i]) return;
      if (this.sources.some((x, j) => j !== i && x.toLowerCase() === t.toLowerCase())) { this.err = `${t} is already in the list.`; return; }
      this.err = ''; this.sources.splice(i, 1, t);
    },
    dropOn(to) {
      const from = this.dragFrom; this.dragFrom = -1; this.dragOver = -1;
      if (from < 0 || from === to) return;
      const [x] = this.sources.splice(from, 1); this.sources.splice(to, 0, x);
    },
    async removeSource(i) {
      const x = this.sources[i];
      if (!await askConfirm({ title: 'Remove this source?', message: `"${x}" will be removed when you press Save sources. Leads that already have it keep it.`, confirmText: 'Remove', danger: true })) return;
      this.sources.splice(i, 1);
    },
    async saveSourceList() {
      this.saving = true; this.err = '';
      try { const items = await saveSources(this.sources, this.myName); this.$emit('sources', items); this.$emit('close'); }
      catch (e) { this.err = friendlyError(e, 'save the sources'); }
      this.saving = false;
    }
  }
};
</script>

<style scoped>
.lsd { max-width: 860px; width: calc(100% - 32px); max-height: 92vh; overflow-y: auto; }
.lsd-head { display: flex; justify-content: space-between; align-items: center; }
.lsd-head h2 { margin: 0; }
.lsd-x { border: 0; background: none; color: var(--muted); font-size: 20px; cursor: pointer; line-height: 1; padding: 2px 6px; }
.lsd-tabs { margin-top: 10px; }
.lsd-help { color: var(--muted); font-size: 13px; margin: 10px 0 0; }
.grow { flex: 1; }
.src-list { list-style: none; margin: 0 0 12px; padding: 0; max-width: 560px; }
.src-list li { display: flex; align-items: center; gap: 10px; padding: 9px 4px; border-bottom: 1px solid var(--border); background: var(--surface); }
.src-list li.drag { opacity: .4; }
.src-list li.over { box-shadow: 0 -2px 0 var(--accent); }
.src-h { color: var(--border); letter-spacing: -2px; cursor: grab; user-select: none; font-size: 15px; }
.src-name { flex: 1; font-weight: 600; min-width: 0; }
.src-tag { display: inline-block; background: #e3effd; color: #1f4f99; border-radius: 999px; padding: 1px 9px; font-size: 12px; font-weight: 700; margin-left: 8px; }
.src-edit { flex: 1; padding: 5px 10px; }
.src-lock { color: var(--muted); font-size: 15px; width: 28px; display: grid; place-items: center; }
.src-tools { display: inline-flex; gap: 2px; }
.src-btn { border: 0; background: none; color: var(--muted); cursor: pointer; font-size: 14px; width: 28px; height: 28px; border-radius: 8px; }
.src-btn:hover { background: var(--accent-soft); color: var(--accent); }
.src-btn.rm:hover { color: #b3261e; }
.src-add { display: flex; gap: 8px; max-width: 560px; }
.src-add .input { flex: 1; }
</style>
