<template>
  <div class="cf" :class="{ drag, ro: readonly }" @dragover.prevent="drag = !readonly" @dragleave.self="drag = false" @drop.prevent="drop">
    <ul v-if="files.length">
      <li v-for="f in files" :key="f.id">
        <button type="button" class="link cf-name" @click="view(f)">{{ f.name }}</button>
        <button type="button" class="editlink" v-if="!readonly" :disabled="busy" @click="remove(f)">Remove</button>
      </li>
    </ul>
    <div class="cf-foot" v-if="!readonly">
      <span class="help">Photo or PDF, drop files here</span>
      <label class="btn" :class="{ off: busy }">{{ busy ? `Uploading ${pct}%` : '+ Upload' }}
        <input type="file" multiple hidden :disabled="busy" accept="image/*,application/pdf" @change="pick"></label>
    </div>
    <span class="help" v-else-if="!files.length">No file.</span>
    <div class="notice error" v-show="error">{{ error }}</div>
    <FileViewer ref="viewer" />
  </div>
</template>

<script>
// The files of one expense line on a staff claim (14 Dec 2026). They all sit in the claim's Drive folder (kind 'claims');
// the line keeps which ones are its own. The parent holds the list: add(file) and remove(file).
import { uploadFile, removeFile } from '@/lib/drive.js';
import { askConfirm } from '@/lib/confirm.js';
import FileViewer from '@/components/FileViewer.vue';

export default {
  components: { FileViewer },
  props: { claimId: { type: String, required: true }, files: { type: Array, required: true }, prefix: { type: String, default: '' }, readonly: { type: Boolean, default: false },
    kind: { type: String, default: 'claims' }, label: { type: String, default: 'Claim' } },   // other Drive areas (16 Dec 2026: Company Property)
  emits: ['add', 'remove', 'folder', 'busy'],   // busy(+1 | -1): an upload started or finished
  data() { return { drag: false, busy: false, pct: 0, error: '' }; },
  methods: {
    view(f) { this.$refs.viewer.open({ ...f, kind: this.kind, recordId: this.claimId, download: true }); },
    pick(e) { const l = [...e.target.files]; e.target.value = ''; return this.send(l); },
    drop(e) { this.drag = false; return this.send([...e.dataTransfer.files]); },
    async send(list) {
      if (this.readonly || this.busy || !list.length) return;
      this.busy = true; this.error = ''; this.$emit('busy', 1);
      try {
        for (const [i, raw] of list.entries()) {
          if (!/^image\/|^application\/pdf$/.test(raw.type)) throw new Error(`${raw.name}: only photos and PDF files.`);
          const file = this.prefix ? new File([raw], `${this.prefix} - ${raw.name}`, { type: raw.type }) : raw;
          const r = await uploadFile(this.kind, this.claimId, file, p => { this.pct = Math.round(((i + p) / list.length) * 100); }, this.label);
          if (!r.file?.id) throw new Error('The upload did not finish. Try again.');
          this.$emit('folder', String(r));
          this.$emit('add', { id: r.file.id, name: r.file.name || file.name, url: r.file.webViewLink || String(r), mimeType: r.file.mimeType || raw.type });
        }
      } catch (e) { this.error = e.message; }
      this.busy = false; this.pct = 0; this.$emit('busy', -1);
    },
    async remove(f) {
      if (!await askConfirm({ title: 'Remove this file?', message: `${f.name} will be moved to the Drive trash.`, confirmText: 'Remove', danger: true })) return;
      this.error = '';
      try { await removeFile(this.kind, f.id); this.$emit('remove', f); }
      catch (e) { this.error = e.message; }
    }
  }
};
</script>

<style scoped>
.cf { border: 1px dashed var(--border); border-radius: 10px; padding: 10px 12px; background: color-mix(in srgb, var(--accent-soft) 25%, var(--surface)); display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
.cf.drag { border-color: var(--accent); background: var(--accent-soft); }
.cf.ro { border-style: solid; border-color: var(--line); background: var(--surface); }
ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
li { display: flex; justify-content: space-between; align-items: center; gap: 10px; font-size: 13px; }
.cf-name { border: 0; background: none; padding: 0; text-align: left; color: var(--accent); font-weight: 600; cursor: pointer; overflow-wrap: anywhere; min-width: 0; }
.cf-foot { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.btn.off { opacity: .6; pointer-events: none; }
.notice { margin: 0; }
</style>
