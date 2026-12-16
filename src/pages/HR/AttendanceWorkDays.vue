<template>
  <!-- Attendance > Working days (2 Dec 2026, Crane; rules Draft 1.32). Company default, each department (PMS role) and each
       person can have their own working days and hours, changed from a date so earlier weeks never move. -->
  <div class="notice error wd-rules" v-if="access === 'permission-denied'">
    <b>Working days can't be read or saved yet.</b> Firestore is still using rules without Draft 1.32 (attendanceSchedules).
    Publish <code>firestore.rules</code> or <code>firestore-compact.rules</code> in Firebase console &gt; Firestore &gt; Rules (line 2 must say Draft 1.32),
    then reload this page. If the PMS runs on the Firestore emulator, restart the emulator so it loads the new rules file.
  </div>
  <div class="wd">
    <aside class="card wd-side">
      <div class="wd-side-head">
        <h2>Who works when</h2>
        <label class="wd-search">
          <span class="sr-only">Search a department or name</span>
          <input class="input" type="search" v-model="search" placeholder="Search a department or name">
        </label>
      </div>

      <div class="wd-group">Company default</div>
      <button type="button" class="wd-item" :class="{ on: isSel('default', '') }" @click="select('default', '', 'Everyone else')">
        <span class="wd-item-top"><b>Everyone else</b><span class="muted">{{ countText(nowDays('default', '')) }}</span></span>
        <span class="wd-strip"><span v-for="d in WEEKDAYS" :key="d" class="wd-d" :class="nowDays('default', '')[d] ? 'w' : 'r'">{{ DAY_LETTER[d] }}</span></span>
      </button>

      <div class="wd-group">Departments</div>
      <button v-for="r in visibleDeptList" :key="r.key" type="button" class="wd-item" :class="{ on: isSel('role', r.key) }" @click="select('role', r.key, r.name)">
        <span class="wd-item-top"><b>{{ r.name }}</b><span v-if="r.next" class="wd-next-label">{{ `${countText(r.nextDays)} from ${shortDate(r.next)}` }}</span><span v-else class="muted">{{ r.own ? countText(r.days) : 'Default' }}</span></span>
        <span class="wd-strip">
          <span v-for="d in WEEKDAYS" :key="d" class="wd-d" :class="(r.next ? r.nextDays : r.days)[d] ? 'w' : 'r'">{{ DAY_LETTER[d] }}</span>
        </span>
      </button>
      <p class="wd-empty" v-if="!deptList.length">No departments match.</p>

      <!-- 16 Dec 2026: Operations/Maintenance/Housekeeping set each person's own days individually, so a
           department-wide "Default" row here doesn't mean anything for them; click one to pick who still needs theirs set up. -->
      <div class="wd-group" v-if="indivDeptList.length">Set individually</div>
      <div class="wd-indiv-item" v-for="r in indivDeptList" :key="r.key">
        <button type="button" class="wd-indiv" :class="{ on: openIndivDept === r.key }" :disabled="!r.without" @click="toggleIndivDept(r.key)">
          <b>{{ r.name }}</b>
          <span class="muted">{{ r.without ? `${r.without} ${r.without === 1 ? 'person' : 'people'} without their own days` : 'Everyone has their own days' }}</span>
          <svg v-if="r.without" class="wd-indiv-chev" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
        </button>
        <div class="wd-indiv-pick-wrap" :class="{ open: openIndivDept === r.key }">
          <div class="wd-indiv-pick">
            <button type="button" class="wd-item" :class="{ on: isSel('user', p.uid) }" v-for="p in r.withoutList" :key="p.uid" @click="pickIndivPerson(r, p.uid)">
              <span class="wd-item-top"><b>{{ p.name }}</b><span class="muted">{{ countText(p.days) }}</span></span>
              <span class="wd-strip"><span v-for="d in WEEKDAYS" :key="d" class="wd-d" :class="p.days[d] ? 'w' : 'r'">{{ DAY_LETTER[d] }}</span></span>
            </button>
          </div>
        </div>
      </div>

      <div class="wd-group"><span>People with their own days</span><span>{{ peopleList.length }}</span></div>
      <button v-for="p in peopleList" :key="p.uid" type="button" class="wd-item" :class="{ on: isSel('user', p.uid) }" @click="select('user', p.uid, p.name)">
        <span class="wd-item-top"><b>{{ p.name }}</b><span v-if="p.next" class="wd-next-label">{{ `From ${shortDate(p.next)}` }}</span><span v-else class="muted">{{ p.dept }}</span></span>
        <span class="wd-strip">
          <span v-for="d in WEEKDAYS" :key="d" class="wd-d" :class="(p.next ? p.nextDays : p.days)[d] ? 'w' : 'r'">{{ DAY_LETTER[d] }}</span>
        </span>
      </button>
      <div class="wd-add">
        <OptionPicker v-if="adding" searchable :model-value="''" :options="addOptions" label="Pick a person" placeholder="Pick a person"
          @update:model-value="pickPerson" />
        <button v-else type="button" class="btn btn-sm wd-add-btn" @click="adding = true">+ Give someone their own days</button>
      </div>
    </aside>

    <div class="wd-main">
      <!-- Editor -->
      <section class="card wd-editor">
        <div class="wd-ed-head">
          <div>
            <div class="wd-kicker">{{ sel.kind === 'default' ? 'Company default' : sel.kind === 'role' ? 'Department' : 'Person' }}</div>
            <h2>{{ sel.name }}</h2>
            <p class="muted">{{ followText }}</p>
          </div>
          <span class="pill green">{{ `In use now: ${nowPattern}` }}</span>
        </div>

        <div class="notice wd-editing" v-if="editingUpcoming">
          <span><b>{{ `Editing the change that starts ${longDate(from)}.` }}</b> Days before it keep the pattern in use now.</span>
          <button type="button" class="btn btn-sm" :disabled="busy" @click="cancelChange(from)">Cancel this change</button>
        </div>
        <div class="notice wd-editing" v-else-if="from && from <= today">
          <span><b>{{ `This starts ${from === today ? 'today' : 'in the past'}.` }}</b> {{ from === today ? 'Clock-ins already made today keep their Late / Off day.' : 'Reports for those days will be counted again with the new days.' }}</span>
        </div>

        <div class="table-wrap wd-table-wrap">
          <table class="table wd-table">
            <thead><tr><th>Day</th><th>Working?</th><th>Starts</th><th>Late after</th><th>Ends</th><th class="num">Hours</th></tr></thead>
            <tbody>
              <tr v-for="d in WEEKDAYS" :key="d">
                <td><b>{{ DAY_LONG[d] }}</b></td>
                <td>
                  <div class="seg slide light inline wd-seg" role="group" :aria-label="`${DAY_LONG[d]}: working or rest`">
                    <button type="button" :class="{ on: draft[d].on }" :aria-pressed="String(draft[d].on)" @click="draft[d].on = true">Work</button>
                    <button type="button" :class="{ on: !draft[d].on }" :aria-pressed="String(!draft[d].on)" @click="draft[d].on = false">Rest</button>
                  </div>
                </td>
                <template v-if="draft[d].on">
                  <td><input class="input wd-time" type="time" v-model="draft[d].s" :aria-label="`${DAY_LONG[d]} starts`"></td>
                  <td><input class="input wd-time" type="time" v-model="draft[d].l" :aria-label="`${DAY_LONG[d]} late after`"></td>
                  <td><input class="input wd-time" type="time" v-model="draft[d].e" :aria-label="`${DAY_LONG[d]} ends`"></td>
                  <td class="num muted">{{ hoursOf(draft[d]) }}</td>
                </template>
                <td v-else colspan="4" class="muted">Rest day: never late or absent</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="wd-tools">
          <button type="button" class="btn btn-sm" @click="copyFirst">Copy the first working day's hours to the others</button>
          <button type="button" class="btn btn-sm" v-if="sel.kind === 'user' && hasOwn" :disabled="busy || !from" @click="save(true)"
            :title="`From ${from || 'the date below'}, ${sel.name} follows their department again`">Follow the department again</button>
        </div>
        <div class="wd-foot">
          <label class="wd-from">
            <span class="wd-kicker">Starts from</span>
            <DateInput v-model="from" @change="loadDraft()" />
          </label>
          <p class="muted wd-foot-help">Days before this date keep the old pattern, in the app and in every report. Usually a Monday.</p>
          <div class="wd-acts">
            <button type="button" class="btn" :disabled="busy" @click="loadDraft(true)">Reset</button>
            <button type="button" class="btn btn-primary" :disabled="busy || !from || !anyOn" @click="save(false)">{{ busy ? 'Saving…' : 'Save change' }}</button>
          </div>
        </div>
      </section>

      <!-- Week by week -->
      <section class="card">
        <div class="card-head wd-week-head">
          <h2>{{ sel.kind === 'user' ? `${sel.name}, week by week` : `${sel.name}: who works, week by week` }}</h2>
          <span class="wd-week-nav">
            <button type="button" class="btn btn-sm" aria-label="Previous week" @click="week = addDays(week, -7)">‹</button>
            <span>{{ `Week of ${longDate(week)}` }}</span>
            <button type="button" class="btn btn-sm" aria-label="Next week" @click="week = addDays(week, 7)">›</button>
          </span>
        </div>
        <div class="table-wrap">
          <table class="table wd-grid">
            <thead><tr><th>Name</th><th v-for="k in weekDays" :key="k" class="c">{{ `${DAY_LONG[wdOf(k)].slice(0, 3)} ${+k.slice(8)}` }}</th></tr></thead>
            <tbody>
              <tr v-for="p in weekPeople" :key="p.uid">
                <td><b class="wd-n">{{ p.name }}</b><small class="muted">{{ p.note }}</small></td>
                <td v-for="c in p.cells" :key="c.k" class="c"><span class="pill" :class="c.cls" :title="c.title">{{ c.t }}</span></td>
              </tr>
              <tr v-if="!weekPeople.length"><td :colspan="8" class="muted">Nobody follows this right now.</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Changes -->
      <section class="card">
        <div class="card-head"><h2>{{ `Changes for ${sel.name}` }}</h2></div>
        <div class="wd-hist" v-for="v in history" :key="v.from">
          <span><b>{{ v.when }}</b><br><span class="muted">{{ v.text }}</span></span>
          <span class="wd-hist-r">
            <span class="pill" :class="v.cls">{{ v.tag }}</span>
            <button type="button" class="btn btn-sm" v-if="v.upcoming && v.from !== from" :disabled="busy" @click="from = v.from; loadDraft()">Edit</button>
            <button type="button" class="btn btn-sm" v-if="v.upcoming" :disabled="busy" @click="cancelChange(v.from)">Cancel</button>
          </span>
        </div>
        <p class="wd-empty" v-if="!history.length">{{ sel.kind === 'default' ? 'No changes yet: Office settings\' days and hours are in use.' : 'No own days yet: the line above is what applies now.' }}</p>
      </section>
    </div>
  </div>
</template>

<script>
import OptionPicker from '@/components/OptionPicker.vue';
import { useSession } from '@/stores/session.js';
import { friendlyError } from '@/lib/finance-data.js';
import { WEEKDAYS, DAY_LONG, DAY_LETTER, schedIdOf, versionOn, daysFor, officeDays, patternText, nextMonday, saveScheduleChange, removeScheduleChange, schedulesAccess, saveError } from './workdays.js';
import DateInput from '@/components/DateInput.vue';

const pad = n => String(n).padStart(2, '0');
const toTime = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const toMin = t => { const [h, m] = String(t || '').split(':').map(Number); return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : NaN; };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WD3 = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
// 16 Dec 2026: departments whose people each get their own working days (set per person), so the shared
// department "Default" doesn't apply to them. Matched by name, not role key: Maintenance is a custom role
// (lib/maintenance.js maintenanceRoleId) and a branch can rename a built-in role (Operations -> Operation).
const INDIV_DEPT_NAMES = new Set(['operations', 'operation', 'maintenance', 'housekeeping']);
const wdOf = key => { const d = new Date(key + 'T00:00:00Z').getUTCDay(); return d === 0 ? 7 : d; };
const addDays = (key, n) => new Date(Date.parse(key + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

export default {
  components: { DateInput, OptionPicker },
  // scheds: workdays.js loadSchedules(); holidays: { date: { name, exceptUids } }; deptLabel: role id -> name
  props: {
    cfg: { type: Object, required: true },
    staff: { type: Array, required: true },
    scheds: { type: Object, required: true },
    holidays: { type: Object, default: () => ({}) },
    today: { type: String, required: true },
    deptLabel: { type: Function, required: true }
  },
  emits: ['saved', 'error'],
  // 4 Dec 2026 (lib/drafts.js): after a reload or update the chosen schedule, unsaved day changes, "Starts from",
  // search and week come back
  draft: {
    name: 'work-days', label: 'working days',
    ready() { return this.staff.length > 0; },   // the settings arrive after this tab is drawn and refill the table
    save() {
      const now = JSON.stringify(this.draft), from = this.from;
      const typed = now !== JSON.stringify(this.daysTable());
      if (!typed && this.sel.kind === 'default' && !this.search) return null;
      return { sel: this.sel, from, search: this.search, week: this.week, days: typed ? this.draft : null, typed };
    },
    sending() { return this.busy; },
    quiet(d) { return !d.typed; },
    stamp(d) { const sel = d ? d.sel : this.sel; return (d ? d.days : JSON.stringify(this.draft) !== JSON.stringify(this.daysTable())) ? JSON.stringify(this.scheds[schedIdOf(sel.kind, sel.key)]?.versions || []) : ''; },
    restore(d) {
      this.select(d.sel.kind, d.sel.key, d.sel.name);
      this.from = d.from; this.search = d.search || ''; this.week = d.week;
      this.loadDraft();
      if (d.days) this.draft = d.days;
    },
    discard() { this.loadDraft(); }
  },
  data() {
    return {
      WEEKDAYS, DAY_LONG, DAY_LETTER, search: '', adding: false, busy: false, access: 'ok', openIndivDept: '',
      sel: { kind: 'default', key: '', name: 'Everyone else' },
      from: nextMonday(this.today), draft: this.blankDraft(), week: nextMonday(addDays(this.today, -7))
    };
  },
  computed: {
    q() { return this.search.trim().toLowerCase(); },
    roleOf() { return Object.fromEntries(this.staff.map(s => [s.uid, s.role])); },
    deptList() {
      const keys = new Set([...this.staff.map(s => s.role), ...Object.values(this.scheds).filter(x => x.kind === 'role').map(x => x.key)].filter(Boolean));
      return [...keys].map(key => {
        const sc = this.scheds[schedIdOf('role', key)];
        const v = versionOn(sc, this.today);
        return { key, name: this.deptLabel(key) || key, own: !!(v && v.days), days: this.nowDays('role', key), next: this.nextOf(sc), nextDays: this.nextDaysOf('role', key, sc) };
      }).filter(r => !this.q || r.name.toLowerCase().includes(this.q)).sort((a, b) => a.name.localeCompare(b.name));
    },
    // 16 Dec 2026: Operations, Maintenance, Housekeeping give each person their own days, so the shared "Default"
    // row is left out of the Departments list for them (visibleDeptList); indivDeptList shows a headcount instead.
    visibleDeptList() { return this.deptList.filter(r => !this.isIndivDept(r.name)); },
    indivDeptList() {
      return this.deptList.filter(r => this.isIndivDept(r.name))
        .map(r => {
          const withoutList = this.staff.filter(s => s.role === r.key && !this.hasOwnToday(s.uid))
            .map(s => ({ uid: s.uid, name: s.name, days: this.nowDays('user', s.uid) }));
          return { ...r, without: withoutList.length, withoutList };
        });
    },
    peopleList() {
      return Object.values(this.scheds).filter(x => x.kind === 'user' && x.versions.some(v => v.days && (v.from >= this.today || versionOn(x, this.today) === v)))
        .map(x => {
          const st = this.staff.find(s => s.uid === x.key);
          return { uid: x.key, name: st?.name || x.name || 'Former staff', dept: this.deptLabel(st?.role) || '', days: this.nowDays('user', x.key), next: this.nextOf(x), nextDays: this.nextDaysOf('user', x.key, x) };
        }).filter(p => !this.q || p.name.toLowerCase().includes(this.q) || p.dept.toLowerCase().includes(this.q))
        .sort((a, b) => a.name.localeCompare(b.name));
    },
    addOptions() { return this.staff.map(s => ({ value: s.uid, label: `${s.name} · ${this.deptLabel(s.role) || s.role}` })); },
    schedNow() { return this.scheds[schedIdOf(this.sel.kind, this.sel.key)] || null; },
    hasOwn() { return !!versionOn(this.schedNow, this.from || this.today)?.days || (this.schedNow?.versions || []).some(v => v.days && v.from > this.today); },
    nowPattern() { return patternText(this.nowDays(this.sel.kind, this.sel.key)); },
    editingUpcoming() { return !!(this.from > this.today && (this.schedNow?.versions || []).some(v => v.from === this.from)); },
    anyOn() { return WEEKDAYS.some(d => this.draft[d].on); },
    // The people this applies to right now, for the line under the name and the week grid.
    followers() {
      const { kind, key } = this.sel;
      if (kind === 'user') return this.staff.filter(s => s.uid === key);
      const deptToday = s => !!versionOn(this.scheds[`role_${s.role}`], this.today)?.days;
      if (kind === 'role') return this.staff.filter(s => s.role === key && !this.hasOwnToday(s.uid));
      return this.staff.filter(s => !this.hasOwnToday(s.uid) && !deptToday(s));
    },
    followText() {
      const { kind, key } = this.sel;
      if (kind === 'user') {
        const s = this.staff.find(x => x.uid === key);
        return `Their own days come before ${this.deptLabel(s?.role) || 'their department'}'s.`;
      }
      const n = this.followers.length;
      const own = kind === 'role' ? this.staff.filter(s => s.role === key).length - n : 0;
      return `${n} ${n === 1 ? 'person follows' : 'people follow'} this${own ? `. ${own} with their own days ${own === 1 ? 'is' : 'are'} listed on the left` : ''}.`;
    },
    weekDays() { return WEEKDAYS.map(i => addDays(this.week, i - 1)); },
    weekPeople() {
      return this.followers.slice(0, 60).map(s => {
        const own = !!versionOn(this.scheds[`user_${s.uid}`], this.week)?.days;
        return {
          uid: s.uid, name: s.name, note: own && this.sel.kind !== 'user' ? 'Own days' : '',
          cells: this.weekDays.map(k => {
            const { days } = daysFor(this.scheds, this.cfg, s.uid, s.role, k);
            const h = days[String(wdOf(k))];
            const hol = this.holidays[k] && !(this.holidays[k].exceptUids || []).includes(s.uid) ? this.holidays[k].name : '';
            if (hol) return { k, t: 'Holiday', cls: 'blue', title: hol };
            return h ? { k, t: 'Work', cls: 'green', title: `${toTime(h.s)}–${toTime(h.e)}` } : { k, t: 'Rest', cls: 'grey', title: 'Rest day' };
          })
        };
      });
    },
    history() {
      const vs = [...(this.schedNow?.versions || [])].reverse();
      const cur = versionOn(this.schedNow, this.today);
      return vs.map(v => {
        const upcoming = v.from > this.today, now = v === cur;
        return { from: v.from, when: `From ${this.longDate(v.from)}`, text: patternText(v.days), upcoming,
          tag: upcoming ? 'Upcoming' : now ? 'In use now' : 'Past', cls: upcoming ? 'amber' : now ? 'green' : 'grey' };
      });
    }
  },
  // The table is filled from what applies on "Starts from" as soon as the page has the settings, and again whenever
  // the settings or the saved working days change (so it never sits on the blank all-Rest start).
  watch: {
    scheds() { this.loadDraft(); },
    cfg: { handler() { this.loadDraft(); }, deep: true }
  },
  async created() {
    this.loadDraft();
    this.access = await schedulesAccess();   // shows the "rules not published" box below when Firestore says no
  },
  methods: {
    wdOf, addDays,
    blankDraft() { return Object.fromEntries(WEEKDAYS.map(d => [d, { on: false, s: '09:00', l: '09:10', e: '18:00' }])); },
    isSel(kind, key) { return this.sel.kind === kind && this.sel.key === key; },
    isIndivDept(name) { return INDIV_DEPT_NAMES.has(String(name || '').trim().toLowerCase()); },
    hasOwnToday(uid) { return !!versionOn(this.scheds[`user_${uid}`], this.today)?.days; },
    shortDate(k) { return `${+k.slice(8)} ${MON[+k.slice(5, 7) - 1]}`; },
    longDate(k) { return k ? `${WD3[wdOf(k)]} ${+k.slice(8)} ${MON[+k.slice(5, 7) - 1]} ${k.slice(0, 4)}` : ''; },
    countText(days) { const n = WEEKDAYS.filter(d => days[d]).length; return `${n} day${n === 1 ? '' : 's'}`; },
    hoursOf(h) { const m = toMin(h.e) - toMin(h.s); return m > 0 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${pad(m % 60)}m` : ''}` : '—'; },
    nextOf(sc) { return (sc?.versions || []).find(v => v.from > this.today)?.from || ''; },
    // The days in use on [day] for this default / department / person (falling back the same way the app does).
    daysAt(kind, key, day) {
      if (kind === 'user') { const s = this.staff.find(x => x.uid === key); return daysFor(this.scheds, this.cfg, key, s?.role || this.roleOf[key], day).days; }
      if (kind === 'role') return daysFor(this.scheds, this.cfg, '\u0000', key, day).days;
      return daysFor(this.scheds, this.cfg, '\u0000', '', day).days;
    },
    nowDays(kind, key) { return this.daysAt(kind, key, this.today); },
    // The days from the next waiting change (the sidebar shows these, tagged "3 days from 7 Dec"), or {} when none is waiting.
    nextDaysOf(kind, key, sc) { const n = this.nextOf(sc); return n ? this.daysAt(kind, key, n) : {}; },
    // Picking a person from the open "Set individually" dropdown keeps it open, so the next one can be picked
    // right after; selecting anything else (another department, another person) closes it.
    select(kind, key, name) {
      const inOpenIndiv = kind === 'user' && this.openIndivDept
        && (this.indivDeptList.find(r => r.key === this.openIndivDept)?.withoutList || []).some(p => p.uid === key);
      if (!inOpenIndiv) this.openIndivDept = '';
      this.sel = { kind, key, name }; this.adding = false;
      const next = this.nextOf(this.scheds[schedIdOf(kind, key)]);
      this.from = next || nextMonday(this.today);
      this.week = nextMonday(addDays(this.today, -7));
      this.loadDraft();
    },
    pickPerson(uid) {
      const s = this.staff.find(x => x.uid === uid);
      if (s) this.select('user', s.uid, s.name);
    },
    toggleIndivDept(key) { this.openIndivDept = this.openIndivDept === key ? '' : key; },
    pickIndivPerson(r, uid) {
      const p = r.withoutList.find(x => x.uid === uid);
      if (p) this.select('user', p.uid, p.name);
    },
    // Fill the table with what applies on the "Starts from" day (a waiting change on that day, if there is one).
    loadDraft() {
      this.draft = this.daysTable();
    },
    daysTable() {
      const day = this.from || this.today;
      const days = this.daysAt(this.sel.kind, this.sel.key, day) || officeDays(this.cfg);
      const d = this.blankDraft();
      for (const w of WEEKDAYS) {
        const h = days[String(w)];
        if (h) d[w] = { on: true, s: toTime(h.s), l: toTime(h.l), e: toTime(h.e) };
        else { const any = Object.values(days)[0]; if (any) d[w] = { on: false, s: toTime(any.s), l: toTime(any.l), e: toTime(any.e) }; }
      }
      return d;
    },
    copyFirst() {
      const first = WEEKDAYS.find(w => this.draft[w].on);
      if (!first) return;
      const { s, l, e } = this.draft[first];
      for (const w of WEEKDAYS) if (this.draft[w].on) Object.assign(this.draft[w], { s, l, e });
    },
    async save(follow) {
      const days = {};
      for (const w of WEEKDAYS) {
        const x = this.draft[w];
        if (x.on) days[w] = { s: toMin(x.s), l: toMin(x.l), e: toMin(x.e) };
      }
      this.busy = true;
      try {
        await saveScheduleChange({ kind: this.sel.kind, key: this.sel.key, name: this.sel.name, from: this.from, days: follow ? null : days,
          existing: this.schedNow, today: this.today, me: useSession() });
        this.$emit('saved', follow ? `${this.sel.name} follows the department again from ${this.longDate(this.from)}.`
          : `Working days for ${this.sel.name} saved, from ${this.longDate(this.from)}.`);
      } catch (e) { this.$emit('error', saveError(e) || (e.code ? friendlyError(e, 'save the working days') : e.message)); }
      this.busy = false;
    },
    async cancelChange(from) {
      this.busy = true;
      try {
        await removeScheduleChange({ sched: this.schedNow, from, me: useSession() });
        if (this.from === from) this.from = nextMonday(this.today);
        this.$emit('saved', `The change from ${this.longDate(from)} was cancelled.`);
      } catch (e) { this.$emit('error', saveError(e) || (e.code ? friendlyError(e, 'cancel the change') : e.message)); }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.wd { display: flex; flex-wrap: wrap; gap: 20px; align-items: flex-start; }
.wd-side { flex: 1 1 300px; max-width: 340px; min-width: 0; padding: 0 0 12px; }
.wd-main { flex: 999 1 560px; min-width: 0; display: flex; flex-direction: column; gap: 20px; }
.wd-side-head { padding: 16px; border-bottom: 1px solid var(--border); }
.wd-side-head h2 { font-size: 15px; margin: 0 0 10px; }
.wd-search .input { width: 100%; }
.wd-group { display: flex; justify-content: space-between; padding: 14px 16px 4px; font-size: 11px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--muted); }
.wd-item { display: flex; flex-direction: column; gap: 8px; width: calc(100% - 16px); margin: 0 8px; padding: 10px; border: 0; border-radius: 10px; background: none; text-align: left; cursor: pointer; font: inherit; color: inherit; }
.wd-item:hover { background: var(--accent-soft); }
.wd-item.on { background: var(--accent-soft); box-shadow: inset 0 0 0 1px var(--accent); }
.wd-item-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 13px; }
.wd-strip { display: flex; gap: 4px; align-items: center; flex-wrap: wrap; }
.wd-d { width: 26px; height: 26px; border-radius: 7px; display: inline-flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 600; }
.wd-d.w { background: var(--accent-soft); color: var(--accent); }
.wd-d.r { background: var(--head); color: var(--muted); text-decoration: line-through; }
.wd-next { margin-left: 4px; font-size: 11px; }
/* The selected card is tinted with --accent-soft, the same as a working-day chip, so chips there get a white face and an outline (hover only tints the row, so the actual selection still stands out). */
.wd-item.on .wd-d.w { background: var(--card, #fff); box-shadow: inset 0 0 0 1px var(--accent); }
.wd-item.on .wd-d.r { background: rgba(0, 0, 0, .05); }
.wd-next-label { margin-left: 4px; padding: 2px 7px; border-radius: 999px; background: var(--amber-soft); color: var(--amber); font-size: 11px; font-weight: 600; white-space: nowrap; }
.wd-empty { padding: 8px 16px; margin: 0; font-size: 13px; color: var(--muted); }
.wd-indiv-item { margin: 0 8px; }
.wd-indiv {
  display: grid; grid-template-columns: auto 1fr 16px; align-items: start; column-gap: 10px;
  width: 100%; padding: 10px; border: 0; border-radius: 10px; background: none; text-align: left;
  cursor: pointer; font: inherit; color: inherit; font-size: 13px; transition: background .15s ease, box-shadow .15s ease;
}
.wd-indiv b { white-space: nowrap; padding-top: 1px; }
.wd-indiv:hover:not(:disabled) { background: var(--accent-soft); }
.wd-indiv.on { background: var(--accent-soft); box-shadow: inset 0 0 0 1px var(--accent); }
.wd-indiv:disabled { cursor: default; }
.wd-indiv-chev { justify-self: end; margin-top: 2px; color: var(--muted); transition: transform .2s ease, color .2s ease; }
.wd-indiv.on .wd-indiv-chev { color: var(--accent); transform: rotate(90deg); }
/* Smooth expand/collapse without JS: the 0fr/1fr row track animates height, the clipped child hides what spills past it. */
.wd-indiv-pick-wrap { display: grid; grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows .22s ease, opacity .18s ease; }
.wd-indiv-pick-wrap.open { grid-template-rows: 1fr; opacity: 1; }
.wd-indiv-pick { display: flex; flex-direction: column; gap: 2px; min-height: 0; overflow: hidden; padding-top: 2px; padding-bottom: 4px; }
.wd-add { padding: 12px 16px 4px; }
.wd-add-btn { width: 100%; justify-content: center; }
.wd-ed-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 12px; padding: 18px 20px; border-bottom: 1px solid var(--border); }
.wd-ed-head h2 { margin: 2px 0 4px; font-size: 20px; }
.wd-ed-head p { margin: 0; font-size: 13px; }
.wd-kicker { font-size: 11px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--muted); }
.wd-editing { margin: 16px 20px 0; display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between; }
.wd-table-wrap { padding: 8px 20px 0; overflow-x: auto; }
.wd-table { min-width: 620px; }
.wd-table td { vertical-align: middle; }
.wd-time { width: 140px; min-width: 140px; height: 36px; }
.wd-rules { margin-bottom: 16px; line-height: 1.5; }
/* 4 Dec 2026: Work | Rest is the shared white sliding toggle (.seg.slide.light.inline in app.css) */
.wd-seg button { padding: 0 12px; }
.wd-tools { display: flex; flex-wrap: wrap; gap: 8px; padding: 12px 20px; }
.wd-tools .btn { white-space: normal; height: auto; min-height: 28px; max-width: 100%; }   /* 3 Dec 2026: long labels wrap on phones */
.table-wrap.wd-table-wrap { border: 0; border-radius: 0; background: none; }
.wd-foot { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 16px; justify-content: space-between; padding: 14px 20px; border-top: 1px solid var(--border); background: var(--head); border-radius: 0 0 12px 12px; }
.wd-from { display: flex; flex-direction: column; gap: 6px; }
.wd-from .input { width: 190px; }
.wd-foot-help { flex: 1 1 220px; margin: 0; font-size: 13px; }
.wd-acts { display: flex; gap: 8px; }
.wd-week-head { flex-wrap: wrap; gap: 10px; }
.wd-week-nav { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; }
.wd-grid { min-width: 640px; }
.wd-grid .c { text-align: center; }
.wd-n { display: block; font-weight: 500; }
.wd-hist { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; padding: 12px 16px; border-top: 1px solid var(--border); font-size: 13px; }
.wd-hist-r { display: inline-flex; gap: 8px; align-items: center; }
.num { text-align: right; font-variant-numeric: tabular-nums; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
/* 3 Dec 2026 (Khairul): phones: one block per day: name and Work | Rest on top, the three times side by side */
@media (max-width: 600px) {
  .wd-table-wrap { padding: 8px 0 0; overflow: visible; }
  .table.wd-table tr { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; padding: 10px 12px; }
  .table.wd-table tr > td { width: auto !important; padding: 0; text-align: left; justify-content: flex-start; }
  .table.wd-table tr > td::before { content: none; }
  .table.wd-table tr > td:nth-child(1) { grid-column: 1 / 3; align-self: center; font-size: 14px; }
  .table.wd-table tr > td:nth-child(2) { grid-column: 3; justify-content: flex-end; }
  .table.wd-table tr > td:nth-child(3), .table.wd-table tr > td:nth-child(4), .table.wd-table tr > td:nth-child(5) { flex-direction: column; align-items: stretch; gap: 2px; }
  .table.wd-table tr > td:nth-child(3):not([colspan])::before, .table.wd-table tr > td:nth-child(4)::before, .table.wd-table tr > td:nth-child(5)::before { content: attr(data-label); max-width: none; font-size: 11px; color: var(--muted); }
  .table.wd-table tr > td[colspan] { grid-column: 1 / -1; font-size: 12px; }
  .table.wd-table tr > td:nth-child(6) { grid-column: 1 / -1; font-size: 12px; gap: 4px; }
  .table.wd-table tr > td:nth-child(6)::before { content: attr(data-label) ":"; max-width: none; }
  .table.wd-table td > .wd-time { width: 100%; min-width: 0; max-width: 100%; padding: 0 6px; font-size: 14px; }
  .wd-time::-webkit-calendar-picker-indicator { display: none; }
  .wd-seg button { padding: 0 8px; white-space: nowrap; overflow-wrap: normal; flex: none; }
  .table.wd-table tr > td:nth-child(2) { overflow-wrap: normal; }
}
</style>
