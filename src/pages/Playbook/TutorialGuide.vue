<template>
  <!-- Staff Center > Tutorial Guide (/Playbook/tutorials), 14 Dec 2026. Step-by-step tutorials by department.
       Each one plays on the real page (components/tour/TourOverlay.vue). A tutorial shows only to people who may
       open its page (canOpen, the same check the router uses) and do its job (need, in the data). Progress is per person (lib/tutorial-progress.js). -->
  <main class="content tg">
    <div class="page-head">
      <div>
        <h1>Tutorial Guide</h1>
        <div class="sub">Learn the PMS one task at a time. Each tutorial opens the real page and walks you through it, step by step.</div>
      </div>
    </div>

    <section class="tg-top">
      <div class="card tg-sum">
        <svg class="tg-ring" width="64" height="64" viewBox="0 0 64 64" role="img" :aria-label="`${overall}% of your tutorials completed`">
          <circle cx="32" cy="32" r="26" fill="none" class="track" stroke-width="7" />
          <circle cx="32" cy="32" r="26" fill="none" class="fill" stroke-width="7" stroke-linecap="round" :stroke-dasharray="`${(163.4 * overall / 100).toFixed(1)} 200`" transform="rotate(-90 32 32)" />
          <text x="32" y="37" text-anchor="middle">{{ `${overall}%` }}</text>
        </svg>
        <div class="tg-sum-text">
          <b>{{ `${counts.done} of ${mine.length} tutorials completed` }}</b>
          <div class="tg-chips">
            <span class="pill tg-prog">{{ `${counts.progress} in progress` }}</span>
            <span class="pill grey">{{ `${counts.new} not started` }}</span>
          </div>
        </div>
      </div>

      <div class="tg-resume" v-if="resume">
        <span class="tg-play" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4l12 8-12 8z"/></svg></span>
        <div class="tg-resume-text">
          <small>Pick up where you left off</small>
          <b>{{ resume.t.title }}</b>
          <span>{{ `Step ${resume.s.step + 1} of ${resume.s.total} · ${deptLabel(resume.t.dept)}` }}</span>
        </div>
        <button type="button" class="btn btn-primary" @click="start(resume.t.id)">Continue tutorial</button>
      </div>
    </section>

    <section class="tg-sec">
      <div class="tg-sec-head">
        <h2>Departments</h2>
        <span class="help">{{ `${depts.length - 1} of ${DEPARTMENTS.length} departments have tutorials for you` }}</span>
      </div>
      <div class="tg-depts">
        <button v-for="d in depts" :key="d.id" type="button" class="tg-dept" :class="{ on: dept === d.id }" :aria-pressed="String(dept === d.id)" @click="dept = d.id">
          <span class="tg-dept-ico"><svg viewBox="0 0 24 24" aria-hidden="true" v-html="icon(d.icon)"></svg></span>
          <span class="tg-dept-name">{{ d.label }}</span>
          <span class="help">{{ `${d.total} tutorial${d.total === 1 ? '' : 's'} · ${d.done} done` }}</span>
          <span class="tg-mini"><span :style="{ width: (d.total ? Math.round(d.done / d.total * 100) : 0) + '%' }"></span></span>
        </button>
      </div>
    </section>

    <section class="tg-sec">
      <div class="tg-tools">
        <input class="input tg-search" type="search" v-model="q" placeholder="Search tutorials, e.g. “claim” or “booking”" aria-label="Search tutorials">
        <div class="tg-filters" role="tablist" aria-label="Filter by status">
          <button v-for="f in FILTERS" :key="f.key" type="button" role="tab" :aria-selected="String(filter === f.key)" :class="{ on: filter === f.key }" @click="filter = f.key">
            {{ f.label }}<span class="n">{{ f.key === 'all' ? matched.length : counted[f.key] }}</span>
          </button>
        </div>
      </div>

      <div class="tg-grid" v-if="cards.length">
        <article v-for="c in cards" :key="c.t.id" class="card tg-card">
          <div class="tg-tags">
            <span class="pill" :class="'lv-' + c.t.level">{{ LEVELS[c.t.level] }}</span>
            <span class="pill tg-status" :class="'st-' + c.s.status">{{ STATUS[c.s.status] }}</span>
          </div>
          <div class="tg-card-main">
            <h3>{{ c.t.title }}</h3>
            <p>{{ c.t.description }}</p>
          </div>
          <div class="tg-meta">
            <span>{{ `${c.t.minutes} min · ${c.s.total} steps` }}</span>
            <span>{{ where(c.t) }}</span>
          </div>
          <div class="tg-progress">
            <div class="tg-progress-row"><span>{{ stepText(c.s) }}</span><b>{{ `${c.s.pct}%` }}</b></div>
            <div class="tg-bar" :class="'st-' + c.s.status"><span :style="{ width: c.s.pct + '%' }"></span></div>
          </div>
          <button type="button" class="btn" :class="{ 'btn-primary': c.s.status !== 'done' }" @click="start(c.t.id)">
            {{ c.s.status === 'new' ? 'Start tutorial' : c.s.status === 'progress' ? `Continue · step ${c.s.step + 1}` : 'Repeat tutorial' }}
          </button>
        </article>
      </div>
      <div class="card tg-empty" v-else>
        <b>No tutorials match</b>
        <span class="help">{{ mine.length ? 'Try another word, status or department.' : 'There are no tutorials for your pages yet.' }}</span>
      </div>
    </section>
  </main>
</template>

<script>
import { DEPARTMENTS, TUTORIALS, LEVELS, deptById } from '@/data/tutorials.js';
import { statusOf, matchesQuery, forPerson } from '@/lib/tutorials.js';
import { canOpen } from '@/lib/access.js';
import { ALLOWED_ROLES } from '@/lib/firebase.js';
import { useSession } from '@/stores/session.js';
import { useTour } from '@/stores/tour.js';
import { NAV_ICONS } from '@/components/NavIcons.js';

const STATUS = { new: 'Not started', progress: 'In progress', done: 'Completed' };
const FILTERS = [{ key: 'all', label: 'All tutorials' }, { key: 'new', label: 'Not started' }, { key: 'progress', label: 'In progress' }, { key: 'done', label: 'Completed' }];

export default {
  data: () => ({ DEPARTMENTS, LEVELS, STATUS, FILTERS, q: '', dept: 'all', filter: 'all' }),
  computed: {
    me: () => useSession(),
    tour: () => useTour(),
    // Only tutorials whose page this person may open (lib/access.js canOpen) and whose job they can do, each with
    // only the steps they can follow (lib/tutorials.js forPerson)
    mine() {
      return TUTORIALS.filter(t => canOpen(this.$router.resolve(t.route).meta, this.me, ALLOWED_ROLES))
        .map(t => forPerson(t, this.me, this.tour.facts)).filter(Boolean);
    },
    withStatus() { return this.mine.map(t => ({ t, s: statusOf(this.tour.progress[t.id], t) })); },
    counts() {
      const c = { new: 0, progress: 0, done: 0 };
      this.withStatus.forEach(x => { c[x.s.status]++; });
      return c;
    },
    overall() { return this.mine.length ? Math.round(this.counts.done / this.mine.length * 100) : 0; },
    resume() {
      const list = this.withStatus.filter(x => x.s.status === 'progress');
      list.sort((a, b) => (this.tour.progress[b.t.id]?.updatedAt || 0) - (this.tour.progress[a.t.id]?.updatedAt || 0));
      return list[0] || null;
    },
    depts() {
      const all = { id: 'all', label: 'All departments', icon: 'dashboard', total: this.mine.length, done: this.counts.done };
      return [all, ...DEPARTMENTS.map(d => {
        const list = this.withStatus.filter(x => x.t.dept === d.id);
        return { ...d, total: list.length, done: list.filter(x => x.s.status === 'done').length };
      }).filter(d => d.total)];
    },
    matched() { return this.withStatus.filter(x => (this.dept === 'all' || x.t.dept === this.dept) && matchesQuery(x.t, this.deptLabel(x.t.dept), this.q)); },
    counted() {
      const c = { new: 0, progress: 0, done: 0 };
      this.matched.forEach(x => { c[x.s.status]++; });
      return c;
    },
    cards() { return this.matched.filter(x => this.filter === 'all' || x.s.status === this.filter); }
  },
  watch: {
    // A department that disappears (role changed) falls back to All
    depts(list) { if (!list.some(d => d.id === this.dept)) this.dept = 'all'; }
  },
  created() { this.tour.load(this.me.user?.uid, true); this.tour.loadFacts(true); },
  methods: {
    start(id) { this.tour.start(id); },
    deptLabel(id) { return deptById(id)?.label || ''; },
    icon(key) { return NAV_ICONS[key] || NAV_ICONS.dot; },
    // "Portfolio › Bookings": the page's sidebar group and label, from the route
    where(t) {
      const meta = this.$router.resolve(t.route).meta;
      const page = meta.navLabel || meta.label || t.route;
      return t.dept === 'start' ? page : `${this.deptLabel(t.dept)} › ${page}`;
    },
    stepText(s) { return s.status === 'done' ? `All ${s.total} steps done` : s.status === 'progress' ? `${s.step} of ${s.total} steps done` : 'Not started yet'; }
  }
};
</script>

<style scoped>
.tg-top { display: flex; flex-wrap: wrap; gap: 16px; margin-bottom: 24px; }
.tg-sum { flex: 1 1 300px; display: flex; align-items: center; gap: 16px; margin: 0; }
.tg-ring .track { stroke: var(--chip); }
.tg-ring .fill { stroke: var(--brand); transition: stroke-dasharray var(--slow) var(--ease); }
.tg-ring text { font-size: 14px; font-weight: 700; fill: var(--text); }
.tg-sum-text { display: flex; flex-direction: column; gap: 6px; }
.tg-sum-text b { font-size: 16px; }
.tg-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.tg-prog { background: var(--accent-soft); color: var(--accent); }
.tg-resume { flex: 999 1 420px; display: flex; flex-wrap: wrap; align-items: center; gap: 14px; background: var(--text); color: var(--surface); border-radius: var(--radius); padding: 16px 20px; }
.tg-play { width: 44px; height: 44px; border-radius: 10px; background: var(--brand); color: #fff; display: grid; place-items: center; flex: none; }
.tg-resume-text { flex: 1 1 220px; min-width: 0; display: flex; flex-direction: column; }
.tg-resume-text small, .tg-resume-text span { opacity: .75; font-size: 13px; }
.tg-resume-text b { font-size: 16px; }

.tg-sec { margin-bottom: 24px; }
.tg-sec-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 12px; }
.tg-sec-head h2 { margin: 0; font-size: 17px; }
.tg-depts { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(176px, 100%), 1fr)); gap: 12px; }
.tg-dept { text-align: left; display: flex; flex-direction: column; gap: 6px; padding: 14px; border-radius: var(--radius); border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; cursor: pointer;
  transition: border-color var(--fast), box-shadow var(--fast), transform var(--fast) var(--ease); }
.tg-dept:hover { transform: translateY(-2px); box-shadow: 0 10px 24px rgba(27, 35, 48, .08); }
.tg-dept.on { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }
.tg-dept-ico { width: 36px; height: 36px; border-radius: 10px; display: grid; place-items: center; background: var(--accent-soft); color: var(--accent); margin-bottom: 4px; }
.tg-dept.on .tg-dept-ico { background: var(--accent); color: #fff; }
.tg-dept-ico svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
.tg-dept-name { font-weight: 600; }
.tg-mini { height: 5px; border-radius: 3px; background: var(--chip); overflow: hidden; margin-top: 4px; }
.tg-mini span { display: block; height: 100%; background: var(--green); transition: width var(--slow) var(--ease); }

.tg-tools { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-bottom: 14px; }
.tg-search { flex: 1 1 260px; max-width: 480px; }
.tg-filters { display: flex; flex-wrap: wrap; gap: 4px; background: var(--chip); border-radius: 10px; padding: 4px; }
.tg-filters button { height: 34px; padding: 0 12px; border: 0; border-radius: 7px; background: transparent; color: var(--text-2); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 6px; }
.tg-filters button.on { background: var(--surface); color: var(--text); box-shadow: 0 1px 3px rgba(27, 35, 48, .1); }
.tg-filters .n { font-size: 11px; border-radius: 999px; padding: 0 6px; background: var(--surface); }
.tg-filters button.on .n { background: var(--accent-soft); color: var(--accent); }

.tg-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(270px, 100%), 1fr)); gap: 14px; }
.tg-card { margin: 0; display: flex; flex-direction: column; gap: 12px; transition: transform var(--fast) var(--ease), box-shadow var(--fast); }
.tg-card:hover { transform: translateY(-2px); box-shadow: 0 10px 24px rgba(27, 35, 48, .08); }
.tg-tags { display: flex; flex-wrap: wrap; gap: 6px; }
.tg-status { margin-left: auto; }
.lv-beginner { background: var(--green-soft); color: var(--green); }
.lv-intermediate { background: var(--amber-soft); color: var(--amber); }
.lv-advanced { background: var(--blue-soft); color: var(--blue); }
.st-new.pill { background: var(--chip); color: var(--text-2); }
.st-progress.pill { background: var(--accent-soft); color: var(--accent); }
.st-done.pill { background: var(--green-soft); color: var(--green); }
.tg-card-main { flex: 1; }
.tg-card-main h3 { margin: 0 0 4px; font-size: 16px; line-height: 1.3; }
.tg-card-main p { margin: 0; color: var(--text-2); font-size: 13.5px; }
.tg-meta { display: flex; flex-wrap: wrap; gap: 4px 14px; color: var(--muted); font-size: 12.5px; }
.tg-progress { display: flex; flex-direction: column; gap: 6px; }
.tg-progress-row { display: flex; justify-content: space-between; font-size: 12px; color: var(--text-2); }
.tg-bar { height: 6px; border-radius: 3px; background: var(--chip); overflow: hidden; }
.tg-bar span { display: block; height: 100%; border-radius: 3px; background: var(--brand); transition: width var(--slow) var(--ease); }
.tg-bar.st-done span { background: var(--green); }
.tg-card > .btn { height: 40px; }
.tg-empty { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 40px 20px; text-align: center; }

@media (prefers-reduced-motion: reduce) {
  .tg-dept, .tg-card, .tg-mini span, .tg-bar span, .tg-ring .fill { transition: none; }
  .tg-dept:hover, .tg-card:hover { transform: none; }
}
</style>
