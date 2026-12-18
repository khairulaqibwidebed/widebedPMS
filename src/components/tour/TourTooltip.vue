<template>
  <div class="tt" :class="'side-' + side" :style="boxWidth ? { width: boxWidth + 'px' } : null" role="dialog" aria-modal="false" :aria-labelledby="'ttTitle'" aria-describedby="ttBody">
    <span v-if="arrow !== null && side !== 'center'" class="tt-arrow" :style="arrowStyle" aria-hidden="true"></span>
    <div class="tt-head">
      <span class="tt-count">{{ `Step ${n} of ${total}` }}</span>
      <button type="button" class="tt-x" aria-label="Exit tutorial" title="Exit tutorial" @click="$emit('close')">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
      </button>
    </div>
    <div class="tt-bar" role="progressbar" aria-label="Tutorial progress" aria-valuemin="1" :aria-valuemax="total" :aria-valuenow="n">
      <span v-for="i in total" :key="i" :class="{ on: i <= n }"></span>
    </div>
    <h3 class="tt-title" id="ttTitle">{{ title }}</h3>
    <p class="tt-body" id="ttBody">{{ body }}</p>
    <p class="tt-note" v-if="searching">Opening the page…</p>
    <p class="tt-note quiet" v-else-if="missing">Can’t point at this part on your screen yet. Carry on with Next.</p>
    <div class="tt-tip" v-if="tip">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/></svg>
      <span>{{ tip }}</span>
    </div>
    <img v-if="image" class="tt-img" :src="image" alt="">

    <!-- Extras for the important steps: a longer explanation, an example file, and what happens in other systems -->
    <div class="tt-xbtns" v-if="extras.length">
      <button v-for="x in extras" :key="x.key" type="button" class="tt-xbtn" :class="{ on: open === x.key }" :aria-expanded="String(open === x.key)" @click="open = open === x.key ? '' : x.key">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="x.icon"></svg>{{ x.label }}
      </button>
    </div>
    <div class="tt-panel" v-if="open === 'more'">
      <ul class="tt-list"><li v-for="(m, i) in more" :key="i">{{ m }}</li></ul>
    </div>
    <div class="tt-panel" v-else-if="open === 'example'">
      <p class="tt-ex-title">{{ example.title }}</p>
      <div class="tt-table-wrap" v-if="example.table">
        <table class="tt-table">
          <thead><tr><th v-for="c in example.table.columns" :key="c">{{ c }}</th></tr></thead>
          <tbody><tr v-for="(r, i) in example.table.rows" :key="i"><td v-for="(v, j) in r" :key="j">{{ v }}</td></tr></tbody>
        </table>
      </div>
      <img v-if="example.image" class="tt-ex-img" :src="example.image" :alt="example.title">
      <dl class="tt-notes" v-if="example.notes && example.notes.length">
        <template v-for="(nt, i) in example.notes" :key="i"><dt>{{ nt[0] }}</dt><dd>{{ nt[1] }}</dd></template>
      </dl>
      <div class="tt-dl" v-if="example.files && example.files.length">
        <a v-for="fl in example.files" :key="fl.href" class="tt-dl-link" :href="base + fl.href" :download="fl.name">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>{{ fl.label }}</a>
      </div>
    </div>
    <div class="tt-panel" v-else-if="open === 'next'">
      <ol class="tt-flow">
        <li v-for="(it, i) in next" :key="i">
          <span class="tt-sys" :class="'sys-' + it.sys" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" v-html="SYS[it.sys]?.icon || SYS.pms.icon"></svg></span>
          <div class="tt-flow-body">
            <b>{{ SYS[it.sys]?.label || it.sys }}</b><span>{{ it.text }}</span>
            <div v-if="it.mock" class="tt-mock" :class="'mock-' + it.sys">
              <template v-if="it.sys === 'tms'"><span class="mk-col">{{ it.mock[0] }}</span><span class="mk-title">{{ it.mock[1] }}</span></template>
              <template v-else-if="it.sys === 'drive'"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg><span>{{ it.mock.join(' › ') }}</span></template>
              <template v-else><b>{{ it.mock[0] }}</b><span>{{ it.mock[1] }}</span></template>
            </div>
          </div>
        </li>
      </ol>
    </div>
    <div class="tt-foot">
      <button type="button" class="tt-skip" @click="$emit('skip')">Skip tour</button>
      <span class="tt-btns">
        <button type="button" class="btn" v-if="n > 1" @click="$emit('back')">Back</button>
        <button type="button" class="btn btn-primary" ref="next" @click="$emit('next')">{{ n === total ? 'Finish' : 'Next' }}</button>
      </span>
    </div>
  </div>
</template>

<script>
// The other systems a step can touch, for "What happens next"
const SYS = {
  pms: { label: 'In the PMS', icon: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/>' },
  tms: { label: 'TMS (task system)', icon: '<rect x="3" y="3" width="7" height="18" rx="1.5"/><rect x="14" y="3" width="7" height="11" rx="1.5"/>' },
  drive: { label: 'Google Drive', icon: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>' },
  notify: { label: 'Notification', icon: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>' },
  sheet: { label: 'Google Sheet', icon: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>' },
  pdf: { label: 'PDF document', icon: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>' },
  whatsapp: { label: 'WhatsApp', icon: '<path d="M21 12a9 9 0 0 1-13.4 7.9L3 21l1.1-4.6A9 9 0 1 1 21 12z"/>' }
};
// One step of a tutorial walkthrough (14 Dec 2026). Placed by TourOverlay next to the highlighted element.
// No comment above the root element: in dev it would turn the root into a fragment and TourOverlay could not measure it.
export default {
  props: {
    title: String, body: String, tip: String, image: String,
    n: Number, total: Number, side: { type: String, default: 'center' }, arrow: { type: Number, default: null },
    missing: Boolean, searching: Boolean, width: { type: Number, default: 0 },
    more: Array, example: Object, next: Array          // optional extras (data/tutorial-extras.js)
  },
  data: () => ({ open: '', base: import.meta.env.BASE_URL || '/', SYS }),
  emits: ['next', 'back', 'skip', 'close'],
  computed: {
    extras() {
      return [
        this.more?.length && { key: 'more', label: 'Learn more', icon: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>' },
        this.example && { key: 'example', label: 'See an example', icon: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>' },
        this.next?.length && { key: 'next', label: 'What happens next', icon: '<path d="M5 12h14M13 6l6 6-6 6"/>' }
      ].filter(Boolean);
    },
    // An example table needs more room: the tooltip widens to 460px while it is open (never wider than the screen)
    boxWidth() { return this.open === 'example' && this.example?.table ? Math.max(this.width || 340, 460) : this.width; },
    arrowStyle() {
      const s = this.side;
      if (s === 'top' || s === 'bottom') return { left: this.arrow - 7 + 'px', [s === 'bottom' ? 'top' : 'bottom']: '-7px' };
      return { top: this.arrow - 7 + 'px', [s === 'right' ? 'left' : 'right']: '-7px' };
    }
  },
  methods: { focusNext() { this.$refs.next?.focus({ preventScroll: true }); } }
};
</script>

<style scoped>
.tt { position: relative; width: 340px; max-width: calc(100vw - 24px); box-sizing: border-box; background: var(--surface); color: var(--text);
  border-radius: 14px; padding: 16px 18px 14px; box-shadow: 0 18px 48px rgba(10, 12, 16, .3); display: flex; flex-direction: column; gap: 10px;
  animation: tt-in var(--med, .22s) var(--ease, ease); }
@keyframes tt-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
.tt-arrow { position: absolute; width: 14px; height: 14px; background: var(--surface); transform: rotate(45deg); border-radius: 2px; }
.tt-head { display: flex; align-items: center; justify-content: space-between; }
.tt-count { font-size: 12px; font-weight: 700; color: var(--accent); letter-spacing: .02em; }
.tt-x { width: 32px; height: 32px; margin: -6px -8px -6px 0; border: 0; border-radius: 8px; background: none; color: var(--muted); display: grid; place-items: center; cursor: pointer; }
.tt-x:hover { background: var(--hover); color: var(--text); }
.tt-bar { display: flex; gap: 4px; }
.tt-bar span { flex: 1; height: 4px; border-radius: 2px; background: var(--chip); transition: background var(--med, .22s); }
.tt-bar span.on { background: var(--brand); }
.tt-title { margin: 2px 0 0; font-size: 16px; line-height: 1.3; }
.tt-body { margin: 0; font-size: 13.5px; line-height: 1.5; color: var(--text-2); }
.tt-note { margin: 0; font-size: 12.5px; color: var(--amber); background: var(--amber-soft); border-radius: 8px; padding: 7px 10px; }
.tt-note.quiet { color: var(--text-3, var(--muted)); background: none; padding: 0; font-size: 12px; }
.tt-tip { display: flex; gap: 8px; align-items: flex-start; font-size: 12.5px; color: var(--text-2); background: var(--bg); border-radius: 8px; padding: 8px 10px; }
.tt-tip svg { flex: none; margin-top: 1px; color: var(--amber); }
.tt-img { width: 100%; border-radius: 8px; border: 1px solid var(--border); }
.tt-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 2px; }
.tt-skip { border: 0; background: none; padding: 8px 0; color: var(--muted); font-size: 13px; font-weight: 500; cursor: pointer; }
.tt-skip:hover { color: var(--text); text-decoration: underline; }
.tt-btns { display: flex; gap: 8px; }
.tt-btns .btn { height: 36px; padding: 0 14px; }
.tt-xbtns { display: flex; flex-wrap: wrap; gap: 6px; }
.tt-xbtn { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 10px; border: 1px solid var(--border); border-radius: 999px;
  background: var(--surface); color: var(--text-2); font-size: 12.5px; font-weight: 600; cursor: pointer; transition: background var(--fast, .15s), color var(--fast, .15s), border-color var(--fast, .15s); }
.tt-xbtn:hover { background: var(--hover); color: var(--text); }
.tt-xbtn.on { background: var(--accent-soft); color: var(--accent); border-color: transparent; }
.tt-panel { max-height: min(46vh, 380px); overflow-y: auto; overflow-x: hidden; border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; background: var(--bg);
  font-size: 12.5px; line-height: 1.5; color: var(--text-2); animation: tt-in var(--med, .22s) var(--ease, ease); }
.tt-list { margin: 0; padding-left: 18px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; }
.tt-ex-title { margin: 0 0 8px; font-weight: 700; color: var(--text); }
.tt-table-wrap { overflow-x: auto; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); }
.tt-table { border-collapse: collapse; font-size: 11.5px; white-space: nowrap; }
.tt-table th, .tt-table td { padding: 5px 8px; border-bottom: 1px solid var(--border); text-align: left; }
.tt-table th { background: var(--green-soft); color: var(--green); font-weight: 700; }
.tt-table tr:last-child td { border-bottom: 0; }
.tt-ex-img { display: block; width: 100%; max-width: 240px; margin: 0 auto; border-radius: 8px; }
.tt-notes { margin: 10px 0 0; display: grid; grid-template-columns: max-content 1fr; gap: 4px 10px; }
.tt-notes dt { font-weight: 700; color: var(--text); }
.tt-notes dd { margin: 0; }
.tt-dl { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
.tt-dl-link { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; color: var(--accent); text-decoration: none; }
.tt-dl-link:hover { text-decoration: underline; }
.tt-flow { margin: 0; padding: 0; list-style: none; display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; }
.tt-flow li { display: flex; gap: 10px; align-items: flex-start; }
.tt-sys { flex: none; width: 26px; height: 26px; border-radius: 8px; display: grid; place-items: center; background: var(--chip); color: var(--text-2); }
.tt-sys.sys-tms { background: var(--blue-soft); color: var(--blue); }
.tt-sys.sys-drive, .tt-sys.sys-sheet { background: var(--green-soft); color: var(--green); }
.tt-sys.sys-notify, .tt-sys.sys-whatsapp { background: var(--amber-soft); color: var(--amber); }
.tt-sys.sys-pdf { background: var(--accent-soft); color: var(--accent); }
.tt-flow-body { flex: 1 1 0; display: flex; flex-direction: column; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
.tt-flow-body > b { color: var(--text); font-size: 12.5px; }
.tt-mock { margin-top: 4px; max-width: 100%; box-sizing: border-box; display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 8px; background: var(--surface); border: 1px solid var(--border); font-size: 11.5px; min-width: 0; }
.tt-mock span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tt-mock > b, .tt-mock > span:only-child { max-width: 100%; }
.mock-tms .mk-col { flex: none; font-size: 10px; font-weight: 700; letter-spacing: .04em; padding: 1px 6px; border-radius: 4px; background: var(--blue-soft); color: var(--blue); }
.mock-drive { color: var(--green); }
.mock-notify, .mock-pms, .mock-pdf, .mock-sheet, .mock-whatsapp { flex-direction: column; align-items: flex-start; gap: 0; }
.mock-notify b, .mock-pms b, .mock-pdf b, .mock-sheet b, .mock-whatsapp b { color: var(--text); }
@media (prefers-reduced-motion: reduce) { .tt { animation: none; } .tt-panel { animation: none; } }
</style>
