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
        <div class="at-f">
          <span class="at-lbl">Period</span>
          <div class="seg slide inline at-seg" role="group" aria-label="Period">
            <button type="button" :class="{ on: quick === 'today' }" :aria-pressed="String(quick === 'today')" @click="setQuick('today')">Today</button>
            <button type="button" :class="{ on: quick === 'month' }" :aria-pressed="String(quick === 'month')" @click="setQuick('month')">This month</button>
            <button type="button" :class="{ on: quick === 'last' }" :aria-pressed="String(quick === 'last')" @click="setQuick('last')">Last month</button>
          </div>
        </div>
        <label class="at-f"><span class="at-lbl">From</span><input class="input" type="date" v-model="from" :max="to" @change="quick = ''; load()"></label>
        <label class="at-f"><span class="at-lbl">To</span><input class="input" type="date" v-model="to" :min="from" @change="quick = ''; load()"></label>
        <div class="at-f at-f-dept"><span class="at-lbl">Department</span><OptionPicker v-model="deptFilter" :options="deptOptions" label="Department" /></div>
        <div class="at-f at-f-name"><span class="at-lbl">Name</span>
          <OptionPicker multiple searchable :model-value="nameFilter" :options="nameOptions" label="Filter by name"
            placeholder="All names" @update:model-value="v => (nameFilter = v)" /></div>
      </div>

      <div class="kpis">
        <div class="kpi"><div class="label">Days present</div><div class="value">{{ totals.present }}</div><div class="hint">days with a clock-in</div></div>
        <div class="kpi"><div class="label">Late arrivals</div><div class="value" :class="{ alert: totals.late }">{{ totals.late }}</div><div class="hint">after each person's own late time</div></div>
        <div class="kpi"><div class="label">Absent / no clock-out</div><div class="value" :class="{ alert: totals.absent + totals.noClockOut }">{{ totals.absent + totals.noClockOut }}</div>
          <div class="hint">{{ `${totals.absent} absent · ${totals.noClockOut} no clock-out · ${fmtDays(totals.leave)} leave` }}</div></div>
        <div class="kpi"><div class="label">Hours worked</div><div class="value">{{ duration(totals.minutes) || '0h 00m' }}</div><div class="hint">{{ `${totals.short} short day${totals.short === 1 ? '' : 's'} · ${totals.offsite} with off-site` }}</div></div>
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
            <button type="button" class="btn btn-sm" v-if="nameFilter.length" @click="nameFilter = []">Clear name filter</button>
            <button type="button" class="btn btn-sm" @click="openAll">Open all</button>
            <button type="button" class="btn btn-sm" @click="opened = []">Close all</button>
            <button type="button" class="btn btn-sm at-ico" @click="full = !full" :aria-pressed="String(full)" :aria-label="full ? 'Exit full screen' : 'Full screen'" :title="full ? 'Exit full screen (Esc)' : 'Full screen'">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path v-if="!full" d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><path v-else d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg></button>
          </div>
        </div>
        <div class="table-wrap at-wrap">
          <table class="table hover-rows at-table">
            <!-- Fixed column widths, so opening a person's days doesn't make the columns jump (12 Nov 2026) -->
            <colgroup>
              <col class="c-name"><col class="c-pos"><col class="c-date"><col><col class="c-num"><col class="c-num"><col class="c-abs"><col class="c-abs">
              <col class="c-status"><col class="c-act">
            </colgroup>
            <thead>
              <tr>
                <th>Name</th>
                <th>Position</th><th>Date</th><th>Clock in → out</th>
                <th class="num">Work (min)</th><th class="num">Late (min)</th><th class="num">Absent</th><th class="num">Leave</th><th>Status</th><th></th>
              </tr>
            </thead>
            <tbody v-for="g in report.groups" :key="g.title">
              <tr class="at-group"><td :colspan="10"><span class="at-group-name">{{ g.title }}</span></td></tr>
              <template v-for="p in g.people" :key="p.uid">
                <!-- person summary -->
                <tr class="at-person" @click="toggle(p.uid)">
                  <td class="at-who"><button type="button" class="at-caret" :class="{ open: isOpen(p.uid) }" :aria-expanded="String(isOpen(p.uid))" :aria-label="`Show days for ${p.name}`"
                    @click.stop="toggle(p.uid)"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button><b>{{ p.name }}</b></td>
                  <td class="muted">{{ p.position }}</td>
                  <td class="nowrap muted">{{ `${sumOf(p).worked} day${sumOf(p).worked === 1 ? '' : 's'} worked` }}</td>
                  <td><div class="at-pills">
                    <span class="pill amber" v-if="sumOf(p).late">{{ `${sumOf(p).late} late` }}</span>
                    <span class="pill blue" v-if="sumOf(p).offsite">{{ `${sumOf(p).offsite} off-site` }}</span>
                    <span class="pill red" v-if="sumOf(p).missing">{{ `${sumOf(p).missing} missing clock-out` }}</span>
                  </div></td>
                  <td class="num"><b>{{ p.totals.work }}</b></td><td class="num"><b>{{ p.totals.late }}</b></td><td class="num"><b>{{ p.totals.absent }}</b></td><td class="num"><b>{{ fmtDays(p.totals.leave, true) }}</b></td>
                  <td><div class="at-pills">
                    <span class="pill green" v-if="sumOf(p).normal">{{ `${sumOf(p).normal} normal` }}</span>
                    <span class="pill amber" v-if="sumOf(p).short">{{ `${sumOf(p).short} short` }}</span>
                    <span class="pill blue" v-if="p.totals.leave">{{ `${fmtDays(p.totals.leave)} leave` }}</span>
                  </div></td>
                  <td></td>
                </tr>
                <!-- that person's days -->
                <template v-if="isOpen(p.uid)">
                  <tr v-for="row in daysOf(p)" :key="p.uid + row.key" class="at-day" :class="{ 'at-today': row.key === today }">
                    <td></td><td></td>
                    <td class="nowrap" :class="{ 'at-red-text': row.type === 'span' }">{{ row.date }}</td>
                    <td v-if="row.type === 'span'" colspan="6"><span class="pill grey">{{ row.text }}</span></td>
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
                          <span v-if="x.inKind && x.inKind !== 'normal'" :class="resultPill(x.inKind)">{{ x.inResult }}</span>
                          <span v-if="x.outKind && x.outKind !== 'normal'" :class="resultPill(x.outKind)">{{ x.outResult }}</span>
                          <small class="at-fixed" v-if="x.edited" title="Corrected by HR / a Director">fixed</small>
                        </span>
                        </div>
                      </td>
                      <td class="num">{{ row.type === 'work' && row.workMin != null ? row.workMin : '' }}</td>
                      <td class="num">{{ row.lateMin != null ? row.lateMin : '' }}</td>
                      <td class="num">{{ row.absent || '' }}</td>
                      <td class="num">{{ row.leave || '' }}</td>
                      <td><span v-if="row.status" :class="statusPill(row.statusKind)">{{ row.status }}</span>
                        <span v-if="row.leaveText" class="pill blue at-leave-pill">{{ row.leaveText }}</span></td>
                    </template>
                    <td class="at-act">
                      <button type="button" class="btn btn-sm" v-if="canFix(row)" @click="openFix(fixRow(row))"
                        :title="row.att && row.att.sessions[0].lateReason ? `Late reason: ${row.att.sessions[0].lateReason}` : ''">{{ row.att ? 'Fix' : 'Add' }}</button>
                    </td>
                  </tr>
                </template>
              </template>
            </tbody>
            <tbody v-if="!loading && !report.groups.length"><tr><td colspan="10" class="muted">No staff match these filters.</td></tr></tbody>
          </table>
        </div>
        <!-- A short colour key; the full rules fold open underneath -->
        <div class="at-legend">
          <span><span class="pill green">Normal</span> {{ `the day's full hours or more` }}</span>
          <span><span class="pill amber">Short</span> less than that</span>
          <span><span class="pill red">Absent</span> working day, no clock-in, no leave</span>
          <span><span class="pill grey">Rest</span> from each person's working days</span>
          <span><span class="pill blue">Off-site</span> clocked away from every location</span>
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
              <div class="field"><label for="hDate" class="req">Date</label><input id="hDate" class="input" type="date" v-model="hDate" required :disabled="!!hEditing"></div>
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
  minutesOf, clock, hhmm, hm, duration, dayKey, monthRange, weekday, saveCorrection, addHoliday, addHolidays, removeHoliday,
  parseHolidayLines, pad, sessionTimes, dailyReport, reportTotals, reportSheet, generatedStamp, requiredMinutes
} from './attendance.js';
import { loadHRDetails, loadFirstClockIns } from './attendance.js';
import { loadLeaveBetween, leaveByDay, startDates, loadLeaveTypes } from './leave.js';
import { loadSchedules, planFor } from './workdays.js';
import AttendanceWorkDays from './AttendanceWorkDays.vue';

const toTime = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const toMin = t => { const [h, m] = String(t || '0:0').split(':').map(Number); return h * 60 + m; };
const formOf = c => ({ officeName: c.officeName, address: c.address || '', lat: c.lat, lng: c.lng, radiusM: c.radiusM,
  start: toTime(c.workStartMin), late: toTime(c.lateAfterMin), end: toTime(c.workEndMin), workDays: [...(c.workDays || [])], allowOffsite: c.allowOffsite !== false,
  leaveEnabled: c.leaveEnabled !== false,
  places: (c.places || []).map(p => ({ name: p.name, address: p.address || '', lat: p.lat, lng: p.lng, radiusM: p.radiusM, paste: '', pasteOk: true })) });
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default {
  components: { OptionPicker, Paged, AttendanceWorkDays },
  data() {
    const m = monthRange(0);
    return {
      KIND, DAY_NAMES, MAIN_PLACE, MAX_PLACES, tab: 'records', loading: true, busy: false, exporting: false, error: '', okMsg: '',
      // scheds: working days per department / person (2 Dec 2026)
      cfg: { ...DEFAULT_CFG }, scheds: {}, staff: [], records: [], holidays: {}, allHolidays: {}, firstDay: null,
      leaveList: [], starts: {},   // approved leave touching the dates shown; each person's own start (26 Nov 2026)
      from: m.from, to: m.to, quick: 'month', nameFilter: [], deptFilter: '', full: false, opened: [], hideRest: true,
      fix: null, hDate: '', hName: '', hBulk: '', hYear: new Date().getFullYear(), removing: '',
      hExcept: [], hEditing: '', hSearch: '',   // holiday form: uids left out, the date being edited, name search
      placeOpen: -1, placeRemoving: -1,   // Locations card: the one being edited (-1 = none), the one asked to remove
      form: formOf(DEFAULT_CFG)
    };
  },
  computed: {
    myUid() { return useSession().user?.uid; },
    today() { return dayKey(); },
    // The Daily Report (payroll layout): every person, every day of the range. Table and Excel both use it.
    report() {
      return dailyReport({ records: this.records, staff: this.staff, holidays: this.holidays, cfg: this.cfg, from: this.from, to: this.to,
        today: this.today, firstDay: this.firstDay, deptLabel: r => ROLE_LABEL[r] || r || '', staffFilter: this.nameFilter, deptFilter: this.deptFilter,
        leave: this.leaveMap, starts: this.starts, scheds: this.scheds });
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
    rangeText() { return this.from === this.to ? this.dateText(this.from) : `${this.dateText(this.from)} – ${this.dateText(this.to)}`; },
    fixSessions() {
      const list = this.fix?.row.rec?.sessions || [];
      return list.map((x, i) => ({ n: x.session > 1 ? x.session : 1,
        label: `${i + 1}. ${clock(x.clockIn)} – ${x.clockOut ? clock(x.clockOut) : 'no clock-out'}` }));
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
    }
  },
  async mounted() {
    window.addEventListener('keydown', this.onKey);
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
  },
  beforeUnmount() { window.removeEventListener('keydown', this.onKey); },
  methods: {
    onKey(e) { if (e.key !== 'Escape') return; if (this.fix) this.closeFix(); else if (this.full) this.full = false; },
    clock, duration, minutesOf, hm, weekday, sessionTimes,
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
    daysOf(p) { return this.hideRest ? p.rows.filter(r => r.type !== 'span' && r.type !== 'blank') : p.rows; },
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
    canFix(row) { return row.uid !== this.myUid && row.key <= this.today && !(row.att && row.att.open && row.key === this.today) && (row.type === 'work' || row.type === 'absent' || ((row.type === 'blank' || row.type === 'leave') && row.key < this.today)); },
    fixRow(row) { return { uid: row.uid, name: row.name, role: row.role, date: row.key, rec: row.att }; },
    dateText(k) { if (!k) return ''; const [y, m, d] = k.split('-'); return `${+d} ${MON[+m - 1]} ${y}`; },
    deptOf(r) { const s = this.staff.find(x => x.uid === r.uid); return r.rec?.department || ROLE_LABEL[r.role || s?.role] || r.role || ''; },
    setQuick(q) {
      this.quick = q;
      if (q === 'today') { this.from = this.to = this.today; }
      else { const m = monthRange(q === 'last' ? -1 : 0); this.from = m.from; this.to = m.to; }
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
.at-tabs { flex-wrap: wrap; }
.at-tab-link { display: inline-flex; align-items: center; gap: 4px; align-self: center; font-size: 13px; color: var(--accent); text-decoration: none; padding: 0 8px; }
.at-lbl { display: block; font-size: 11px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--muted); }
.at-filters { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 14px 16px; padding: 14px 16px; margin-bottom: 16px; }
.at-f { display: flex; flex-direction: column; gap: 6px; margin: 0; }
.at-f .input { height: 38px; width: 160px; }
.at-f-dept { min-width: 180px; }
.at-f-name { flex: 1 1 220px; min-width: 200px; }
.at-f :deep(.op-btn) { height: 38px; }
.at-seg { height: 38px; }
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
.at-hol-row { display: grid; grid-template-columns: 120px minmax(0, 1fr) 170px 150px; gap: 12px; align-items: center; padding: 10px 16px; border-bottom: 1px solid var(--border); }
.at-hol-date { display: flex; flex-direction: column; }
.at-hol-acts { display: flex; gap: 8px; justify-content: flex-end; }
@media (max-width: 700px) { .at-hol-row { grid-template-columns: 1fr auto; } .at-hol-name { grid-column: 1 / -1; order: 3; } }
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
.at-table { table-layout: fixed; min-width: 1240px; width: 100%; }
.at-table col.c-name { width: 200px; }
.at-table col.c-pos { width: 130px; }
.at-table col.c-date { width: 120px; }
.at-table col.c-num { width: 88px; }
.at-table col.c-abs { width: 72px; }
.at-table col.c-status { width: 168px; }
.at-table col.c-act { width: 64px; }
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
@media (max-width: 900px) { .kpis { grid-template-columns: repeat(2, minmax(0,1fr)); } }
</style>
