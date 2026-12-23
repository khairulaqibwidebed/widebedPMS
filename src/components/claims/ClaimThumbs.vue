<template>
  <div class="thumbs">
    <button type="button" class="thumb" v-for="f in files" :key="f.id" :title="`View ${f.name}`" @click="view(f)">
      <span class="pic"><img v-if="src[f.id]" :src="src[f.id]" :alt="f.name"><span v-else>{{ f.mimeType === 'application/pdf' ? 'PDF' : failed[f.id] ? 'None' : '…' }}</span></span>
      <span class="txt"><b>{{ f.label }}</b><span class="name">{{ f.name }}</span></span>
      <span class="go">View</span>
    </button>
    <FileViewer ref="viewer" />
  </div>
</template>

<script>
// A claim expense's files, one row each with a small preview (14 Dec 2026). Mounted only when the expense card is open, so a picture is
// fetched only then (a 600 px copy). files: [{ id, name, url, mimeType, label }] in the claim's Drive folder.
import { fileBlob } from '@/lib/drive.js';
import FileViewer from '@/components/FileViewer.vue';

export default {
  components: { FileViewer },
  props: { files: { type: Array, required: true }, claimId: { type: String, required: true } },
  data() { return { src: {}, failed: {} }; },
  mounted() {
    this.files.filter(f => String(f.mimeType).startsWith('image/')).forEach(async f => {
      try {
        const u = await fileBlob('claims', f.id, this.claimId, 600);
        if (this.gone) URL.revokeObjectURL(u); else this.src[f.id] = u;
      } catch { this.failed[f.id] = true; }
    });
  },
  beforeUnmount() { this.gone = true; Object.values(this.src).forEach(u => URL.revokeObjectURL(u)); },
  methods: { view(f) { this.$refs.viewer.open({ ...f, kind: 'claims', recordId: this.claimId, download: true }); } }
};
</script>

<style scoped>
.thumbs { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
.thumb { display: flex; align-items: center; gap: 12px; min-width: 0; border: 1px solid var(--line); border-radius: 10px; padding: 8px 12px; background: var(--surface); text-align: left; font: inherit; color: inherit; cursor: pointer; }
.thumb:hover { border-color: var(--accent); }
.pic { width: 44px; height: 44px; flex: none; border-radius: 6px; background: var(--hover); display: grid; place-items: center; overflow: hidden; font-size: 10px; text-align: center; color: var(--muted); }
.pic img { width: 100%; height: 100%; object-fit: cover; }
.txt { display: grid; grid-template-columns: minmax(0, 1fr); min-width: 0; flex: 1; }
.txt b { font-size: 13px; }
.name { font-size: 12px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.go { color: var(--accent); font-size: 13px; font-weight: 600; }
</style>
