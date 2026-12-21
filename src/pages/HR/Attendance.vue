<template>
  <main class="content">
    <div class="loading-bar" v-show="loading"></div>
    <!-- 2 Dec 2026 redesign (Crane): one clean header, tabs underneath, every filter and button on the same line and height.
         New Working days tab (AttendanceWorkDays.vue): working days and hours per department or person, from a date. -->
    <div class="page-head at-head">
      <div>
        <h1>Attendance</h1>
        <div class="sub">Clock-ins from the Widebed Attendance app. HR and Directors only.</div>
      </div>
      <button class="btn btn-primary" type="button" v-if="tab === 'records'" :disabled="loading || exporting || !peopleCount" @click="exportXlsx()">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>
        {{ exporting ? 'Exporting…' : 'Export to Excel' }}</button>
      <button class="btn btn-primary" type="button" v-if="tab === 'settings'" :disabled="busy" @click="saveSettings()">{{ busy ? 'Saving…' : 'Save settings' }}</button>
    </div>

    <div class="tabs at-tabs" role="tablist">
      <button type="button" role="tab" :aria-selected="String(tab === 'records')" :class="{ on: tab === 'records' }" @click="tab = 'records'">Records</button>
      <button type="button" role="tab" :aria-selected="String(tab === 'workdays')" :class="{ on: tab === 'workdays' }" @click="tab = 'workdays'">Working days</button>
      <button type="button" role="tab" :aria-selected="String(tab === 'holidays')" :class="{ on: tab === 'holidays' }" @click="tab = 'holidays'">Public holidays</button>
      <button type="button" role="tab" :aria-selected="String(tab === 'settings')" :class="{ on: tab === 'settings' }" @click="tab = 'settings'">Office settings</button>
      <button type="button" role="tab" :aria-selected="String(tab === 'champion')" :class="{ on: tab === 'champion' }" @click="tab = 'champion'">Monthly Champion</button>
      <!-- Leave requests and leave days have their own page (26 Nov 2026) -->
      <router-link class="at-tab-link" to="/HR/leave">Leave requests
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8"/></svg></router-link>
    </div>
    <div class="notice error" v-if="error">{{ error }}</div>
    <div class="notice ok" v-if="okMsg">{{ okMsg }}</div>


    <!-- ================= Records ================= -->
    <template v-if="tab === 'records'">
      <!-- Filters: one row, label above each, all the same height -->
      <div class="card at-filters">
        <!-- 3 Dec 2026 (Khairul): order Name, Department, Status, Period. The Name box searches name or position
             (the old multi-pick Name list is gone). Period: one button; its panel has quick picks and a custom range. -->
        <label class="at-f at-f-search"><span class="at-lbl">Name</span>
          <input class="input" type="search" v-model.trim="search" placeholder="Search name or position" aria-label="Search by name or position"></label>
        <div class="at-f at-f-dept"><span class="at-lbl">Department</span><OptionPicker v-model="deptFilter" :options="deptOptions" label="Department" /></div>
        <div class="at-f at-f-status"><span class="at-lbl">Status</span><OptionPicker v-model="statusFilter" :options="STATUS_FILTERS" label="Status" /></div>
        <div class="at-f at-f-period" ref="period">
          <span class="at-lbl">Period</span>
          <button type="button" class="select op-btn at-per-btn" aria-haspopup="dialog" :aria-expanded="String(perOpen)" @click="togglePeriod">
            <b>{{ quickLabel }}</b><span class="at-per-range">{{ rangeShort }}</span>
          </button>
          <div class="at-per-pop" :class="{ left: perLeft }" v-if="perOpen" role="menu" aria-label="Choose period">
            <button type="button" role="menuitemradio" class="at-per-item" v-for="q in QUICKS" :key="q.value" :class="{ on: quick === q.value }" :aria-checked="String(quick === q.value)" @click="setQuick(q.value)">
              <span>{{ q.label }}</span><small>{{ quickHint(q.value) }}</small>
            </button>
            <div class="at-per-sep"></div>
            <button type="button" role="menuitemradio" class="at-per-item" :class="{ on: !quick || custom }" :aria-checked="String(!quick)" :aria-expanded="String(custom)" @click="custom = !custom">
              <span>Custom range…</span>
            </button>
            <div class="at-per-custom" v-if="custom">
              <label><span class="at-lbl">From</span><DateInput v-model="dFrom" :max="dTo" /></label>
              <label><span class="at-lbl">To</span><DateInput v-model="dTo" :min="dFrom" /></label>
              <button type="button" class="btn btn-sm btn-primary" :disabled="!draftDays" @click="applyRange">Apply</button>
            </div>
          </div>
        </div>
      </div>

      <!-- 21 Dec 2026: Hours worked removed; Absent and No clock-out split into their own cards. -->
      <div class="kpis">
        <div class="kpi"><div class="label">Days present</div><div class="value">{{ totals.present }}</div><div class="hint">days with a clock-in</div></div>
        <div class="kpi"><div class="label">Late arrivals</div><div class="value" :class="{ alert: totals.late }">{{ totals.late }}</div><div class="hint">after each person's own late time</div></div>
        <div class="kpi"><div class="label">No clock-out</div><div class="value" :class="{ alert: totals.noClockOut }">{{ totals.noClockOut }}</div><div class="hint">clocked in, never clocked out</div></div>
        <div class="kpi"><div class="label">Absent</div><div class="value" :class="{ alert: totals.absent }">{{ totals.absent }}</div><div class="hint">working day, no clock-in, no leave</div></div>
      </div>

      <!-- Daily Report: the payroll sheet's columns (CLOCK_IN_PAYROLL.xlsx). The Excel export keeps the payroll sheet's own look. -->
      <section class="card at-card" :class="{ 'at-full': full }">
        <div class="at-card-head">
          <div>
            <h2>Daily report</h2>
            <span class="muted">{{ `${rangeText} · ${peopleCount} ${peopleCount === 1 ? 'person' : 'people'}` }}</span>
          </div>
          <div class="at-card-tools">
            <label class="check at-inline"><input type="checkbox" v-model="hideRest"><span>Hide rest days and holidays</span></label>
            <button type="button" class="btn btn-sm" v-if="search || statusFilter || deptFilter" @click="search = ''; statusFilter = ''; deptFilter = ''">Clear filters</button>
            <button type="button" class="btn btn-sm" @click="openAll">Open all</button>
            <button type="button" class="btn btn-sm" @click="opened = []">Close all</button>
            <button type="button" class="btn btn-sm at-ico" @click="full = !full" :aria-pressed="String(full)" :aria-label="full ? 'Exit full screen' : 'Full screen'" :title="full ? 'Exit full screen (Esc)' : 'Full screen'">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path v-if="!full" d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><path v-else d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg></button>
          </div>
        </div>
        <div class="table-wrap at-wrap">
          <table class="table hover-rows at-table">
            <!-- Fixed column widths, so opening a person's days doesn't make the columns jump (12 Nov 2026).
                 3 Dec 2026 (Khairul): no sideways scroll. Position and days worked sit under the name, each day's date sits in the
                 Name column, Absent and Leave share one column; Clock in -> out takes the rest. -->
            <colgroup>
              <col class="c-name"><col><col class="c-work"><col class="c-late"><col class="c-abs">
              <col class="c-status"><col class="c-act">
            </colgroup>
            <thead>
              <tr>
                <th>Name</th>
                <th>Clock in → out</th>
                <th class="num">Work (min)</th><th class="num">Late (min)</th><th class="num" title="Absent days / leave days">Absent / leave</th><th>Status</th><th></th>
              </tr>
            </thead>
            <tbody v-for="g in report.groups" :key="g.title">
              <tr class="at-group"><td :colspan="7"><span class="at-group-name">{{ g.title }}</span></td></tr>
              <template v-for="p in g.people" :key="p.uid">
                <!-- person summary -->
                <tr class="at-person m-row" :class="{ 'at-open': isOpen(p.uid) }" @click="toggle(p.uid)">
                  <td class="at-who"><button type="button" class="at-caret" :class="{ open: isOpen(p.uid) }" :aria-expanded="String(isOpen(p.uid))" :aria-label="`Show days for ${p.name}`"
                    @click.stop="toggle(p.uid)"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button><b>{{ p.name }}</b>
                    <span class="at-who-sub">{{ `${p.position ? p.position + ' · ' : ''}${sumOf(p).worked} day${sumOf(p).worked === 1 ? '' : 's'} worked` }}</span></td>
                  <td><div class="at-pills">
                    <span class="pill amber" v-if="sumOf(p).late">{{ `${sumOf(p).late} late` }}</span>
                    <span class="pill blue" v-if="sumOf(p).offsite">{{ `${sumOf(p).offsite} off-site` }}</span>
                    <span class="pill red" v-if="sumOf(p).missing">{{ `${sumOf(p).missing} missing clock-out` }}</span>
                    <!-- 1.9.0: hours per place over these dates (when they checked in anywhere) -->
                    <span class="pill grey" v-for="pl in p.totals.places" :key="pl.label" :title="`${pl.label}: ${duration(pl.minutes)} over these dates`">{{ placeHoursShort([pl]) }}</span>
                  </div></td>
                  <td class="num"><b>{{ p.totals.work }}</b></td><td class="num"><b>{{ p.totals.late }}</b></td><td class="num"><b>{{ `${p.totals.absent} / ${fmtDays(p.totals.leave, true)}` }}</b></td>
                  <td><div class="at-pills">
                    <span class="pill green" v-if="sumOf(p).normal">{{ `${sumOf(p).normal} normal` }}</span>
                    <span class="pill amber" v-if="sumOf(p).short">{{ `${sumOf(p).short} short` }}</span>
                    <span class="pill blue" v-if="p.totals.leave">{{ `${fmtDays(p.totals.leave)} leave` }}</span>
                  </div></td>
                  <td></td>
                  <!-- 3 Dec 2026 (Khairul): phone card; late, absent and the rest show only when there is something to flag -->
                  <td class="ct-m"><div class="mc-body">
                    <div class="mc-top"><span class="mc-title">{{ p.name }}</span><span class="mc-tags"><span class="pill green" v-if="sumOf(p).normal">{{ `${sumOf(p).normal} normal` }}</span><span class="pill amber" v-if="sumOf(p).short">{{ `${sumOf(p).short} short` }}</span></span></div>
                    <div class="mc-sub">{{ `${p.position ? p.position + ' · ' : ''}${sumOf(p).worked} day${sumOf(p).worked === 1 ? '' : 's'} worked` }}</div>
                    <template v-if="from === to">
                      <template v-for="row in daysOf(p)" :key="'m' + row.key">
                        <div class="mc-sub" v-for="(x, k) in (row.pairs || [])" :key="k">{{ `${x.inTime || '—'} to ${x.outTime || '—'}` }}</div>
                      </template>
                    </template>
                    <div class="mc-sub">{{ `Work ${p.totals.work || 0} min` }}</div>
                    <div class="at-hours" v-if="p.totals.places && p.totals.places.length"><span class="pill grey" v-for="pl in p.totals.places" :key="pl.label">{{ placeHoursShort([pl]) }}</span></div>
                    <div class="at-m-flags" v-if="p.totals.late || p.totals.absent || p.totals.leave || sumOf(p).offsite || sumOf(p).missing">
                      <span class="pill amber" v-if="p.totals.late">{{ `Late ${p.totals.late} min` }}</span>
                      <span class="pill red" v-if="p.totals.absent">{{ `${p.totals.absent} absent` }}</span>
                      <span class="pill red" v-if="sumOf(p).missing">{{ `${sumOf(p).missing} missing clock-out` }}</span>
                      <span class="pill blue" v-if="sumOf(p).offsite">{{ `${sumOf(p).offsite} off-site` }}</span>
                      <span class="pill blue" v-if="p.totals.leave">{{ `${fmtDays(p.totals.leave)} leave` }}</span>
                    </div>
                  </div></td>
                </tr>
                <!-- that person's days -->
                <template v-if="isOpen(p.uid)">
                  <tr v-for="row in daysOf(p)" :key="p.uid + row.key" class="at-day m-row" :class="{ 'at-today': row.key === today }">
                    <td class="nowrap at-day-date" :class="{ 'at-red-text': row.type === 'span' }">{{ row.date }}</td>
                    <td v-if="row.type === 'span'" colspan="5"><span class="pill grey">{{ row.text }}</span></td>
                    <template v-else>
                      <td>
                        <!-- flex goes on this div, not the <td>: a flex <td> stops being a table cell (short cell, white gap below) -->
                        <div class="at-pairs">
                        <span v-if="row.type === 'absent'" class="pill red">Absent</span>
                        <span v-if="row.type === 'leave'" class="pill blue">{{ row.status }}</span>
                        <span v-for="(x, k) in (row.pairs || [])" :key="k" class="at-pair">
                          <span class="nowrap">{{ `${x.inTime || '—'} → ${x.outTime || '—'}` }}</span>
                          <!-- Where (Draft 0.61): WIDEBED / a property, or Off-site with the address; an off-site one opens the spot on the map -->
                          <small class="at-place" v-if="x.inPlace || x.outPlace">
                            <a v-if="x.inOff && x.inMap" class="link" :href="x.inMap" target="_blank" rel="noopener" title="Open the spot on Google Maps">{{ x.inPlace }}</a><template v-else>{{ x.inPlace || '—' }}</template>
                            <template v-if="x.outTime && x.outPlace !== x.inPlace"> → <a v-if="x.outOff && x.outMap" class="link" :href="x.outMap" target="_blank" rel="noopener" title="Open the spot on Google Maps">{{ x.outPlace }}</a><template v-else>{{ x.outPlace || '—' }}</template></template>
                          </small>
                          <!-- 1.9.0: check-ins between clock-in and clock-out: hours at each place, biggest first; the button opens the day's stops -->
                          <span class="at-hours" v-if="x.places && x.places.length">
                            <span v-for="pl in x.places" :key="pl.label" :class="placePill(pl.label)">{{ placeHoursShort([pl]) }}</span>
                            <button type="button" class="at-stops-btn" :aria-expanded="String(stopsOpen(p.uid + row.key + k))" @click.stop="toggleStops(p.uid + row.key + k)">{{ `${x.stops.length - 1} check-in${x.stops.length === 2 ? '' : 's'} ${stopsOpen(p.uid + row.key + k) ? '▾' : '▸'}` }}</button>
                          </span>
                          <span class="at-stops" v-if="x.places && x.places.length && stopsOpen(p.uid + row.key + k)">
                            <template v-for="(s, j) in x.stops" :key="j"><span class="muted">{{ clock(s.at) }}</span><span>{{ s.checkIn ? 'Check in' : 'Clock in' }}</span><span><b><a v-if="s.map" class="link" :href="s.map" target="_blank" rel="noopener" @click.stop title="Open the spot on Google Maps">{{ s.label }}</a><template v-else>{{ s.label }}</template></b><span class="muted" v-if="s.detail">{{ ` · ${s.detail}` }}</span></span><span class="num">{{ duration(s.minutes) || '0h 00m' }}</span></template>
                            <template v-if="x.outTime"><span class="muted">{{ clock(x.rec.clockOut) }}</span><span>Clock out</span><span>{{ x.outPlace }}</span><span class="num muted">{{ `total ${duration(x.stops.reduce((t, s) => t + s.minutes, 0)) || '0h 00m'}` }}</span></template>
                          </span>
                          <span v-if="x.inKind && x.inKind !== 'normal'" :class="resultPill(x.inKind)">{{ x.inResult }}</span>
                          <span v-if="x.outKind && x.outKind !== 'normal'" :class="resultPill(x.outKind)">{{ x.outResult }}</span>
                          <small class="at-fixed" v-if="x.edited" title="Corrected by HR / a Director">fixed</small>
                        </span>
                        </div>
                      </td>
                      <td class="num">{{ row.type === 'work' && row.workMin != null ? row.workMin : '' }}</td>
                      <td class="num">{{ row.lateMin != null ? row.lateMin : '' }}</td>
                      <td class="num">{{ row.absent || row.leave ? `${row.absent || 0} / ${row.leave || 0}` : '' }}</td>
                      <td><span v-if="row.status" :class="statusPill(row.statusKind)">{{ row.status }}</span>
                        <span v-if="row.leaveText" class="pill blue at-leave-pill">{{ row.leaveText }}</span></td>
                    </template>
                    <td class="at-act">
                      <button type="button" class="btn btn-sm" v-if="canFix(row)" @click="openFix(fixRow(row))"
                        :title="row.att && row.att.sessions[0].lateReason ? `Late reason: ${row.att.sessions[0].lateReason}` : ''">{{ row.att ? 'Fix' : 'Add' }}</button>
                      <small class="muted at-own" v-else-if="ownNoFix(row)" title="You can't correct your own attendance. Ask another HR person or a Director.">Your own: ask HR</small>
                    </td>
                    <!-- 3 Dec 2026: phone card for one day -->
                    <td class="ct-m"><div class="mc-body">
                      <div class="mc-top"><span class="mc-title" :class="{ 'at-red-text': row.type === 'span' }">{{ row.date }}</span><span class="mc-tags"><span v-if="row.type === 'span'" class="pill grey">{{ row.text }}</span><template v-else><span v-if="row.type === 'absent'" class="pill red">Absent</span><span v-else-if="row.status" :class="statusPill(row.statusKind)">{{ row.status }}</span><span v-if="row.leaveText" class="pill blue">{{ row.leaveText }}</span></template></span></div>
                      <template v-if="row.type !== 'span'">
                        <div class="mc-sub" v-for="(x, k) in (row.pairs || [])" :key="k">
                          {{ `${x.inTime || '—'} to ${x.outTime || '—'}` }}<small class="at-fixed" v-if="x.edited"> fixed</small>
                          <div v-if="x.inPlace || x.outPlace"><a v-if="x.inOff && x.inMap" class="link" :href="x.inMap" target="_blank" rel="noopener" @click.stop>{{ x.inPlace }}</a><template v-else>{{ x.inPlace || '—' }}</template><template v-if="x.outTime && x.outPlace !== x.inPlace"> to <a v-if="x.outOff && x.outMap" class="link" :href="x.outMap" target="_blank" rel="noopener" @click.stop>{{ x.outPlace }}</a><template v-else>{{ x.outPlace || '—' }}</template></template></div>
                          <!-- 1.9.0: hours per place and the stops, always open on a phone -->
                          <div class="at-hours" v-if="x.places && x.places.length"><span v-for="pl in x.places" :key="pl.label" :class="placePill(pl.label)">{{ placeHoursShort([pl]) }}</span></div>
                          <span class="at-stops" v-if="x.places && x.places.length">
                            <template v-for="(s, j) in x.stops" :key="j"><span class="muted">{{ clock(s.at) }}</span><span>{{ s.checkIn ? 'Check in' : 'Clock in' }}</span><span><b><a v-if="s.map" class="link" :href="s.map" target="_blank" rel="noopener" @click.stop title="Open the spot on Google Maps">{{ s.label }}</a><template v-else>{{ s.label }}</template></b><span class="muted" v-if="s.detail">{{ ` · ${s.detail}` }}</span></span><span class="num">{{ duration(s.minutes) || '0h 00m' }}</span></template>
                            <template v-if="x.outTime"><span class="muted">{{ clock(x.rec.clockOut) }}</span><span>Clock out</span><span>{{ x.outPlace }}</span><span class="num muted">{{ `total ${duration(x.stops.reduce((t, s) => t + s.minutes, 0)) || '0h 00m'}` }}</span></template>
                          </span>
                          <div class="at-m-flags" v-if="(x.inKind && x.inKind !== 'normal') || (x.outKind && x.outKind !== 'normal')"><span v-if="x.inKind && x.inKind !== 'normal'" :class="resultPill(x.inKind)">{{ x.inResult }}</span><span v-if="x.outKind && x.outKind !== 'normal'" :class="resultPill(x.outKind)">{{ x.outResult }}</span></div>
                        </div>
                        <div class="mc-sub">{{ [row.type === 'work' && row.workMin != null ? `Work ${row.workMin} min` : '', row.lateMin ? `Late ${row.lateMin} min` : ''].filter(Boolean).join(' · ') }}</div>
                      </template>
                      <button type="button" class="btn btn-sm at-m-fix" v-if="canFix(row)" @click.stop="openFix(fixRow(row))">{{ row.att ? 'Fix' : 'Add' }}</button><small class="muted" v-else-if="ownNoFix(row)">Your own record: another HR person or a Director can fix it.</small>
                    </div></td>
                  </tr>
                </template>
              </template>
            </tbody>
            <tbody v-if="!loading && !report.groups.length"><tr><td colspan="7" class="muted">No staff match these filters.</td></tr></tbody>
          </table>
        </div>
        <!-- A short colour key; the full rules fold open underneath -->
        <div class="at-legend">
          <span><span class="pill green">Normal</span> {{ `the day's full hours or more` }}</span>
          <span><span class="pill amber">Short</span> less than that</span>
          <span><span class="pill red">Absent</span> working day, no clock-in, no leave</span>
          <span><span class="pill grey">Rest</span> from each person's working days</span>
          <span><span class="pill blue">Off-site</span> clocked or checked in away from every location</span>
          <span><b>Hours by place</b> each piece of time counts for the place where it started; travel counts for the place left. All places add up to Work (min).</span>
          <details class="at-how">
            <summary>How these are counted</summary>
            <p>Working days and hours come from the <b>Working days</b> tab: a person's own days first, then their department's, then the company default.
              <b>Normal</b> = worked at least that day's hours (start to end), so leaving a little early is fine then; <b>Short</b> = less.
              <b>Late</b> counts from that day's start once it is after that day's late time. Off-site = clocked in or out away from the office and the other locations.
              <b>Absent</b> = a working day with no clock-in and no approved leave, counted from each person's own start (join date in HR details, else their first clock-in),
              and never before {{ firstDay ? dateText(firstDay) : 'the first clock-in' }} (when the app started being used). Rest days are never absent; public holidays aren't either,
              for the staff the holiday is for. Leave = approved leave in days (a half day is 0.5). Hover Fix to see a late reason. You can't fix your own records.</p>
          </details>
        </div>
      </section>
    </template>

    <!-- ================= Working days (2 Dec 2026) ================= -->
    <AttendanceWorkDays v-if="tab === 'workdays'" :cfg="cfg" :staff="staff" :scheds="scheds" :holidays="allHolidays" :today="today"
      :dept-label="deptName" @saved="onWorkDaysSaved" @error="e => (error = e)" />

    <!-- ================= Holidays ================= -->
    <template v-if="tab === 'holidays'">
      <div class="at-two">
        <section class="card at-hol-list">
          <div class="at-card-head">
            <div><h2>Holidays</h2><span class="muted">{{ `${holidayList.length} in ${hYear}` }}</span></div>
            <label class="at-year"><span class="at-lbl">Year</span><select class="select" v-model="hYear" aria-label="Year"><option v-for="y in years" :key="y" :value="y">{{ y }}</option></select></label>
          </div>
          <div class="at-hol-row" v-for="h in holidayList" :key="h.date">
            <span class="at-hol-date"><b>{{ dateText(h.date) }}</b><small class="muted">{{ DAY_NAMES[weekday(h.date)] }}</small></span>
            <span class="at-hol-name">{{ h.name }}</span>
            <span><span class="pill" :class="h.exceptUids.length ? 'amber' : 'green'" :title="exceptNames(h)">{{ h.exceptUids.length ? `Everyone except ${h.exceptUids.length}` : 'Everyone' }}</span></span>
            <span class="at-hol-acts">
              <template v-if="removing === h.date">
                <button type="button" class="btn btn-sm btn-danger" :disabled="busy" @click="removeOne(h.date)">Remove</button>
                <button type="button" class="btn btn-sm" :disabled="busy" @click="removing = ''">Keep</button>
              </template>
              <template v-else>
                <button type="button" class="btn btn-sm" :disabled="busy" @click="editHoliday(h)">Edit</button>
                <button type="button" class="btn btn-sm" @click="removing = h.date">Remove</button>
              </template>
            </span>
          </div>
          <p class="empty" v-if="!holidayList.length">{{ `No holidays for ${hYear} yet.` }}</p>
          <p class="help at-pad">Staff can still clock in on a holiday; it's saved as Off day work and never counts as missing. For staff left out
            of a holiday it's a normal working day: late and absent count.</p>
        </section>

        <section class="card at-hol-form">
          <div class="at-card-head"><h2>{{ hEditing ? `Edit holiday · ${dateText(hEditing)}` : 'Add a holiday' }}</h2></div>
          <div class="at-pad">
          <form @submit.prevent="addOne()">
            <div class="grid-fields">
              <div class="field"><label for="hDate" class="req">Date</label><DateInput id="hDate" v-model="hDate" required :disabled="!!hEditing" /></div>
              <div class="field"><label for="hName">Name</label><input id="hName" class="input" type="text" maxlength="80" v-model="hName" placeholder="Deepavali"></div>
            </div>
            <!-- Who gets this holiday (Draft 0.59). Everyone ticked by default; the unticked are saved as exceptUids. -->
            <div class="field">
              <div class="at-who-head">
                <label>Who gets this holiday</label>
                <span>
                  <button type="button" class="btn btn-sm" @click="hExcept = []">Select all</button>
                  <button type="button" class="btn btn-sm" @click="hExcept = staff.map(s => s.uid)">Clear</button>
                </span>
              </div>
              <input class="input at-who-search" type="search" v-model="hSearch" placeholder="Search a name" aria-label="Search a name">
              <div class="at-who-list">
                <template v-for="g in holidayStaffGroups" :key="g.title">
                  <div class="at-who-dept">
                    <span>{{ g.title }}</span>
                    <button type="button" class="at-link" @click="toggleGroup(g)">{{ g.people.every(p => !hExcept.includes(p.uid)) ? 'Untick all' : 'Tick all' }}</button>
                  </div>
                  <label class="check at-who-person" v-for="p in g.people" :key="p.uid">
                    <input type="checkbox" :checked="!hExcept.includes(p.uid)" @change="toggleOne(p.uid)"><span>{{ p.name }}</span>
                  </label>
                </template>
                <p class="muted" v-if="!holidayStaffGroups.length">No staff match.</p>
              </div>
              <p class="help">{{ hTickedText }}</p>
            </div>
            <button class="btn btn-primary" type="submit" :disabled="busy || !hDate || hTicked === 0">{{ busy ? 'Saving…' : hEditing ? 'Save changes' : 'Add holiday' }}</button>
            <button class="btn" type="button" v-if="hEditing" :disabled="busy" @click="cancelEdit()">Cancel</button>
          </form>
          </div>
          <details class="at-paste">
            <summary>Paste a list instead</summary>
            <div class="field">
              <label for="hBulk">One per line <span class="muted">(2026-12-25 Christmas Day, or 25/12/2026 Christmas Day; for everyone, Edit to leave people out)</span></label>
              <textarea id="hBulk" class="input at-bulk" v-model="hBulk" placeholder="2026-12-25 Christmas Day"></textarea>
            </div>
            <p class="help" v-if="bulk.list.length || bulk.bad.length">{{ `${bulk.list.length} holiday${bulk.list.length === 1 ? '' : 's'} found` }}<span v-if="bulk.bad.length">{{ ` · ${bulk.bad.length} line${bulk.bad.length === 1 ? '' : 's'} not understood: ${bulk.bad.slice(0, 2).join(' / ')}` }}</span></p>
            <button class="btn" type="button" :disabled="busy || !bulk.list.length" @click="addBulk()">{{ busy ? 'Saving…' : `Add ${bulk.list.length || ''} holidays` }}</button>
          </details>
        </section>
      </div>
    </template>

    <!-- ================= Settings ================= -->
    <template v-if="tab === 'settings'">
      <!-- One form, so any Save saves everything. Working hours and days moved to the Working days tab (2 Dec 2026). -->
      <form class="at-two" @submit.prevent="saveSettings()">
        <div class="at-col">
          <section class="card">
            <div class="at-card-head"><h2>Main office</h2><span class="pill green">{{ `Recorded as ${MAIN_PLACE}` }}</span></div>
            <div class="at-pad at-grid2">
              <div class="field"><label for="sName" class="req">Office name</label><input id="sName" class="input" v-model="form.officeName" maxlength="80" required></div>
              <div class="field"><label for="sRad" class="req">Allowed distance (metres)</label><input id="sRad" class="input" type="number" min="50" max="2000" step="10" v-model.number="form.radiusM" required></div>
              <div class="field at-span2"><label for="sAddr">Address</label><input id="sAddr" class="input" v-model="form.address" maxlength="200"></div>
              <div class="field"><label for="sLat" class="req">Latitude</label><input id="sLat" class="input" type="number" step="0.000001" min="-90" max="90" v-model.number="form.lat" required></div>
              <div class="field"><label for="sLng" class="req">Longitude</label><input id="sLng" class="input" type="number" step="0.000001" min="-180" max="180" v-model.number="form.lng" required></div>
              <p class="help at-span2"><a class="link" :href="`https://www.google.com/maps?q=${form.lat},${form.lng}`" target="_blank" rel="noopener">Check this spot on Google Maps</a>
                · In Google Maps, right-click the office and click the numbers at the top to copy them.</p>
            </div>
          </section>
          <section class="card">
            <div class="at-card-head"><h2>In the app</h2></div>
            <div class="at-pad">
              <!-- Draft 1.14: leaveEnabled (missing = on) -->
              <label class="at-opt"><span><b>Leave</b><small>Staff can apply for leave and see the Leave tab in the app. Off hides both; leave already approved still counts. HR > Leave keeps working.</small></span>
                <input type="checkbox" v-model="form.leaveEnabled" aria-label="Leave in the attendance app"></label>
              <label class="at-opt"><span><b>Off-site clock-in and clock-out</b><small>Staff away from the office and the other locations (e.g. at a client) can still clock in and out; it's shown as Off-site with the address. Off: only inside a location's allowed distance.</small></span>
                <input type="checkbox" v-model="form.allowOffsite" aria-label="Allow off-site clock-in and clock-out"></label>
              <p class="at-moved">Working hours and days are now on the <button type="button" class="at-link" @click="tab = 'workdays'">Working days</button> tab: the company default, each department and each person.</p>
            </div>
          </section>
          <section class="card">
            <div class="at-card-head"><h2>Monthly Champion scoring</h2><button type="button" class="at-link" @click="tab = 'champion'">See the board</button></div>
            <div class="at-pad at-grid2">
              <div class="field"><label for="cMin" class="req">Working days to be ranked</label><input id="cMin" class="input" type="number" min="1" max="31" step="1" v-model.number="form.champMinDays" required></div>
              <div class="field"></div>
              <div class="field"><label for="cLate" class="req">Points off per late arrival</label><input id="cLate" class="input" type="number" min="0" max="1000" step="1" v-model.number="form.champLateMark" required></div>
              <div class="field"><label for="cAbsent" class="req">Points off per absence</label><input id="cAbsent" class="input" type="number" min="0" max="1000" step="1" v-model.number="form.champAbsentMark" required></div>
              <div class="field"><label for="cMissing" class="req">Points off per missing clock-out</label><input id="cMissing" class="input" type="number" min="0" max="1000" step="1" v-model.number="form.champMissingMark" required></div>
              <p class="help at-span2">Each counts as a share of that person's own working days (so a short month is never unfair), out of a score of 100. Approved leave never counts against it.</p>
            </div>
          </section>
        </div>

        <!-- Other locations (Draft 0.61): clocking in / out inside one is Normal and recorded with its name. -->
        <section class="card">
          <div class="at-card-head">
            <div><h2>Other locations</h2><span class="muted">Our properties. Clocking in inside one is Normal and recorded with its name; anywhere else is Off-site.</span></div>
            <span class="muted">{{ form.places.length }} of {{ MAX_PLACES }}</span>
          </div>
          <div class="at-pad">
        <div class="at-loc">
          <div class="at-loc-row">
            <span class="at-loc-name"><b>{{ MAIN_PLACE }}</b> <small class="muted">main office · edit on the left</small></span>
            <span class="pill green">{{ form.radiusM }} m</span>
          </div>
        </div>
        <div class="at-loc" :class="{ open: placeOpen === i }" v-for="(p, i) in form.places" :key="i">
          <div class="at-loc-row">
            <span class="at-loc-name"><b>{{ p.name || 'New location' }}</b></span>
            <span class="pill">{{ p.radiusM || '—' }} m</span>
            <button type="button" class="btn btn-sm" v-if="placeOpen !== i" :disabled="busy" @click="editPlace(i)">Edit</button>
          </div>
          <div class="at-loc-edit" v-if="placeOpen === i">
            <div class="grid-fields">
              <div class="field"><label :for="'pn' + i" class="req">Name</label><input :id="'pn' + i" class="input" v-model="p.name" maxlength="60" placeholder="Property name" required></div>
              <div class="field"><label :for="'pr' + i" class="req">Allowed distance (metres)</label><input :id="'pr' + i" class="input" type="number" min="50" max="2000" step="10" v-model.number="p.radiusM" required></div>
            </div>
            <div class="field"><label :for="'pa' + i">Address</label><input :id="'pa' + i" class="input" v-model="p.address" maxlength="200"></div>
            <div class="field">
              <label :for="'pp' + i">Paste the spot <span class="muted">(numbers copied from Google Maps, or a Google Maps link)</span></label>
              <input :id="'pp' + i" class="input" v-model="p.paste" placeholder="3.156812, 101.722188" @input="pasteSpot(p)">
              <span class="at-err" v-if="p.paste && !p.pasteOk">No numbers found in this. Short links (maps.app.goo.gl) don't have them: open the link, then copy the numbers.</span>
            </div>
            <div class="grid-fields">
              <div class="field"><label :for="'pla' + i" class="req">Latitude</label><input :id="'pla' + i" class="input" type="number" step="0.000001" min="-90" max="90" v-model.number="p.lat" required></div>
              <div class="field"><label :for="'pln' + i" class="req">Longitude</label><input :id="'pln' + i" class="input" type="number" step="0.000001" min="-180" max="180" v-model.number="p.lng" required></div>
            </div>
            <p class="help" v-if="p.lat !== '' && p.lng !== ''"><a class="link" :href="`https://www.google.com/maps?q=${p.lat},${p.lng}`" target="_blank" rel="noopener">Check this spot on Google Maps</a></p>
            <div class="at-loc-acts">
              <button class="btn btn-sm btn-primary" type="submit" :disabled="busy">{{ busy ? 'Saving…' : 'Save location' }}</button>
              <button class="btn btn-sm" type="button" :disabled="busy" @click="cancelPlace()">Cancel</button>
              <span class="grow"></span>
              <template v-if="placeRemoving === i">
                <span class="muted">Remove it?</span>
                <button class="btn btn-sm btn-danger" type="button" :disabled="busy" @click="removePlace(i)">Yes, remove</button>
                <button class="btn btn-sm" type="button" @click="placeRemoving = -1">No</button>
              </template>
              <button v-else class="btn btn-sm" type="button" :disabled="busy" @click="placeRemoving = i">Remove</button>
            </div>
          </div>
        </div>
        <p><button type="button" class="btn btn-sm" :disabled="busy || placeOpen >= 0 || form.places.length >= MAX_PLACES" @click="addPlace()">+ Add location</button></p>
          </div>
        </section>
      </form>
    </template>

    <!-- ================= Monthly Champion (21 Dec 2026) ================= -->
    <template v-if="tab === 'champion'">
      <div class="at-card-head champ-head" style="border:0; padding:0 0 14px;">
        <div>
          <h2 style="display:flex; align-items:center; gap:8px; font-size:1.25rem; margin:0;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color:var(--accent)" aria-hidden="true"><path d="M6 9H4a2 2 0 01-2-2V5h4M18 9h2a2 2 0 002-2V5h-4M6 5h12v5a6 6 0 01-12 0V5zM6 21h12M12 16v5"/></svg>
            Attendance Monthly Champion
          </h2>
          <span class="muted">{{ `Ranked by attendance score · at least ${cfg.champMinDays} working days to be ranked` }}</span>
        </div>
        <div class="champ-nav">
          <button type="button" class="btn btn-sm at-ico" :disabled="champLoading" @click="champMonth(-1)" aria-label="Previous month">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg></button>
          <b>{{ champMonthLabel }}</b>
          <button type="button" class="btn btn-sm at-ico" :disabled="champLoading || champOffset >= 0" @click="champMonth(1)" aria-label="Next month">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 6l6 6-6 6"/></svg></button>
        </div>
      </div>

      <div class="notice error" v-if="champError">{{ champError }}</div>
      <p class="muted" v-if="champLoading">Loading…</p>
      <template v-else>
        <p class="empty" v-if="!champBoard.length">{{ `No one has ${cfg.champMinDays} working days yet this month.` }}</p>
        <template v-else>
          <section class="card champ-spot">
            <div class="champ-crown"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 18h18M4 18l-1-9 5 4 4-7 4 7 5-4-1 9"/></svg></div>
            <div class="champ-id">
              <span class="champ-badge">Champion of the month</span>
              <div class="champ-name">{{ champBoard[0].name }}</div>
              <div class="muted">{{ `${champBoard[0].dept}` }}</div>
            </div>
            <div class="champ-score"><b>{{ champBoard[0].score }}</b><span>Score</span></div>
            <div class="champ-stats">
              <div class="champ-chip"><b>{{ `${champBoard[0].present} / ${champBoard[0].workingDays}` }}</b><span>Days present</span></div>
              <div class="champ-chip"><b>{{ champBoard[0].lateDays }}</b><span>Late arrivals</span></div>
              <div class="champ-chip"><b>{{ champBoard[0].absentDays }}</b><span>Absences</span></div>
              <div class="champ-chip"><b>{{ `${champBoard[0].onTime}%` }}</b><span>On-time rate</span></div>
              <div class="champ-chip" v-if="champBoard[0].streak"><b>{{ `${champBoard[0].streak}-day` }}</b><span>Current streak</span></div>
            </div>
          </section>

          <div class="champ-podium" v-if="champBoard.length > 1">
            <div class="card champ-runner r2" v-if="champBoard[1]">
              <div class="champ-rank">2</div>
              <div><div class="champ-rname">{{ champBoard[1].name }}</div><div class="muted">{{ champBoard[1].dept }}</div></div>
              <div class="champ-rscore"><b>{{ champBoard[1].score }}</b><span>Score</span></div>
            </div>
            <div class="card champ-runner r3" v-if="champBoard[2]">
              <div class="champ-rank">3</div>
              <div><div class="champ-rname">{{ champBoard[2].name }}</div><div class="muted">{{ champBoard[2].dept }}</div></div>
              <div class="champ-rscore"><b>{{ champBoard[2].score }}</b><span>Score</span></div>
            </div>
          </div>

          <section class="card at-card">
            <div class="at-card-head"><div><h2>Full leaderboard</h2><span class="muted">{{ `${champMonthLabel} · ${champBoard.length} ranked` }}</span></div></div>
            <div class="table-wrap">
              <table class="table hover-rows">
                <thead><tr><th>Rank</th><th>Name</th><th class="num">Days present</th><th class="num">Late</th><th class="num">Absent</th><th class="num">On-time</th><th class="num">Score</th></tr></thead>
                <tbody>
                  <tr v-for="r in champBoard" :key="r.uid" :class="'champ-row-' + r.rank">
                    <td><span class="champ-rankpill" :class="{ gold: r.rank === 1, silver: r.rank === 2, bronze: r.rank === 3 }">{{ r.rank }}</span></td>
                    <td><b>{{ r.name }}</b><small class="muted" style="display:block;">{{ r.dept }}</small></td>
                    <td class="num">{{ `${r.present} / ${r.workingDays}` }}</td>
                    <td class="num">{{ r.lateDays }}</td>
                    <td class="num">{{ r.absentDays }}</td>
                    <td class="num">{{ `${r.onTime}%` }}</td>
                    <td class="num"><b>{{ r.score }}</b></td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div class="at-legend">
              <details class="at-how">
                <summary>How the Champion is picked</summary>
                <p>Everyone with at least {{ cfg.champMinDays }} working days this month is scored out of 100. Each late arrival costs {{ cfg.champLateMark }},
                  each absence {{ cfg.champAbsentMark }} and each missing clock-out {{ cfg.champMissingMark }} points — as a share of that person's own working
                  days, so a short month is never unfair. Approved leave never counts against the score. Ties go to fewer absences, then more days present.
                  The board moves every day; the Champion badge goes to whoever is on top once the month ends. HR and Directors can change these marks on
                  <button type="button" class="at-link" @click="tab = 'settings'">Office settings</button>.</p>
              </details>
            </div>
          </section>
        </template>
      </template>
    </template>

    <!-- ================= Fix / Add ================= -->
    <div class="modal-back" v-if="fix" @click.self="closeFix()">
      <form class="modal at-modal" role="dialog" :aria-label="fixTitle" @submit.prevent="saveFix()">
        <h2>{{ fixTitle }}</h2>
        <div class="notice error" v-show="fix.error">{{ fix.error }}</div>
        <div class="field" v-if="fixSessions.length > 1">
          <label for="fSess">Which clock-in</label>
          <select id="fSess" class="select" v-model.number="fix.session" @change="pickSession()">
            <option v-for="x in fixSessions" :key="x.n" :value="x.n">{{ x.label }}</option>
          </select>
        </div>
        <div class="grid-fields">
          <div class="field"><label for="fIn" class="req">Clock in</label><input id="fIn" class="input" type="time" v-model="fix.inTime" required></div>
          <div class="field"><label for="fOut">Clock out <span class="muted">(leave empty if none)</span></label><input id="fOut" class="input" type="time" v-model="fix.outTime"></div>
        </div>
        <!-- 1.9.0: check-ins come from the app and stay as they are; the hours by place follow the new times -->
        <div class="at-fix-ck" v-if="fixCheckins.length">
          <b>Check-ins from the app</b> (kept as they are): {{ fixCheckins.map(c => `${clock(c.at)} ${c.label}`).join(' · ') }}<br>
          Changing clock in / out counts the hours by place again. A check-in outside the new times is left out of the hours.
        </div>
        <div class="field">
          <label for="fNote" class="req">What happened (audit log)</label>
          <textarea id="fNote" class="input at-bulk" v-model="fix.note" maxlength="300" placeholder="Forgot to clock out; left at 6:05 PM (checked with manager)"></textarea>
        </div>
        <p class="help">{{ fix.session > 1 ? 'A later clock-in (back from a client or errand) is never late.' : 'Late or on time is worked out from the first clock-in time.' }} The staff member sees the corrected times in the app.</p>
        <div class="at-acts">
          <button type="button" class="btn" :disabled="busy" @click="closeFix()">Cancel</button>
          <button type="submit" class="btn btn-primary" :disabled="busy || !fix.inTime || fix.note.trim().length < 3">{{ busy ? 'Saving…' : 'Save' }}</button>
        </div>
      </form>
    </div>
  </main>
</template>

<script>
import { ROLE_LABEL } from '@/lib/firebase.js';
import { friendlyError, loadXlsxLib } from '@/lib/finance-data.js';
import { useSession } from '@/stores/session.js';
import OptionPicker from '@/components/OptionPicker.vue';
import Paged from '@/components/Paged.vue';
import {
  DEFAULT_CFG, MAIN_PLACE, MAX_PLACES, parseLatLng, DAY_NAMES, KIND, loadConfig, saveConfig, loadRecords, loadFirstDay, loadStaff, loadHolidays,
  minutesOf, clock, hhmm, hm, duration, dayKey, daysBetween, weekday, saveCorrection, addHoliday, addHolidays, removeHoliday,
  parseHolidayLines, pad, sessionTimes, dailyReport, reportTotals, reportSheet, generatedStamp, requiredMinutes,
  placeHoursShort, sessionStops, OFFSITE, monthRange, championBoard
} from './attendance.js';
import { loadHRDetails, loadFirstClockIns } from './attendance.js';
import { loadLeaveBetween, leaveByDay, startDates, loadLeaveTypes } from './leave.js';
import { loadSchedules, planFor } from './workdays.js';
import AttendanceWorkDays from './AttendanceWorkDays.vue';
import DateInput from '@/components/DateInput.vue';

const toTime = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const toMin = t => { const [h, m] = String(t || '0:0').split(':').map(Number); return h * 60 + m; };
const formOf = c => ({ officeName: c.officeName, address: c.address || '', lat: c.lat, lng: c.lng, radiusM: c.radiusM,
  start: toTime(c.workStartMin), late: toTime(c.lateAfterMin), end: toTime(c.workEndMin), workDays: [...(c.workDays || [])], allowOffsite: c.allowOffsite !== false,
  leaveEnabled: c.leaveEnabled !== false,
  // Monthly Champion scoring (21 Dec 2026): how many working days to be ranked, and how many points a late arrival, an
  // absence and a missing clock-out each cost
  champMinDays: c.champMinDays ?? DEFAULT_CFG.champMinDays, champLateMark: c.champLateMark ?? DEFAULT_CFG.champLateMark,
  champAbsentMark: c.champAbsentMark ?? DEFAULT_CFG.champAbsentMark, champMissingMark: c.champMissingMark ?? DEFAULT_CFG.champMissingMark,
  places: (c.places || []).map(p => ({ name: p.name, address: p.address || '', lat: p.lat, lng: p.lng, radiusM: p.radiusM, paste: '', pasteOk: true })) });
const AT_TABS = ['records', 'workdays', 'holidays', 'settings', 'champion'];   // ?tab= in the address (3 Dec 2026)
// Status filter (3 Dec 2026): a person shows when any day in the range matches; opened, they show only those days
const QUICKS = [{ value: 'today', label: 'Today' }, { value: 'week', label: 'This week' }, { value: 'month', label: 'This month' }];
// Date keys only (YYYY-MM-DD, worked in UTC so no time-zone shift); weeks run Monday to Sunday
const addDays = (k, n) => new Date(Date.parse(k + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
function quickRange(q, today) {
  if (q === 'yesterday') { const y = addDays(today, -1); return { from: y, to: y }; }
  if (q === 'week' || q === 'lastweek') {
    const mon = addDays(today, -((new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7) - (q === 'lastweek' ? 7 : 0));
    return { from: mon, to: addDays(mon, 6) };
  }
  if (q === 'month' || q === 'last') {
    const [y, m] = today.split('-').map(Number), off = q === 'last' ? -1 : 0;
    return { from: new Date(Date.UTC(y, m - 1 + off, 1)).toISOString().slice(0, 10), to: new Date(Date.UTC(y, m + off, 0)).toISOString().slice(0, 10) };
  }
  return { from: today, to: today };
}
const STATUS_FILTERS = [{ value: '', label: 'All statuses' }, { value: 'late', label: 'Late' }, { value: 'absent', label: 'Absent' },
  { value: 'missing', label: 'Missing clock-out' }, { value: 'short', label: 'Short day' }, { value: 'offsite', label: 'Off-site' }, { value: 'leave', label: 'On leave' }];
const rowHas = (r, st) => st === 'late' ? r.type === 'work' && r.lateMin > 0
  : st === 'absent' ? r.type === 'absent'
  : st === 'missing' ? r.statusKind === 'missing'
  : st === 'short' ? r.statusKind === 'short'
  : st === 'offsite' ? !!r.offsite
  : st === 'leave' ? r.type === 'leave' || r.leave > 0 : true;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default {
  components: { DateInput, OptionPicker, Paged, AttendanceWorkDays },
  // 4 Dec 2026 (lib/drafts.js): after a reload or update the Fix / Add popup comes back with its times and note, and so do
  // the holiday form, the period and the filters. The tab is in the address. Work days keep their own draft.
  draft: {
    name: 'attendance', label: 'attendance',
    save() {
      const f = this.fix, hol = this.hDate || this.hName.trim() || this.hBulk.trim() || this.hEditing;
      return { from: this.from, to: this.to, quick: this.quick, search: this.search, deptFilter: this.deptFilter, statusFilter: this.statusFilter, nameFilter: this.nameFilter,
        fix: f ? { uid: f.row.uid, date: f.row.date, session: f.session, inTime: f.inTime, outTime: f.outTime, note: f.note } : null,
        hol: hol ? { hDate: this.hDate, hName: this.hName, hBulk: this.hBulk, hEditing: this.hEditing, hExcept: this.hExcept } : null,
        typed: !!(f || hol) };
    },
    when() { const d = this.$options.draft.save.call(this); return d.typed || d.quick !== 'today' || d.search || d.deptFilter || d.statusFilter || d.nameFilter.length ? d : null; },
    ready() { return !this.loading && this.staff.length > 0; },
    sending() { return this.busy || this.exporting; },
    quiet(d) { return !d.typed; },
    async restore(d) {
      Object.assign(this, { search: d.search || '', deptFilter: d.deptFilter || '', statusFilter: d.statusFilter || '', nameFilter: d.nameFilter || [] });
      if (d.from && (d.from !== this.from || d.to !== this.to)) { this.from = d.from; this.to = d.to; this.quick = d.quick || ''; await this.load(); }
      if (d.hol) Object.assign(this, d.hol);
      if (d.fix) {
        const row = this.fullReport.groups.flatMap(g => g.people).flatMap(p => p.rows).find(r => r.uid === d.fix.uid && r.key === d.fix.date);
        if (row && this.canFix(row)) { this.openFix(this.fixRow(row)); Object.assign(this.fix, { session: d.fix.session, inTime: d.fix.inTime, outTime: d.fix.outTime, note: d.fix.note }); }
      }
    },
    discard() { this.fix = null; this.cancelEdit(); this.hBulk = ''; }
  },
  data() {
    const t = dayKey();
    return {
      KIND, DAY_NAMES, MAIN_PLACE, MAX_PLACES, tab: AT_TABS.includes(this.$route.query.tab) ? this.$route.query.tab : 'records', loading: true, busy: false, exporting: false, error: '', okMsg: '',
      // scheds: working days per department / person (2 Dec 2026)
      cfg: { ...DEFAULT_CFG }, scheds: {}, staff: [], records: [], holidays: {}, allHolidays: {}, firstDay: null,
      leaveList: [], starts: {},   // approved leave touching the dates shown; each person's own start (26 Nov 2026)
      from: t, to: t, quick: 'today', dFrom: t, dTo: t, nameFilter: [], deptFilter: '', search: '', statusFilter: '', STATUS_FILTERS, QUICKS, perOpen: false, perLeft: false, custom: false, full: false, opened: [], hideRest: true,
      openStops: [],
      fix: null, hDate: '', hName: '', hBulk: '', hYear: new Date().getFullYear(), removing: '',
      hExcept: [], hEditing: '', hSearch: '',   // holiday form: uids left out, the date being edited, name search
      placeOpen: -1, placeRemoving: -1,   // Locations card: the one being edited (-1 = none), the one asked to remove
      form: formOf(DEFAULT_CFG),
      // Monthly Champion (21 Dec 2026): its own month (champOffset, 0 = this month) and its own records/leave, loaded on demand
      champOffset: 0, champLoading: false, champError: '', champRecords: [], champLeaveList: [], champLoadedFor: null
    };
  },
  // 3 Dec 2026: the open tab is in the address (?tab=workdays|holidays|settings), so a refresh keeps it
  watch: {
    tab(t) {
      if ((this.$route.query.tab || 'records') !== t) { const q = { ...this.$route.query }; if (t === 'records') delete q.tab; else q.tab = t; this.$router.replace({ query: q }); }
      if (t === 'champion' && this.champLoadedFor !== this.champOffset) this.loadChampion();
    },
    '$route.query.tab'(t) { const v = AT_TABS.includes(t) ? t : 'records'; if (v !== this.tab) this.tab = v; }
  },
  computed: {
    myUid() { return useSession().user?.uid; },
    today() { return dayKey(); },
    // The Daily Report (payroll layout): every person, every day of the range. Table and Excel both use it.
    fullReport() {
      return dailyReport({ records: this.records, staff: this.staff, holidays: this.holidays, cfg: this.cfg, from: this.from, to: this.to,
        today: this.today, firstDay: this.firstDay, deptLabel: r => ROLE_LABEL[r] || r || '', staffFilter: this.nameFilter, deptFilter: this.deptFilter,
        leave: this.leaveMap, starts: this.starts, scheds: this.scheds });
    },
    // 3 Dec 2026: the report after Search and Status. Table, KPIs and the Excel file all use this one.
    report() {
      const full = this.fullReport, q = this.search.toLowerCase(), st = this.statusFilter;
      if (!q && !st) return full;
      const groups = full.groups.map(g => ({ ...g, people: g.people.filter(p =>
        (!q || `${p.name || ''} ${p.position || ''}`.toLowerCase().includes(q)) && (!st || p.rows.some(r => rowHas(r, st)))) }))
        .filter(g => g.people.length);
      return { ...full, groups };
    },
    leaveMap() { return leaveByDay(this.leaveList); },
    totals() { return reportTotals(this.report); },
    peopleCount() { return this.report.groups.reduce((n, g) => n + g.people.length, 0); },
    nameOptions() { return this.staffOptions.filter(o => o.value); },
    staffOptions() {
      const seen = new Map(this.staff.map(s => [s.uid, s.name]));
      for (const r of this.records) if (!seen.has(r.uid)) seen.set(r.uid, r.name || 'Former staff');
      return [{ value: '', label: 'All staff' }, ...[...seen].sort((a, b) => a[1].localeCompare(b[1])).map(([value, label]) => ({ value, label }))];
    },
    deptOptions() {
      const roles = new Set([...this.staff.map(s => s.role), ...this.records.map(r => r.role)].filter(Boolean));
      return [{ value: '', label: 'All departments' }, ...[...roles].map(r => ({ value: r, label: ROLE_LABEL[r] || r })).sort((a, b) => a.label.localeCompare(b.label))];
    },
    draftDays() { return this.dFrom && this.dTo && this.dFrom <= this.dTo ? daysBetween(this.dFrom, this.dTo).length : 0; },
    quickLabel() { return (QUICKS.find(q => q.value === this.quick) || { label: 'Custom' }).label; },
    rangeShort() {
      const [a, b] = [this.from, this.to]; if (!a || !b || a === b) return this.dateText(a);
      const [ay, am, ad] = a.split('-'), [by, bm, bd] = b.split('-');
      if (ay !== by) return `${this.dateText(a)} – ${this.dateText(b)}`;
      return am === bm ? `${+ad} – ${+bd} ${MON[+bm - 1]} ${by}` : `${+ad} ${MON[+am - 1]} – ${+bd} ${MON[+bm - 1]} ${by}`;
    },
    rangeText() { return this.from === this.to ? this.dateText(this.from) : `${this.dateText(this.from)} – ${this.dateText(this.to)}`; },
    fixSessions() {
      const list = this.fix?.row.rec?.sessions || [];
      return list.map((x, i) => ({ n: x.session > 1 ? x.session : 1,
        label: `${i + 1}. ${clock(x.clockIn)} – ${x.clockOut ? clock(x.clockOut) : 'no clock-out'}` }));
    },
    // 1.9.0: the chosen clock-in's check-ins, shown in Fix
    fixCheckins() {
      const list = this.fix?.row.rec?.sessions || [];
      const x = list.find(s => (s.session > 1 ? s.session : 1) === this.fix.session);
      return x ? sessionStops(x).filter(s => s.checkIn) : [];
    },
    fixTitle() { return this.fix ? `${this.fix.row.rec ? 'Fix' : 'Add'} attendance · ${this.fix.row.name} · ${this.dateText(this.fix.row.date)}` : ''; },
    bulk() { return parseHolidayLines(this.hBulk); },
    years() { const y = new Date().getFullYear(); return [y - 1, y, y + 1, y + 2]; },
    holidayList() {
      return Object.entries(this.allHolidays).filter(([d]) => d.startsWith(String(this.hYear)))
        .map(([date, h]) => ({ date, name: h.name, exceptUids: h.exceptUids || [] })).sort((a, b) => a.date.localeCompare(b.date));
    },
    // The holiday form's staff checklist, by department like the Records table (interns in their own group).
    holidayStaffGroups() {
      const q = this.hSearch.trim().toLowerCase();
      const groups = new Map();
      for (const s of this.staff) {
        if (q && !s.name.toLowerCase().includes(q)) continue;
        const title = s.intern ? 'Interns' : (ROLE_LABEL[s.role] || s.role || 'No department');
        if (!groups.has(title)) groups.set(title, []);
        groups.get(title).push(s);
      }
      return [...groups].sort((a, b) => (a[0] === 'Interns') - (b[0] === 'Interns') || a[0].localeCompare(b[0]))
        .map(([title, people]) => ({ title, people }));
    },
    hTicked() { return this.staff.filter(s => !this.hExcept.includes(s.uid)).length; },
    hTickedText() {
      const n = this.hTicked, all = this.staff.length;
      return n === all ? `All ${all} staff get this holiday.` : `${n} of ${all} staff get this holiday. The others work as normal that day.`;
    },
    // ---- Monthly Champion ----
    champRange() { return monthRange(this.champOffset); },
    champMonthLabel() { const [y, m] = this.champRange.from.split('-'); return `${MON[+m - 1]} ${y}`; },
    champHolidays() {
      const { from, to } = this.champRange;
      return Object.fromEntries(Object.entries(this.allHolidays).filter(([d]) => d >= from && d <= to));
    },
    champReport() {
      const { from, to } = this.champRange;
      return dailyReport({ records: this.champRecords, staff: this.staff, holidays: this.champHolidays, cfg: this.cfg, from, to,
        today: this.today, firstDay: this.firstDay, deptLabel: r => ROLE_LABEL[r] || r || '', leave: leaveByDay(this.champLeaveList),
        starts: this.starts, scheds: this.scheds });
    },
    champBoard() {
      return championBoard(this.champReport, { minDays: this.cfg.champMinDays, lateMark: this.cfg.champLateMark,
        absentMark: this.cfg.champAbsentMark, missingMark: this.cfg.champMissingMark });
    }
  },
  async mounted() {
    window.addEventListener('keydown', this.onKey);
    document.addEventListener('pointerdown', this.onDocDown);
    this.loading = true;
    try {
      // loadLeaveTypes: HR's own leave type names for "Leave (…)" (26 Nov 2026)
      const [cfg, staff, first, hol, , scheds] = await Promise.all([loadConfig(), loadStaff(), loadFirstDay(), loadHolidays(), loadLeaveTypes(), loadSchedules()]);
      this.cfg = cfg; this.scheds = scheds; this.form = formOf(cfg); this.staff = staff; this.firstDay = first; this.allHolidays = hol;
      // Each person's own start: HR details join date, else users/{uid}.joinDate, else their first clock-in (read only for those with neither)
      const hr = await loadHRDetails();
      const noJoin = staff.filter(s => !/^\d{4}-\d{2}-\d{2}$/.test(hr[s.uid]?.joinDate || s.joinDate || '')).map(s => s.uid);
      this.starts = startDates(staff, hr, await loadFirstClockIns(noJoin));
    } catch (e) { this.error = friendlyError(e, 'load attendance settings and staff'); }
    await this.load();
    if (this.tab === 'champion') await this.loadChampion();
  },
  beforeUnmount() { window.removeEventListener('keydown', this.onKey); document.removeEventListener('pointerdown', this.onDocDown); },
  methods: {
    onDocDown(e) { if (this.perOpen && this.$refs.period && !this.$refs.period.contains(e.target)) this.perOpen = false; },
    onKey(e) { if (e.key !== 'Escape') return; if (this.perOpen) this.perOpen = false; else if (this.fix) this.closeFix(); else if (this.full) this.full = false; },
    clock, duration, minutesOf, hm, weekday, sessionTimes, placeHoursShort,
    // 1.9.0: place pills (WIDEBED green, other locations amber, Off-site blue) and each day's stops list
    placePill(label) { return label === MAIN_PLACE ? 'pill green' : label === OFFSITE ? 'pill blue' : 'pill amber'; },
    stopsOpen(id) { return this.openStops.includes(id); },
    toggleStops(id) { this.openStops = this.stopsOpen(id) ? this.openStops.filter(x => x !== id) : [...this.openStops, id]; },
    deptName(r) { return ROLE_LABEL[r] || r || ''; },
    // Working days tab saved a change: read them again (the report and Fix use them at once).
    async onWorkDaysSaved(msg) { this.error = ''; this.scheds = await loadSchedules(); this.flash(msg); },
    closeFix() { if (!this.busy) this.fix = null; },
    pair(row, k) { return row.pairs ? row.pairs[k - 1] : null; },
    resultPill(kind) { return { late: 'pill amber', offsite: 'pill blue', early: 'pill amber', missing: 'pill red' }[kind] || ''; },
    statusPill(kind) { return { normal: 'pill green', short: 'pill amber', missing: 'pill red', absent: 'pill red', working: 'pill blue', offday: 'pill grey', leave: 'pill blue' }[kind] || 'pill grey'; },
    // 1.5 -> "1.5 days"; bare = the number only (0 shows as 0)
    fmtDays(n, bare = false) { const v = Math.round((n || 0) * 100) / 100; return bare ? v : `${v} day${v === 1 ? '' : 's'}`; },
    exitFull() { this.full = false; },
    isOpen(uid) { return this.peopleCount === 1 || this.opened.includes(uid); },   // one person shown: always open
    toggle(uid) { this.opened = this.opened.includes(uid) ? this.opened.filter(u => u !== uid) : [...this.opened, uid]; },
    openAll() { this.opened = this.report.groups.flatMap(g => g.people.map(p => p.uid)); },
    daysOf(p) {
      if (this.statusFilter) return p.rows.filter(r => rowHas(r, this.statusFilter));   // a status picked: only the days that match
      return this.hideRest ? p.rows.filter(r => r.type !== 'span' && r.type !== 'blank') : p.rows;
    },
    sumOf(p) {
      const n = k => p.rows.filter(r => r.statusKind === k).length;
      return {
        worked: p.rows.filter(r => r.type === 'work').length,
        late: p.rows.filter(r => r.type === 'work' && r.lateMin > 0).length,
        offsite: p.rows.filter(r => r.offsite).length,
        missing: n('missing'), normal: n('normal'), short: n('short')
      };
    },
    requiredMinutes,
    // Fix / Add: not your own, not a day still running, not rest days with nothing to fix, not the future
    canFix(row) { return row.uid !== this.myUid && this.fixable(row); },
    // 10 Dec 2026: on your own record Fix is replaced by a short "Your own" note, so it doesn't look missing
    ownNoFix(row) { return row.uid === this.myUid && this.fixable(row); },
    fixable(row) { return row.key <= this.today && !(row.att && row.att.open && row.key === this.today) && (row.type === 'work' || row.type === 'absent' || ((row.type === 'blank' || row.type === 'leave') && row.key < this.today)); },
    fixRow(row) { return { uid: row.uid, name: row.name, role: row.role, date: row.key, rec: row.att }; },
    dateText(k) { if (!k) return ''; const [y, m, d] = k.split('-'); return `${+d} ${MON[+m - 1]} ${y}`; },
    deptOf(r) { const s = this.staff.find(x => x.uid === r.uid); return r.rec?.department || ROLE_LABEL[r.role || s?.role] || r.role || ''; },
    setQuick(q) {
      const r = quickRange(q, this.today);
      this.quick = q; this.from = r.from; this.to = r.to; this.perOpen = false;
      this.load();
    },
    quickHint(q) { const r = quickRange(q, this.today); return r.from === r.to ? this.dateText(r.from).replace(/ \d{4}$/, '') : `${+r.from.slice(8)} ${MON[+r.from.slice(5, 7) - 1]} – ${+r.to.slice(8)} ${MON[+r.to.slice(5, 7) - 1]}`; },
    togglePeriod() { if (!this.perOpen) { this.dFrom = this.from; this.dTo = this.to; const r = this.$refs.period.getBoundingClientRect(); this.perLeft = r.left + 272 <= window.innerWidth; this.custom = !this.quick; } this.perOpen = !this.perOpen; },
    applyRange() {
      if (!this.draftDays) return;
      this.from = this.dFrom; this.to = this.dTo; this.perOpen = false;
      const hit = QUICKS.find(x => { const r = quickRange(x.value, this.today); return r.from === this.from && r.to === this.to; });
      this.quick = hit ? hit.value : '';
      this.load();
    },
    async load() {
      if (!this.from || !this.to || this.from > this.to) return;
      this.loading = true; this.error = '';
      try {
        this.records = await loadRecords(this.from, this.to);
        // Approved leave (rules Draft 1.14). Not published yet = no leave shown, the rest still works.
        try { this.leaveList = await loadLeaveBetween(this.from, this.to); } catch (_) { this.leaveList = []; }
        this.holidays = Object.fromEntries(Object.entries(this.allHolidays).filter(([d]) => d >= this.from && d <= this.to));
      } catch (e) { this.error = friendlyError(e, 'load attendance'); }
      this.loading = false;
    },
    flash(msg) { this.okMsg = msg; setTimeout(() => { if (this.okMsg === msg) this.okMsg = ''; }, 4000); },

    // ---- Monthly Champion: its own records and leave, for whichever month is picked ----
    async loadChampion() {
      this.champLoading = true; this.champError = '';
      const { from, to } = this.champRange;
      try {
        this.champRecords = await loadRecords(from, to);
        try { this.champLeaveList = await loadLeaveBetween(from, to); } catch (_) { this.champLeaveList = []; }
      } catch (e) { this.champError = friendlyError(e, 'load the leaderboard'); }
      this.champLoadedFor = this.champOffset;
      this.champLoading = false;
    },
    champMonth(dir) { this.champOffset += dir; this.loadChampion(); },

    // ---- Fix / Add ----
    openFix(row) {
      const list = row.rec?.sessions || [];
      // A day still open (no clock-out): start on that clock-in; otherwise the first.
      const open = list.find(x => !x.clockOut);
      const n = open ? (open.session > 1 ? open.session : 1) : 1;
      this.fix = { row, error: '', note: '', session: n, inTime: '', outTime: '' };
      this.pickSession();
    },
    pickSession() {
      const f = this.fix, list = f.row.rec?.sessions || [];
      const x = list.find(s => (s.session > 1 ? s.session : 1) === f.session);
      const plan = planFor(this.scheds, this.cfg, f.row.uid, f.row.role, f.row.date);   // that person's hours that day
      f.inTime = x?.clockIn ? hhmm(x.clockIn) : toTime(plan.start);
      f.outTime = x?.clockOut ? hhmm(x.clockOut) : (x ? '' : toTime(plan.end));
    },
    async saveFix() {
      const me = useSession();
      this.busy = true; this.fix.error = '';
      try {
        await saveCorrection({ row: this.fix.row, session: this.fix.session, inTime: this.fix.inTime, outTime: this.fix.outTime, note: this.fix.note, cfg: this.cfg,
          scheds: this.scheds, holidays: this.allHolidays, me, staffMember: this.staff.find(s => s.uid === this.fix.row.uid) });
        const name = this.fix.row.name;
        this.fix = null;
        this.flash(`Attendance saved for ${name}.`);
        await this.load();
      } catch (e) { this.fix.error = e.code ? friendlyError(e, 'save the correction') : e.message; }
      this.busy = false;
    },

    // ---- Holidays ----
    async reloadHolidays() { this.allHolidays = await loadHolidays(); this.holidays = Object.fromEntries(Object.entries(this.allHolidays).filter(([d]) => d >= this.from && d <= this.to)); },
    async addOne() {
      const date = this.hEditing || this.hDate;
      const existing = this.allHolidays[date] || null;
      if (existing && !this.hEditing) { this.error = `${this.dateText(date)} is already a holiday. Use Edit on the list to change it.`; return; }
      // Keep any left-out person who isn't on the staff list any more (they don't show in the checklist).
      const active = new Set(this.staff.map(s => s.uid));
      const keep = (existing?.exceptUids || []).filter(u => !active.has(u));
      const names = Object.fromEntries(this.staff.map(s => [s.uid, s.name]));
      this.busy = true; this.error = '';
      try {
        await addHoliday(date, this.hName, useSession(), { exceptUids: [...this.hExcept, ...keep], existing, names });
        this.flash(`${this.dateText(date)} ${existing ? 'saved' : 'added'}.`); this.hYear = +date.slice(0, 4);
        this.cancelEdit(); await this.reloadHolidays();
      } catch (e) { this.error = e.code ? friendlyError(e, 'save the holiday') : e.message; }
      this.busy = false;
    },
    editHoliday(h) {
      const active = new Set(this.staff.map(s => s.uid));
      this.hEditing = h.date; this.hDate = h.date; this.hName = h.name; this.hSearch = '';
      this.hExcept = h.exceptUids.filter(u => active.has(u));
      this.removing = ''; window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    cancelEdit() { this.hEditing = ''; this.hDate = ''; this.hName = ''; this.hExcept = []; this.hSearch = ''; },
    toggleOne(uid) { this.hExcept = this.hExcept.includes(uid) ? this.hExcept.filter(u => u !== uid) : [...this.hExcept, uid]; },
    toggleGroup(g) {
      const uids = g.people.map(p => p.uid);
      const allOn = uids.every(u => !this.hExcept.includes(u));
      this.hExcept = allOn ? [...new Set([...this.hExcept, ...uids])] : this.hExcept.filter(u => !uids.includes(u));
    },
    exceptNames(h) {
      if (!h.exceptUids.length) return 'Everyone gets this holiday';
      const byUid = new Map(this.staff.map(s => [s.uid, s.name]));
      return `Working as normal: ${h.exceptUids.map(u => byUid.get(u) || 'Former staff').join(', ')}`;
    },
    async addBulk() {
      // Dates already on the list are skipped, so a paste never wipes who a holiday is for.
      const list = this.bulk.list.filter(h => !this.allHolidays[h.date]);
      const skipped = this.bulk.list.length - list.length;
      const skipText = skipped ? ` ${skipped} already on the list, skipped.` : '';
      if (!list.length) { this.error = `All of these dates are already on the list.`; return; }
      this.busy = true; this.error = '';
      try { await addHolidays(list, useSession()); this.flash(`${list.length} holiday${list.length === 1 ? '' : 's'} added.${skipText}`); this.hBulk = ''; await this.reloadHolidays(); }
      catch (e) { this.error = friendlyError(e, 'add the holidays'); }
      this.busy = false;
    },
    async removeOne(date) {
      this.busy = true; this.error = '';
      try { await removeHoliday(date, useSession()); this.removing = ''; if (this.hEditing === date) this.cancelEdit(); this.flash(`${this.dateText(date)} removed.`); await this.reloadHolidays(); }
      catch (e) { this.error = friendlyError(e, 'remove the holiday'); }
      this.busy = false;
    },

    // ---- Settings ----
    // Locations card. One location is open at a time; Cancel puts the list back to what is saved.
    savedPlaces() { return formOf(this.cfg).places; },
    editPlace(i) { if (this.placeOpen >= 0) this.form.places = this.savedPlaces(); this.placeOpen = i; this.placeRemoving = -1; },
    addPlace() { this.form.places.push({ name: '', address: '', lat: '', lng: '', radiusM: 150, paste: '', pasteOk: true }); this.placeOpen = this.form.places.length - 1; this.placeRemoving = -1; },
    cancelPlace() { this.form.places = this.savedPlaces(); this.placeOpen = -1; this.placeRemoving = -1; this.error = ''; },
    async removePlace(i) {
      const saved = i < this.savedPlaces().length;   // a new one that was never saved is only dropped
      this.form.places.splice(i, 1); this.placeOpen = -1; this.placeRemoving = -1;
      if (saved) await this.saveSettings();
    },
    // A location's "Paste the spot" box: numbers or a Google Maps link -> latitude and longitude.
    pasteSpot(p) {
      const at = parseLatLng(p.paste);
      p.pasteOk = !!at || !p.paste.trim();
      if (at) { p.lat = at.lat; p.lng = at.lng; }
    },
    async saveSettings() {
      const f = this.form;
      if (!(f.radiusM >= 50 && f.radiusM <= 2000)) { this.error = 'Allowed distance must be between 50 and 2000 metres.'; return; }
      if (!(Math.abs(f.lat) <= 90 && Math.abs(f.lng) <= 180)) { this.error = 'Check the latitude and longitude.'; return; }
      this.busy = true; this.error = '';
      try {
        const cfg = { ...f, workStartMin: toMin(f.start), lateAfterMin: toMin(f.late), workEndMin: toMin(f.end) };
        await saveConfig(cfg, useSession());
        this.cfg = await loadConfig(); this.form = formOf(this.cfg); this.placeOpen = -1; this.placeRemoving = -1;
        this.flash('Settings saved. The app uses them from the next clock-in.');
      } catch (e) { this.error = e.code ? friendlyError(e, 'save the settings') : e.message; }
      this.busy = false;
    },

    // ---- Excel ----
    async exportXlsx() {
      this.exporting = true; this.error = '';
      try {
        const XLSX = await loadXlsxLib();
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, reportSheet(this.report, XLSX, generatedStamp()), 'Sheet1');
        XLSX.writeFile(wb, `Attendance ${this.from} to ${this.to}.xlsx`);
      } catch (e) { this.error = friendlyError(e, 'export to Excel'); }
      this.exporting = false;
    }
  }
};
</script>

<style scoped>
/* ---- 2 Dec 2026 redesign: same heights, same gaps, buttons lined up on the right of each card head ---- */
.at-head { align-items: flex-end; gap: 16px; flex-wrap: wrap; }
.at-head .btn svg { margin-right: 4px; vertical-align: -3px; }
.at-tab-link { display: inline-flex; align-items: center; gap: 4px; align-self: center; font-size: 13px; color: var(--accent); text-decoration: none; padding: 0 8px; }
.at-lbl { display: block; font-size: 11px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--muted); }
.at-filters { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px; padding: 14px 16px; margin-bottom: 16px; }
.at-f { display: flex; flex-direction: column; gap: 6px; margin: 0; }
.at-f .input { height: 38px; width: 160px; }
.at-f-dept { min-width: 0; }
.at-f-status { min-width: 0; }
.at-f-search { flex: 0 1 260px; min-width: 200px; }
.at-f-search .input { width: 100%; }
.at-f :deep(.op-btn) { height: 38px; }
.at-f-period { position: relative; }
.at-per-btn { height: 38px; min-width: 210px; padding-right: 32px; display: flex; align-items: center; gap: 8px; }
.at-per-range { color: var(--muted); font-weight: 400; overflow: hidden; text-overflow: ellipsis; }
/* 8 Dec 2026: wider (was 260px) so From / To show the whole dd/mm/yyyy next to the calendar icon */
.at-per-pop { position: absolute; top: calc(100% + 6px); right: 0; z-index: 40; width: 340px; max-width: calc(100vw - 24px); padding: 6px; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; box-shadow: 0 10px 30px rgba(0,0,0,.12); }
.at-per-pop.left { right: auto; left: 0; }
.at-per-item { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; padding: 9px 12px; border: 0; border-radius: 8px; background: transparent; font: inherit; font-size: 13px; font-weight: 500; color: var(--text); text-align: left; cursor: pointer; }
.at-per-item small { font-size: 12px; color: var(--muted); font-weight: 400; }
.at-per-item:hover { background: var(--accent-soft); }
.at-per-item.on { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.at-per-sep { height: 1px; margin: 4px 6px; background: var(--line); }
.at-per-custom { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; padding: 6px 6px 4px; }
.at-per-custom label { display: flex; flex-direction: column; gap: 4px; margin: 0; min-width: 0; }
.at-per-custom .input { height: 36px; width: 100%; min-width: 0; padding: 0 6px; font-size: 13px; }
.at-per-custom .btn { grid-column: 1 / -1; }
.at-card-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px 16px; padding: 14px 16px; border-bottom: 1px solid var(--border); }
.at-card-head h2 { margin: 0; font-size: 15px; }
.at-card-head .muted { font-size: 13px; }
.at-card-tools { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.at-inline { margin: 0 8px 0 0; font-size: 13px; }
.at-ico { width: 32px; padding: 0; justify-content: center; }
.at-caret { border: 0; background: none; cursor: pointer; width: 24px; height: 24px; padding: 0; margin-right: 4px; border-radius: 6px; color: var(--muted);
  display: inline-flex; align-items: center; justify-content: center; vertical-align: middle; transition: transform .15s; }
.at-caret.open { transform: rotate(90deg); background: var(--accent-soft); color: var(--accent); }
.at-legend { display: flex; flex-wrap: wrap; gap: 8px 20px; align-items: center; padding: 12px 16px; border-top: 1px solid var(--border); font-size: 13px; color: var(--muted); }
.at-how { flex-basis: 100%; }
.at-how summary { cursor: pointer; color: var(--accent); width: max-content; }
.at-how p { margin: 8px 0 0; line-height: 1.5; max-width: 980px; }
.at-two { display: flex; flex-wrap: wrap; gap: 20px; align-items: flex-start; }
.at-two > * { flex: 1 1 420px; min-width: 0; }
.at-col { display: flex; flex-direction: column; gap: 20px; }
.at-hol-list { flex: 3 1 520px; }
.at-hol-form { flex: 2 1 360px; max-width: 460px; }
.at-year { display: inline-flex; align-items: center; gap: 8px; margin: 0; }
/* 3 Dec 2026: was fixed columns that squeezed the name to nothing in a narrow card; now the buttons drop to a second line */
.at-hol-row { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; padding: 10px 16px; border-bottom: 1px solid var(--border); }
.at-hol-date { display: flex; flex-direction: column; flex: 0 0 7.5rem; }
.at-hol-name { flex: 1 1 10rem; min-width: 0; overflow-wrap: anywhere; }
.at-hol-acts { display: flex; gap: 8px; justify-content: flex-end; margin-left: auto; }
@media (max-width: 700px) { .at-hol-date { flex: 1 1 auto; } .at-hol-name { flex-basis: 100%; order: 3; } .at-hol-acts { order: 4; } }
.at-pad { padding: 16px; }
.at-paste { border-top: 1px solid var(--border); padding: 14px 16px; }
.at-paste summary { cursor: pointer; font-weight: 500; margin-bottom: 4px; }
.at-grid2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 14px; }
.at-span2 { grid-column: 1 / -1; }
@media (max-width: 640px) { .at-grid2 { grid-template-columns: minmax(0, 1fr); } }
.at-opt { display: flex; gap: 16px; align-items: flex-start; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid var(--border); cursor: pointer; }
.at-opt span { display: flex; flex-direction: column; gap: 3px; }
.at-opt small { color: var(--muted); font-size: 12px; }
.at-opt input { width: 18px; height: 18px; margin-top: 2px; flex: none; accent-color: var(--accent); }
.at-moved { margin: 12px 0 0; padding: 10px 12px; border-radius: 8px; background: var(--head); font-size: 13px; color: var(--muted); }
.at-leave-pill { display: inline-block; margin-top: 3px; font-size: 11px; }
.at-dist { display: block; color: var(--muted); font-size: 11px; }
.at-sess { display: block; color: var(--blue); font-size: 11px; font-weight: 600; cursor: help; }
/* Daily Report table: the usual PMS table (.table), a few extras */
.at-wrap { max-height: 70vh; overflow: auto; scrollbar-gutter: stable; }   /* room for the scrollbar kept, so the table doesn't narrow when it appears */
/* Fixed layout: columns keep their width whatever rows are open. Clock in → out takes the rest. */
/* The fixed columns add up to 1000 px; Clock in → out gets the rest and never less than ~240 px (2 Dec 2026: at 1100 px it
   got 0 px and its pills broke into one letter per line). Narrower windows scroll sideways with the Name column pinned. */
/* 3 Dec 2026: fits a laptop with the sidebar open (no sideways scroll). Columns in % so Clock in -> out always keeps about a
   third of the width. Below 640px of table (tablet portrait) it scrolls in its box; phones get cards. */
.at-table { table-layout: fixed; min-width: 640px; width: 100%; }
.at-table col.c-name { width: 23%; }
.at-table col.c-work { width: 9%; }
.at-table col.c-late { width: 8%; }
.at-table col.c-abs { width: 9%; }
.at-table col.c-status { width: 15%; }
.at-who-sub { display: block; margin: 2px 0 0 28px; font-size: 12px; color: var(--muted); font-weight: 400; }
.at-table .at-day .at-day-date { padding-left: 38px; }
.at-table col.c-act { width: 68px; }
.at-table .at-act { padding-left: 4px; padding-right: 10px; text-align: right; }   /* Add / Fix fits the column (3 Dec 2026) */
.at-table thead th { white-space: normal; line-height: 1.25; vertical-align: bottom; }   /* "Absent / leave" may wrap on a laptop */
.at-table td { overflow-wrap: break-word; }
.at-table .pill { white-space: nowrap; }
.at-pills { display: flex; flex-wrap: wrap; gap: 4px 6px; align-items: center; }
.at-table th:first-child, .at-table td:first-child { position: sticky; left: 0; z-index: 1; background: var(--card, #fff);
  box-shadow: inset -1px 0 0 var(--border), 6px 0 8px -6px rgba(0, 0, 0, .18); }   /* the divider: you can see where Name ends */
.at-table thead th:first-child { z-index: 3; background: var(--head); }
/* Department rows: the row scrolls with the table, its name stays put on the left (2 Dec 2026) */
.at-table .at-group td:first-child { position: static; box-shadow: none; background: var(--head); }
.at-table .at-group-name { position: sticky; left: 12px; display: inline-block; }
.at-table .at-today td:first-child { background: var(--accent-soft); }
.at-table thead th { position: sticky; top: 0; z-index: 2; }
.at-table td, .at-table th { padding: 9px 12px; }
.at-table .at-group td { background: var(--head); font-weight: 600; font-size: 13px; padding-top: 14px; z-index: 1; }
.at-table .at-today td { background: var(--accent-soft); }
.at-table .at-act { white-space: nowrap; }
.at-own { font-size: 11px; white-space: normal; display: inline-block; max-width: 70px; line-height: 1.3; text-align: right; }
.at-red-text { color: var(--red); }
.at-fixed { display: block; font-size: 10px; color: var(--blue); }
.at-table .at-person { cursor: pointer; }
.at-table .at-person td { border-top: 1px solid var(--border); }
.at-table .at-day td { font-size: 13px; padding-top: 6px; padding-bottom: 6px; }
.at-pairs { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; }
.at-pair { display: inline-flex; gap: 6px; align-items: center; flex-wrap: wrap; }
.at-pair .pill { font-size: 11px; }
.at-place { flex-basis: 100%; color: var(--muted); font-size: 11px; line-height: 1.3; }
.at-place .link { font-size: 11px; }
.at-hours { flex-basis: 100%; display: flex; flex-wrap: wrap; gap: 4px; align-items: center; margin-top: 2px; }
.at-hours .pill { font-size: 11px; }
.at-stops-btn { font: inherit; font-size: 11px; color: var(--blue); background: none; border: 0; padding: 2px 4px; cursor: pointer; }
.at-stops { flex-basis: 100%; display: grid; grid-template-columns: auto auto minmax(0, 1fr) auto; gap: 3px 10px; font-size: 11px; line-height: 1.4;
  background: var(--bg); border-radius: 8px; padding: 6px 10px; margin-top: 2px; }
.at-stops .num { text-align: right; }
.at-fix-ck { background: var(--bg); border-radius: 10px; padding: 10px 12px; font-size: 13px; line-height: 1.5; margin-bottom: 12px; }
.at-loc { border: 1px solid var(--border); border-radius: 10px; margin-bottom: 8px; }
.at-loc.open { border-color: var(--accent); }
.at-loc-row { display: flex; align-items: center; gap: 10px; padding: 9px 12px; min-height: 46px; box-sizing: border-box; }
.at-loc-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.at-loc-edit { border-top: 1px solid var(--border); padding: 12px 12px 10px; }
.at-loc-acts { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.at-loc-acts .grow { flex: 1; }
.at-err { color: var(--red); font-size: 12px; }
/* Holiday form: who gets it */
.at-who-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 6px; }
.at-who-head label { margin: 0; }
.at-who-search { margin-bottom: 6px; }
.at-who-list { border: 1px solid var(--border); border-radius: 10px; padding: 6px 12px 10px; max-height: 280px; overflow: auto; }
.at-who-dept { display: flex; justify-content: space-between; align-items: center; font-size: 12px; color: var(--muted); margin: 10px 0 2px; }
.at-who-person { display: flex; margin: 2px 0; }
.at-link { border: 0; background: none; padding: 0; color: var(--blue); font-size: 12px; cursor: pointer; }
/* Full screen: the report card fills the window (Esc or the button to leave) */
.at-card.at-full { position: fixed; inset: 0; z-index: 60; margin: 0; border-radius: 0; display: flex; flex-direction: column; overflow: hidden; }
.at-card.at-full .at-wrap { flex: 1; max-height: none; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
.at-note { max-width: 260px; font-size: 13px; }
.at-note small { display: block; }
.nowrap { white-space: nowrap; }
.num { font-variant-numeric: tabular-nums; }
.at-bulk { height: auto; min-height: 88px; padding: 10px 12px; resize: vertical; }
.at-modal { max-width: 520px; }
.at-modal h2 { font-size: 17px; margin: 0 0 14px; }
.at-acts { display: flex; justify-content: flex-end; gap: 8px; }

/* ---- Monthly Champion (21 Dec 2026) ---- */
.champ-head { display: flex; justify-content: space-between; align-items: flex-end; flex-wrap: wrap; gap: 1rem; margin-bottom: 14px; }
.champ-nav { display: flex; align-items: center; gap: 8px; }
.champ-nav b { min-width: 9rem; text-align: center; font-size: .9375rem; font-weight: 600; }
.champ-spot { position: relative; border-top: 3px solid var(--accent); display: flex; gap: 1.5rem; align-items: center; flex-wrap: wrap; margin-bottom: 1rem; }
.champ-crown { flex: none; width: 4rem; height: 4rem; border-radius: 50%; background: var(--accent-soft); color: var(--accent); display: grid; place-items: center; }
.champ-id { flex: 1 1 220px; min-width: 200px; }
.champ-badge { display: inline-flex; align-items: center; gap: .3rem; font-size: .75rem; font-weight: 700; letter-spacing: .03em; text-transform: uppercase;
  color: var(--accent); background: var(--accent-soft); padding: .2rem .6rem; border-radius: 62rem; margin-bottom: .4rem; }
.champ-name { font-size: 1.375rem; font-weight: 700; letter-spacing: -.01em; }
.champ-score { text-align: center; flex: none; }
.champ-score b { display: block; font-size: 2.25rem; font-weight: 700; line-height: 1; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
.champ-score span { color: var(--muted); font-size: .75rem; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; }
.champ-stats { display: flex; gap: .5rem; flex-wrap: wrap; flex-basis: 100%; padding-top: 1rem; border-top: 1px solid var(--border); margin-top: .25rem; }
.champ-chip { display: flex; flex-direction: column; gap: .1rem; background: var(--head); border: 1px solid var(--border); border-radius: .625rem; padding: .5rem .9rem; min-width: 7rem; }
.champ-chip b { font-size: 1.0625rem; font-variant-numeric: tabular-nums; }
.champ-chip span { font-size: .6875rem; color: var(--muted); font-weight: 500; }
.champ-podium { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-bottom: 1.25rem; }
.champ-runner { display: flex; align-items: center; gap: .9rem; padding: 1rem 1.1rem; }
.champ-rank { flex: none; width: 2.25rem; height: 2.25rem; border-radius: 50%; display: grid; place-items: center; font-weight: 700; font-size: .9375rem; background: var(--chip); color: var(--text-2); }
.champ-runner.r3 .champ-rank { background: var(--amber-soft); color: var(--amber); }
.champ-rname { font-weight: 650; font-size: .9375rem; }
.champ-rscore { margin-left: auto; text-align: right; }
.champ-rscore b { font-size: 1.125rem; font-variant-numeric: tabular-nums; }
.champ-rscore span { display: block; font-size: .625rem; color: var(--muted); text-transform: uppercase; letter-spacing: .03em; }
.champ-rankpill { display: inline-flex; align-items: center; justify-content: center; width: 1.5rem; height: 1.5rem; border-radius: 50%; font-weight: 700; font-size: .6875rem; background: var(--chip); color: var(--text-2); }
.champ-rankpill.gold { background: var(--accent); color: #fff; }
.champ-rankpill.silver { background: var(--muted); color: #fff; }
.champ-rankpill.bronze { background: var(--amber); color: #fff; }
:deep(tr.champ-row-1) td, :deep(tr.champ-row-2) td, :deep(tr.champ-row-3) td { background: var(--head); }
@media (max-width: 700px) { .champ-podium { grid-template-columns: 1fr; } .champ-score { margin-left: 0; } }

/* 3 Dec 2026 (Khairul): phones: compact filters (two across) and short person / day cards */
@media (max-width: 600px) {
  .at-filters { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; padding: 12px; }
  .at-filters > .at-f-search, .at-filters > .at-f-period { grid-column: 1 / -1; }
  .at-per-btn { width: 100%; min-width: 0; }
  .at-per-pop { left: 0; right: 0; width: auto; }
  .at-filters .at-f { min-width: 0; flex: none; }
  .at-filters .at-f .input { width: 100%; min-width: 0; padding: 0 8px; }
  .at-filters .at-f :deep(.op), .at-filters .at-f :deep(.op-btn) { width: 100%; min-width: 0; max-width: 100%; }
  .at-table tr.at-person.at-open { border-color: var(--accent); }
  .at-table tr.at-day { margin-left: 12px; }
  .at-m-flags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
  .at-m-fix { justify-self: start; margin-top: 4px; min-width: 5rem; }
  .at-filters .at-f :deep(.op-btn) { font-size: 14px; padding-left: 10px; padding-right: 28px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .at-table tr.m-row > td.ct-m { background: transparent !important; box-shadow: none !important; }
  .at-table tr.at-today { background: var(--accent-soft); }
  .at-table tr.at-group { border: 0; background: transparent; padding: 6px 2px 0; }
  .at-table tr.at-group > td { background: transparent !important; box-shadow: none !important; padding: 0; position: static; }
  .at-card:not(.at-full) .at-wrap { max-height: none; overflow: visible; }
}
</style>
