// The running tutorial walkthrough and the signed-in person's Tutorial Guide progress (14 Dec 2026).
// The overlay (components/tour/TourOverlay.vue) watches tutorialId / index / phase and does the page work;
// this store only keeps the state and saves progress (lib/tutorial-progress.js).
import { defineStore } from 'pinia';
import { tutorialById } from '../data/tutorials.js';
import { advance, resumeStep, mergeProgress } from '../lib/tutorials.js';
import { readLocal, writeLocal, loadRemote, saveRemote } from '../lib/tutorial-progress.js';

export const useTour = defineStore('tour', {
  state: () => ({
    uid: null, progress: {}, synced: false,
    tutorialId: null, index: 0, phase: 'idle',   // idle | running | done
    nav: { label: null, n: 0 }                    // sidebar item AppShell should show (open its group / the drawer)
  }),
  getters: {
    tutorial: s => (s.tutorialId ? tutorialById(s.tutorialId) : null),
    step() { return this.tutorial ? this.tutorial.steps[this.index] || null : null; },
    total() { return this.tutorial ? this.tutorial.steps.length : 0; }
  },
  actions: {
    // This person's progress: this browser's copy at once, then Firestore's merged in. A different person signing
    // in on the same browser gets their own copy (keyed by uid).
    async load(uid) {
      if (!uid) return;
      if (this.uid !== uid) { this.uid = uid; this.synced = false; this.progress = readLocal(uid); }
      if (this.synced) return;
      this.synced = true;
      const remote = await loadRemote(uid);
      if (this.uid !== uid) return;
      this.progress = mergeProgress(this.progress, remote);
      writeLocal(uid, this.progress);
    },
    start(id) {
      const t = tutorialById(id);
      if (!t) return;
      this.tutorialId = id;
      this.index = resumeStep(this.progress[id], t);
      this.phase = 'running';
    },
    next() {
      const t = this.tutorial;
      if (!t || this.phase !== 'running') return;
      this.record(t, this.index);
      if (this.index < t.steps.length - 1) this.index += 1;
      else this.phase = 'done';
    },
    back() { if (this.phase === 'running' && this.index > 0) this.index -= 1; },
    exit() { this.phase = 'idle'; this.tutorialId = null; this.index = 0; this.revealNav(null); },
    repeat() { const id = this.tutorialId; if (!id) return; this.tutorialId = id; this.index = 0; this.phase = 'running'; },
    record(t, index) {
      const entry = advance(this.progress[t.id], t, index);
      this.progress = { ...this.progress, [t.id]: entry };
      if (!this.uid) return;
      writeLocal(this.uid, this.progress);
      saveRemote(this.uid, t.id, entry);
    },
    revealNav(label) { this.nav = { label, n: this.nav.n + 1 }; }
  }
});
