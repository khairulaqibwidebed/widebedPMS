<template>
  <section>
    <!-- Duty calendar: one row per housekeeper, one column per day. Each cell: where they are planned (roster) and where they
         clocked in (attendance app). Green = clocked in where planned, amber = somewhere else, red = planned but no clock-in. -->
    <!-- The calendar (week or month). Clicking a month day opens the day page instead (below, ?day=YYYY-MM-DD). -->
    <template v-if="mode === 'plan'">
    <!-- 4 Dec 2026: the date row stays in both views (only its labels change), so switching Week/Month never moves the page.
         Week: Prev / This week / Next + the dates; Month: Prev / This month / Next + the month picker (was on the tab line). -->
    <!-- 8 Dec 2026 (redesign A): one toolbar. Left: ‹ › arrows, the dates (or month picker), This week / This month.
         Right: Week/Month, Copy last week (week only), + Add duty. Settings stays on the tab line. -->
    <div class="hk-bar">
      <div class="hk-week">
        <!-- 8 Dec 2026 (Khairul): arrows in Week only; in Month the month picker is enough -->
        <template v-if="view === 'week'">
          <button type="button" class="btn btn-sm hk-arrow" @click="move(-7)" aria-label="Previous week">‹</button>
          <button type="button" class="btn btn-sm hk-arrow" @click="move(7)" aria-label="Next week">›</button>
        </template>
        <Transition name="hk-fade" mode="out-in">
          <b class="hk-wk-label" v-if="view === 'week'" key="w">{{ weekLabel(monday) }}</b>
          <!-- Same month picker as the other pages; up to 2 years ahead for future rosters -->
          <MonthPicker v-else key="m" v-model="month" :ahead="24" />
        </Transition>
        <button type="button" class="btn btn-sm hk-now" @click="view === 'week' ? thisWeek() : thisMonth()"
                :disabled="view === 'week' ? monday === mondayOf(today) : month === today.slice(0, 7)">
          <span :class="{ out: view !== 'week' }">This week</span><span :class="{ out: view !== 'month' }">This month</span>
        </button>
      </div>
      <div class="hk-tools">
        <!-- 4 Dec 2026: the shared sliding toggle (.seg.slide, as on Today), fixed width -->
        <div class="seg slide light inline hk-vseg" role="group" aria-label="Calendar view">
          <button type="button" :class="{ on: view === 'week' }" :aria-pressed="String(view === 'week')" @click="setView('week')">Week</button>
          <button type="button" :class="{ on: view === 'month' }" :aria-pressed="String(view === 'month')" @click="setView('month')">Month</button>
        </div>
        <Transition name="hk-fade">
          <button type="button" class="btn btn-sm" v-if="view === 'week'" :disabled="busy" @click="copyLast()">Copy last week</button>
        </Transition>
        <button type="button" class="btn btn-sm hk-clear" v-if="view === 'month'" :disabled="busy || loading" @click="clearMonth()">Clear month</button>
        <button type="button" class="btn btn-sm btn-primary" @click="openAdd([])">+ Add duty</button>
      </div>
    </div>
    <div class="notice error" v-show="error">{{ error }}</div>
    <div class="notice warn" v-show="actualError">{{ actualError }}</div>

    <!-- 8 Dec 2026 (redesign A): week summary and the colour key, above the table -->
    <template v-if="view === 'week'">
      <div class="hk-kpis">
        <div class="hk-kpi" v-for="k in weekKpis" :key="k.label">
          <span class="hk-kpi-l">{{ k.label }}</span>
          <div class="hk-kpi-v"><b :class="k.tone">{{ k.value }}</b><span>{{ k.sub }}</span></div>
        </div>
      </div>
      <div class="small hk-plegend">
        <span><i class="dot ok"></i>Clocked in where planned</span>
        <span><i class="dot late"></i>Late or not in yet</span>
        <span><i class="dot miss"></i>Somewhere else or no clock-in</span>
        <span v-if="cfg.slots.length"><i class="hk-shift">{{ shortShift(cfg.slots[0].id) }}</i>Half day</span>
        <span>Click a cell to change that person's day. Click a date to open it in Today.</span>
      </div>
    </template>

    <!-- 4 Dec 2026: switching Week/Month fades the old calendar out and the new one in -->
    <Transition name="hk-view" mode="out-in">
    <!-- Month view: a normal calendar, Sunday to Saturday. Each day lists who is on duty where. -->
    <div class="hk-month" v-if="view === 'month'" key="month">
      <div class="hk-mhead" v-for="w in ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']" :key="w">{{ w }}</div>
      <template v-for="(d, i) in days" :key="d">
        <!-- Days of the next or previous month stay empty -->
        <div v-if="d.slice(0, 7) !== month" class="hk-mday out"></div>
        <div v-else class="hk-mday" :class="{ today: d === today, open: openDay === d, right: i % 7 >= 4, up: i >= days.length - 14 }"
             @mouseenter="openDay = d" @mouseleave="openDay = openDay === d ? '' : openDay" @click="openDayView(d)">
          <!-- Layout B (1 Dec 2026): date + count pill, then the pictures 4 a row (no overlap), cleanings at the bottom -->
          <div class="hk-mtop">
            <b>{{ +d.slice(8, 10) }}</b>
            <span class="hk-pill" v-if="onDay(d).length" :title="onDay(d).length + ' on duty'">{{ onDay(d).length }}</span>
          </div>
          <div class="hk-faces" v-if="onDay(d).length">
            <span class="hk-face" v-for="p in onDay(d).slice(0, onDay(d).length > 12 ? 11 : 12)" :key="p.uid" :class="actual(p.uid, d).state">
              <Avatar :uid="p.uid" :name="p.name" :role="p.role || 'housekeeping'" :size="24" />
            </span>
            <span class="hk-face hk-face-more" v-if="onDay(d).length > 12">+{{ onDay(d).length - 11 }}</span>
          </div>
          <div class="hk-dcount hk-mclean" v-if="jobsOn(d)">{{ jobsOn(d) + (jobsOn(d) === 1 ? ' cleaning' : ' cleanings') }}</div>
          <!-- On hover: names only. Click the day for the full list (popup below). -->
          <div class="hk-pop" v-if="openDay === d && onDay(d).length">
            <div class="hk-pop-head">
              <b>{{ dayLabel(d) }}</b>
              <span class="hk-pop-sub">{{ onDay(d).length + ' on duty' }}</span>
            </div>
            <div class="hk-pop-name-row" v-for="p in onDay(d)" :key="p.uid">
              <Avatar :uid="p.uid" :name="p.name" :role="p.role || 'housekeeping'" :size="22" />
              <span>{{ p.name }}</span>
            </div>
            <div class="hk-pop-hint">Click the day to see properties and edit.</div>
          </div>
        </div>
      </template>
    </div>

    <!-- 1 Dec 2026 (redesign): Plan = one number per person per day (properties), the names under it, clock-in under that. A date opens Today. -->
    <!-- 8 Dec 2026 (redesign A): each cell lists the properties as coloured tags (first 2, then "+N more"), a half-day tag on
         the property, and one short clock-in line with a dot. Off days are a faint striped cell. Today has a light tint. -->
    <div class="table-wrap hk-gridwrap" v-else key="week">
      <table class="table hk-grid">
        <thead>
          <tr>
            <th class="hk-name">Staff · {{ people.length }}</th>
            <th v-for="d in days" :key="d" :class="{ today: d === today }" :data-label="dayLabel(d)">
              <button type="button" class="hk-dayhead" @click="openDayView(d)" :title="'Open ' + dayLabel(d) + ' in Today'">{{ dayLabel(d) }}</button>
              <span class="pill red hk-todaytag" v-if="d === today">Today</span>
              <div class="hk-dcount">{{ jobsOn(d) ? jobsOn(d) + (jobsOn(d) === 1 ? ' cleaning' : ' cleanings') : 'No cleanings' }}</div>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="!people.length"><td :colspan="8" class="muted">No housekeepers yet. HR adds them on Settings > Staff Accounts with the Housekeeping role.</td></tr>
          <tr v-for="p in people" :key="p.uid">
            <td class="hk-name">
              <div class="hk-who">
                <Avatar :uid="p.uid" :name="p.name" :role="p.role || (p.maint ? maintRole : 'housekeeping')" :size="32" />
                <span class="hk-who-t"><b>{{ p.name }}</b><span>{{ (p.maint ? 'Maintenance · ' : '') + weekDaysText(p.uid) }}</span></span>
              </div>
            </td>
            <td v-for="d in days" :key="d" class="hk-cell" :class="{ today: d === today, off: !planned(p.uid, d).length }" :data-label="dayLabel(d)">
              <button type="button" class="hk-cell-btn" @click="openEdit(p, d)" :aria-label="'Edit duty of ' + p.name + ' on ' + dayLabel(d)" :title="actual(p.uid, d).text || ''">
                <template v-if="planned(p.uid, d).length">
                  <span class="hk-chips">
                    <span v-for="c in cellChips(p.uid, d)" :key="c.k" class="hk-chip" :class="c.tone">{{ c.t }}<i class="hk-shift" v-if="c.shift">{{ c.shift }}</i></span>
                  </span>
                  <span class="hk-act" :class="clockShort(p.uid, d).state" v-if="clockShort(p.uid, d).text"><i class="dot" :class="clockShort(p.uid, d).state"></i>{{ clockShort(p.uid, d).text }}</span>
                </template>
                <template v-else>
                  <span class="hk-off">Off</span>
                  <!-- Clocked in on a day off: still shown -->
                  <span class="hk-act" v-if="actual(p.uid, d).text">{{ clockShort(p.uid, d).text }}</span>
                </template>
              </button>
            </td>
          </tr>
        </tbody>
        <tfoot v-if="people.length">
          <tr><td>Staff on duty</td><td v-for="d in days" :key="d" class="hk-foot" :data-label="dayLabel(d)">{{ dutyOn(d) }}</td></tr>
          <tr><td>Properties covered</td><td v-for="d in days" :key="d" class="hk-foot" :data-label="dayLabel(d)">
            <span class="pill" :class="coverFor(d).y === 0 ? 'grey' : coverFor(d).x === coverFor(d).y ? 'green' : 'red'">{{ coverFor(d).y === 0 ? '–' : coverFor(d).x + '/' + coverFor(d).y }}</span></td></tr>
        </tfoot>
      </table>
    </div>
    </Transition>
    <div class="small hk-legend" v-if="view === 'week'">
      <span>Properties covered counts properties that have a cleaning request or staff that day.</span>
    </div>
    <div class="small hk-legend" v-else>
      <span><i class="dot ok"></i> On time, where planned</span><span><i class="dot late"></i> Late</span>
      <span><i class="dot miss"></i> Not on location or no clock-in</span><span>Point at a day to see who is on duty. Click it to open it in Today.</span>
    </div>
    </template>

    <!-- 1 Dec 2026 (redesign): Today = one day, everything on it: numbers, every property with all its staff (shift, units, clock-in),
         and every person on duty. Covered = a property that needs cover (a cleaning request that day, or staff on it) with at least
         one staff on the roster. Every change saves at once; there is no Save button here. The address keeps ?day=YYYY-MM-DD. -->
    <div class="hk-today" v-else-if="dayView">
      <div class="toolbar hk-t-bar">
        <!-- 2 Dec 2026: the day is a calendar button (Month and Year tabs) to jump to any day; arrows still step one day -->
        <div class="hk-dp" v-click-outside="() => { dp.open = false }" v-esc="() => { dp.open = false }">
          <button type="button" class="btn hk-dp-step" @click="stepDay(-1)" aria-label="Previous day">‹</button>
          <button type="button" class="hk-t-date" :aria-expanded="String(dp.open)" aria-haspopup="dialog" @click="toggleDp">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>
            <b id="hkDayTitle">{{ dayLabel(dayView) + ' ' + dayView.slice(0, 4) }}</b><span class="pill red" v-if="dayView === today">Today</span>
            <span class="hk-dp-caret" :class="{ on: dp.open }" aria-hidden="true">&#9662;</span>
          </button>
          <button type="button" class="btn hk-dp-step" @click="stepDay(1)" aria-label="Next day">›</button>
          <!-- .stop: switching Month/Year removes the clicked button, which would look like a click outside -->
          <div class="hk-dp-pop" v-if="dp.open" role="dialog" aria-label="Choose a day" @click.stop>
            <!-- 8 Dec 2026 (Khairul): same look as the Booking Form calendar (components/BookedDateField.vue): month title with
                 ‹ ›, Sun to Sat, six weeks (days of the next and previous month faded but still clickable), today in bold with
                 a border, the shown day in red, Today link at the bottom. Click the title to jump by month, then by year. -->
            <template v-if="dp.tab === 'day'">
              <div class="hk-dp-bar">
                <button type="button" class="hk-dp-nav" @click="dp.cal = shiftMonth(dp.cal, -1)" aria-label="Previous month">&lsaquo;</button>
                <button type="button" class="hk-dp-title" @click="dp.year = +dp.cal.slice(0, 4); dp.tab = 'month'" title="Choose a month">{{ monthName(dp.cal) }}</button>
                <button type="button" class="hk-dp-nav" @click="dp.cal = shiftMonth(dp.cal, 1)" aria-label="Next month">&rsaquo;</button>
              </div>
              <div class="hk-dp-grid">
                <span class="hk-dp-w" v-for="w in ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']" :key="w">{{ w }}</span>
                <button v-for="d in dpDays" :key="d" type="button" class="hk-dp-d" :class="{ out: d.slice(0, 7) !== dp.cal, on: d === dayView, today: d === today }"
                  :aria-current="d === dayView ? 'date' : null" @click="pickDp(d)">{{ +d.slice(8, 10) }}</button>
              </div>
            </template>
            <template v-else-if="dp.tab === 'month'">
              <div class="hk-dp-bar">
                <button type="button" class="hk-dp-nav" @click="dp.year--" aria-label="Previous year">&lsaquo;</button>
                <button type="button" class="hk-dp-title" @click="dpYears()" title="Choose a year">{{ dp.year }}</button>
                <button type="button" class="hk-dp-nav" @click="dp.year++" aria-label="Next year">&rsaquo;</button>
              </div>
              <div class="hk-dp-months">
                <button v-for="(m, i) in MONTHS" :key="m" type="button" class="hk-dp-m"
                  :class="{ on: dp.year + '-' + pad2(i + 1) === dayView.slice(0, 7), today: dp.year + '-' + pad2(i + 1) === today.slice(0, 7) }"
                  @click="dp.cal = dp.year + '-' + pad2(i + 1); dp.tab = 'day'">{{ m }}</button>
              </div>
            </template>
            <template v-else>
              <div class="hk-dp-bar">
                <button type="button" class="hk-dp-nav" @click="dp.ys -= 12" aria-label="Earlier years">&lsaquo;</button>
                <b class="hk-dp-title">{{ dp.ys + ' to ' + (dp.ys + 11) }}</b>
                <button type="button" class="hk-dp-nav" @click="dp.ys += 12" aria-label="Later years">&rsaquo;</button>
              </div>
              <div class="hk-dp-months">
                <button v-for="y in 12" :key="y" type="button" class="hk-dp-m"
                  :class="{ on: dp.ys + y - 1 === +dayView.slice(0, 4), today: dp.ys + y - 1 === +today.slice(0, 4) }"
                  @click="dp.year = dp.ys + y - 1; dp.tab = 'month'">{{ dp.ys + y - 1 }}</button>
              </div>
            </template>
            <div class="hk-dp-foot">
              <button type="button" class="hk-dp-link" v-if="dp.tab !== 'day'" @click="dp.tab = 'day'">Back to days</button><span v-else></span>
              <button type="button" class="hk-dp-link" @click="pickDp(today)">Today</button>
            </div>
          </div>
        </div>
        <input class="input hk-dsearch" type="search" v-model.trim="dayQ" placeholder="Search property, staff or unit" aria-label="Search property, staff or unit">
        <span class="hk-save-state" :class="{ err: dayErr, ok: !dayErr && daySaved && !dayBusy }" aria-live="polite">{{ dayBusy ? 'Saving…' : dayErr ? 'Not saved' : daySaved ? 'Saved: ' + daySaved : '' }}</span>
        <div class="seg inline hk-t-seg" role="group" aria-label="Show by">
          <button type="button" :class="{ on: dayTab === 'property' }" :aria-pressed="String(dayTab === 'property')" @click="dayTab = 'property'">Properties</button>
          <button type="button" :class="{ on: dayTab === 'staff' }" :aria-pressed="String(dayTab === 'staff')" @click="dayTab = 'staff'">Staff</button>
        </div>
        <button type="button" class="btn btn-primary hk-t-add" @click="openAdd([dayView])">+ Add duty</button>
      </div>
      <div class="notice error" v-show="error">{{ error }}</div>
      <div class="notice error" v-show="dayErr">{{ dayErr }}</div>
      <div class="notice warn" v-show="actualError">{{ actualError }}</div>

      <!-- 2 Dec 2026: skeleton cards while the day's roster loads -->
      <div class="hk-sk-cards" v-if="loading" role="status" aria-label="Loading the duty roster">
        <div class="card hk-sk-card" v-for="c in 6" :key="c"><span class="sk" style="width: 55%; height: 14px"></span><span class="sk" style="width: 85%"></span><span class="sk" style="width: 70%"></span></div>
      </div>
      <template v-else>
        <div class="hk-day-empty" v-if="!housekeepers.length && !maint.length">No housekeepers yet. HR adds them on Settings > Staff Accounts with the Housekeeping role.</div>
        <template v-else>
          <div class="kpis hk-t-kpis">
            <div class="card kpi"><div class="label">Staff on duty</div><div class="value">{{ tStats.duty }}</div><div class="hint">{{ tStats.hkTotal + ' housekeepers' + (tStats.maint ? ' · ' + tStats.maint + ' maintenance on duty' : '') }}</div></div>
            <div class="card kpi"><div class="label">Properties covered</div><div class="value" :class="{ alert: tStats.gaps }">{{ dayCover.x + ' of ' + dayCover.y }}</div><div class="hint">{{ tStats.gaps ? tStats.gaps + (tStats.gaps === 1 ? ' needs staff' : ' need staff') : 'None need staff' }}</div></div>
            <div class="card kpi"><div class="label">Cleanings to do</div><div class="value">{{ tStats.todo + openCheckouts }}</div><div class="hint">{{ tStats.done + ' done' + (openCheckouts ? ' · ' + openCheckouts + ' not assigned' : '') }}</div></div>
            <div class="card kpi"><div class="label">Clocked in</div><div class="value">{{ dayView > today ? '–' : tStats.clocked + ' of ' + tStats.hkDuty }}</div><div class="hint">{{ dayView > today ? 'Not a day yet' : (tStats.hkDuty - tStats.clocked) + ' not yet' }}</div></div>
          </div>

          <!-- 10 Dec 2026: units checking out this day; the PIC gives them to a housekeeper on duty -->
          <CheckoutList :date="dayView" manage :requests="requests" :entries="roster[dayView] || []" :housekeepers="housekeepers" :cfg="cfg" @open="n => openCheckouts = n" />

          <div class="pills hk-t-filters" role="group" aria-label="Filter properties" v-if="dayTab === 'property'">
            <button type="button" class="pill-btn" :class="{ on: dayFilter === 'all' }" @click="dayFilter = 'all'">{{ 'All ' + tCounts.all }}</button>
            <button type="button" class="pill-btn" :class="{ on: dayFilter === 'gap' }" @click="dayFilter = 'gap'">{{ 'Needs staff ' + tCounts.gap }}</button>
            <button type="button" class="pill-btn" :class="{ on: dayFilter === 'jobs' }" @click="dayFilter = 'jobs'">{{ 'With cleanings ' + tCounts.jobs }}</button>
            <button type="button" class="pill-btn" :class="{ on: dayFilter === 'noclock' }" @click="dayFilter = 'noclock'" v-if="dayView <= today">{{ 'Not clocked in ' + tCounts.noclock }}</button>
            <span class="help hk-t-key"><i class="hk-dot ok"></i> on time <i class="hk-dot late"></i> late <i class="hk-dot x"></i> not on location / absent <i class="hk-dot no"></i> not yet</span>
          </div>

          <!-- Properties: one card each, every staff member on it as a chip (the dot on the picture = clock-in) -->
          <template v-if="dayTab === 'property'">
            <div class="hk-day-empty" v-if="!dayRows.length">No properties to show. Properties come from Portfolio > Properties.</div>
            <div class="hk-day-empty" v-else-if="!shownRows.length">No property matches the search or filter.</div>
            <template v-else>
              <!-- Small tiles, one per property. Click one: its panel opens below with every staff member and the Unit | Staff table. -->
              <!-- Two groups: properties with staff on duty first, then the ones with no staff (Needs staff first) -->
              <template v-for="grp in tileGroups" :key="grp.key">
              <div class="hk-tiles-h" v-if="grp.title"><b>{{ grp.title }}</b><span class="help">{{ grp.rows.length + (grp.rows.length === 1 ? ' property' : ' properties') }}</span></div>
              <div class="hk-tiles" role="list" ref="tiles">
                <template v-for="(g, gi) in grp.rows" :key="g.id">
                <button type="button" class="hk-tile" role="listitem" :class="[g.state, { on: selCard === g.id }]"
                  :aria-pressed="String(selCard === g.id)" :aria-label="g.name + ', ' + (g.state === 'gap' ? 'nobody assigned' : g.people.length + ' staff')" @click="selectCard(g.id)">
                  <span class="hk-tile-name">{{ g.name }}</span>
                  <span class="hk-tile-meta">
                    <span class="pill red" v-if="g.state === 'gap'">Nobody assigned</span>
                    <span class="pill green" v-else-if="g.people.length">{{ g.people.length + (g.people.length === 1 ? ' staff' : ' staff') }}</span>
                    <span class="pill grey" v-else>No staff</span>
                    <span class="hk-tile-u" v-if="unitsOf(g.id).length">{{ unitsOf(g.id).length + (unitsOf(g.id).length === 1 ? ' unit' : ' units') }}</span>
                  </span>
                  <span class="hk-tile-foot">
                    <span class="pill amber" v-if="g.todo">{{ g.todo }} to do</span>
                    <span class="pill green" v-if="g.done">{{ g.done }} done</span>
                    <span class="hk-none" v-if="!g.todo && !g.done">No cleanings</span>
                    <span class="hk-tile-cv" aria-hidden="true">{{ selCard === g.id ? '▴' : '▾' }}</span>
                  </span>
                </button>
                <section class="hk-pd" v-if="selRow && gi === panelAtIn(grp.rows)" ref="pd" aria-live="polite">
                  <div class="hk-pd-head">
                    <div class="hk-pc-t"><b>{{ selRow.name }}</b>
                      <span class="hk-pc-sub">{{ (unitsOf(selRow.id).length ? unitsOf(selRow.id).length + ' units · ' : '') + selRow.people.length + ' staff on duty' }}</span></div>
                    <span class="pill red" v-if="selRow.state === 'gap'">Nobody assigned</span>
                    <button type="button" class="hk-pc-cv" @click="selCard = ''" aria-label="Close this property" title="Close">×</button>
                  </div>
                  <div class="hk-pc-ppl hk-pd-ppl">
                    <button type="button" class="hk-ch" v-for="x in selRow.people" :key="x.p.uid + x.shift" @click="staffPop = x.p" :aria-label="'Open ' + x.p.name"
                      :title="x.p.name + ' · ' + (x.shift !== 'full' ? shiftLabel(x.shift) : 'Full day') + ' · ' + (unitsText(x, 20) || 'whole property')">
                      <span class="hk-ch-av"><Avatar :uid="x.p.uid" :name="x.p.name" :role="x.p.role || 'housekeeping'" :size="22" /><i class="hk-dot" :class="dotOf(x.p.uid)"></i></span>
                      <span>{{ x.p.name }}</span><small v-if="(x.shift || 'full') !== 'full'">{{ shiftLabel(x.shift) }}</small>
                    </button>
                    <span class="hk-none" v-if="!selRow.people.length">{{ selRow.state === 'gap' ? 'Nobody yet' : 'No staff' }}</span>
                  </div>
                  <div class="hk-pc-units" v-if="unitsOf(selRow.id).length">
                    <div class="hk-pu-scroll">
                    <table class="table">
                      <thead><tr><th>Unit</th><th>Staff</th></tr></thead>
                      <tbody>
                        <tr v-for="row in shownUnits(selRow)" :key="row.u.id">
                          <td class="hk-pu-u">{{ row.u.unitCode }}</td>
                          <td>
                            <button type="button" class="hk-pu" v-for="x in row.staff" :key="x.p.uid" @click="staffPop = x.p" :title="x.p.name + (x.spec ? ' · this unit only' : ' · whole property')">
                              <Avatar :uid="x.p.uid" :name="x.p.name" :role="x.p.role || 'housekeeping'" :size="20" /><span>{{ x.p.name }}</span></button>
                            <span class="hk-gapnote" v-if="!row.staff.length">Nobody</span>
                          </td>
                        </tr>
                        <tr v-if="!shownUnits(selRow).length"><td colspan="2" class="muted">No unit has staff on duty. Use the button below to see every unit.</td></tr>
                      </tbody>
                    </table>
                    </div>
                    <div class="hk-pu-more">
                      <span>{{ unitAll ? 'Showing all ' + unitsOf(selRow.id).length + ' units' : unitStaffed(selRow).length + ' of ' + unitsOf(selRow.id).length + ' units have staff on duty. The other ' + (unitsOf(selRow.id).length - unitStaffed(selRow).length) + ' are hidden.' }}</span>
                      <button type="button" class="btn hk-sm" v-if="unitAll" @click="unitAll = false">Show only units with staff</button>
                      <button type="button" class="btn hk-sm" v-else-if="unitStaffed(selRow).length < unitsOf(selRow.id).length" @click="unitAll = true">{{ 'Show all ' + unitsOf(selRow.id).length + ' units' }}</button>
                    </div>
                  </div>
                  <!-- 2 Dec 2026: cleanings per session at this property on this day (tenant portal). Set this day only, or use the
                       property's setting (Settings > Cleanings per session). -->
                  <div class="hk-pd-cap">
                    <div class="hk-cap-slots">
                      <span class="hk-cap-lbl">Cleaning sessions</span>
                      <span class="pill" :class="s.used >= s.cap ? 'red' : 'green'" v-for="s in capSlots" :key="s.id">{{ s.label + ': ' + s.used + ' of ' + s.cap + ' booked' }}</span>
                      <span class="hk-none">{{ (capNow.override ? 'This day: ' : 'Property setting: ') + ruleText(capNow) }}</span>
                    </div>
                    <div class="hk-cap-edit">
                      <label class="hk-cap-lbl" :for="'hkCapM' + selRow.id">This day</label>
                      <select class="input hk-cap-sel" :id="'hkCapM' + selRow.id" v-model="capF.mode">
                        <option value="">Property setting</option><option value="hard">Hard</option><option value="soft">Soft</option>
                      </select>
                      <input v-if="capF.mode === 'hard'" class="input hk-cap-num" type="number" min="0" max="50" v-model.number="capF.hard" aria-label="Cleanings per session this day">
                      <input v-if="capF.mode === 'soft'" class="input hk-cap-num" type="number" min="-50" max="50" v-model.number="capF.offset" aria-label="Plus or minus housekeepers this day">
                      <span class="hk-none" v-if="capF.mode">{{ capF.mode === 'hard' ? 'per session' : 'on duty ' + (Number(capF.offset) >= 0 ? '+' : '-') + ' ' + Math.abs(Number(capF.offset) || 0) }}</span>
                      <button type="button" class="btn hk-sm" :disabled="capBusy || !capChanged" @click="saveDayCap">{{ capBusy ? 'Saving…' : 'Save' }}</button>
                    </div>
                    <div class="notice error" v-if="capErr">{{ capErr }}</div>
                  </div>
                  <div class="hk-pd-bar">
                    <span class="hk-pu-leg"></span>
                    <span class="hk-cl-pills">
                      <span class="pill amber" v-if="selRow.todo">{{ selRow.todo }} to do</span>
                      <span class="pill green" v-if="selRow.done">{{ selRow.done }} done</span>
                      <span class="hk-none" v-if="!selRow.todo && !selRow.done">No cleanings</span>
                    </span>
                    <button type="button" class="btn" :class="selRow.state === 'gap' ? 'btn-primary' : ''" @click="openAdd([dayView], [selRow.id])">{{ selRow.state === 'gap' ? 'Assign staff' : '+ Add staff' }}</button>
                  </div>
                </section>
                </template>
              </div>
              </template>
            </template>
          </template>

          <!-- Staff: one row per person on duty with every property they cover -->
          <section class="card hk-sv" v-else>
            <div class="card-head"><h2>Staff on duty</h2><span class="help hk-t-key"><i class="hk-dot ok"></i> on time <i class="hk-dot late"></i> late <i class="hk-dot x"></i> not on location / absent <i class="hk-dot no"></i> not yet · Click a name for details</span></div>
            <div class="hk-nobody" v-if="!dayPeople.length"><p>Nobody is on duty on {{ dayLabel(dayView) + ' ' + dayView.slice(0, 4) }}.</p>
              <button type="button" class="btn btn-primary" @click="openAdd([dayView])">+ Add duty</button></div>
            <div class="hk-day-empty" v-else-if="!dayPeopleShown.length">No staff matches "{{ dayQ }}".</div>
            <div class="hk-sv-list" v-else>
              <div class="hk-sr" v-for="p in dayPeopleShown" :key="p.uid">
                <button type="button" class="hk-sr-who" @click="staffPop = p" :aria-label="'Open ' + p.name">
                  <span class="hk-ch-av"><Avatar :uid="p.uid" :name="p.name" :role="p.role || 'housekeeping'" :size="34" /><i class="hk-dot" :class="dotOf(p.uid)"></i></span>
                  <span><b>{{ p.name }}</b><span class="hk-sr-meta">{{ (p.maint ? 'Maintenance · ' : '') + propCount(p.uid, dayView) + (propCount(p.uid, dayView) === 1 ? ' property' : ' properties') + ' · ' + (oneShift(p.uid, dayView) || (planned(p.uid, dayView).length ? 'Mixed shifts' : 'Not planned')) + ' · ' + jobsFor(p.uid, dayView).length + ' cleaning' + (jobsFor(p.uid, dayView).length === 1 ? '' : 's') }}</span></span>
                </button>
                <span class="hk-clock" :title="clockOf(p).text">
                  <span class="hk-clock-top"><span class="pill" :class="clockOf(p).cls">{{ clockOf(p).label }}</span><span class="pill amber" v-if="clockOf(p).lateTag">Late</span></span>
                  <span class="hk-clock-at" v-for="(w, k) in clockOf(p).where" :key="k">{{ w }}</span>
                </span>
                <div class="hk-sr-props">
                  <span class="hk-pp" :class="{ part: (e.shift || 'full') !== 'full' }" v-for="(e, j) in dayProps(p.uid, dayView)" :key="j">{{ propName(e.propertyId, e.propertyName) }}<small v-if="wSub(e)">{{ wSub(e) }}</small></span>
                  <span class="hk-none" v-if="!dayProps(p.uid, dayView).length">No property yet</span>
                </div>
              </div>
            </div>
            <p class="hk-t-note" v-if="absent.length">{{ 'Not on duty: ' + absent.join(', ') + '.' }}</p>
          </section>
        </template>
      </template>
    </div>

    <!-- Staff popup (click a name): what they do that day. Every property on the roster, with its shift and units, and their cleaning jobs. -->
    <div class="modal-back" v-show="staffPop" @click.self="staffPop = null" v-esc="() => { if (!edit) staffPop = null }">
      <div class="modal hk-sp" v-if="staffPop && dayView" role="dialog" aria-modal="true" aria-labelledby="hkSpTitle">
        <div class="hk-sp-head">
          <Avatar :uid="staffPop.uid" :name="staffPop.name" :role="staffPop.role || 'housekeeping'" :size="48" />
          <div class="hk-srow-who">
            <h2 id="hkSpTitle">{{ staffPop.name }}</h2>
            <span class="hk-srow-meta">{{ dayLabel(dayView) + ' · ' + (oneShift(staffPop.uid, dayView) || (planned(staffPop.uid, dayView).length ? 'Mixed shifts' : 'Not on the roster')) + (clockOf(staffPop).text && clockOf(staffPop).text !== '–' ? ' · ' + clockOf(staffPop).text : '') }}</span>
          </div>
        </div>
        <div class="notice error" v-show="dayErr">{{ dayErr }}</div>

        <div class="hk-sp-stats">
          <div class="hk-sp-stat"><span>Properties</span><b>{{ spStats.props }}</b></div>
          <div class="hk-sp-stat"><span>Units</span><b>{{ spUnits.reduce((n, g) => n + g.units.length, 0) }}</b></div>
          <div class="hk-sp-stat"><span>Cleanings</span><b>{{ spStats.jobs }}</b></div>
          <div class="hk-sp-stat"><span>Points</span><b>{{ spStats.points }}</b></div>
        </div>

        <!-- Every unit they look after that day, grouped by property. A unit with a tenant request for them is marked. -->
        <h3 class="hk-sp-h">Units to clean ({{ spUnits.reduce((n, g) => n + g.units.length, 0) }})</h3>
        <div class="hk-sp-none hk-sp-none-plain" v-if="!spUnits.length">No property on the roster this day.</div>
        <div class="hk-sp-pg" v-for="g in spUnits" :key="g.key">
          <div class="hk-sp-pg-head">
            <b>{{ g.name }}</b>
            <span class="hk-sp-pg-meta">{{ g.shift + ' · ' + g.units.length + (g.units.length === 1 ? ' unit' : ' units') + (g.whole ? ' · whole property' : '') }}</span>
            <button type="button" class="editlink" :disabled="dayBusy" @click="removeFromProp(staffPop, g.pid, g.name)">Remove</button>
          </div>
          <div class="hk-sp-units" v-if="g.units.length">
            <span class="hk-sp-u" v-for="u in g.units" :key="u.id" :class="u.req ? (u.req.status === 'done' ? 'done' : 'todo') : ''"
              :title="u.req ? 'Tenant request: ' + (u.req.slotLabel || '') + ' · ' + (u.req.status === 'done' ? 'done' : 'to do') : ''">{{ u.code }}</span>
          </div>
          <div class="hk-sp-none" v-else>No units set up for this property (Portfolio > Properties).</div>
        </div>
        <p class="hk-sp-key" v-if="spUnits.length"><i class="hk-sp-u todo"></i> tenant request to do <i class="hk-sp-u done"></i> tenant request done</p>

        <h3 class="hk-sp-h">Assigned cleanings {{ dayView === today ? 'today' : 'on ' + dayLabel(dayView) }}</h3>
        <div class="hk-sp-box">
          <div class="hk-sp-none" v-if="!jobsFor(staffPop.uid, dayView).length">No cleaning assigned {{ dayView === today ? 'today' : 'this day' }}.</div>
          <div class="hk-sp-job" v-for="r in jobsFor(staffPop.uid, dayView)" :key="r.id">
            <div class="hk-sp-unit"><b>{{ r.unitCode }}</b><span>{{ r.propertyName }}</span></div>
            <div class="hk-sp-when"><b>{{ r.slotLabel || '—' }}</b><span>{{ r.slotTime || '' }}</span></div>
            <div class="hk-sp-type">{{ r.typeLabel }}<span v-if="r.notes">{{ r.notes }}</span></div>
            <span class="pill" :class="r.status === 'done' ? 'green' : 'amber'">{{ r.status === 'done' ? 'Done' : 'To do' }}</span>
          </div>
        </div>

        <div class="modal-foot hk-sp-foot">
          <button type="button" class="btn hk-danger hk-sp-left" :disabled="dayBusy" @click="popRemoveDay()">Remove from day</button>
          <button type="button" class="btn" @click="popEdit()">Edit duty</button>
          <button type="button" class="btn btn-primary" @click="staffPop = null">Close</button>
        </div>
      </div>
    </div>

    <!-- Edit one person's duty on one day (and copy it to other days of the week) -->
    <div class="modal-back" v-show="edit" @click.self="edit = null" v-esc="() => { edit = null }">
      <form class="modal hk-ed" v-if="edit" role="dialog" aria-modal="true" aria-labelledby="hkEditTitle" @submit.prevent="saveEdit()">
        <div class="hk-ed-head">
          <Avatar :uid="edit.uid" :name="edit.name" :role="edit.role || 'housekeeping'" :size="44" />
          <div class="hk-srow-who">
            <h2 id="hkEditTitle">Edit duty · {{ edit.name }}</h2>
            <span class="hk-srow-meta">{{ dayLabel(edit.day) + ' · ' + edSummary }}</span>
          </div>
        </div>
        <div class="notice error" v-show="edit.error">{{ edit.error }}</div>

        <div class="hk-ed-body">
          <!-- 8 Dec 2026 (redesign, mockups D/E/F): one line per property: property, shift switch, units switch, bin.
               Picked units open in a panel under the row that can be closed (Done, or the "N picked" button); closed, a
               thin line shows the chosen unit codes. Rows saved with units open closed. -->
          <template v-if="edit.rows.length">
            <div class="hk-ed-sh">
              <b>Properties</b>
              <button type="button" class="btn btn-sm" @click="edAddRow()">+ Add property</button>
            </div>
            <div class="hk-ed-cols" aria-hidden="true"><span>Property</span><span>Shift</span><span>Units</span><span></span></div>
            <div class="hk-ed-list">
              <div class="hk-ed-row" v-for="(r, i) in edit.rows" :key="r.k" :class="{ open: r.pick && r.open }">
                <div class="hk-ed-line">
                  <OptionPicker class="hk-ed-prop" :modelValue="r.propertyId" @update:modelValue="v => { if (v !== r.propertyId) { r.propertyId = v; r.units = []; r.uq = ''; r.pick = false; r.open = false; } }" :options="propOptions" label="Property" searchable />
                  <div class="hk-seg" role="group" aria-label="Shift">
                    <button type="button" v-for="o in shiftOptions" :key="o.value" :class="{ on: r.shift === o.value }" :aria-pressed="String(r.shift === o.value)" @click="r.shift = o.value">{{ o.label }}</button>
                  </div>
                  <div class="hk-seg units" role="group" aria-label="Which units">
                    <button type="button" :class="{ on: !r.pick }" :aria-pressed="String(!r.pick)" :disabled="!r.propertyId" @click="r.pick = false; r.open = false">{{ edAllText(r) }}</button>
                    <button type="button" :class="{ on: r.pick }" :aria-pressed="String(r.pick)" :aria-expanded="r.pick ? String(r.open) : undefined"
                            :disabled="!r.propertyId || !unitsOf(r.propertyId).length" @click="edPick(r)"
                            :title="r.pick && r.open && !r.units.length ? 'Pick at least one unit, or choose All units' : ''">
                      {{ r.pick ? r.units.length + ' picked' : 'Pick units' }}<i class="hk-chev" v-if="r.pick" :class="{ up: r.open }" aria-hidden="true"></i>
                    </button>
                  </div>
                  <button type="button" class="hk-ed-bin" @click="edit.rows.splice(i, 1)" :aria-label="'Remove ' + (r.propertyId ? propName(r.propertyId) : 'row ' + (i + 1))" title="Remove">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>
                  </button>
                </div>
                <!-- Open: search, count, Select all / Clear, unit ticks, Done -->
                <div class="hk-ed-units" v-if="r.pick && r.open">
                  <div class="hk-ed-ubar">
                    <input class="hk-ed-uq" type="search" v-model="r.uq" placeholder="Find a unit" aria-label="Find a unit">
                    <span class="help"><b>{{ r.units.length }}</b>{{ ' of ' + unitsOf(r.propertyId).length + ' chosen' }}</span>
                    <button type="button" class="btn hk-sm" @click="edPickAll(r, true)">{{ r.uq ? 'Select shown' : 'Select all' }}</button>
                    <button type="button" class="btn hk-sm" @click="edPickAll(r, false)" :disabled="!r.units.length">{{ r.uq ? 'Clear shown' : 'Clear' }}</button>
                    <button type="button" class="btn btn-primary hk-sm hk-ed-donebtn" @click="r.open = false" :disabled="!r.units.length" :title="r.units.length ? '' : 'Pick at least one unit first'">Done <i class="hk-chev up" aria-hidden="true"></i></button>
                  </div>
                  <div class="hk-ed-grid">
                    <label class="hk-ed-u" v-for="u in edUnits(r)" :key="u.id" :class="{ on: r.units.includes(u.id) }" :title="u.unitCode">
                      <input type="checkbox" :value="u.id" v-model="r.units"><span>{{ u.unitCode }}</span></label>
                    <span class="help" v-if="!edUnits(r).length">No unit matches "{{ r.uq }}".</span>
                  </div>
                </div>
                <!-- Closed: the chosen units on one line; click to change -->
                <button type="button" class="hk-ed-sum" v-else-if="r.pick" @click="r.open = true">
                  <span class="hk-ed-sum-n">{{ r.units.length + (r.units.length === 1 ? ' unit' : ' units') }}</span>
                  <span class="hk-ed-sum-t">{{ unitCodes(r).join(', ') || 'No units picked yet' }}</span>
                  <span class="hk-ed-sum-c">Change</span>
                </button>
              </div>
            </div>
          </template>
          <!-- Off this day: one box that adds the first property -->
          <button type="button" class="hk-ed-offadd" v-else @click="edAddRow()">
            <span class="hk-ed-plus" aria-hidden="true">+</span>
            <span><b>Add a property</b><span>Off this day. Add a property to put them on duty.</span></span>
          </button>

          <div class="hk-ed-also">
            <div class="hk-ed-also-h"><b>Same duty on other days this week</b>
              <button type="button" class="editlink" @click="edit.also = edit.also.length === 6 ? [] : weekOf(mondayOf(edit.day)).filter(d => d !== edit.day)">{{ edit.also.length === 6 ? 'Clear' : 'Every day' }}</button></div>
            <div class="hk-ed-days">
              <button type="button" v-for="d in weekOf(mondayOf(edit.day))" :key="d" class="hk-ed-day" :class="{ on: edit.also.includes(d), cur: d === edit.day }"
                      :disabled="d === edit.day" :aria-pressed="d === edit.day ? undefined : String(edit.also.includes(d))" @click="edToggleDay(d)">
                <b>{{ dayLabel(d).replace(/ [A-Za-z]+$/, '') }}</b>
                <span>{{ d === edit.day ? 'Editing' : edit.also.includes(d) ? (edit.rows.length ? 'Same duty' : 'Off too') : 'Not changed' }}</span>
              </button>
            </div>
            <p class="help" v-if="edit.also.length">{{ edit.rows.length ? 'Their duty on those days is replaced with this one. Other staff are not changed.' : 'Those days are set to off too. Other staff are not changed.' }}</p>
          </div>
        </div>

        <div class="modal-foot hk-ed-foot">
          <button type="button" class="btn" @click="edit = null">Cancel</button>
          <button class="btn btn-primary" :disabled="busy">{{ edit.also.length ? 'Save for ' + (edit.also.length + 1) + ' days' : 'Save duty' }}</button>
        </div>
      </form>
    </div>

    <!-- Add duty (1 Dec 2026): several staff, several properties, several dates in one go. Existing duties are kept;
         the same staff + property + shift on a day is not added twice. -->
    <div class="modal-back" v-show="add" @click.self="add = null" v-esc="() => { add = null }">
      <form class="modal hk-addm" v-if="add" role="dialog" aria-modal="true" aria-labelledby="hkAddTitle" @submit.prevent="saveAdd()">
        <h2 id="hkAddTitle">Add duty</h2>
        <div class="notice error" v-show="add.error">{{ add.error }}</div>
        <div class="hk-add-cols">
        <div class="hk-add-left">
        <div class="field"><label class="req">Staff</label>
          <!-- A fixed one-line row above the drop-down (so the box never moves): the picked people's pictures.
               Hover shows the name; click a picture to take that person off. -->
          <div class="hk-line">
            <span class="muted small" v-if="!add.uids.length">Nobody chosen yet</span>
            <button type="button" class="hk-face-btn" v-for="uid in add.uids.slice(0, 12)" :key="uid" :title="staffName(uid) + ' (click to remove)'"
              @click="add.uids = add.uids.filter(x => x !== uid)" :aria-label="'Remove ' + staffName(uid)">
              <Avatar :uid="uid" :name="staffName(uid)" :role="staffRole(uid)" :size="30" /><span class="hk-x" aria-hidden="true">×</span>
            </button>
            <span class="hk-more" v-if="add.uids.length > 12" :title="add.uids.slice(12).map(staffName).join(', ')">+{{ add.uids.length - 12 }} more</span>
          </div>
          <OptionPicker v-model="add.uids" multiple searchable picked-first :options="staffOptions" label="Staff" placeholder="Choose staff"
            :display="add.uids.length ? add.uids.length + (add.uids.length === 1 ? ' person' : ' people') + ' chosen, click to add more' : ''" /></div>
        <div class="field"><label class="req">Properties</label>
          <div class="hk-line">
            <span class="muted small" v-if="!add.props.length">No property chosen yet</span>
            <span class="hk-chip" v-for="pid in add.props.slice(0, 2)" :key="pid" :title="propName(pid)"><span class="hk-chip-t">{{ propName(pid) }}</span>
              <button type="button" @click="add.props = add.props.filter(x => x !== pid)" :aria-label="'Remove ' + propName(pid)">×</button>
            </span>
            <span class="hk-more" v-if="add.props.length > 2" :title="add.props.slice(2).map(p => propName(p)).join(', ')">+{{ add.props.length - 2 }} more</span>
          </div>
          <OptionPicker v-model="add.props" multiple searchable picked-first :options="propChoices" label="Properties" placeholder="Choose the properties"
            :display="add.props.length ? add.props.length + (add.props.length === 1 ? ' property' : ' properties') + ' chosen, click to add more' : ''" /></div>
        <!-- 1 Dec 2026: units of the chosen properties. None picked for a property = the whole property. -->
        <div class="field"><label>Units</label>
          <div class="hk-line">
            <span class="muted small" v-if="!add.units.length">{{ add.props.length ? 'Whole property (no units picked)' : 'Choose a property first' }}</span>
            <span class="hk-chip" v-for="id in add.units.slice(0, 4)" :key="id" :title="unitLabel(id, true)"><span class="hk-chip-t">{{ unitLabel(id) }}</span>
              <button type="button" @click="add.units = add.units.filter(x => x !== id)" :aria-label="'Remove ' + unitLabel(id)">×</button>
            </span>
            <span class="hk-more" v-if="add.units.length > 4" :title="add.units.slice(4).map(x => unitLabel(x)).join(', ')">+{{ add.units.length - 4 }} more</span>
          </div>
          <OptionPicker v-model="add.units" multiple searchable picked-first :options="addUnitOptions" label="Units" :disabled="!add.props.length"
            :placeholder="!add.props.length ? 'Choose a property first' : addUnitOptions.length ? 'Choose units (optional)' : 'This property has no units listed'"
            :display="add.units.length ? add.units.length + (add.units.length === 1 ? ' unit' : ' units') + ' chosen, click to add more' : ''" />
          <div class="help" v-if="add.props.length > 1">A property with no unit picked is assigned whole.</div></div>
        <div class="field"><label>Shift</label>
          <OptionPicker v-model="add.shift" :options="shiftOptions" label="Shift" /></div>
        </div>
        <div class="field hk-add-right"><label class="req">Dates</label>
          <div class="hk-cal">
            <!-- 8 Dec 2026 (Khairul): click the month title to pick a month, then the year to pick a year (12 at a time) -->
            <div class="hk-cal-bar" v-if="add.view === 'month'">
              <button type="button" class="btn btn-sm" @click="add.year--" aria-label="Previous year">‹</button>
              <button type="button" class="hk-dp-title" @click="add.ys = add.year - 5; add.view = 'year'" title="Choose a year">{{ add.year }}</button>
              <button type="button" class="btn btn-sm" @click="add.year++" aria-label="Next year">›</button>
            </div>
            <div class="hk-cal-bar" v-else-if="add.view === 'year'">
              <button type="button" class="btn btn-sm" @click="add.ys -= 12" aria-label="Earlier years">‹</button>
              <b>{{ add.ys + ' to ' + (add.ys + 11) }}</b>
              <button type="button" class="btn btn-sm" @click="add.ys += 12" aria-label="Later years">›</button>
            </div>
            <div class="hk-cal-bar" v-else>
              <button type="button" class="btn btn-sm" @click="add.cal = shiftMonth(add.cal, -1)" aria-label="Previous month">‹</button>
              <button type="button" class="hk-dp-title" @click="add.year = +add.cal.slice(0, 4); add.view = 'month'" title="Choose a month">{{ monthName(add.cal) }}</button>
              <button type="button" class="btn btn-sm" @click="add.cal = shiftMonth(add.cal, 1)" aria-label="Next month">›</button>
            </div>
            <div class="hk-dp-months" v-if="add.view === 'month'">
              <button v-for="(m, i) in MONTHS" :key="m" type="button" class="hk-dp-m"
                :class="{ on: add.year + '-' + pad2(i + 1) === add.cal, today: add.year + '-' + pad2(i + 1) === today.slice(0, 7) }"
                @click="add.cal = add.year + '-' + pad2(i + 1); add.view = 'day'">{{ m }}</button>
            </div>
            <div class="hk-dp-months" v-else-if="add.view === 'year'">
              <button v-for="y in 12" :key="y" type="button" class="hk-dp-m"
                :class="{ on: add.ys + y - 1 === add.year, today: add.ys + y - 1 === +today.slice(0, 4) }"
                @click="add.year = add.ys + y - 1; add.view = 'month'">{{ add.ys + y - 1 }}</button>
            </div>
            <div class="hk-cal-grid" v-else>
              <span class="hk-cal-w" v-for="(w, i) in ['S', 'M', 'T', 'W', 'T', 'F', 'S']" :key="i">{{ w }}</span>
              <template v-for="d in monthGrid(add.cal)" :key="d">
                <span v-if="d.slice(0, 7) !== add.cal"></span>
                <button v-else type="button" class="hk-cal-d" :class="{ on: add.dates.includes(d), today: d === today, past: d < today }"
                  :aria-pressed="String(add.dates.includes(d))" @click="toggleDate(d)">{{ +d.slice(8, 10) }}</button>
              </template>
            </div>
            <div class="hk-cal-quick" v-if="add.view !== 'day'">
              <button type="button" class="btn btn-sm" @click="add.view = 'day'">Back to days</button>
            </div>
            <div class="hk-cal-quick" v-else>
              <button type="button" class="btn btn-sm" @click="pickDates('weekdays')">Mon to Fri</button>
              <button type="button" class="btn btn-sm" @click="pickDates('all')">Whole month</button>
              <button type="button" class="btn btn-sm" @click="add.dates = []" :disabled="!add.dates.length">Clear</button>
            </div>
          </div>
          <div class="help">{{ add.dates.length ? add.dates.length + (add.dates.length === 1 ? ' day' : ' days') + ' picked: ' + datesText(add.dates) : 'Click the days. Click again to untick.' }}</div>
        </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn" @click="add = null">Cancel</button>
          <button class="btn btn-primary" :disabled="busy">{{ busy ? 'Saving…' : 'Add duty' }}</button>
        </div>
      </form>
    </div>
  </section>
</template>

<script>
import { useSession } from '@/stores/session.js';
import { friendlyError } from '@/lib/finance-data.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';
import { clock, loadConfig as loadAttendanceCfg, DEFAULT_CFG as ATT_DEFAULT } from '@/pages/HR/attendance.js';

// Minutes since midnight now, Malaysia time
const nowMinMY = () => { const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuala_Lumpur', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(':').map(Number); return h * 60 + m; };
import { loadRoster, saveRosterDay, tellDuties, copyWeek, loadActual, loadRoleStaff, propertyOfPlace, HK_PATH, myDay, mondayOf, weekOf, addDays, isoDow, dayLabel, weekLabel, capOf, slotCap, usedFor, ruleText, setDayCapacity } from '@/lib/cleaning.js';
import { maintenanceRoleId } from '@/lib/maintenance.js';

// 1 Dec 2026: month calendars start on Sunday (week view stays Monday to Sunday)
const sundayOf = ymd => addDays(ymd, -(isoDow(ymd) % 7));
// Every day from the Sunday on or before the 1st of the month (YYYY-MM) to the Saturday on or after its last day
function monthGrid(ym) {
  const first = ym + '-01', last = addDays(addDays(first, 32).slice(0, 8) + '01', -1), out = [];
  for (let d = sundayOf(first), end = addDays(sundayOf(last), 6); d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}
const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number), t = y * 12 + (m - 1) + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
// 8 Dec 2026: a small number from a property id, for its tag colour on the Plan week table
const hashTone = id => { let h = 0; for (const ch of String(id || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
const monthName = ym => new Date(ym + '-01T00:00:00Z').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
import OptionPicker from '@/components/OptionPicker.vue';
import Avatar from '@/components/Avatar.vue';
import MonthPicker from '@/components/MonthPicker.vue';
import CheckoutList from './CheckoutList.vue';

const me = useSession();

export default {
  components: { OptionPicker, Avatar, MonthPicker, CheckoutList },
  props: { mode: { type: String, default: 'today' }, cfg: { type: Object, required: true }, properties: { type: Array, required: true }, units: { type: Array, default: () => [] }, housekeepers: { type: Array, required: true }, requests: { type: Array, required: true }, cap: { type: Object, default: () => ({}) } },
  emits: ['cap'],
  data() {
    const today = myDay();
    let view = 'week';
    try { if (localStorage.getItem('hkRosterView') === 'month') view = 'month'; } catch { /* storage blocked */ }
    return { openCheckouts: 0, today, view, monday: mondayOf(today), month: today.slice(0, 7), openDay: '', dayView: '', dayTab: 'property', staffPop: null, daySel: '', dayExtra: [], dayBusy: false, dayErr: '', daySaved: '', roster: {}, actualMap: {}, error: '', actualError: '', busy: false, edit: null, add: null, maint: [], loading: false, spAll: false, dayQ: '', dayFilter: 'all', rowAll: {}, selCard: '', tileCols: 1, unitAll: false, lateAfter: ATT_DEFAULT.lateAfterMin, nowMin: nowMinMY(), maintRole: '', maintTracked: false,
      capF: { mode: '', hard: 2, offset: 0 }, capBusy: false, capErr: '',
      dp: { open: false, tab: 'day', cal: today.slice(0, 7), year: +today.slice(0, 4), ys: +today.slice(0, 4) - 5 }, MONTHS: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] };
  },
  computed: {
    // 2 Dec 2026: the selected property's session limit on the day shown, and how full each session is
    capNow() { return this.selRow && this.dayView ? capOf(this.cap[this.selRow.id], this.dayView) : capOf(null, ''); },
    capSlots() {
      if (!this.selRow || !this.dayView) return [];
      const pid = this.selRow.id, d = this.dayView, hk = new Set(this.housekeepers.map(p => p.uid));
      return this.cfg.slots.map(s => ({ id: s.id, label: s.label, cap: slotCap(this.capNow, this.roster[d] || [], hk, pid, s.id), used: usedFor(this.requests, pid, d, s.id) }));
    },
    capKey() { return (this.selRow?.id || '') + '|' + this.dayView + '|' + JSON.stringify(this.selRow ? this.cap[this.selRow.id]?.days?.[this.dayView] || null : null); },
    capChanged() {
      const n = this.capNow, f = this.capF;
      if (!f.mode) return n.override;
      return !n.override || f.mode !== n.mode || (f.mode === 'hard' ? f.hard !== n.hard : f.offset !== n.offset);
    },
    // Week: Mon to Sun. Month: whole weeks around the month (days outside it are shown empty).
    days() { return this.mode === 'plan' && this.view === 'month' ? monthGrid(this.month) : weekOf(this.monday); },
    monthLabel() { return monthName(this.month); },
    // Today's date dropdown: always six weeks, from the Sunday on or before the 1st (as the Booking Form calendar)
    dpDays() { const first = sundayOf(this.dp.cal + '-01'); return Array.from({ length: 42 }, (_, i) => addDays(first, i)); },
    loadKey() { return this.days[0] + '_' + this.days.length; },
    // Housekeepers always; Maintenance staff only when they have a duty in the days shown; plus anyone on the roster who
    // is no longer either (so their duty still shows)
    people() {
      const list = [...this.housekeepers], seen = new Set(list.map(p => p.uid));
      const onRoster = new Map();
      for (const d of this.days) for (const e of this.roster[d] || []) if (!onRoster.has(e.uid)) onRoster.set(e.uid, e.name);
      for (const p of this.maint) if (!seen.has(p.uid) && onRoster.has(p.uid)) { seen.add(p.uid); list.push({ ...p, maint: true }); }
      for (const [uid, name] of onRoster) if (!seen.has(uid)) { seen.add(uid); list.push({ uid, name: name || 'Former staff' }); }
      return list;
    },
    // Add duty: housekeepers first, then Maintenance
    staffOptions() {
      const seen = new Set(), out = [];
      for (const p of this.housekeepers) if (!seen.has(p.uid)) { seen.add(p.uid); out.push({ value: p.uid, label: p.name + ' (Housekeeping)' }); }
      for (const p of this.maint) if (!seen.has(p.uid)) { seen.add(p.uid); out.push({ value: p.uid, label: p.name + ' (Maintenance)' }); }
      return out;
    },
    propChoices() { return this.properties.map(p => ({ value: p.id, label: p.name })); },
    // Add duty: units of the chosen properties (with the property name when more than one is chosen)
    addUnitOptions() {
      if (!this.add) return [];
      const many = this.add.props.length > 1;
      return this.units.filter(u => this.add.props.includes(u.propertyId))
        .map(u => ({ value: u.id, label: many ? `${u.unitCode} · ${this.propName(u.propertyId)}` : u.unitCode }));
    },
    // ----- Day popup editor -----
    // People on the day, plus staff just added here who have no property yet
    dayPeople() {
      if (!this.dayView) return [];
      const list = this.onDay(this.dayView), seen = new Set(list.map(p => p.uid));
      const staff = [...this.housekeepers, ...this.maint.map(p => ({ ...p, maint: true }))];
      for (const uid of this.dayExtra) if (!seen.has(uid)) { const p = staff.find(x => x.uid === uid); if (p) { seen.add(uid); list.push(p); } }
      return list;
    },
    selPerson() { return this.dayPeople.find(p => p.uid === this.daySel) || null; },
    // Staff not yet on this day
    dayStaffOptions() {
      const on = new Set(this.dayPeople.map(p => p.uid));
      return this.staffOptions.filter(o => !on.has(o.value));
    },
    // Properties the selected person doesn't have yet that day
    dayPropOptions() {
      const has = new Set(this.selPerson ? this.planned(this.selPerson.uid, this.dayView).map(e => e.propertyId) : []);
      return this.propChoices.filter(o => !has.has(o.value));
    },
    // ----- Day page, By property (redesign 1 Dec 2026) -----
    // Every property (plus any on the roster or with a request that day). state: 'gap' = a cleaning that day but nobody
    // on the roster there, 'ok' = staff on it, 'idle' = no requests and no staff (left out of "X of Y covered").
    dayRows() {
      const d = this.dayView; if (!d) return [];
      const groups = new Map(this.byProperty(d).map(g => [g.id, g]));
      const reqs = this.requests.filter(r => r.date === d && ['pending', 'assigned', 'done'].includes(r.status));
      const ids = new Set([...this.properties.map(p => p.id), ...groups.keys(), ...reqs.map(r => r.propertyId).filter(Boolean)]);
      const rank = { gap: 0, ok: 1, idle: 2 };
      return [...ids].map(id => {
        const mine = reqs.filter(r => r.propertyId === id), done = mine.filter(r => r.status === 'done').length;
        const people = groups.get(id)?.people || [];
        const state = people.length ? 'ok' : mine.length ? 'gap' : 'idle';
        return { id, name: groups.get(id)?.name || this.propName(id, mine[0]?.propertyName), people, done, todo: mine.length - done, state };
      }).sort((a, b) => rank[a.state] - rank[b.state] || a.name.localeCompare(b.name));
    },
    // Today: the search (name, staff or unit code) and the filter pills
    shownRows() {
      const q = this.dayQ.toLowerCase(), f = this.dayFilter;
      return this.dayRows.filter(g => {
        if (f === 'gap' && g.state !== 'gap') return false;
        if (f === 'jobs' && !(g.todo || g.done)) return false;
        if (f === 'noclock' && !g.people.some(x => this.noClock(x.p))) return false;
        if (!q) return true;
        return g.name.toLowerCase().includes(q) || g.people.some(x => (x.p.name || '').toLowerCase().includes(q) || this.unitCodes(x).some(c => c.toLowerCase().includes(q)));
      });
    },
    dayPeopleShown() {
      const q = this.dayQ.toLowerCase(); if (!q) return this.dayPeople;
      return this.dayPeople.filter(p => (p.name || '').toLowerCase().includes(q) || this.planned(p.uid, this.dayView).some(e => this.propName(e.propertyId, e.propertyName).toLowerCase().includes(q)));
    },
    tCounts() {
      const rows = this.dayRows;
      return { all: rows.length, gap: rows.filter(g => g.state === 'gap').length, jobs: rows.filter(g => g.todo || g.done).length, noclock: rows.filter(g => g.people.some(x => this.noClock(x.p))).length };
    },
    tStats() {
      const d = this.dayView, on = this.dayPeople.filter(p => this.planned(p.uid, d).length), hk = new Set(this.housekeepers.map(p => p.uid));
      // Clocked in card: everyone whose clock-ins are read (housekeepers, plus Maintenance once Draft 1.29 is published)
      const hkOn = on.filter(p => this.tracked(p.uid)), rows = this.dayRows;
      return { duty: on.length, maint: on.filter(p => !hk.has(p.uid)).length, hkTotal: this.housekeepers.length, hkDuty: hkOn.length,
        clocked: hkOn.filter(p => ['ok', 'late', 'diff'].includes(this.actual(p.uid, d).state)).length,
        gaps: rows.filter(g => g.state === 'gap').length, todo: rows.reduce((t, g) => t + g.todo, 0), done: rows.reduce((t, g) => t + g.done, 0) };
    },
    // Housekeepers who are not on duty this day
    // The panel opens right under the row of the tile you clicked, so that tile stays where it is and the rows below move down
    // Properties with staff on duty, then a second group underneath for the ones with none (Needs staff first).
    // The second group only gets a heading when the first one has tiles too.
    tileGroups() {
      const on = this.shownRows.filter(g => g.people.length);
      const none = this.shownRows.filter(g => !g.people.length).sort((a, b) => (a.state === 'gap' ? 0 : 1) - (b.state === 'gap' ? 0 : 1));
      const out = [];
      if (on.length) out.push({ key: 'on', title: '', rows: on });
      if (none.length) out.push({ key: 'none', title: on.length ? 'No staff on duty' : '', rows: none });
      return out;
    },
    selRow() { return this.selCard ? this.dayRows.find(g => g.id === this.selCard) || null : null; },
    absent() { const d = this.dayView; return this.housekeepers.filter(p => !this.planned(p.uid, d).length).map(p => p.name); },
    dayCover() { const need = this.dayRows.filter(r => r.state !== 'idle'); return { x: need.filter(r => r.state === 'ok').length, y: need.length }; },
    // Staff with at least one property on the roster that day (clock-in only doesn't count)
    // 8 Dec 2026 (redesign A): the four cards above the week table. Today's cards only when today is in the week shown
    // (clock-ins are loaded for the days shown only); otherwise totals for the week.
    weekKpis() {
      if (this.view !== 'week') return [];
      const days = this.days, ppl = this.people, inWeek = days.includes(this.today);
      const withDuty = ppl.filter(p => days.some(d => this.planned(p.uid, d).length)).length;
      const dutyDays = days.reduce((n, d) => n + this.dutyOn(d), 0);
      const out = [];
      if (inWeek) {
        const onToday = this.dutyOn(this.today);
        const inToday = ppl.filter(p => (this.actualMap[`${p.uid}_${this.today}`] || []).length).length;
        out.push({ label: 'On duty today', value: onToday, sub: 'of ' + ppl.length + ' staff', tone: '' });
        out.push({ label: 'Clocked in today', value: inToday, sub: onToday > inToday ? (onToday - inToday) + ' on duty not in' : 'of ' + onToday + ' on duty', tone: 'green' });
      } else {
        out.push({ label: 'Staff with a duty', value: withDuty, sub: 'of ' + ppl.length + ' staff', tone: '' });
        out.push({ label: 'Duty days', value: dutyDays, sub: 'this week', tone: '' });
      }
      let jobs = 0, gaps = 0;
      for (const d of days) {
        const staffed = new Set((this.roster[d] || []).map(e => e.propertyId));
        for (const r of this.requests) if (r.date === d && ['pending', 'assigned', 'done'].includes(r.status)) { jobs++; if (r.propertyId && !staffed.has(r.propertyId)) gaps++; }
      }
      out.push({ label: 'Cleanings this week', value: jobs, sub: !jobs ? 'none booked' : gaps ? gaps + ' with no staff' : 'all have staff', tone: gaps ? 'red' : '' });
      let missed = 0;
      for (const d of days) if (d <= this.today) for (const p of ppl) if (['miss', 'diff'].includes(this.actual(p.uid, d).state)) missed++;
      out.push({ label: 'Missed clock-ins', value: missed, sub: 'this week so far', tone: missed ? 'red' : '' });
      return out;
    },
    dutyCount() { return this.dayView ?this.people.filter(p => this.planned(p.uid, this.dayView).length).length : 0; },
    // Staff popup: every unit they look after that day, one group per property (no units on the duty = every unit).
    // A unit with a tenant request assigned to them that day carries it (req) so it can be marked.
    spUnits() {
      if (!this.staffPop || !this.dayView) return [];
      const uid = this.staffPop.uid, d = this.dayView, jobs = this.jobsFor(uid, d), map = new Map();
      for (const e of this.planned(uid, d)) {
        if (!map.has(e.propertyId)) map.set(e.propertyId, { key: e.propertyId, pid: e.propertyId, name: this.propName(e.propertyId, e.propertyName), shifts: new Set(), whole: false, ids: new Set() });
        const g = map.get(e.propertyId);
        g.shifts.add(this.shiftLabel(e.shift || 'full'));
        if (!(e.units || []).length) g.whole = true; else e.units.forEach(id => g.ids.add(id));
      }
      return [...map.values()].map(g => {
        const all = this.unitsOf(g.pid), list = g.whole ? all : all.filter(u => g.ids.has(u.id));
        const units = list.map(u => ({ id: u.id, code: u.unitCode, req: jobs.find(r => r.unitId === u.id || (r.propertyId === g.pid && r.unitCode === u.unitCode)) || null }))
          .sort((a, b) => String(a.code).localeCompare(String(b.code), 'en', { numeric: true }));
        return { key: g.key, pid: g.pid, name: g.name, shift: [...g.shifts].join(', '), whole: g.whole, units };
      }).sort((a, b) => a.name.localeCompare(b.name));
    },
    // Staff popup stat boxes: properties on the roster, cleanings assigned, points from the done ones
    spStats() {
      if (!this.staffPop || !this.dayView) return { props: 0, jobs: 0, points: 0 };
      const uid = this.staffPop.uid, jobs = this.jobsFor(uid, this.dayView);
      return { props: new Set(this.planned(uid, this.dayView).map(e => e.propertyId)).size, jobs: jobs.length,
        points: jobs.filter(r => r.status === 'done').reduce((t, r) => t + (Number(r.points) || 0), 0) };
    },
    // Edit duty header: "3 properties · 32 units"
    edSummary() {
      if (!this.edit) return '';
      const rows = this.edit.rows.filter(r => r.propertyId);
      if (!rows.length) return 'Off this day';
      const props = new Set(rows.map(r => r.propertyId)).size;
      const units = rows.reduce((n, r) => n + (r.pick ? r.units.length : this.unitsOf(r.propertyId).length), 0);
      return props + (props === 1 ? ' property · ' : ' properties · ') + units + (units === 1 ? ' unit' : ' units');
    },
    propOptions() { return [{ value: '', label: 'Choose the property' }, ...this.propChoices]; },
    shiftOptions() { return [{ value: 'full', label: 'Full day' }, ...this.cfg.slots.map(s => ({ value: s.id, label: s.label }))]; }
  },
  watch: {
    capKey: { handler() { const n = this.capNow; this.capF = { mode: n.override ? n.mode : '', hard: n.hard, offset: n.offset }; this.capErr = ''; }, immediate: true },
    loadKey: { handler() { this.openDay = ''; this.load(); }, immediate: true },
    '$route.query.day': { handler(d) { this.showDay(d); }, immediate: true },
    // Add duty: a property taken off also takes off its units
    'add.props'(props) { if (this.add) this.add.units = this.add.units.filter(id => props.includes(this.units.find(u => u.id === id)?.propertyId)); },
    // Day page opened before the roster loaded: pick the first person once it arrives
    roster() { if (this.dayView && !this.selPerson) this.daySel = this.onDay(this.dayView)[0]?.uid || ''; },
    // Staff popup: each person opens with the short property list
    staffPop() { this.spAll = false; },
    mode() { this.staffPop = null; this.edit = null; this.add = null; this.selCard = ''; this.showDay(this.$route.query.day); },
    dayView() { this.rowAll = {}; this.selCard = ''; this.unitAll = false; }
  },
  // A tap outside the days closes the hover card (phones have no mouse leave)
  mounted() {
    // HR's late time (Attendance settings): after it, a rostered housekeeper with no clock-in today shows as absent
    loadAttendanceCfg().then(c => { if (Number.isFinite(c.lateAfterMin)) this.lateAfter = c.lateAfterMin; }).catch(() => {});
    this._tick = setInterval(() => { this.nowMin = nowMinMY(); }, 60000);
    this._outside =ev => { if (this.openDay && !ev.target.closest?.('.hk-mday')) this.openDay = ''; };
    document.addEventListener('click', this._outside);
    this._resize = () => { if (this.selCard) this.measureTiles(); };
    window.addEventListener('resize', this._resize);
    this.loadMaint();
  },
  beforeUnmount() { clearInterval(this._tick); document.removeEventListener('click', this._outside); window.removeEventListener('resize', this._resize); },
  methods: {
    ruleText,
    // This day only, for the selected property ('' = back to the property setting)
    async saveDayCap() {
      const row = this.selRow, d = this.dayView; if (!row || !d) return;
      if (d < this.today) { this.capErr = 'This day is already past.'; return; }
      this.capErr = ''; this.capBusy = true;
      try {
        const f = this.capF, data = await setDayCapacity(row.id, d, f.mode ? { mode: f.mode, hard: f.hard, offset: f.offset } : null, this.cap[row.id], me);
        this.$emit('cap', row.id, data);
        toast(f.mode ? `${row.name}: set for ${dayLabel(d)}` : `${row.name}: back to the property setting`);
      } catch (e) { this.capErr = e.message && !e.code ? e.message : friendlyError(e, 'save the session limit'); }
      this.capBusy = false;
    },
    dayLabel, weekLabel, mondayOf, weekOf, monthGrid, shiftMonth, monthName,
    move(n) { this.monday = addDays(this.monday, n); },
    thisWeek() { this.monday = mondayOf(this.today); },
    moveMonth(n) { this.month = shiftMonth(this.month, n); },
    thisMonth() { this.month = this.today.slice(0, 7); },
    // Maintenance staff (the custom role named "Maintenance" on Settings > Roles). None if that role doesn't exist.
    // Runs once; load() waits for it so Maintenance clock-ins can be read with the role id.
    loadMaint() {
      if (!this._maintP) this._maintP = (async () => {
        try { this.maintRole = await maintenanceRoleId() || ''; this.maint = await loadRoleStaff(this.maintRole, 'Maintenance staff'); }
        catch (e) { console.error('Maintenance staff:', e); this.maint = []; }
      })();
      return this._maintP;
    },
    // Staff whose clock-ins this page reads: housekeepers, and Maintenance staff (Draft 1.29)
    tracked(uid) { return this.housekeepers.some(h => h.uid === uid) || (this.maintTracked && this.maint.some(m => m.uid === uid)); },
    // Switching keeps you near the same dates: week -> the month of that Monday, month -> this week if in that month, else its first week
    setView(v) {
      if (v === this.view) return;
      if (v === 'month') this.month = this.monday.slice(0, 7);
      else this.monday = this.today.slice(0, 7) === this.month ? mondayOf(this.today) : mondayOf(this.month + '-01');
      this.view = v;
      try { localStorage.setItem('hkRosterView', v); } catch { /* storage blocked */ }
    },
    // People to list on a day in the month view: planned, or clocked in
    onDay(d) { return this.people.filter(p => this.planned(p.uid, d).length || (this.actualMap[`${p.uid}_${d}`] || []).length); },
    async load() {
      const days = this.days, key = this.loadKey;
      this.error = ''; this.actualError = '';
      // Loading shows only on the first load of these days (a reload after a save keeps the page as it is)
      if (this._loadedKey !== key) this.loading = true;
      try { const r = await loadRoster(days); if (key === this.loadKey) this.roster = r; }
      catch (e) { this.error = friendlyError(e, 'load the roster'); }
      if (key === this.loadKey) { this.loading = false; this._loadedKey = key; }
      // Clock-ins: only days up to today have any
      const past = days.filter(d => d <= this.today);
      if (!past.length) { this.actualMap = {}; return; }
      let a = {};
      try { a = await loadActual(past); }
      catch (e) { this.actualError = 'Clock-ins could not be read (' + friendlyError(e, 'read attendance') + '). Rules Draft 1.25 must be published.'; }
      // Maintenance clock-ins: a separate read, so housekeepers still show if this one is refused
      await this.loadMaint();
      if (this.maintRole) {
        try { const m = await loadActual(past, this.maintRole); for (const k in m) a[k] = [...(a[k] || []), ...m[k]]; this.maintTracked = true; }
        catch (e) { this.maintTracked = false; console.error('Maintenance clock-ins:', e); }
      }
      if (key === this.loadKey) this.actualMap = a;
    },
    propName(id, fallback = '') { return this.properties.find(p => p.id === id)?.name || fallback || 'Unknown property'; },
    shiftLabel(s) { return s === 'full' ? 'Full day' : this.cfg.slots.find(x => x.id === s)?.label || s; },
    planned(uid, d) { return (this.roster[d] || []).filter(e => e.uid === uid); },
    // ----- Day page (?day=YYYY-MM-DD in the address) -----
    openDayView(d) { this.openDay = ''; this.$router.push({ path: `${HK_PATH}/today`, query: { day: d } }); },
    closeDayView() { const q = { ...this.$route.query }; delete q.day; this.$router.push({ query: q }); },
    // Day picker (Today tab): opens on the shown day's month
    toggleDp() { this.dp = { ...this.dp, open: !this.dp.open, tab: 'day', cal: this.dayView.slice(0, 7), year: +this.dayView.slice(0, 4) }; },
    // Year tab: 12 years with the chosen one in the middle row (e.g. 2021 to 2032 for 2026)
    dpYears() { const y = this.dp.year || +this.dayView.slice(0, 4); this.dp.ys = y - 5; this.dp.tab = 'year'; },
    pickDp(d) { this.dp.open = false; this.goDay(d); },
    pad2: n => String(n).padStart(2, '0'),
    stepDay(n) { this.$router.replace({ query: { ...this.$route.query, day: addDays(this.dayView, n) } }); },
    // Follows the address: shows the day, loads its month or week if it isn't loaded, picks the first person
    showDay(d) {
      let ok = typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
      if (this.mode !== 'today') { this.dayView = ''; return; }
      if (!ok) { d = this.today; ok = true; }
      if (d === this.dayView) return;
      this.dayExtra = []; this.dayErr = ''; this.daySaved = '';
      if (!this.days.includes(d)) this.monday = mondayOf(d);
      const keep = this.daySel && (this.dayView ? true : false);
      this.dayView = d;
      if (!keep || !this.onDay(d).some(p => p.uid === this.daySel)) this.daySel = this.onDay(d)[0]?.uid || '';
    },
    // Save the selected person's list for the open day. Re-reads the day first so other people's changes are kept.
    // person: who to save (default the selected person; By property passes the chip's person)
    async saveDayPerson(rows, msg, person = null) {
      const p = person || this.selPerson, d = this.dayView;
      if (!p || this.dayBusy) return;
      this.dayBusy = true; this.dayErr = '';
      try {
        const fresh = await loadRoster([d]);
        const mine = rows.map(r => ({ uid: p.uid, name: p.name, propertyId: r.propertyId, propertyName: this.propName(r.propertyId, r.propertyName), shift: r.shift || 'full', units: r.units || [] }));
        await saveRosterDay(d, [...(fresh[d] || []).filter(x => x.uid !== p.uid), ...mine], me);
        await this.load();
        this.daySaved = msg;
      } catch (e) { this.dayErr = friendlyError(e, 'save the duty'); }
      this.dayBusy = false;
    },
    addDayProp(pid) {
      if (!pid || !this.selPerson) return;
      const rows = this.dayProps(this.selPerson.uid, this.dayView);
      this.saveDayPerson([...rows, { propertyId: pid, shift: 'full' }], this.propName(pid) + ' added');
    },
    removeDayProp(j) {
      const rows = [...this.dayProps(this.selPerson.uid, this.dayView)], gone = rows.splice(j, 1)[0];
      this.saveDayPerson(rows, this.propName(gone.propertyId, gone.propertyName) + ' removed');
    },
    setDayShift(j, shift) {
      const rows = this.dayProps(this.selPerson.uid, this.dayView).map((e, i) => i === j ? { ...e, shift } : e);
      this.saveDayPerson(rows, 'Shift changed');
    },
    // By property: × on a person's chip takes them off that property for this day (all shifts there). Asks first.
    async removeFromProp(p, pid, pname) {
      const ok = await askConfirm({ title: `Remove ${p.name} from ${pname}?`, message: `Only ${dayLabel(this.dayView)} changes. Their other properties that day stay.`, confirmText: 'Remove', danger: true });
      if (!ok) return;
      const rows = this.dayProps(p.uid, this.dayView).filter(e => e.propertyId !== pid);
      await this.saveDayPerson(rows, `${p.name} removed from ${pname}`, p);
    },
    // Put a person on the day: they show on the left, selected, with no property until one is added
    addDayStaff(uid) {
      if (!uid) return;
      if (!this.dayExtra.includes(uid)) this.dayExtra = [...this.dayExtra, uid];
      this.daySel = uid; this.daySaved = ''; this.dayErr = '';
    },
    async removeDayStaff(who) {
      const p = who || this.selPerson; if (!p) return;
      const had = this.planned(p.uid, this.dayView).length;
      if (had) {
        const ok = await askConfirm({ title: `Remove ${p.name} from ${dayLabel(this.dayView)}?`, message: 'All their properties for this day are taken off the roster. Clock-ins are not changed.', confirmText: 'Remove', danger: true });
        if (!ok) return;
        await this.saveDayPerson([], p.name + ' removed from the day', p);
        if (this.dayErr) return;
      }
      this.dayExtra = this.dayExtra.filter(x => x !== p.uid);
      this.daySel = this.dayPeople.find(x => x.uid !== p.uid)?.uid || '';
    },
    // ----- Today and Plan helpers -----
    // Today cards: a property's units, and for each unit who covers it (no units on the duty = the whole property)
    unitsOf(pid) { return this.units.filter(u => u.propertyId === pid); },
    unitRows(g) {
      return this.unitsOf(g.id).map(u => ({ u, staff: g.people.filter(x => !(x.units || []).length || x.units.includes(u.id)).map(x => ({ p: x.p, spec: !!(x.units || []).length }))
        .sort((a, b) => Number(b.spec) - Number(a.spec) || (a.p.name || '').localeCompare(b.p.name || '')) }));
    },
    // The Unit | Staff table starts with only the units that have staff on duty; a button shows the rest
    unitStaffed(g) { return this.unitRows(g).filter(row => row.staff.length); },
    shownUnits(g) { return this.unitAll ? this.unitRows(g) : this.unitStaffed(g); },
    selectCard(id) {
      this.measureTiles();
      this.unitAll = false;
      this.selCard = this.selCard === id ? '' : id;
      if (this.selCard) this.$nextTick(() => [].concat(this.$refs.pd || [])[0]?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }));
    },
    // How many tiles fit in a row now (the grid changes with the window)
    // Where the open panel goes inside one group: after the last tile in the clicked tile's row
    panelAtIn(rows) {
      const i = rows.findIndex(g => g.id === this.selCard); if (i < 0) return -1;
      const c = Math.max(1, this.tileCols);
      return Math.min((Math.floor(i / c) + 1) * c, rows.length) - 1;
    },
    measureTiles() {
      const el = [].concat(this.$refs.tiles || [])[0];
      if (el) this.tileCols = getComputedStyle(el).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
    },
    // The small grey note beside a name: only when it is not the usual (Full day, whole property)
    wSub(x) { const u = this.unitsText(x, 2), sh = (x.shift || 'full') !== 'full' ? this.shiftLabel(x.shift) : ''; return [sh, u].filter(Boolean).join(' · '); },
    noClock(p) { return this.dayView <= this.today && this.tracked(p.uid) && !['ok', 'late', 'diff'].includes(this.actual(p.uid, this.dayView).state); },
    // Green on time and on location, amber late, red not at the planned property or no clock-in, grey not yet
    dotOf(uid) { const s = this.actual(uid, this.dayView).state; return s === 'ok' ? 'ok' : s === 'late' ? 'late' : (s === 'diff' || s === 'miss') ? 'x' : 'no'; },
    clockOf(p) {
      const a = this.actual(p.uid, this.dayView);
      // label = the status pill, where = place and time lines under it, lateTag = also late when at the wrong place
      if (a.text) return { text: a.text.replace(/^In: /, 'In '), cls: { ok: 'green', late: 'amber', diff: 'red', miss: 'red' }[a.state] || 'grey',
        label: { ok: 'On time', late: 'Late', diff: 'Not on location', miss: 'No clock-in' }[a.state] || 'Clocked in', where: a.where || [], lateTag: a.state === 'diff' && a.late };
      if (!this.tracked(p.uid)) return { text: 'Not tracked', cls: 'grey', label: 'Not tracked', where: [] };
      const t = this.dayView > this.today ? '–' : 'Not yet';
      return { text: t, cls: 'grey', label: t, where: [] };
    },
    popEdit() { const p = this.staffPop; this.staffPop = null; if (p) this.openEdit(p, this.dayView); },
    async popRemoveDay() { const p = this.staffPop; if (!p) return; this.daySel = p.uid; await this.removeDayStaff(p); if (!this.dayErr) this.staffPop = null; },
    goDay(d) { this.$router.replace({ query: { ...this.$route.query, day: d } }); },
    // Plan: properties a person has that day, the names (first 3), half-day shift, and the day's totals
    propCount(uid, d) { return new Set(this.planned(uid, d).map(e => e.propertyId)).size; },
    hasHalf(uid, d) { return this.planned(uid, d).some(e => (e.shift || 'full') !== 'full'); },
    planNames(uid, d) {
      const names = [...new Set(this.planned(uid, d).map(e => this.propName(e.propertyId, e.propertyName)))];
      return names.slice(0, 3).join(', ') + (names.length > 3 ? ` +${names.length - 3}` : '');
    },
    // 8 Dec 2026 (redesign A) helpers for the week cells
    // Property tags for one cell: first 2 properties, then "+N more". A property where every duty that day is one half-day
    // shift carries that shift (AM / PM). Colour comes from the property id, so a property keeps its colour all week.
    cellChips(uid, d) {
      const map = new Map();
      for (const e of this.planned(uid, d)) {
        if (!map.has(e.propertyId)) map.set(e.propertyId, { name: this.propName(e.propertyId, e.propertyName), shifts: new Set() });
        map.get(e.propertyId).shifts.add(e.shift || 'full');
      }
      const all = [...map.entries()].map(([id, g]) => {
        const s = g.shifts.size === 1 ? [...g.shifts][0] : 'full';
        return { k: id, t: g.name, tone: 'c' + (hashTone(id) % 5), shift: s !== 'full' ? this.shortShift(s) : '' };
      });
      if (all.length <= 3) return all;
      return [...all.slice(0, 2), { k: '_more', t: '+' + (all.length - 2) + ' more', tone: 'more', shift: '' }];
    },
    shortShift(s) { const l = this.shiftLabel(s); return l.length > 8 ? l.slice(0, 7) + '…' : l; },
    // One short clock-in line: "In 8:04", "In 8:30 (late)", "In 8:20 · elsewhere", "No clock-in", "Not in yet" (today, before
    // HR's late time). The full text (place names) stays in the cell's tooltip.
    clockShort(uid, d) {
      const a = this.actual(uid, d), list = this.actualMap[`${uid}_${d}`] || [];
      if (a.state === 'miss') return { text: 'No clock-in', state: 'miss' };
      if (list.length) {
        const t = 'In ' + clock(list[0].clockIn);
        if (a.state === 'late') return { text: t + ' (late)', state: 'late' };
        if (a.state === 'diff') return { text: t + ' · elsewhere', state: 'diff' };
        return { text: t, state: a.state };
      }
      if (d === this.today && this.planned(uid, d).length && this.tracked(uid)) return { text: 'Not in yet', state: 'late' };
      return { text: '', state: '' };
    },
    weekDaysText(uid) {
      const n = this.days.filter(d => this.planned(uid, d).length).length;
      return n ? n + (n === 1 ? ' day' : ' days') + ' this week' : 'Off all week';
    },
    dutyOn(d) { return this.people.filter(p => this.planned(p.uid, d).length).length; },
    coverFor(d) {
      const staffed = new Set((this.roster[d] || []).map(e => e.propertyId)), need = new Set(staffed);
      for (const r of this.requests) if (r.date === d && r.propertyId && ['pending', 'assigned', 'done'].includes(r.status)) need.add(r.propertyId);
      return { x: [...need].filter(id => staffed.has(id)).length, y: need.size };
    },
    // Day popup: a person's duties with repeats (same property + shift) taken out
    dayProps(uid, d) {
      const seen = new Set();
      return this.planned(uid, d).filter(e => { const k = e.propertyId + '|' + (e.shift || 'full'); if (seen.has(k)) return false; seen.add(k); return true; });
    },
    // "Full day · 8 properties", "Maintenance · AM · 1 property", "Not planned (clocked in)"
    staffMeta(p, d) {
      const n = new Set(this.planned(p.uid, d).map(e => e.propertyId)).size;
      if (!n) return (p.maint ? 'Maintenance · ' : '') + 'No property yet';
      const shift = this.oneShift(p.uid, d) || 'Mixed shifts';
      return (p.maint ? 'Maintenance · ' : '') + shift + ' · ' + n + (n === 1 ? ' property' : ' properties');
    },
    // Day popup, By property: [{ id, name, people: [{ p, shift }] }] sorted by property name
    byProperty(d) {
      const map = new Map();
      for (const p of this.onDay(d)) for (const e of this.dayProps(p.uid, d)) {
        if (!map.has(e.propertyId)) map.set(e.propertyId, { id: e.propertyId, name: this.propName(e.propertyId, e.propertyName), people: [] });
        const g = map.get(e.propertyId);
        if (!g.people.some(x => x.p.uid === p.uid)) g.people.push({ p, shift: e.shift || 'full', units: e.units || [] });
      }
      return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
    },
    // The shift label when all of that person's duties that day share one shift, else ''
    oneShift(uid, d) { const s = [...new Set(this.planned(uid, d).map(e => e.shift || 'full'))]; return s.length === 1 ? this.shiftLabel(s[0]) : ''; },
    // Cleanings that day (not rejected or cancelled)
    jobsOn(d) { return this.requests.filter(r => r.date === d && ['pending', 'assigned', 'done'].includes(r.status)).length; },
    // Where they clocked in: text and state (ok | late | diff | miss | '')
    actual(uid, d) {
      const list = this.actualMap[`${uid}_${d}`] || [], plan = this.planned(uid, d);
      // Only tracked staff (housekeepers, Maintenance with Draft 1.29) can show "No clock-in"
      // Absent: a past day, or today once HR's late time has passed
      const over = d < this.today || (d === this.today && this.nowMin > this.lateAfter);
      if (!list.length) return plan.length && over && this.tracked(uid) ? { text: 'No clock-in', state: 'miss' } : { text: '', state: '' };
      const where = list.map(s => {
        const pid = propertyOfPlace(s.place, this.cfg.placeMap, this.properties);
        return { pid, text: (pid ? this.propName(pid) : s.inArea === false ? 'Off-site' : (s.place || 'Unknown place')) + ' · ' + clock(s.clockIn) };
      });
      // ok = on time at a planned property, late = at a planned property but late (HR's late rule, first clock-in),
      // diff = not at any planned property (shown red, same as no clock-in)
      const late = !!list[0].late;
      const state = !plan.length ? '' : where.some(w => w.pid && plan.some(e => e.propertyId === w.pid)) ? (late ? 'late' : 'ok') : 'diff';
      return { text: 'In: ' + where.map(w => w.text).join(', ') + (late ? ' (late)' : ''), state, late, where: where.map(w => w.text) };
    },
    openEdit(p, d) {
      this._edK = 0;
      this.edit = { uid: p.uid, name: p.name, role: p.role || '', day: d, also: [], error: '',
        rows: this.planned(p.uid, d).map(e => ({ k: ++this._edK, propertyId: e.propertyId, shift: e.shift || 'full', units: [...(e.units || [])], pick: !!(e.units || []).length, open: false, uq: '' })) };
    },
    edAddRow() { this.edit.rows.push({ k: ++this._edK, propertyId: '', shift: 'full', units: [], pick: false, open: false, uq: '' }); },
    // 8 Dec 2026 (popup redesign): "All 44 units" / "All 1 unit" / "All units" (no property or no units yet)
    edAllText(r) { const n = r.propertyId ? this.unitsOf(r.propertyId).length : 0; return n ? 'All ' + n + (n === 1 ? ' unit' : ' units') : 'All units'; },
    // "Pick units" opens the picker; once picking, the same button opens and closes it
    // (8 Dec fix: an open picker with 0 units ticked can't be closed; tick a unit or choose "All units")
    edPick(r) { if (!r.pick) { r.pick = true; r.open = true; } else if (r.open && !r.units.length) return; else r.open = !r.open; },
    edToggleDay(d) { const a = this.edit.also, i = a.indexOf(d); if (i >= 0) a.splice(i, 1); else a.push(d); },
    // Units of the row's property, filtered by its search box, in unit-code order
    edUnits(r) {
      const q = (r.uq || '').trim().toLowerCase();
      return this.unitsOf(r.propertyId).filter(u => !q || String(u.unitCode || '').toLowerCase().includes(q))
        .sort((a, b) => String(a.unitCode).localeCompare(String(b.unitCode), 'en', { numeric: true }));
    },
    // Select or clear every unit shown (all of them when the search box is empty)
    edPickAll(r, on) {
      const ids = this.edUnits(r).map(u => u.id);
      r.units = on ? [...new Set([...r.units, ...ids])] : r.units.filter(id => !ids.includes(id));
    },
    // Unit code, or "code · property" (long = always with the property)
    unitLabel(id, long = false) {
      const u = this.units.find(x => x.id === id);
      if (!u) return 'Unit';
      return long || (this.add && this.add.props.length > 1) ? `${u.unitCode} · ${this.propName(u.propertyId)}` : u.unitCode;
    },
    // Cleaning requests assigned to this person on this day (assigned or done), by slot then unit
    jobsFor(uid, d) {
      return this.requests.filter(r => r.date === d && r.assignedUid === uid && ['assigned', 'done'].includes(r.status))
        .sort((a, b) => (a.slotLabel || '').localeCompare(b.slotLabel || '') || String(a.unitCode || '').localeCompare(String(b.unitCode || ''), 'en', { numeric: true }));
    },
    // All unit codes of a roster entry, sorted
    unitCodes(e) { return (e.units || []).map(id => this.units.find(x => x.id === id)?.unitCode).filter(Boolean).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })); },
    // "3C-0208, 3C-0209 +2" for a roster entry's units ('' when the whole property)
    unitsText(e, max = 3) {
      const codes = (e.units || []).map(id => this.units.find(x => x.id === id)?.unitCode).filter(Boolean);
      return codes.length > max ? codes.slice(0, max).join(', ') + ` +${codes.length - max}` : codes.join(', ');
    },
    // ----- Add duty -----
    // props: properties to start with (the day page's "+ Add staff" on a property passes that property)
    openAdd(dates, props = []) {
      const cal = dates[0]?.slice(0, 7) || (this.view === 'month' ? this.month : this.monday.slice(0, 7));
      // view / year / ys: the calendar's month and year jump (8 Dec 2026)
      this.add = { uids: [], props: [...props], units: [], shift: 'full', dates: [...dates], cal, error: '', view: 'day', year: +cal.slice(0, 4), ys: +cal.slice(0, 4) - 5 };
    },
    toggleDate(d) { const a = this.add.dates, i = a.indexOf(d); if (i >= 0) a.splice(i, 1); else a.push(d); },
    // Quick picks for the month on show (added to what is already ticked); past days are skipped
    pickDates(kind) {
      const a = this.add, got = new Set(a.dates);
      for (const d of monthGrid(a.cal)) if (d.slice(0, 7) === a.cal && d >= this.today && (kind === 'all' || isoDow(d) <= 5)) got.add(d);
      a.dates = [...got];
    },
    staffName(uid) { return [...this.housekeepers, ...this.maint].find(p => p.uid === uid)?.name || 'Staff'; },
    staffRole(uid) { return this.maint.some(p => p.uid === uid) && !this.housekeepers.some(p => p.uid === uid) ? this.maint.find(p => p.uid === uid).role : 'housekeeping'; },
    datesText(list) { const s = [...list].sort(); return s.length > 6 ? s.slice(0, 5).map(dayLabel).join(', ') + ` and ${s.length - 5} more` : s.map(dayLabel).join(', '); },
    async saveAdd() {
      const a = this.add; a.error = '';
      if (!a.uids.length) { a.error = 'Choose at least one staff member.'; return; }
      if (!a.props.length) { a.error = 'Choose at least one property.'; return; }
      if (!a.dates.length) { a.error = 'Pick at least one date on the calendar.'; return; }
      const staff = [...this.housekeepers, ...this.maint];
      const nameOf = uid => staff.find(p => p.uid === uid)?.name || '';
      const dates = [...a.dates].sort();
      this.busy = true;
      try {
        // Read the days again first, so changes someone else just made are kept
        const fresh = await loadRoster(dates);
        let added = 0;
        const told = [];
        // Units picked, per property (none for a property = the whole property)
        const unitsOf = pid => a.units.filter(id => this.units.find(u => u.id === id)?.propertyId === pid);
        for (const d of dates) {
          const list = (fresh[d] || []).map(e => ({ ...e })); let changed = 0;
          for (const uid of a.uids) for (const pid of a.props) {
            const units = unitsOf(pid);
            const had = list.find(e => e.uid === uid && e.propertyId === pid && (e.shift || 'full') === a.shift);
            if (had) {
              // Already there: add the new units. Either side "whole property" -> whole property.
              const old = had.units || [];
              const next = !old.length || !units.length ? [] : [...new Set([...old, ...units])];
              if (next.length !== old.length) { had.units = next; changed++; }
              continue;
            }
            list.push({ uid, name: nameOf(uid), propertyId: pid, propertyName: this.propName(pid), shift: a.shift, units });
            changed++;
          }
          if (changed) { told.push(...await saveRosterDay(d, list, me, { tell: false })); added += changed; }
        }
        tellDuties(told, me);   // 9 Dec 2026: one message per person
        this.add = null;
        toast(added ? `${added} ${added === 1 ? 'duty' : 'duties'} added` : 'Already on the roster, nothing added');
        await this.load();
      } catch (err) { a.error = friendlyError(err, 'add the duty'); }
      this.busy = false;
    },
    async saveEdit() {
      const e = this.edit; e.error = '';
      if (e.rows.some(r => !r.propertyId)) { e.error = 'Choose a property on every row, or remove the empty one.'; return; }
      const empty = e.rows.find(r => r.pick && !r.units.length);
      if (empty) { empty.open = true; e.error = `Choose at least one unit for ${this.propName(empty.propertyId)}, or pick All units.`; return; }
      // Whole property = no units saved. Units stay with their property.
      const rows = e.rows.map(r => ({ uid: e.uid, name: e.name, propertyId: r.propertyId, propertyName: this.propName(r.propertyId), shift: r.shift || 'full',
        units: r.pick ? (r.units || []).filter(id => this.units.find(u => u.id === id)?.propertyId === r.propertyId) : [] }));
      this.busy = true;
      try {
        // Read the days again first, so a change someone else just made to other people is kept
        const targets = [e.day, ...e.also];
        const fresh = await loadRoster(targets);
        const told = [];
        for (const d of targets) told.push(...await saveRosterDay(d, [...(fresh[d] || []).filter(x => x.uid !== e.uid), ...rows], me, { tell: false }));
        tellDuties(told, me);   // 9 Dec 2026: one message per person
        this.edit = null;
        toast('Duty saved');
        await this.load();
      } catch (err) { e.error = friendlyError(err, 'save the duty'); }
      this.busy = false;
    },
    // 10 Dec 2026 (Khairul): empties every day of the shown month. Staff are told once, for today and later days only.
    async clearMonth() {
      const month = this.month, label = this.monthLabel;
      const ok = await askConfirm({ title: `Clear all duties in ${label}?`, message: 'Every duty in this month is removed, for all staff and properties, past days included. Cleaning jobs and clock-ins are not changed. This cannot be undone.', confirmText: 'Clear month', danger: true });
      if (!ok) return;
      this.busy = true; this.error = '';
      const changes = [];
      let n = 0;
      try {
        const roster = await loadRoster(monthGrid(month).filter(d => d.slice(0, 7) === month));
        for (const d in roster) {
          if (!roster[d].length) continue;
          changes.push(...await saveRosterDay(d, [], me, { tell: false }));
          n++;
        }
        toast(n ? `${n} ${n === 1 ? 'day' : 'days'} cleared in ${label}` : 'Nothing to clear');
      } catch (e) { this.error = friendlyError(e, 'clear the month') + (n ? ` ${n} days were already cleared.` : ''); }
      tellDuties(changes, me);
      const failed = this.error;
      await this.load();
      if (failed) this.error = failed;
      this.busy = false;
    },
    async copyLast() {
      const ok = await askConfirm({ title: "Copy last week's roster?", message: 'Days of this week that already have a roster are left as they are. Only empty days are filled.', confirmText: 'Copy' });
      if (!ok) return;
      this.busy = true;
      try { const n = await copyWeek(addDays(this.monday, -7), this.monday, me); toast(n ? `${n} ${n === 1 ? 'day' : 'days'} copied` : 'Nothing to copy'); await this.load(); }
      catch (e) { this.error = friendlyError(e, 'copy the roster'); }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.hk-sk-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; }
.hk-sk-card { display: grid; gap: 10px; align-content: start; min-height: 120px; padding: 14px; }
.hk-sk-card .sk { height: 10px; }
.hk-clear { color: var(--red); }
.hk-bar { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
.hk-week { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.hk-wk-label { margin-left: 6px; }
.hk-grid th, .hk-grid td { vertical-align: top; }
/* 8 Dec 2026 (redesign A): lighter today tint, red line on top of today's date */
.hk-grid th.today, .hk-grid td.today { background: color-mix(in srgb, var(--accent-soft) 55%, var(--surface)); }
.hk-grid thead th.today { box-shadow: inset 0 3px 0 var(--accent); }
.hk-name { position: sticky; left: 0; background: var(--surface); z-index: 1; min-width: 200px; }
thead .hk-name { background: var(--head); }
.hk-dcount { font-size: 11.5px; color: var(--text-2); font-weight: 400; margin-top: 2px; }
.hk-cell { padding: 4px !important; min-width: 140px; }
.hk-cell-btn { display: flex; flex-direction: column; gap: 6px; width: 100%; min-height: 60px; padding: 7px 8px; border: 1px solid transparent; border-radius: 8px;
  background: transparent; color: var(--text); font: inherit; font-size: 12.5px; text-align: left; cursor: pointer; }
.hk-cell-btn:hover { border-color: var(--border); background: var(--surface); }
.hk-cell.off .hk-cell-btn { background: repeating-linear-gradient(135deg, transparent 0 6px, var(--hover) 6px 12px); }
.hk-cell.off .hk-cell-btn:hover { border-color: var(--border); }
/* 8 Dec 2026 (redesign A): toolbar, summary cards, colour key, staff column, property tags */
.hk-arrow { width: 2.25rem; padding-left: 0; padding-right: 0; justify-content: center; font-size: 1rem; }
.hk-tools { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.hk-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 12px; }
.hk-kpi { display: flex; flex-direction: column; gap: 2px; padding: 12px 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); min-width: 0; }
.hk-kpi-l { font-size: 0.8125rem; color: var(--text-2); }
.hk-kpi-v { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.hk-kpi-v b { font-size: 1.5rem; font-weight: 700; line-height: 1.2; }
.hk-kpi-v b.green { color: var(--green); }
.hk-kpi-v b.red { color: var(--red); }
.hk-kpi-v span { font-size: 0.8125rem; color: var(--muted); }
.hk-plegend { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 18px; margin-bottom: 10px; color: var(--text-2); }
.hk-plegend > span { display: inline-flex; align-items: center; gap: 6px; }
.hk-plegend .dot { margin: 0; }
.hk-plegend .hk-shift { margin: 0; }
.hk-who { display: flex; align-items: center; gap: 10px; }
.hk-who-t { display: flex; flex-direction: column; min-width: 0; }
.hk-who-t b { font-weight: 600; }
.hk-who-t span { font-size: 0.75rem; color: var(--muted); font-weight: 400; }
.hk-chips { display: flex; flex-wrap: wrap; gap: 4px; }
.hk-chip { display: inline-flex; align-items: center; max-width: 100%; padding: 2px 7px; border-radius: 6px; font-size: 12px; font-weight: 500; line-height: 1.4;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; background: var(--hover); color: var(--text-2); }
.hk-chip.c0 { background: var(--blue-soft); color: var(--blue); }
.hk-chip.c1 { background: var(--green-soft); color: var(--green); }
.hk-chip.c2 { background: var(--amber-soft); color: var(--amber); }
.hk-chip.c3 { background: var(--accent-soft); color: var(--accent); }
.hk-chip.more { background: transparent; color: var(--muted); padding-left: 2px; }
.hk-shift { font-style: normal; font-size: 10px; font-weight: 700; line-height: 1.4; padding: 0 4px; margin-left: 5px; border-radius: 4px; background: var(--amber-soft); color: var(--amber); }
.hk-chip.c2 .hk-shift { background: var(--surface); }
.hk-act { display: inline-flex; align-items: center; }
.hk-act .dot { width: 7px; height: 7px; margin-right: 5px; flex: none; }
@media (max-width: 860px) {
  .hk-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
.hk-plan { font-weight: 600; }
.hk-off { color: var(--muted); }
.hk-act { font-size: 11.5px; color: var(--text-2); }
.hk-act.ok { color: var(--green); }
.hk-act.late { color: var(--amber); }
.hk-act.diff { color: var(--red); }
.hk-act.miss { color: var(--red); }
.hk-legend { display: flex; gap: 16px; flex-wrap: wrap; margin-top: 10px; color: var(--text-2); }
.dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 4px; }
.dot.ok { background: var(--green); } .dot.late { background: var(--amber); } .dot.diff { background: var(--red); } .dot.miss { background: var(--red); }
/* 4 Dec 2026: Week/Month toggle, fixed width. The white slide and one weight come from .seg.slide.light in app.css */
.hk-vseg { width: 148px; }
.hk-vseg button { padding: 0; }
/* "This week" / "This month" share one button: both labels sit in the same cell, the hidden one faded out (width = the longer one) */
.hk-now { display: inline-grid; }
.hk-now > span { grid-area: 1 / 1; transition: opacity .2s ease, transform .25s cubic-bezier(.2, .8, .2, 1); }
.hk-now > span.out { opacity: 0; transform: translateY(4px); pointer-events: none; }
/* Dates label <-> month picker, and Copy last week's roster */
.hk-fade-enter-active, .hk-fade-leave-active { transition: opacity .18s ease; }
.hk-fade-enter-from, .hk-fade-leave-to { opacity: 0; }
/* The calendar itself: old one fades up and out, new one fades in from slightly below */
.hk-view-enter-active { transition: opacity .24s ease, transform .3s cubic-bezier(.2, .8, .2, 1); }
.hk-view-leave-active { transition: opacity .14s ease, transform .14s ease; }
.hk-view-enter-from { opacity: 0; transform: translateY(8px); }
.hk-view-leave-to { opacity: 0; transform: translateY(-4px); }
@media (prefers-reduced-motion: reduce) {
  .hk-now > span, .hk-fade-enter-active, .hk-fade-leave-active, .hk-view-enter-active, .hk-view-leave-active { transition: none; }
}
.hk-month { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); border: 1px solid var(--border); border-radius: 10px; background: var(--surface); }
.hk-mhead { background: var(--head); padding: 8px 10px; font-size: 13px; font-weight: 600; color: var(--text-2); border-bottom: 1px solid var(--border); }
.hk-mhead:first-child { border-top-left-radius: 10px; }
.hk-mhead:nth-child(7) { border-top-right-radius: 10px; }
/* z-index 0 makes each day its own layer, so the stacked faces of one day can never sit above another day's hover card */
.hk-mday { position: relative; z-index: 0; min-height: 120px; padding: 10px 12px; border-right: 1px solid var(--border); border-bottom: 1px solid var(--border); min-width: 0; cursor: default; }
.hk-mday:nth-child(7n) { border-right: 0; }
.hk-mday.today { background: var(--accent-soft); }
.hk-mday.out { background: var(--bg, transparent); }
.hk-mday.open { z-index: 5; box-shadow: inset 0 0 0 1px var(--accent); }
.hk-mtop { display: flex; justify-content: space-between; align-items: baseline; gap: 4px; margin-bottom: 10px; }
.hk-mtop .hk-dcount { margin-top: 0; }
/* Stacked faces; the ring shows the clock-in state */
/* Pictures 4 a row, no overlap. Clock-in state: a coloured ring with a small gap around the picture. */
.hk-faces { display: grid; grid-template-columns: repeat(4, 24px); gap: 8px; padding: 3px; }
.hk-face { border-radius: 50%; display: inline-flex; }
.hk-face.ok { box-shadow: 0 0 0 2px var(--surface), 0 0 0 4px var(--green); }
.hk-face.late { box-shadow: 0 0 0 2px var(--surface), 0 0 0 4px var(--amber); }
.hk-face.diff { box-shadow: 0 0 0 2px var(--surface), 0 0 0 4px var(--red); }
.hk-face.miss { box-shadow: 0 0 0 2px var(--surface), 0 0 0 4px var(--red); }
.hk-mday.today .hk-face.ok, .hk-mday.today .hk-face.late, .hk-mday.today .hk-face.diff, .hk-mday.today .hk-face.miss { --surface: var(--accent-soft); }
.hk-face-more { width: 24px; height: 24px; align-items: center; justify-content: center; background: var(--head); color: var(--text-2); font-size: 10.5px; font-weight: 700; }
.hk-pill { font-size: 11.5px; font-weight: 600; color: var(--text); background: var(--head); border: 1px solid var(--border); border-radius: 999px; padding: 0 8px; line-height: 18px; }
.hk-mclean { margin-top: 8px; }
.hk-more { margin-left: 4px; font-size: 12px; color: var(--text-2); font-weight: 600; }
/* The hover card */
.hk-pop { position: absolute; top: calc(100% - 6px); left: 6px; width: 240px; max-height: 360px; overflow-y: auto; padding: 10px; border: 1px solid var(--border);
  border-radius: 10px; background: var(--surface); box-shadow: 0 10px 30px rgba(0, 0, 0, .14); cursor: auto; }
.hk-mday.right .hk-pop { left: auto; right: 6px; }
.hk-mday.up .hk-pop { top: auto; bottom: calc(100% - 6px); }
.hk-pop-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; font-size: 14px; padding: 2px 4px 8px; border-bottom: 1px solid var(--border); }
.hk-pop-sub { font-size: 12px; color: var(--text-2); white-space: nowrap; }
.hk-pop-row { display: flex; align-items: flex-start; gap: 10px; width: 100%; padding: 10px 6px; border: 0; border-bottom: 1px solid var(--border); border-radius: 0; background: transparent;
  color: var(--text); font: inherit; font-size: 13px; text-align: left; cursor: pointer; }
.hk-pop-row:hover { background: var(--head); }
.hk-pop-text { display: flex; flex-direction: column; gap: 6px; min-width: 0; flex: 1; }
.hk-pop-name { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-height: 28px; }
.hk-pop-name b { font-size: 13.5px; }
.hk-badge { font-size: 11px; font-weight: 600; color: var(--text-2); background: var(--head); border: 1px solid var(--border); border-radius: 999px; padding: 0 7px; line-height: 18px; }
.hk-pchips { display: flex; flex-wrap: wrap; gap: 4px; }
.hk-pchip { font-size: 12px; line-height: 1.3; padding: 3px 8px; border-radius: 6px; background: var(--head); color: var(--text); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* Hover card: names only */
.hk-pop-name-row { display: flex; align-items: center; gap: 8px; padding: 5px 4px; font-size: 13px; font-weight: 500; }
.hk-pop-hint { margin-top: 6px; padding: 6px 4px 0; border-top: 1px solid var(--border); font-size: 11.5px; color: var(--text-2); }
/* ----- Day page (redesign 1 Dec 2026): 14px text or larger, 40px buttons ----- */
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
.hk-daypage { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); display: flex; flex-direction: column; font-size: 13px; }
.hk-daypage .btn { height: 1.875rem; padding: 0 0.625rem; font-size: 13px; border-radius: 0.5rem; }
.hk-sp .btn { height: 2.125rem; padding: 0 0.75rem; font-size: 14px; }
.hk-day-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; padding: 10px 16px 0; }
.hk-day-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; padding: 8px 16px 10px; border-bottom: 1px solid var(--border); }
.hk-day-date { display: flex; align-items: center; gap: 10px; min-width: 0; }
.hk-day-title { min-width: 0; }
.hk-day-title h2 { margin: 0 0 1px; font-size: 17px; font-weight: 700; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.hk-today-pill { font-size: 12px; background: var(--accent-soft); color: var(--accent); }
.hk-day-sum { display: flex; gap: 6px; flex-wrap: wrap; font-size: 13px; color: var(--text-2); }
.hk-day-sum b { color: var(--text); font-weight: 700; }
.hk-day-sum .hk-sum-gap, .hk-day-sum .hk-sum-gap b { color: var(--red); }
.hk-day-right { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.hk-dseg { margin: 0; min-width: 180px; padding: 0.1875rem; }
.hk-dsearch { width: 210px; height: 1.875rem; font-size: 13px; padding: 0 0.625rem; border-radius: 0.5rem; }
.hk-dseg button { height: 1.5rem; font-size: 13px; padding: 0 10px; }
.hk-save-state { min-width: 0; font-size: 13px; color: var(--text-2); }
.hk-save-state.ok { color: var(--green); }
.hk-save-state.err { color: var(--red); font-weight: 600; }
.hk-day-err { margin: 12px 24px 0; font-size: 14px; }
.hk-day-empty { padding: 20px 16px; color: var(--text-2); font-size: 13px; }
.hk-nobody { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin: 16px 24px 0; padding: 16px 18px;
  border: 1px dashed var(--border); border-radius: 10px; background: var(--head); }
.hk-nobody p { margin: 0; font-size: 13px; font-weight: 600; }
/* By property: a table (cards on phones, below) */
.hk-ptable-wrap { padding: 10px 16px 16px; }
.hk-ptable { width: 100%; border-collapse: collapse; border: 1px solid var(--border); border-radius: 10px; overflow: hidden; }
.hk-ptable th { font-size: 12.5px; color: var(--text-2); }
.hk-ptable td { font-size: 13px; vertical-align: middle; padding: 4px 10px; }
.hk-ptable th { padding: 6px 10px; }
.hk-pcol-add { width: 1%; }
.hk-prow.gap td { background: var(--red-soft); }
.hk-prow.idle .hk-prow-name b { color: var(--text-2); font-weight: 500; }
.hk-prow-name b { display: block; font-size: 13px; }
.hk-gap-pill { display: inline-block; margin-top: 2px; font-size: 11.5px; }
.hk-prow-ppl { display: flex; flex-wrap: wrap; gap: 4px; }
.hk-person { display: inline-flex; align-items: stretch; max-width: 100%; border: 1px solid var(--border); border-radius: 999px; background: var(--surface); }
.hk-person:hover, .hk-person:focus-within { border-color: var(--accent); }
.hk-person-name { display: inline-flex; align-items: center; gap: 8px; min-width: 0; min-height: 24px; padding: 1px 6px 1px 2px; border: 0; border-radius: 999px 0 0 999px;
  background: transparent; color: var(--text); font: inherit; font-size: 13px; font-weight: 500; text-align: left; cursor: pointer; }
.hk-person-t { display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
.hk-person-shift, .hk-person-units { color: var(--text-2); font-weight: 400; }
.hk-person-units { font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hk-person-x { flex: none; width: 24px; border: 0; border-left: 1px solid var(--border); border-radius: 0 999px 999px 0; background: transparent; color: var(--text-2);
  font: inherit; font-size: 14px; line-height: 1; cursor: pointer; }
.hk-person-x:hover:not(:disabled), .hk-person-x:focus-visible { background: var(--red-soft); color: var(--red); }
.hk-none { color: var(--muted); font-size: 13px; white-space: nowrap; }
.hk-cl-pills { display: inline-flex; gap: 6px; flex-wrap: wrap; }
.hk-cl-pills .pill { font-size: 12px; padding: 1px 7px; white-space: nowrap; }
.hk-padd { text-align: right; white-space: nowrap; }
.hk-padd .btn { min-width: 64px; }
/* 1 Dec 2026: 3 staff a row, then +N more; unit codes only on hover; quiet Add on rows that are fine */
.hk-more-btn { align-self: center; height: 28px; padding: 0 10px; border: 1px solid var(--border); border-radius: 999px; background: var(--chip); color: var(--text-2); font: inherit; font-size: 13px; font-weight: 500; cursor: pointer; }
.hk-more-btn:hover { border-color: var(--accent); color: var(--accent); }
.hk-addbtn { background: transparent; border-color: transparent; color: var(--accent); }
.hk-addbtn:hover { background: var(--accent-soft); }
/* By staff: list on the left, the picked person on the right */
.hk-dd { display: grid; grid-template-columns: 320px minmax(0, 1fr); min-height: 480px; }
.hk-dd-left { border-right: 1px solid var(--border); padding: 12px; display: flex; flex-direction: column; gap: 4px; }
.hk-dd-person { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 40px; padding: 6px 10px; border: 1px solid transparent; border-radius: 10px; background: transparent;
  color: var(--text); font: inherit; text-align: left; cursor: pointer; }
.hk-dd-person:hover { background: var(--head); }
.hk-dd-person.on { background: var(--accent-soft); border-color: var(--accent); }
.hk-dd-who { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.hk-dd-who b { font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hk-dd-who span { font-size: 14px; color: var(--text-2); }
.hk-dd-addstaff { margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--border); }
.hk-dd-addstaff :deep(.op), .hk-dd-addstaff :deep(.op-btn), .hk-dd-addprop :deep(.op-btn), .hk-dd-addprop.op { width: 100%; }
.hk-dd-right { padding: 18px 24px; display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.hk-dd-empty { color: var(--text-2); font-size: 14px; padding: 12px; }
.hk-dd-head { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.hk-dd-props { display: flex; flex-direction: column; border: 1px solid var(--border); border-radius: 10px; }
.hk-dd-prop { display: flex; align-items: center; gap: 10px; padding: 8px 8px 8px 14px; }
.hk-dd-prop + .hk-dd-prop { border-top: 1px solid var(--border); }
.hk-dd-pname { flex: 1; min-width: 0; font-size: 14px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hk-dd-pname .hk-units { font-size: 14px; }
.hk-dd-shift { flex: none; width: 140px; }
.hk-dd-shift :deep(.op-btn) { width: 100%; }
.hk-dd-none { padding: 14px; font-size: 14px; color: var(--text-2); }
.hk-dd-actions { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-top: auto; padding-top: 12px; border-top: 1px solid var(--border); }
.hk-danger { color: var(--red); }
.hk-danger:hover:not(:disabled) { border-color: var(--red); }
.hk-srow-who { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.hk-srow-who b { font-size: 16px; }
.hk-srow-meta { font-size: 14px; color: var(--text-2); }
.hk-status { font-size: 14px; font-weight: 600; padding: 2px 10px; border-radius: 999px; background: var(--head); color: var(--text-2); white-space: nowrap; }
.hk-status.ok { color: var(--green); background: var(--green-soft); }
.hk-status.late { color: var(--amber); background: var(--amber-soft); }
.hk-status.diff { color: var(--red); background: var(--red-soft); }
.hk-status.miss { color: var(--red); background: var(--red-soft); }
/* Staff popup: never taller than the screen, scrolls inside, buttons stay at the bottom */
.hk-ed { width: 760px; max-width: calc(100vw - 2rem); max-height: 92vh; max-height: 92dvh; display: flex; flex-direction: column; padding-bottom: 0; }
.hk-ed-head { display: flex; align-items: center; gap: 12px; padding-bottom: 14px; border-bottom: 1px solid var(--border); }
.hk-ed-head h2 { margin: 0; font-size: 20px; }
.hk-ed-body { flex: 1; min-height: 0; overflow-y: auto; padding: 16px 2px 4px; }
/* 8 Dec 2026 (popup redesign): one line per property in one bordered list */
.hk-ed-sh { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 8px; font-size: 14px; }
/* Fixed column widths, so every row (and the headings) line up; the property box fills its column */
.hk-ed-cols, .hk-ed-line { display: grid; grid-template-columns: minmax(0, 1fr) 11.5rem 13rem 2.25rem; gap: 10px; align-items: center; }
.hk-ed-prop { width: 100%; }
.hk-ed-prop :deep(.op-btn) { width: 100%; }
.hk-seg.units button { flex: 1 1 0; min-width: 0; }
.hk-ed-cols { padding: 0 12px 6px; font-size: 12px; color: var(--muted); }
.hk-ed-list { border: 1px solid var(--border); border-radius: 12px; background: var(--surface); }
.hk-ed-row + .hk-ed-row { border-top: 1px solid var(--line); }
.hk-ed-row.open { background: var(--head); }
.hk-ed-row:first-child { border-radius: 12px 12px 0 0; }
.hk-ed-row:last-child { border-radius: 0 0 12px 12px; }
.hk-ed-line { padding: 8px 12px; }
.hk-ed-prop { min-width: 0; }
/* Small grey switches (shift, which units); the picked one is white */
.hk-seg { display: flex; padding: 3px; border-radius: 8px; background: var(--hover); min-width: 0; }
.hk-seg button { flex: 1 1 auto; display: inline-flex; align-items: center; justify-content: center; gap: 4px; height: 30px; padding: 0 10px; border: 0; border-radius: 6px;
  background: transparent; color: var(--text-2); font: inherit; font-size: 13px; white-space: nowrap; cursor: pointer; }
.hk-seg button.on { background: var(--surface); color: var(--text); font-weight: 600; box-shadow: 0 1px 2px rgba(0, 0, 0, .08); }
.hk-seg button:disabled { opacity: .5; cursor: default; }
.hk-chev { display: inline-block; width: 6px; height: 6px; border-right: 2px solid currentColor; border-bottom: 2px solid currentColor; transform: translateY(-2px) rotate(45deg); transition: transform .2s ease; }
.hk-chev.up { transform: translateY(1px) rotate(-135deg); }
.hk-ed-bin { display: inline-flex; align-items: center; justify-content: center; width: 2.25rem; height: 2.25rem; padding: 0; border: 0; border-radius: 8px; background: transparent; color: var(--red); cursor: pointer; }
.hk-ed-bin:hover { background: var(--red-soft); }
/* Closed picker: chosen units on one line */
/* The closed line and the open picker end where the Units switch ends (not under the bin), so they line up with the row */
.hk-ed-sum { display: flex; align-items: center; gap: 8px; width: calc(100% - 24px - 2.25rem - 10px); margin: -2px calc(12px + 2.25rem + 10px) 10px 12px; padding: 6px 10px; border: 1px solid var(--border); border-radius: 8px;
  background: var(--surface); color: var(--text-2); font: inherit; font-size: 12.5px; text-align: left; cursor: pointer; }
.hk-ed-sum:hover { border-color: var(--accent); }
.hk-ed-sum-n { flex: none; padding: 1px 7px; border-radius: 6px; background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.hk-ed-sum-t { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hk-ed-sum-c { flex: none; color: var(--accent); font-weight: 600; }
/* Off this day: one box that adds the first property */
.hk-ed-offadd { display: flex; align-items: center; gap: 14px; width: 100%; padding: 16px 18px; border: 1.5px dashed var(--border); border-radius: 12px; background: var(--head);
  color: var(--text); font: inherit; text-align: left; cursor: pointer; }
.hk-ed-offadd:hover { border-color: var(--accent); }
.hk-ed-offadd > span:last-child { display: flex; flex-direction: column; gap: 2px; }
.hk-ed-offadd > span:last-child span { font-size: 13px; color: var(--text-2); }
.hk-ed-plus { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 40px; height: 40px; border-radius: 10px; background: var(--accent-soft); color: var(--accent); font-size: 22px; font-weight: 600; }
/* Other days: 7 buttons, the day being edited greyed out */
.hk-ed-days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; }
.hk-ed-day { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; min-width: 0; height: 52px; padding: 0 4px; border: 1px solid var(--border);
  border-radius: 10px; background: var(--surface); color: var(--text-2); font: inherit; cursor: pointer; }
.hk-ed-day b { font-size: 13px; color: var(--text); }
.hk-ed-day span { font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
.hk-ed-day:hover:not(:disabled) { border-color: var(--accent); }
.hk-ed-day.on { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); }
.hk-ed-day.on b { color: var(--accent); }
.hk-ed-day.cur { background: var(--hover); cursor: default; }
.hk-ed-day.cur b, .hk-ed-day.cur span { color: var(--muted); }
.hk-ed-units { margin: 0 calc(12px + 2.25rem + 10px) 12px 12px; padding: 12px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); }
.hk-ed-ubar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; }
.hk-ed-ubar .btn { flex: none; }
.hk-ed-uq { flex: 1 1 10rem; min-width: 0; height: 2.125rem; padding: 0 10px; border: 1px solid var(--border); border-radius: 8px; font: inherit; font-size: 14px; background: var(--surface); color: var(--text); }
.hk-ed-donebtn { gap: 6px; margin-left: auto; }
/* 8 Dec fix: small tiles, about 6 a row, tick on the left, code cut with ... if too long (full code on hover) */
.hk-ed-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(6.25rem, 1fr)); gap: 5px; max-height: 13rem; overflow-y: auto; padding: 2px; }
.hk-ed-u { display: flex; align-items: center; justify-content: flex-start; gap: 6px; min-width: 0; height: 2rem; padding: 0 8px; border: 1px solid var(--border); border-radius: 7px; font-size: 12.5px; cursor: pointer; font-variant-numeric: tabular-nums; }
.hk-ed-u span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hk-ed-u input { flex: none; margin: 0; accent-color: var(--accent); }
.hk-ed-u:hover { border-color: var(--accent); }
.hk-ed-u.on { border-color: var(--accent); background: var(--accent-soft); }
.hk-ed-also { margin-top: 18px; }
.hk-ed-also-h { display: flex; align-items: baseline; gap: 10px; margin-bottom: 8px; font-size: 14px; }
.hk-ed-also .help { margin: 8px 0 0; }
.hk-ed-foot { position: sticky; bottom: 0; margin-top: 12px; padding: 12px 0 16px; background: var(--surface); border-top: 1px solid var(--border); }
@media (max-width: 640px) {
  /* Phones: property and bin on the first line, the two switches under it */
  .hk-ed-cols { display: none; }
  .hk-ed-line { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 2.25rem; }
  .hk-ed-prop { grid-column: 1 / 3; }
  .hk-ed-bin { grid-column: 3; grid-row: 1; }
  .hk-seg button { padding: 0 6px; }
  .hk-ed-days { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  /* Phones: the bin sits on the first line, so the panels use the full width */
  .hk-ed-sum { width: calc(100% - 24px); margin-right: 12px; }
  .hk-ed-units { margin-right: 12px; }
  .hk-ed-grid { grid-template-columns: repeat(auto-fill, minmax(5.75rem, 1fr)); }
}
.hk-sp-pg { border: 1px solid var(--border); border-radius: 10px; margin-bottom: 10px; }
.hk-sp-pg-head { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; padding: 10px 14px; background: var(--head); border-bottom: 1px solid var(--border); border-radius: 10px 10px 0 0; }
.hk-sp-pg-head .editlink { margin-left: auto; }
.hk-sp-pg-meta { color: var(--text-2); font-size: 13px; }
.hk-sp-units { display: grid; grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr)); gap: 6px; padding: 10px 14px; }
.hk-sp-u { display: inline-flex; align-items: center; justify-content: center; min-height: 30px; padding: 2px 8px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 13px; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hk-sp-u.todo { border-color: var(--amber); background: var(--amber-soft); color: var(--amber); font-weight: 600; }
.hk-sp-u.done { border-color: var(--green); background: var(--green-soft); color: var(--green); font-weight: 600; }
.hk-sp-key { display: flex; align-items: center; gap: 6px; margin: 2px 0 0; font-size: 13px; color: var(--text-2); }
.hk-sp-key .hk-sp-u { min-height: 0; width: 14px; height: 14px; padding: 0; margin-left: 8px; }
.hk-sp-key .hk-sp-u:first-child { margin-left: 0; }
.hk-sp { width: 860px; max-width: calc(100vw - 2rem); height: 92vh; height: 92dvh; max-height: 92vh; max-height: 92dvh; overflow-y: auto; display: flex; flex-direction: column; font-size: 14px; padding-bottom: 0; }
.hk-sp-head { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding-bottom: 14px; border-bottom: 1px solid var(--border); }
.hk-sp-head h2 { margin: 0; font-size: 20px; }
.hk-sp-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-top: 16px; }
.hk-sp-stat { display: flex; flex-direction: column; gap: 2px; padding: 12px 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--head); }
.hk-sp-stat span { font-size: 14px; color: var(--text-2); }
.hk-sp-stat b { font-size: 24px; font-variant-numeric: tabular-nums; }
.hk-sp-h { margin: 20px 0 8px; font-size: 16px; }
.hk-sp-box { border: 1px solid var(--border); border-radius: 10px; }
.hk-sp-none { padding: 14px; font-size: 14px; color: var(--text-2); }
.hk-sp-none-plain { padding: 0; }
.hk-sp-job { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.8fr) minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 10px 14px; }
.hk-sp-job + .hk-sp-job { border-top: 1px solid var(--border); }
.hk-sp-job .pill { font-size: 14px; padding: 2px 10px; }
.hk-sp-unit, .hk-sp-when, .hk-sp-type { display: flex; flex-direction: column; min-width: 0; font-size: 14px; }
.hk-sp-unit span, .hk-sp-when span, .hk-sp-type span { font-size: 14px; color: var(--text-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hk-sp-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.hk-sp-chip { display: inline-flex; flex-direction: column; max-width: 100%; padding: 6px 12px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); font-size: 14px; }
.hk-sp-chip span { color: var(--text-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hk-sp-more { justify-content: center; min-height: 40px; color: var(--accent); font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; border-style: dashed; }
.hk-sp-more:hover, .hk-sp-more:focus-visible { border-color: var(--accent); background: var(--accent-soft); }
.hk-sp-foot { position: sticky; bottom: 0; margin-top: 20px; padding: 12px 0 16px; background: var(--surface); border-top: 1px solid var(--border); }
@media (max-width: 760px) {
  .hk-dd { grid-template-columns: 1fr; min-height: 0; }
  .hk-dd-left { border-right: 0; border-bottom: 1px solid var(--border); max-height: 300px; overflow-y: auto; }
}
/* Phone: header stacks, each property row becomes a card (.hk-prow), buttons full width; nothing depends on hover */
@media (max-width: 640px) {
  .hk-day-top, .hk-day-head { padding-left: 16px; padding-right: 16px; }
  .hk-day-top .btn { flex: 1 1 auto; }
  .hk-day-date { width: 100%; justify-content: space-between; }
  .hk-day-title { flex: 1; text-align: center; }
  .hk-day-title h2 { font-size: 20px; justify-content: center; }
  .hk-day-sum { justify-content: center; }
  .hk-day-right, .hk-dseg, .hk-dsearch { width: 100%; min-width: 0; }
  .hk-nobody { margin: 16px 16px 0; }
  .hk-nobody .btn { width: 100%; }
  .hk-day-err { margin: 12px 16px 0; }
  .hk-ptable-wrap { padding: 12px 16px 16px; }
  .hk-ptable, .hk-ptable tbody { display: block; border: 0; }
  .hk-ptable thead { display: none; }
  .hk-ptable tr.hk-prow { display: flex; flex-direction: column; gap: 10px; padding: 14px; margin-bottom: 10px; border: 1px solid var(--border); border-radius: 12px; }
  .hk-ptable tr.hk-prow.gap { background: var(--red-soft); border-color: var(--red); }
  .hk-ptable tr.hk-prow td { display: block; padding: 0; border: 0; background: transparent; }
  .hk-ptable td[data-label]:not(.hk-prow-name)::before { content: attr(data-label); display: block; margin-bottom: 4px; font-size: 14px; color: var(--text-2); }
  .hk-person { width: 100%; justify-content: space-between; }
  .hk-person-name { flex: 1; }
  .hk-padd { text-align: left; }
  .hk-padd .btn { width: 100%; }
  .hk-dd-prop { flex-wrap: wrap; }
  .hk-dd-pname { flex-basis: 100%; white-space: normal; }
  .hk-dd-shift { flex: 1; width: auto; }
  .hk-sp { max-height: none; height: auto; }
  .hk-sp-stats { gap: 8px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .hk-sp-units { grid-template-columns: repeat(auto-fill, minmax(7rem, 1fr)); }
  .hk-sp-stat { padding: 10px; }
  .hk-sp-job { grid-template-columns: 1fr auto; }
}
.hk-units { display: block; font-size: 11.5px; font-weight: 400; color: var(--text-2); }
.hk-tag { font-size: 11px; font-weight: 500; color: var(--text-2); }
/* Add duty: date picker */
.hk-addm { max-width: 960px; }
/* Drop-downs fill the column, so the closed box is as wide as its open list */
.hk-addm :deep(.op), .hk-addm :deep(.op-btn), .hk-addm :deep(.op-input) { width: 100%; max-width: none; }
.hk-add-cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); gap: 24px; align-items: start; }
/* The fixed row above Staff and Properties: always one line high, never wraps */
.hk-line { display: flex; align-items: center; gap: 6px; height: 36px; margin-bottom: 6px; overflow: hidden; white-space: nowrap; }
.hk-face-btn { position: relative; flex: none; padding: 0; border: 0; background: transparent; border-radius: 50%; cursor: pointer; }
.hk-x { position: absolute; inset: 0; display: none; align-items: center; justify-content: center; border-radius: 50%; background: rgba(0, 0, 0, .55); color: #fff; font-size: 16px; font-weight: 700; }
.hk-face-btn:hover .hk-x, .hk-face-btn:focus-visible .hk-x { display: flex; }
.hk-chip { display: inline-flex; align-items: center; gap: 4px; min-width: 0; padding: 4px 4px 4px 10px; border: 1px solid var(--border); border-radius: 999px;
  background: var(--head); font-size: 13px; font-weight: 500; }
.hk-chip-t { max-width: 150px; overflow: hidden; text-overflow: ellipsis; }
.hk-chip button { width: 22px; height: 22px; border: 0; border-radius: 50%; background: transparent; color: var(--text-2); font-size: 16px; line-height: 1; cursor: pointer; }
.hk-chip button:hover { background: var(--border); color: var(--text); }
.hk-cal { border: 1px solid var(--border); border-radius: 10px; padding: 12px; }
.hk-cal-bar { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
.hk-cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; }
.hk-cal-w { text-align: center; font-size: 11.5px; font-weight: 600; color: var(--text-2); padding-bottom: 2px; }
.hk-cal-d { height: 46px; border: 1px solid transparent; border-radius: 8px; background: transparent; color: var(--text); font: inherit; font-size: 13px; cursor: pointer; }
.hk-cal-d:hover { border-color: var(--border); }
.hk-cal-d.today { border-color: var(--accent); }
.hk-cal-d.past { color: var(--muted); }
.hk-cal-d.on { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 600; }
.hk-cal-quick { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 10px; }
@media (max-width: 860px) { .hk-add-cols { grid-template-columns: 1fr; gap: 0; } }
.hk-row { display: flex; gap: 8px; align-items: center; margin-bottom: 8px; }
.hk-prop { flex: 2; min-width: 0; }
.hk-shift { flex: 1; min-width: 0; }
.hk-add { margin: 4px 0 14px; }
.hk-also { margin-top: 6px; }
.hk-ticks { display: flex; flex-wrap: wrap; gap: 6px; }
.hk-tick { display: inline-flex; align-items: center; gap: 6px; padding: 5px 9px; border: 1px solid var(--border); border-radius: 8px; cursor: pointer; font-size: 13px; }
.hk-tick:has(input:checked) { border-color: var(--accent); background: var(--accent-soft); }
@media (max-width: 640px) {
  .hk-row { flex-wrap: wrap; }
  .hk-prop { flex-basis: 100%; }
  .hk-cal-d { height: 40px; }
  .hk-mday { min-height: 72px; padding: 6px; }
  .hk-faces { grid-template-columns: repeat(2, 24px); gap: 4px; }
  .hk-mclean { display: none; }
  .hk-mtop .hk-dcount { display: none; }
  /* Phone: no hover card; a tap opens the day popup */
  .hk-pop { display: none; }
}
/* ---- Today and Plan (1 Dec 2026 redesign): same page pattern as the rest of the PMS ---- */
.hk-today { display: flex; flex-direction: column; font-size: 14px; }
.hk-t-bar { align-items: center; gap: 8px; }
.hk-t-bar .btn { height: 2.25rem; font-size: 14px; }
/* 8 Dec 2026 (Khairul): fixed width (fits "Wed 30 Dec 2026" plus the Today tag), so the arrows and search don't move between days */
.hk-t-date { display: inline-flex; align-items: center; gap: 8px; width: 17rem; max-width: calc(100vw - 7rem); flex: none; justify-content: center; padding: 0 0.875rem; height: 2.25rem; border: 1px solid var(--accent); border-radius: 0.625rem; background: var(--accent-soft); color: var(--accent); font: inherit; font-size: 14px; white-space: nowrap; cursor: pointer; transition: box-shadow .15s ease; }
.hk-t-date:hover { box-shadow: 0 0 0 3px var(--accent-soft); }
/* Day picker: Month and Year tabs (2 Dec 2026) */
.hk-dp { position: relative; display: inline-flex; align-items: center; gap: 6px; }
.hk-dp-step { width: 2.25rem; padding: 0 !important; font-size: 18px !important; }
.hk-dp-caret { font-size: 11px; transition: transform .2s ease; }
.hk-dp-caret.on { transform: rotate(180deg); }
.hk-dp-pop { position: absolute; top: calc(100% + 6px); left: 0; z-index: 30; width: 300px; padding: 12px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface, #fff);
  box-shadow: 0 10px 30px rgba(0,0,0,.12); animation: hkDpIn .15s ease; }
@keyframes hkDpIn { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
/* 8 Dec 2026 (Khairul): same look as the Booking Form calendar (BookedDateField.vue) */
.hk-dp-bar { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; font-size: 15px; }
.hk-dp-nav { width: 30px; height: 30px; padding: 0; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); color: var(--text); font: inherit; font-size: 18px; line-height: 1; cursor: pointer; }
.hk-dp-nav:hover { border-color: var(--accent); color: var(--accent); }
.hk-dp-title { border: 0; background: none; font: inherit; font-size: 15px; font-weight: 700; color: var(--text); padding: 4px 8px; border-radius: 6px; }
button.hk-dp-title { cursor: pointer; } button.hk-dp-title:hover { background: var(--accent-soft); color: var(--accent); }
.hk-dp-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 3px; user-select: none; }
.hk-dp-w { text-align: center; font-size: 11px; font-weight: 600; color: var(--muted); padding: 2px 0 4px; }
.hk-dp-d, .hk-dp-m { border: 1px solid transparent; border-radius: 8px; background: none; font: inherit; color: var(--text); cursor: pointer; }
.hk-dp-d { height: 34px; font-size: 13px; }
.hk-dp-months { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
.hk-dp-m { height: 44px; font-size: 14px; }
.hk-dp-d:hover, .hk-dp-m:hover { background: var(--accent-soft); color: var(--accent); }
.hk-dp-d.out { color: var(--muted); opacity: .6; }
.hk-dp-d.today, .hk-dp-m.today { border-color: var(--border); font-weight: 700; }
.hk-dp-d.on, .hk-dp-m.on { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 700; opacity: 1; }
.hk-dp-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--line); }
.hk-dp-link { padding: 0; border: 0; background: none; font: inherit; font-size: 13px; font-weight: 600; color: var(--accent); cursor: pointer; }
@media (prefers-reduced-motion: reduce) { .hk-dp-pop { animation: none; } .hk-dp-caret { transition: none; } }
.hk-t-date .pill { background: var(--surface); }
.hk-t-bar .hk-dsearch { width: 16rem; max-width: 100%; }
.hk-t-add { margin-left: auto; }
.hk-t-kpis { margin-top: 0.25rem; }
.hk-t-filters { margin-bottom: 1rem; }
.hk-today .card { margin-bottom: 1rem; }
.hk-t-key { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.hk-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: #B4B9C2; flex: none; }
.hk-dot.ok { background: var(--green); } .hk-dot.late { background: var(--amber); } .hk-dot.x { background: var(--red); } .hk-dot.no { background: #B4B9C2; }
.hk-t-table td { vertical-align: top; }
.hk-t-table tr.gap td { background: var(--red-soft); }
.hk-t-prop b { display: block; }
.hk-t-prop .hk-t-n { display: block; color: var(--muted); font-size: 12px; }
.hk-t-prop .pill { display: inline-block; margin-top: 4px; }
.hk-t-act { text-align: right; white-space: nowrap; width: 1%; }
.hk-w { display: inline-flex; align-items: center; gap: 6px; margin: 0 12px 4px 0; white-space: nowrap; vertical-align: top; }
.hk-more-btn { height: 26px; padding: 0 10px; border: 1px solid var(--border); border-radius: 999px; background: var(--chip); color: var(--text-2); font: inherit; font-size: 12.5px; font-weight: 500; cursor: pointer; vertical-align: top; }
.hk-more-btn:hover { border-color: var(--accent); color: var(--accent); }
.hk-w-name { display: inline-flex; align-items: center; gap: 6px; padding: 0; border: 0; background: none; font: inherit; color: var(--text); cursor: pointer; text-align: left; }
.hk-w-name:hover span, .hk-w-name:hover b { color: var(--accent); }
.hk-w-sub { color: var(--muted); font-size: 12px; }
.hk-t-note { margin: 0.75rem 0 0; color: var(--muted); font-size: 12px; }
.hk-clock { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; min-width: 0; }
.hk-clock-top { display: flex; flex-wrap: wrap; gap: 4px; }
.hk-clock-top .pill { white-space: nowrap; }
.hk-clock-at { max-width: 100%; font-size: 12px; color: var(--text-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hk-sp-tw { margin-bottom: 4px; }
.hk-sp-left { margin-right: auto; }
.hk-dayhead { padding: 0; border: 0; background: none; font: inherit; font-weight: 600; color: var(--text); cursor: pointer; }
.hk-dayhead:hover { color: var(--accent); text-decoration: underline; }
.hk-todaytag { margin-left: 4px; font-size: 10px; padding: 0 6px; }
.hk-foot { text-align: center; }
.hk-grid tfoot td { font-weight: 600; background: var(--hover); border-top: 1px solid var(--border); }
.hk-grid tfoot tr:first-child td { border-bottom: 1px solid var(--line); }
@media (max-width: 760px) {
  .hk-t-bar .hk-dsearch { width: 100%; order: 9; }
  .hk-t-add { margin-left: 0; flex: 1; }
  .hk-t-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .hk-t-table, .hk-t-table tbody { display: block; }
  .hk-t-table thead { display: none; }
  .hk-t-table tr { display: flex; flex-direction: column; gap: 8px; padding: 12px 0; border-bottom: 1px solid var(--line); }
  .hk-t-table td { display: block; padding: 0 14px; border: 0; background: transparent; text-align: left; }
  .hk-t-table tr.gap td { background: transparent; }
  .hk-t-table tr.gap { background: var(--red-soft); }
  .hk-t-table td[data-label]:not(.hk-t-prop)::before { content: attr(data-label); display: block; margin-bottom: 3px; font-size: 12px; color: var(--muted); }
  .hk-t-act { width: auto; text-align: left; }
  .hk-t-act .btn { width: 100%; }
  .hk-w { white-space: normal; }
}

/* Today as cards (1 Dec 2026): one card per property, staff as chips; Staff view = one row per person */
.hk-t-seg { margin-left: auto; }
.hk-t-seg + .hk-t-add { margin-left: 0; }
.hk-t-filters { align-items: center; }
.hk-t-filters .hk-t-key { margin-left: auto; }
.hk-sm { height: 2rem !important; padding: 0 0.75rem !important; font-size: 13px !important; }
.hk-cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.75rem; margin-bottom: 1rem; }
.hk-pc { display: flex; flex-direction: column; gap: 10px; padding: 0.875rem 1rem; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); min-width: 0; }
.hk-pc.gap { background: var(--red-soft); border-color: color-mix(in srgb, var(--red) 40%, var(--border)); }
.hk-pc.w2 { grid-column: span 2; } .hk-pc.w3 { grid-column: 1 / -1; }
.hk-pc-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
.hk-pc-head b { font-size: 15px; }
.hk-pc-ppl { display: flex; flex-wrap: wrap; gap: 6px; flex: 1; align-content: flex-start; }
.hk-ch { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 10px 0 3px; border: 0; border-radius: 999px; background: var(--chip); color: var(--text); font: inherit; font-size: 13px; cursor: pointer; }
.hk-ch:hover { background: var(--accent-soft); color: var(--accent); }
.hk-ch small { color: var(--muted); font-size: 11.5px; }
.hk-ch-av { position: relative; display: inline-flex; flex: none; }
.hk-ch-av .hk-dot { position: absolute; right: -2px; bottom: -2px; width: 9px; height: 9px; border: 1.5px solid var(--surface); }
.hk-pc-foot { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding-top: 8px; border-top: 1px solid var(--line); }
.hk-pc.gap .hk-pc-foot { border-color: color-mix(in srgb, var(--red) 25%, var(--border)); }
.hk-pc-foot .btn { height: 2rem; }
.hk-sv-list { border-top: 1px solid var(--line); }
.hk-sr { display: grid; grid-template-columns: 17rem 12rem minmax(0, 1fr); gap: 14px; align-items: start; padding: 12px 0; border-bottom: 1px solid var(--line); }
.hk-sr:last-child { border-bottom: 0; }
.hk-sr-who { display: flex; align-items: center; gap: 10px; padding: 0; border: 0; background: none; font: inherit; color: var(--text); text-align: left; cursor: pointer; }
.hk-sr-who b { display: block; }
.hk-sr-who:hover b { color: var(--accent); }
.hk-sr-meta { display: block; font-size: 12px; color: var(--muted); }
.hk-sr .hk-clock { justify-self: start; }
.hk-sr-props { display: flex; flex-wrap: wrap; gap: 6px; }
.hk-pp { display: inline-flex; align-items: center; height: 26px; padding: 0 10px; border-radius: 999px; background: var(--chip); font-size: 12.5px; }
.hk-pp.part { background: var(--amber-soft); color: var(--amber); }
.hk-pp small { margin-left: 5px; opacity: .8; }
@media (max-width: 1100px) { .hk-cards { grid-template-columns: repeat(2, minmax(0, 1fr)); } .hk-pc.w3 { grid-column: span 2; } }
@media (max-width: 760px) {
  .hk-cards { grid-template-columns: minmax(0, 1fr); } .hk-pc.w2, .hk-pc.w3 { grid-column: 1 / -1; }
  .hk-t-seg { margin-left: 0; }
  .hk-sr { grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .hk-t-filters .hk-t-key { margin-left: 0; }
}

/* Today cards: open a card to see its units and who covers each */
.hk-pc.open { grid-column: 1 / -1; border-color: var(--accent); }
.hk-pc-t { flex: 1; min-width: 0; }
.hk-pc-sub { display: block; font-size: 12px; color: var(--muted); }
.hk-pc-cv { flex: none; width: 1.75rem; height: 1.75rem; border: 1px solid var(--border); border-radius: 0.5rem; background: var(--surface); color: var(--text-2); font-size: 14px; line-height: 1; cursor: pointer; }
.hk-pc-cv:hover, .hk-pc.open .hk-pc-cv { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); }
.hk-pc-units { margin: 0 -1rem; border-top: 1px solid var(--border); }
.hk-pc-units .table td { vertical-align: top; padding: 0.5rem 1rem; }
.hk-pc-units .table th { padding: 0.5rem 1rem; }
.hk-pu-u { width: 9.5rem; font-weight: 600; white-space: nowrap; }
.hk-pu { display: inline-flex; align-items: center; gap: 6px; height: 1.75rem; margin: 0 6px 4px 0; padding: 0 10px 0 3px; border: 0; border-radius: 999px; background: var(--chip); color: var(--text); font: inherit; font-size: 12.5px; cursor: pointer; }
.hk-pu.spec { background: var(--amber-soft); color: var(--amber); }
.hk-pu:hover { background: var(--accent-soft); color: var(--accent); }
.hk-gapnote { color: var(--red); font-size: 12.5px; }
.hk-pu-leg { display: flex; flex-wrap: wrap; gap: 14px; padding: 8px 1rem 0; font-size: 12px; color: var(--muted); }
.hk-pu-leg span { display: inline-flex; align-items: center; gap: 6px; }
.hk-sw { display: inline-block; width: 12px; height: 12px; border-radius: 4px; background: var(--chip); border: 1px solid var(--border); }
.hk-sw.spec { background: var(--amber-soft); border-color: var(--amber); }
@media (max-width: 760px) { .hk-pc-units .table thead { display: none; } .hk-pc-units .table td { display: block; } .hk-pu-u { width: auto; padding-bottom: 0 !important; } }

/* Today tiles + detail panel (1 Dec 2026): small tile per property, its panel opens below */
.hk-tiles-h { display: flex; align-items: baseline; gap: 0.625rem; margin: 1.25rem 0 0.625rem; padding-top: 1rem; border-top: 1px solid var(--border); font-size: 0.875rem; color: var(--text-2); }
.hk-tiles-h b { color: var(--text); font-weight: 600; }
.hk-tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(13.5rem, 1fr)); gap: 0.75rem; margin-bottom: 0.75rem; }
.hk-tile { display: flex; flex-direction: column; gap: 8px; min-width: 0; padding: 0.75rem 0.875rem; text-align: left; font: inherit; color: var(--text); background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); cursor: pointer; transition: border-color var(--fast), background var(--fast); }
.hk-tile:hover { border-color: var(--accent); background: var(--accent-soft); }
.hk-tile.gap { background: var(--red-soft); border-color: color-mix(in srgb, var(--red) 40%, var(--border)); }
.hk-tile.on { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); background: var(--accent-soft); }
.hk-tile-name { font-weight: 700; font-size: 14px; line-height: 1.25; }
.hk-tile-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.hk-tile-u { font-size: 12px; color: var(--muted); }
.hk-tile-foot { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 12.5px; }
.hk-tile-cv { margin-left: auto; color: var(--text-2); }
.hk-pd { grid-column: 1 / -1; background: var(--surface); border: 1px solid var(--accent); border-radius: var(--radius); overflow: hidden; }
.hk-pd-head { display: flex; align-items: flex-start; gap: 10px; padding: 0.875rem 1rem 0.5rem; }
.hk-pd-head b { font-size: 16px; }
.hk-pd-ppl { padding: 0 1rem 0.75rem; }
.hk-pd .hk-pc-units { margin: 0; }
.hk-pd-cap { display: grid; gap: 8px; padding: 0.75rem 1rem; border-top: 1px solid var(--border); }
.hk-cap-slots, .hk-cap-edit { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.hk-cap-lbl { font-size: 13px; font-weight: 600; color: var(--text-2); }
.hk-cap-sel { width: 150px; height: 2rem; padding-top: 0; padding-bottom: 0; }
.hk-cap-num { width: 80px; height: 2rem; }
.hk-pd-bar { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 0.75rem 1rem; border-top: 1px solid var(--border); background: var(--head); }
.hk-pd-bar .hk-pu-leg { padding: 0; margin-right: auto; }
.hk-pd-bar .btn { height: 2rem; }
.hk-pu-scroll { max-height: 22rem; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
.hk-pu-scroll .table th { position: sticky; top: 0; z-index: 1; }
.hk-pu-more { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 0.625rem 1rem; border-top: 1px solid var(--line); font-size: 12.5px; color: var(--muted); }
.hk-pu-more span { margin-right: auto; }
</style>
