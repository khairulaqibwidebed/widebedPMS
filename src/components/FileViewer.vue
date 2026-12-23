<template>
  <Teleport to="body">
    <div class="modal-back fv-back" :class="{ top: file.local }" v-if="file" @click.self="close" v-esc="close">
      <div class="modal vwr" role="dialog" :aria-label="file.name">
        <div class="vwr-head"><b>{{ file.name }}</b><span><a class="btn" v-if="file.url" :href="file.url" target="_blank" rel="noopener">Open in Drive</a> <button type="button" class="btn" v-if="(file.download || file.local) && src" :disabled="saving" @click="save">{{ saving ? 'Downloading…' : 'Download' }}</button> <button type="button" class="btn" @click="close">Close</button></span></div>
        <div class="vwr-body">
          <p class="help loading-line" v-if="loading">Loading…{{ progress ? ` ${progress}%` : '' }}</p>
          <div class="notice error" v-else-if="error">{{ error }}</div>
          <img v-else-if="type === 'image'" :src="src" :alt="file.name">
          <video v-else-if="type === 'video'" :src="src" controls></video>
          <iframe v-else-if="type === 'pdf'" :src="src" title="PDF"></iframe>
          <p class="help" v-else>{{ file.url ? "This file type can't be previewed here. Use Open in Drive." : "This file type can't be previewed here. Use Download." }}</p>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script>
import { previewBlob, driveId, downloadFile } from '@/lib/drive.js';
import { toast } from '@/lib/toast.js';

// One in-site viewer for a page. Put <FileViewer ref="viewer" /> on the page and call
//   this.$refs.viewer.open({ name, url, kind })   // kind = the Drive area the file was uploaded to ('expenses', 'issues', …)
// Links that aren't uploaded Drive files just open in a new tab. download: true adds a Download button (Announcements, 5 Nov 2026).
export default {
  data() { return { seq: 0, file: null, src: '', loading: false, error: '', type: '', saving: false, progress: 0 }; },
  methods: {
    async open(f) {
      const id = f.id || driveId(f.url);
      if (!id || !f.kind) { window.open(f.url, '_blank', 'noopener'); return; }
      const seq = this.seq = (this.seq || 0) + 1;
      this.file = f; this.src = ''; this.error = ''; this.type = this.guess(f.name); this.loading = true; this.progress = 0;
      try {
        const u = await previewBlob(f.kind, id, f.recordId || '', { large: this.type !== 'other', wanted: () => this.seq === seq, onProgress: p => { if (this.seq === seq) this.progress = p; } });
        if (this.seq !== seq) { URL.revokeObjectURL(u); return; }
        this.src = u;
        const blob = await (await fetch(u)).blob();
        this.type = blob.type.startsWith('image/') ? 'image' : blob.type.startsWith('video/') ? 'video' : blob.type === 'application/pdf' ? 'pdf' : 'other';
      } catch (e) {
        if (this.seq !== seq) return;
        this.error = f.url && !e.message.includes('Open it in Drive') ? `${e.message} Use Open in Drive.` : e.message;
      }
      if (this.seq === seq) this.loading = false;
    },
    // 10 Dec 2026: a file made here in the browser (a PDF not saved anywhere): shown from memory, downloaded as is
    openLocal(blob, name) {
      this.close();
      this.file = { name, local: true }; this.src = URL.createObjectURL(blob); this.error = ''; this.loading = false;
      this.type = blob.type === 'application/pdf' ? 'pdf' : this.guess(name);
    },
    // The screen shows a resized copy of a photo, so Download fetches the original
    async save() {
      const f = this.file;
      if (f.local) { const a = document.createElement('a'); a.href = this.src; a.download = f.name; a.click(); return; }
      this.saving = true;
      try { await downloadFile(f.kind, f.id || driveId(f.url), f.name, f.recordId || ''); } catch (e) { toast(e.message); }
      this.saving = false;
    },
    guess(n = '') { return /\.(png|jpe?g|gif|webp|heic)$/i.test(n) ? 'image' : /\.(mp4|mov|webm|m4v)$/i.test(n) ? 'video' : /\.pdf$/i.test(n) ? 'pdf' : 'other'; },
    close() { this.seq = (this.seq || 0) + 1; if (this.src) URL.revokeObjectURL(this.src); this.file = null; this.src = ''; }
  }
};
</script>

<style scoped>
.fv-back.top { z-index: 1300; }   /* over the popup that made the file */
.vwr { max-width: 960px; width: 100%; padding: 14px 18px; }
.vwr-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 10px; }
.vwr-body { display: flex; justify-content: center; align-items: center; min-height: 200px; }
.vwr-body img, .vwr-body video { max-width: 100%; max-height: 72vh; border-radius: 8px; }
.vwr-body iframe { width: 100%; height: 72vh; border: 0; border-radius: 8px; }
</style>
