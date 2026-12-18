// The running tutorial walkthrough and the signed-in person's Tutorial Guide progress (14 Dec 2026).
// The overlay (components/tour/TourOverlay.vue) watches tutorialId / index / phase and does the page work;
// this store only keeps the state and saves progress (lib/tutorial-progress.js).
import { defineStore } from 'pinia';
import { markRaw } from 'vue';
import { tutorialById } from '../data/tutorials.js';
import { advance, resumeStep, mergeProgress, forPerson } from '../lib/tutorials.js';
import { loadTutorialFacts } from '../lib/tutorial-facts.js';
import { useSession } from './session.js';
import { readLocal, writeLocal, loadRemote, saveRemote, saveAllRemote } from '../lib/tutorial-progress.js';

let factsJob = null;   // one read of what is switched off, shared until the guide is opened again

export const useTour = defineStore('tour', {
  state: () => ({
    uid: null, progress: {}, synced: false,
    tutorialId: null, index: 0, phase: 'idle',   // idle | running | done
    playing: null,                                // the running tutorial with only this person's steps
    facts: {},                                    // leaveOff, cohClosed
    nav: { label: null, n: 0 }                    // sidebar item AppShell should show (open its group / the drawer)
  }),
  getters: {
    tutorial: s => (s.tutorialId ? s.playing : null),
    step() { return this.tutorial ? this.tutorial.steps[this.index] || null : null; },
    total() { return this.tutorial ? this.tutorial.steps.length : 0; }
  },
  actions: {
    // This person's progress: this browser's copy at once, then Firestore's merged in. A different person signing
    // in on the same browser gets their own copy (keyed by uid). fresh: read Firestore again (the Tutorial Guide does
    // each time it opens, 18 Dec 2026), so progress made in another tab or on another PC shows.
    async load(uid, fresh = false) {
      if (!uid) return;
      if (this.uid !== uid) { this.uid = uid; this.synced = false; this.progress = readLocal(uid); }
      if (this.synced && !fresh) return;
      this.synced = true;
      const remote = await loadRemote(uid);
      if (this.uid !== uid || remote === null) return;   // null: Firestore could not be read, keep what we have
      this.progress = mergeProgress(this.progress, remote);
      writeLocal(uid, this.progress);
      // Progress only this browser had (saved before Firestore allowed it, or offline): send it up once
      const missing = Object.fromEntries(Object.entries(this.progress).filter(([id, e]) => JSON.stringify(e) !== JSON.stringify(remote[id])));
      if (Object.keys(missing).length) saveAllRemote(uid, missing);
    },
    loadFacts(fresh = false) {
      if (!factsJob || fresh) factsJob = loadTutorialFacts().then(f => { this.facts = f; });
      return factsJob;
    },
    async start(id) {
      if (!tutorialById(id)) return;
      await this.loadFacts();
      const t = forPerson(tutorialById(id), useSession(), this.facts);
      if (!t) return;
      this.playing = markRaw(t);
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
    // Skip tour, confirmed (TourOverlay.onSkip): ends the tour where it stands. Steps already passed stay recorded
    // by record() in next(); this does not mark the rest as seen, so the Tutorial Guide still shows it as in progress.
    skip() { if (this.phase === 'running') this.phase = 'done'; },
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
