<template>
  <main class="content">
    <div class="loading-bar" v-show="loading || busy"></div>

    <div class="page-head" :style="selOpen ? 'margin-bottom:0' : ''">
      <div v-show="!selOpen">
        <h1>Owner Payouts</h1>
        <div class="sub">{{ `${monthName(month)} · ${propertyName()} · owner statements by checkout month` }}</div>
      </div>
      <div class="head-tools" v-show="!selOpen">
      <span class="pill" v-show="propertyId" :class="completed ? 'green' : (doneCount() ? 'blue' : 'grey')">{{ completed ? 'Completed' : (doneCount() ? `${doneCount()} of ${rows.length} completed` : 'Open') }}</span>
      <PropertyPicker v-model="propertyId" :properties="properties" @change="load()" />
      <MonthPicker :ahead="1" v-model="month" @change="load()" />
      <div class="dl-wrap" v-show="propertyId">
        <button class="btn btn-primary" type="button" @click="dlOpen = !dlOpen" :disabled="!rows.length || busy" aria-haspopup="menu" :aria-expanded="String(dlOpen)">Download
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></button>
        <div class="dl-back" v-if="dlOpen" @click="dlOpen = false"></div>
        <div class="dl-menu" v-if="dlOpen" role="menu">
          <button role="menuitem" @click="dlOpen = false; downloadXlsx()">Statements (.xlsx)</button>
          <button role="menuitem" v-if="rows.some(r => r.fixed)" @click="dlOpen = false; downloadFixedRent()">Fixed rent summary (.xlsx)</button>
          <button role="menuitem" v-if="rows.some(r => r.fixed)" @click="dlOpen = false; downloadFixedRent('pdf')">Fixed rent summary (.pdf)</button>
        </div>
      </div>
      </div>
    </div>

    <div class="notice warn" v-show="!loading && !properties.length">No properties yet. Upload an eZee report first; it creates the property and its units.</div>

    <div v-show="!selOpen">
    <section class="kpis" v-show="rows.length">
      <button type="button" class="card kpi kpi-link" @click="kpiGo('all')"><div class="label">Total rental income</div><div class="value">{{ rm(summary.income) }}</div><div class="hint">{{ `${bookingCount()} bookings · ${rows.length} units` }}</div></button>
      <button type="button" class="card kpi kpi-link" @click="kpiGo('all')"><div class="label">Bal to pay owners</div><div class="value">{{ rm(summary.balToPay) }}</div><div class="hint">{{ `Fixed ${amt(summary.fixed)} · Profit sharing ${amt(summary.share)}` }}</div></button>
      <button type="button" class="card kpi kpi-link" :class="{ on: filter === 'negative' }" @click="kpiGo('negative')"><div class="label">Carried forward</div><div class="value" :class="summary.carried ? 'alert' : ''">{{ rm(summary.carried) }}</div><div class="hint">{{ `Negative balances go to ${monthName(nextMonth(month))}` }}</div></button>
      <button type="button" class="card kpi kpi-link" @click="kpiGo(null, 'checks')"><div class="label">Needs attention</div><div class="value" :class="checklist.length ? 'alert' : ''">{{ checklist.length }}</div><div class="hint">Must be zero to complete</div></button>
    </section>

    <div class="toolbar" v-show="rows.length" ref="list">
      <input class="input" type="search" placeholder="Search unit" v-model="search" aria-label="Search unit">
      <OptionPicker v-model="filter" :options="filterOptions" label="Filter" />
    </div>

    <!-- Pool Sharing check: every pool unit needs a purchase price, and units with no bookings are confirmed by hand -->
    <section class="card pool-check" v-if="!loading && poolRows().some(r => r.status !== 'completed')">
      <div class="card-head"><h2>Pool Sharing check</h2><span class="help">{{ poolHead() }}</span></div>
      <div class="pool-box" v-if="poolMissing().length">
        <b>{{ `Purchase price missing (${poolMissing().length})` }}</b>
        <span>{{ `${poolMissing().map(r => r.unitCode).join(', ')}. The pot is split by purchase price, so every pool unit needs one.` }}</span>
        <RouterLink class="navlink" :to="`/Portfolio/properties?property=${propertyId}&ptab=units`">Open the Units tab →</RouterLink>
      </div>
      <div class="pool-zero" v-if="poolZeroRows().length">
        <p class="help" style="margin:0 0 6px">These pool units have no bookings this month. They still get their share. Tick each one to confirm.</p>
        <template v-for="r in poolZeroRows()" :key="r.unitId">
          <label class="pool-tick" :class="{ warn: !poolZero[r.unitId] }"><input type="checkbox" :checked="!!poolZero[r.unitId]" :disabled="busy || r.status === 'completed' || !canEditPool()" @change="confirmZero(r, $event.target.checked)">
            <b>{{ r.unitCode }}</b> Confirmed 0 bookings<span class="help" v-if="poolZero[r.unitId]">{{ ` · ${poolZero[r.unitId].byName || ''}${poolZero[r.unitId].at?.toDate ? ', ' + dmy(poolZero[r.unitId].at.toDate().toISOString().slice(0, 10)) : ''}` }}</span></label>
        </template>
      </div>
      <div class="pool-total" v-if="poolOneOwner()">
        <b>One owner: totals for the whole property</b>
        <span>{{ `Pot RM ${amt(poolInfo()?.pot)} · Net Rental # RM ${amt(poolInfo()?.netRental)} · fees RM ${amt(poolRows().reduce((t, r) => t + r.totals.serviceFee + r.totals.utilityFee + r.totals.sstOnFee, 0))} · payout RM ${amt(poolRows().reduce((t, r) => t + r.totals.payout, 0))}` }}</span>
      </div>
      <div class="actions pool-actions"><span class="help">{{ `${poolMissing().length} price${poolMissing().length === 1 ? '' : 's'} missing · ${poolUnconfirmed().length} unit${poolUnconfirmed().length === 1 ? '' : 's'} not confirmed` }}</span>
        <button class="btn btn-primary" :disabled="busy || !!poolMissing().length || !!poolUnconfirmed().length" @click="makePool()">Make pool statements</button></div>
    </section>

    <section class="card" v-show="rows.length || (!loading && propertyId)">
      <div class="card-head"><h2>{{ `Statements · ${monthName(month)} · ${rows.length} units` }}</h2>
        <span class="help head-note">{{ completed ? `${monthName(month)} is completed. Statements are read-only.` : (checklist.length ? `${checklist.length} item${checklist.length === 1 ? '' : 's'} to fix before those units can be completed. Draft statements recalculate by themselves.` : 'All clear. Open each unit\'s statement to review it, then Approve & complete it.') }}</span></div>
    <Paged :items="shown()" v-slot="{ pageRows }">
    <div class="table-wrap stmt-wrap">
      <table class="table">
        <thead><tr><th>Unit</th><th>Arrangement</th><th class="num">Bookings</th><th class="num">Income</th>
          <th class="num">Fees & expenses</th><th class="num">Payout</th><th>Status</th><th></th></tr></thead>
        <tbody>
          <tr v-if="!rows.length" class="no-rows"><td colspan="8">No bookings or fixed-rent units for this month. Upload the eZee report for it first.</td></tr>
          <template v-for="r in pageRows" :key="r.unitId">
            <tr class="clickable m-row" @click="open(r)">
              <td><b>{{ r.unitCode }}</b></td>
              <td>{{ r.arrangementLabel }}</td>
              <td class="num">{{ r.bookingCount }}</td>
              <td class="num">{{ amt(r.totals.totalReceivable) }}</td>
              <td class="num">{{ amt(r.fixed ? r.totals.reimburse - r.totals.deduction : -(r.totals.serviceFee + r.totals.utilityFee + r.totals.sstOnFee) + r.totals.totalExpenses) }}</td>
              <td class="num" :class="r.totals.payout < 0 ? 'neg-amt' : ''"><b>{{ amt(r.totals.payout) }}</b></td>
              <td class="st-cell"><span class="pill" :class="r.status === 'completed' ? 'green' : sentState(r) === 'submitted' ? 'blue' : sentState(r) === 'returned' ? 'amber' : 'grey'">{{ r.status === 'completed' ? 'Completed' : sentState(r) === 'submitted' ? 'Sent to Director' : sentState(r) === 'returned' ? 'Sent back' : 'Open' }}</span><span class="pill" :class="STATUS[r.status][1]" v-if="r.status !== 'completed' && r.status !== 'draft'">{{ STATUS[r.status][0] }}</span></td>
              <td class="num"><button class="editlink" @click.stop="open(r)">{{ r.status === 'completed' || sentState(r) === 'submitted' ? 'View' : 'Edit' }}</button></td>
              <!-- 3 Dec 2026 (Khairul): phone card (shared .mc styles in app.css) -->
              <td class="ct-m"><div class="mc"><div class="mc-body">
                <div class="mc-top"><span class="mc-title">{{ r.unitCode }}</span><span class="mc-tags"><span class="pill" :class="r.status === 'completed' ? 'green' : sentState(r) === 'submitted' ? 'blue' : sentState(r) === 'returned' ? 'amber' : 'grey'">{{ r.status === 'completed' ? 'Completed' : sentState(r) === 'submitted' ? 'Sent to Director' : sentState(r) === 'returned' ? 'Sent back' : 'Open' }}</span><span class="pill" :class="STATUS[r.status][1]" v-if="r.status !== 'completed' && r.status !== 'draft'">{{ STATUS[r.status][0] }}</span></span></div>
                <div class="mc-sub">{{ `${r.arrangementLabel} · ${r.bookingCount} ${r.bookingCount === 1 ? 'booking' : 'bookings'}` }}</div>
                <div class="mc-sub">{{ `Income ${amt(r.totals.totalReceivable)} · Fees & expenses ${amt(r.fixed ? r.totals.reimburse - r.totals.deduction : -(r.totals.serviceFee + r.totals.utilityFee + r.totals.sstOnFee) + r.totals.totalExpenses)}` }}</div>
                <div class="mc-line"><span>Payout</span><b :class="r.totals.payout < 0 ? 'neg-amt' : ''">{{ `RM ${amt(r.totals.payout)}` }}</b></div>
              </div></div></td>
            </tr>
          </template>
        </tbody>
        <tfoot><tr class="m-row"><td colspan="3">Total</td><td class="num">{{ amt(summary.income) }}</td><td></td><td class="num">{{ amt(rows.reduce((s, r) => s + r.totals.payout, 0)) }}</td><td></td><td></td>
          <td class="ct-m"><div class="mc-body">
            <div class="mc-line"><span>Total income</span><b>{{ `RM ${amt(summary.income)}` }}</b></div>
            <div class="mc-line"><span>Total payout</span><b>{{ `RM ${amt(rows.reduce((s, r) => s + r.totals.payout, 0))}` }}</b></div>
          </div></td></tr></tfoot>
      </table>
    </div>
    </Paged>
    </section>
    <div class="grid-2 fill" style="margin-top:24px" v-show="!loading && propertyId">
      <section class="card" ref="checks">
        <div class="card-head"><h2>Before you can complete</h2>
          <button class="btn btn-sm starter-btn" v-if="starterAvailable()" @click="starterAsk = !starterAsk" :aria-expanded="starterAsk"
            title="Fill in the D'Majestic units that aren't set up"><Icon name="bolt" /> Starter settings</button></div>
        <!-- Starter settings: a slim confirm strip instead of a big box -->
        <div class="starter-strip" v-if="starterAvailable() && starterAsk">
          <span>Set arrangement and fixed rent for the D'Majestic units that aren't set up (Accounting's Sep 2026 set-up), from <b>{{ monthName(month) }}</b>. You can edit any unit afterwards.</span>
          <span class="starter-acts"><button class="btn btn-sm" @click="starterAsk = false">Cancel</button><button class="btn btn-sm btn-primary" @click="loadStarter(); starterAsk = false" :disabled="busy">Load</button></span>
        </div>
        <div class="rows checks-rows">
          <Paged :items="checklist" :size="4" v-slot="{ pageRows }">
          <template v-for="(c, i) in pageRows" :key="c.text + i">
            <div class="row"><span>{{ c.text }}</span>
              <button class="btn" v-show="!!c.label" @click="c.action()">{{ c.label }}</button></div>
          </template>
          </Paged>
          <div class="empty" v-show="!checklist.length && !completed">All clear. Open each unit's statement, then send it to the Director for approval.</div>
          <div class="empty" v-show="completed">Month completed. Statements are read-only.</div>
        </div>
      </section>

      <section class="card">
        <div class="card-head"><h2>Payment to owner</h2></div>
        <div class="rows">
          <div class="row"><span>Total rental income</span><span class="r">{{ amt(summary.income) }}</span></div>
          <div class="row"><span>Fixed rent</span><span class="r">{{ amt(summary.fixed) }}</span></div>
          <div class="row"><span>Profit sharing</span><span class="r">{{ amt(summary.share) }}</span></div>
          <div class="row"><b>Bal to pay (positive balances only)</b><b class="r">{{ amt(summary.balToPay) }}</b></div>
          <div class="row"><span>Units completed</span><span class="r">{{ `${doneCount()} of ${rows.length}` }}</span></div>
        </div>
        <p class="help" style="margin-top:14px">{{ `${doneCount()} of ${rows.length} unit statements completed. Each unit is sent to the Director from its own statement page and completed once approved.` }}</p>
      </section>
    </div>


    </div>

    <!-- Unit statement page (Figma 7:197) -->
    <template v-if="selOpen">
      <div class="stmt-page" v-esc="() => { selOpen = false }">
        <button class="navlink" style="margin-bottom:8px" @click="selOpen = false">← Back to Month-end payout</button>
        <div class="modal-back" v-if="editAsk" @click.self="editAsk = false" v-esc="() => { editAsk = false }">
          <div class="modal" role="dialog" aria-modal="true" aria-label="Reason for the changes">
            <h2>Why are you changing these bookings?</h2>
            <p class="help" style="margin:0 0 12px">The reason goes in the audit log with the old and new values.</p>
            <div class="field"><label for="editWhy">Reason</label><textarea class="input" id="editWhy" v-model="editReason" placeholder="e.g. eZee price was wrong, corrected from the invoice" ref="editWhy"></textarea></div>
            <div class="modal-foot"><button class="btn" @click="editAsk = false" :disabled="busy">Back</button><button class="btn btn-primary" @click="saveEdit()" :disabled="busy || !editReason.trim()">Save changes</button></div>
          </div>
        </div>
        <RemoveBookingsModal v-if="removeAsk" :property-id="propertyId" :unit-id="sel.unitId" :unit-code="sel.unitCode" :month="month" :bookings="pickedBookings()" @close="removeAsk = false" @done="onRemoved" />
        <AddBookingModal v-if="addOpen" :property-id="propertyId" :unit-id="sel.unitId" :unit-code="sel.unitCode" :month="month" @close="addOpen = false" @added="onAdded" />
        <div class="modal-back" v-if="ctripEdit" @click.self="ctripEdit = null" v-esc="() => { ctripEdit = null }">
          <div class="modal" role="dialog" aria-modal="true" aria-label="Ctrip amount">
            <h2>Ctrip booking {{ ctripEdit.reservationNo }}</h2>
            <div class="ctrip-opts">
              <label><input type="radio" value="" v-model="ctripKind[ctripEdit.reservationNo]"> <b>Customer paid</b><span class="help">The amount Trip.com says the guest paid. The PMS works out the owner share.</span></label>
              <label><input type="radio" value="owner" v-model="ctripKind[ctripEdit.reservationNo]"> <b>Owner share</b><span class="help">The final amount for the owner, for example from Accounting's statement. Guest paid stays empty.</span></label>
            </div>
            <div class="field"><label for="ctripAmt">Amount (RM)</label><input class="input" id="ctripAmt" type="number" step="0.01" v-model="ctripInput[ctripEdit.reservationNo]" @keyup.enter="saveCtripModal()"></div>
            <div class="modal-foot"><button class="btn" @click="ctripEdit = null">Cancel</button><button class="btn btn-primary" @click="saveCtripModal()" :disabled="busy || !ctripInput[ctripEdit.reservationNo]">Save</button></div>
          </div>
        </div>
        <div class="page-head" style="margin-bottom:16px">
          <div><h1 style="font-size:24px">{{ `${sel.unitCode} · ${monthName(month)}` }}</h1>
            <div class="sub">{{ sel.arrangementLabel + (sel.fixed ? ` · RM ${amt(sel.rates.fixedRentAmount)} a month` : ` · service ${pct(sel.rates.serviceFeePct)}, utility ${pct(sel.rates.utilityFeePct)}` + (sel.rates.sstOnFeePct ? `, SST on fee ${pct(sel.rates.sstOnFeePct)}` : '')) }}</div>
            <div class="sub" v-if="sel.pool">{{ `Pool: pot RM ${amt(sel.pool.pot)} · Net Rental # RM ${amt(sel.pool.netRental)} (${pct(sel.pool.netRentalPct)}) · this unit ${(sel.pool.unitPct * 100).toFixed(3)}% · share RM ${amt(sel.pool.share)}` }}</div></div>
          <div class="head-tools">
            <span class="pill" :class="STATUS[sel.status][1]">{{ STATUS[sel.status][0] }}</span>
            <button class="btn" v-show="!locked(sel)" @click="openSettings(unitById(sel.unitId))">Unit settings</button>
            <button class="btn" @click="downloadStatement()" :disabled="busy">Download xlsx</button>
            <button class="btn" @click="downloadStatement('pdf')" :disabled="busy || sel.status !== 'completed'" :title="sel.status !== 'completed' ? 'The owner PDF is available after the Director approves' : ''">Download PDF</button>
          </div>
        </div>
        <div class="notice warn" v-show="sel.lines.some(l => l.estimated)">{{ `${sel.lines.filter(l => l.estimated).length} Trip.com booking${sel.lines.filter(l => l.estimated).length === 1 ? ' is' : 's are'} estimated at 15%. Type the amount Trip.com paid on the booking line to finish this statement.` }}</div>
        <div class="side-grid stmt-grid">
        <section class="card" style="min-width:0">
          <div>
            <div class="notice warn" v-show="sel.status === 'notSetUp'">This unit isn't set up, so 20% service fee is assumed. Open Unit settings to set its arrangement.</div>
            <div class="notice warn" v-show="sel.status === 'poolCheck'">Pool Sharing: a purchase price is missing on this property's pool units, so the shares can't be worked out. Add it on the Units tab.</div>
            <div class="card-head"><h2>{{ (sel.fixed ? 'Bookings (kept by Widebed, shown for audit)' : 'Bookings') + ` · ${sel.lines.length}` }}</h2>
              <span class="mb-wrap" v-show="!editing && !removing && !locked(sel)">
                <button class="btn" @click="menuOpen = !menuOpen" :disabled="busy" aria-haspopup="menu" :aria-expanded="menuOpen" title="Edit, add or remove bookings">Manage bookings &#9662;</button>
                <template v-if="menuOpen">
                  <div class="mb-back" @click="menuOpen = false"></div>
                  <div class="mb-pop" role="menu">
                    <button type="button" role="menuitem" :disabled="!sel.lines.length" @click="menuOpen = false; startEdit()">Edit all</button>
                    <button type="button" role="menuitem" @click="openAdd()">Add booking</button>
                    <button type="button" role="menuitem" :disabled="!sel.lines.length" @click="startRemove()">Remove bookings</button>
                  </div>
                </template>
              </span>
              <span class="edit-btns" v-if="removing"><span class="help">{{ `${picked.length} selected` }}</span><button class="btn" @click="cancelRemove()" :disabled="busy">Cancel</button><button class="btn btn-primary" @click="openRemove()" :disabled="busy || !picked.length">Remove</button></span>
              <span class="edit-btns" v-if="editing"><button class="btn" @click="cancelEdit()" :disabled="busy">Cancel</button><button class="btn btn-primary" @click="completeEdit()" :disabled="busy">Complete</button></span></div>
            <div class="table-wrap">
              <table class="table">
                <thead><tr><th v-if="removing" style="width:34px"></th><th>Reservation</th><th>Source</th><th>Check-in</th><th>Check-out</th><th class="num">Nights</th><th class="num">Guest paid</th><th class="num">Platform cut</th><th class="num">Owner share</th><th class="num" v-show="sel.lines.some(l => l.financeAmount != null)" title="Accounting's amount for this booking, from their completed statement">Accounting</th><th>Status</th><th title="Tick when the site's commission also applies to the cleaning fee">Cleaning fee</th></tr></thead>
                <tbody>
                  <template v-for="l in sel.lines" :key="l.id || l.reservationNo">
                    <tr v-if="editing && draft[l.id || l.reservationNo]" class="editing-row">
                      <template v-for="d in [draft[l.id || l.reservationNo]]" :key="0">
                      <td><input class="input cell-in" v-model="d.reservationNo" aria-label="Reservation"></td>
                      <td><input class="input cell-in" v-model="d.source" aria-label="Source"></td>
                      <td><DateInput class="cell-in" v-model="d.arrival" aria-label="Check-in" /></td>
                      <td><DateInput class="cell-in" v-model="d.departure" aria-label="Check-out" /></td>
                      <td class="num"><input class="input cell-in num-in" type="number" step="1" v-model="d.nights" aria-label="Nights"></td>
                      <td class="num"><input class="input cell-in num-in" type="number" step="0.01" v-model="d.guestPaid" aria-label="Guest paid"></td>
                      <td class="num"><input class="input cell-in num-in" type="number" step="0.01" v-model="d.platform" aria-label="Platform cut"></td>
                      <td class="num"><input class="input cell-in num-in" type="number" step="0.01" v-model="d.pto" aria-label="Owner share"></td>
                      <td class="num" v-show="sel.lines.some(x => x.financeAmount != null)">{{ amt(l.financeAmount) }}</td>
                      <td><span class="pill blue">Editing</span></td><td class="muted">-</td>
                      </template>
                    </tr>
                    <tr v-else class="m-row" :class="{ est: l.estimated }">
                      <td v-if="removing"><input type="checkbox" :value="l.id || l.reservationNo" v-model="picked" :aria-label="'Select ' + l.reservationNo"></td>
                      <td><span>{{ l.reservationNo }}</span><div class="tag-est" v-show="l.note && !l.estimated" :title="l.note">{{ l.note }}</div><div class="tag-moved" v-if="l.moved">{{ 'Moved from ' + l.moved }}</div></td>
                      <td>{{ l.source }}</td>
                      <td>{{ dmy(l.arrival) }}</td><td>{{ dmy(l.departure) }}</td>
                      <td class="num">{{ l.nights }}</td>
                      <td class="num">
                        <span>{{ l.guestPaid == null ? '' : amt(l.guestPaid) }}</span>
                        <button v-if="l.otaKey === 'ctrip' && !locked(sel) && !editing" type="button" class="btn ctrip-btn" @click="openCtrip(l)">{{ l.estimated ? 'Enter amount' : 'Edit' }}</button>
                      </td>
                      <td class="num muted">{{ l.platform == null ? '' : amt(-l.platform) }}</td>
                      <td class="num"><b>{{ amt(l.pto) }}</b></td>
                      <td class="num" v-show="sel.lines.some(l => l.financeAmount != null)" :class="{ 'neg-amt': l.financeAmount != null && Math.abs(l.financeAmount - l.pto) >= 0.05 }">{{ amt(l.financeAmount) }}</td>
                      <td><span class="pill" :class="l.manual || l.estimated ? 'amber' : (l.edited ? 'blue' : 'green')">{{ l.manual ? 'Manual' : l.estimated ? 'Estimated' : (l.edited ? 'Edited' : (l.final ? 'Final' : 'Entered')) }}</span></td>
                      <td><label v-if="l.cleaning > 0 && l.method === 'Net'" class="cl-in" :title="'Commission also taken off the cleaning fee (RM ' + amt(l.cleaning) + ')'"><input type="checkbox" :checked="l.cleaningIn" :disabled="busy || locked(sel)" @change="saveCleaning(l, $event.target.checked)" :aria-label="'Cleaning fee in commission for ' + l.reservationNo"> {{ amt(l.cleaning) }}</label><span class="muted" v-else>-</span></td>
                      <td class="ct-m"><div class="mc-body">
                        <div class="mc-top"><label class="mc-title"><input type="checkbox" class="mc-pick" v-if="removing" :value="l.id || l.reservationNo" v-model="picked" :aria-label="'Select ' + l.reservationNo">{{ l.reservationNo }}</label><span class="mc-tags"><span class="pill" :class="l.manual || l.estimated ? 'amber' : (l.edited ? 'blue' : 'green')">{{ l.manual ? 'Manual' : l.estimated ? 'Estimated' : (l.edited ? 'Edited' : (l.final ? 'Final' : 'Entered')) }}</span></span></div>
                        <div class="mc-sub">{{ `${l.source} · ${l.nights} ${l.nights === 1 ? 'night' : 'nights'}` }}</div>
                        <div class="mc-sub">{{ `${dmy(l.arrival)} to ${dmy(l.departure)}` }}</div>
                        <div class="mc-sub">{{ [l.guestPaid == null ? '' : `Guest paid ${amt(l.guestPaid)}`, l.platform == null ? '' : `Platform cut ${amt(-l.platform)}`].filter(Boolean).join(' · ') }}</div>
                        <div class="mc-warn" v-if="l.note && !l.estimated">{{ l.note }}</div>
                        <div class="mc-sub" v-if="l.moved">{{ 'Moved from ' + l.moved }}</div>
                        <div class="mc-sub" v-if="l.financeAmount != null" :class="{ 'neg-amt': Math.abs(l.financeAmount - l.pto) >= 0.05 }">{{ `Accounting ${amt(l.financeAmount)}` }}</div>
                        <label class="mc-sub cl-in" v-if="l.cleaning > 0 && l.method === 'Net'"><input type="checkbox" :checked="l.cleaningIn" :disabled="busy || locked(sel)" @change="saveCleaning(l, $event.target.checked)"> {{ `Commission on cleaning fee ${amt(l.cleaning)}` }}</label>
                        <button v-if="l.otaKey === 'ctrip' && !locked(sel) && !editing" type="button" class="btn ctrip-btn mc-ctrip" @click="openCtrip(l)">{{ l.estimated ? 'Enter Trip.com amount' : 'Edit Trip.com amount' }}</button>
                        <div class="mc-line"><span>Owner share</span><b>{{ `RM ${amt(l.pto)}` }}</b></div>
                      </div></td>
                    </tr>
                  </template>
                  <tr v-show="!sel.lines.length"><td colspan="11" class="muted">No bookings checked out this month.</td></tr>
                </tbody>
              </table>
            </div>
            <RemovedBookings :bookings="removedList()" :locked="!!locked(sel)" :disabled="busy" :property-id="propertyId" :unit-id="sel.unitId" :month="month" @restored="onRestored" @deleted="onDeleted" />
          </div>
        </section>
        <section class="card">
          <div class="card-head"><h2>Statement summary</h2></div>
            <StatementLines :sel="sel" :property-id="propertyId" :month="month" />
            <p class="help" v-show="!locked(sel)" style="margin-top:14px">Add expenses on the <RouterLink class="link" :to="{ path: '/Finance/expenses', query: { property: propertyId, month, add: 1 } }">Expenses page</RouterLink>.</p>
          <!-- Approve & complete is per unit (Khairul, Oct 2026) -->
          <div class="unit-done" v-if="sel.status === 'completed'">
            <p class="help" style="margin:14px 0 10px">{{ `Completed${sel.completedByName ? ' by ' + sel.completedByName : ''}${sel.revision > 1 ? ` · revision ${sel.revision}` : ''}. This statement is read-only.` }}</p>
            <button class="btn" v-show="canRecall() && !reopening && !paidOut(sel)" @click="reopening = true" :disabled="busy">Reopen statement (Director)</button>
            <p class="help" v-if="paidOut(sel)">Paid to the owner, so it can't be reopened. A Director can undo the payment on Invoices & Receipts first.</p>
          </div>
          <div class="unit-done" v-else-if="sentState(sel) === 'submitted'">
            <div class="notice ok">{{ `Sent to the Director${approvals[sel.unitId].submittedByName ? ' by ' + approvals[sel.unitId].submittedByName : ''}. The numbers are frozen until they approve or send it back.` }}</div>
            <RouterLink class="btn btn-primary" to="/Finance/statement-approvals" v-if="isDir()" style="margin-right:8px">Review in Statement Approvals</RouterLink>
            <button class="btn" v-show="!pulling" @click="pulling = true" :disabled="busy">Pull back</button>
            <ConfirmReason v-if="pulling" :title="`Pull ${sel.unitCode} back?`" text="It becomes editable again. You can send it again when it is ready." label="Reason" placeholder="e.g. A booking was missing" v-model="pullReason" confirm-text="Pull back" :busy="busy" @confirm="pullBack()" @cancel="pulling = false" />
          </div>
          <div class="actions" style="margin-top:14px" v-else>
            <div class="notice error" v-if="sentState(sel) === 'returned'">{{ `Sent back by ${approvals[sel.unitId].returnedByName || 'the Director'}: ${approvals[sel.unitId].returnReason}` }}</div>
            <div class="rows" style="width:100%" v-show="blockers(sel).length">
              <template v-for="(c, i) in blockers(sel)" :key="i"><div class="row"><span class="neg-amt">{{ c.text }}</span></div></template>
            </div>
            <button class="btn btn-primary" v-show="!confirming" @click="askComplete()" :disabled="busy || editing || blockers(sel).length > 0" :title="editing ? 'Save or cancel your edits first' : ''">Send to Director</button>
          </div>
          <template v-if="confirming && !locked(sel)">
            <div class="confirm-box" id="completeBox" ref="completeBox">
              <b>{{ `Send ${sel.unitCode} to the Director?` }}</b>
              <p class="help" style="margin:4px 0 10px">{{ `The numbers freeze (payout RM ${amt(sel.totals.payout)}) until the Director approves it, sends it back, or you pull it back.` }}</p>
              <div class="actions"><button class="btn btn-primary" @click="complete()" :disabled="busy">Yes, send</button><button class="btn" @click="confirming = false">Cancel</button></div>
            </div>
          </template>
          <template v-if="reopening && sel.status === 'completed'">
            <ConfirmReason :title="`Reopen ${sel.unitCode}?`" text="The statement stays saved. Completing again saves a new revision and keeps the old one. Its brought-forward line in the next month is removed." v-model="overrideReason" confirm-text="Reopen" :busy="busy" @confirm="reopen()" @cancel="reopening = false" />
          </template>
        </section>
        </div>
        <section class="card" style="margin-top:20px">
            <div class="card-head"><h2>Monthly payout summary <span class="help">{{ month.slice(0, 4) }}</span></h2></div>
            <div class="table-wrap">
              <table class="table payout-strip">
                <thead><tr><template v-for="m in yearMonths()" :key="m"><th class="num">{{ SHORT[+m.slice(5) - 1] }}</th></template><th class="num total-col">Total</th></tr></thead>
                <tbody><tr><template v-for="m in yearMonths()" :key="m">
                  <td class="num" :class="{ 'neg-amt': (payoutFor(sel, m)?.value ?? 0) < 0, muted: payoutFor(sel, m)?.draft }"
                      :title="payoutFor(sel, m)?.label || ''">{{ payoutFor(sel, m) ? amt(payoutFor(sel, m).value) : '' }}</td>
                </template><td class="num total-col"><b>{{ amt(yearTotal(sel)) }}</b></td></tr></tbody>
              </table>
            </div>
            <p class="help" style="margin-top:6px">Past months come from completed months in the PMS, or from Accounting's statements uploaded on Upload eZee report. Hover a number to see where it came from.</p>
        </section>
      </div>
    </template>

    <!-- Unit settings panel -->
    <template v-if="settingsOpen">
      <div>
        <div class="drawer-back" style="z-index:50" @click="settingsOpen = false"></div>
        <aside class="drawer" style="z-index:51" role="dialog" aria-label="Unit settings" v-esc="() => { settingsOpen = false }">
          <div class="drawer-head"><h2>{{ `Unit settings · ${set.unitCode}` }}</h2><button class="icon-btn" @click="settingsOpen = false" aria-label="Close">×</button></div>
          <form class="drawer-body" id="setForm" @submit.prevent="saveSettings()">
            <div class="notice error" v-show="set.error">{{ set.error }}</div>
            <div class="field">
              <label for="sArr">Arrangement</label>
              <select class="input" id="sArr" v-model="set.arrangement">
                <option value="" disabled :selected="!set.arrangement">Choose an arrangement</option>
                <template v-for="o in setOptions()" :key="o.value"><option :value="o.value" :selected="o.value === set.arrangement">{{ o.label }}</option></template>
              </select>
              <span class="help" v-if="setChosen()">{{ FEE_TYPES[setChosen().type]?.explain || '' }}<FormulaInfo :type="setChosen().type" /></span>
              <span class="help" v-else>Arrangements are set up on Portfolio > the property > Fees & rates.</span>
            </div>
            <div class="field" v-show="setChosen()?.type === 'fixed'"><label for="sFix">Fixed rent a month (RM)</label><input class="input" id="sFix" type="number" step="0.01" v-model="set.fixedRentAmount"></div>
            <template v-if="setChosen()">
              <div>
                <p class="help" style="margin-top:0">Leave a % blank to use the arrangement's normal rate (shown greyed).</p>
                <div class="grid-fields">
                  <div class="field"><label>Service fee %</label><input class="input" type="number" step="0.01" v-model="set.serviceFeePct" :placeholder="pctOut(setChosen().servicePct || 0)"></div>
                  <div class="field"><label>Utility fee %</label><input class="input" type="number" step="0.01" v-model="set.utilityFeePct" :placeholder="pctOut(setChosen().utilityPct || 0)"></div>
                  <div class="field"><label>SST on fee %</label><input class="input" type="number" step="0.01" v-model="set.sstOnFeePct" :placeholder="pctOut(setChosen().sstPct || 0)"></div>
                </div>
              </div>
            </template>
            <div class="field">
              <label for="sFrom">Applies from</label>
              <select class="input" id="sFrom" v-model="set.effectiveFrom">
                <template v-for="m in months" :key="m"><option :value="m" :selected="m === set.effectiveFrom">{{ monthName(m) }}</option></template>
              </select>
            </div>
            <div class="field"><label for="sWhy">Reason (audit log)</label><textarea class="input" id="sWhy" v-model="set.reason" placeholder="e.g. New owner agreement from June"></textarea></div>
            <hr class="divider">
            <h3 style="margin:0 0 6px;font-size:14px">History</h3>
            <div class="rows">
              <template v-for="h in set.history" :key="h.id">
                <div class="row"><span>{{ `From ${monthName(h.effectiveFrom)} · ${setArrangements()[h.arrangement]?.name || arrangementName(h.arrangement)}` + (h.fixedRentAmount ? ` RM ${amt(h.fixedRentAmount)}` : '') }}</span><span class="r help">{{ h.createdByName || '' }}</span></div>
              </template>
              <div class="empty" v-show="!set.history.length">Not set up yet.</div>
            </div>
          </form>
          <div class="drawer-foot">
            <button class="btn" @click="settingsOpen = false">Cancel</button>
            <button class="btn btn-primary" type="submit" form="setForm" :disabled="busy">Save settings</button>
          </div>
        </aside>
      </div>
    </template>
  </main>
</template>

<script>
import { can } from '@/lib/access.js';
import { collection, doc, getDoc, getDocFromCache, getDocs, setDoc, writeBatch, serverTimestamp, query, where, deleteField }
  from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { clearCache } from '@/lib/cache.js';
import { toast } from '@/lib/toast.js';
import { completeStatement } from '@/lib/statement-approve.js';
import { notifyGroup, notifyUser } from '@/services/notificationService.js';
import { otaKeyOf, DM_STARTER, paymentSummary, byUnit, nextMonth, r2, poolShares } from '@/lib/engine.js';
import { FEE_TYPES, arrangementsOf, arrangementName } from '@/lib/fee-types.js';
import { loadProperties, loadSetup, loadBookings, loadExpenses, audit, friendlyError, download, loadXlsxLib, statementId, monthSummary, latestVersion } from '@/lib/finance-data.js';
import { draftRecord, monthEndFromSummaries, fileLines, ALL_MONTHS } from '@/lib/summaries.js';
import { propertyMonth, readUnit, markDirty, markFrom, canWriteSummaries } from '@/lib/summary-data.js';
import { rm, amt, pct, dmy, monthName, monthOffset } from '@/lib/format.js';
import { useSession } from '@/stores/session.js';
import { lastProperty, rememberProperty } from '@/lib/last-property.js';
import { stateTag } from '@/lib/states.js';
import { buildStatementXlsx, buildFixedRentXlsx, loadStatementTemplate, FIXED_RENT_TEMPLATE_URL } from '@/lib/statement-xlsx.js';
import { buildStatementPdf, buildFixedRentPdf, loadPdfKit } from '@/lib/statement-pdf.js';

const me = useSession();

const STATUS = { draft: ['Draft', 'grey'], fixed: ['Fixed rent', 'blue'], negative: ['Negative', 'red'], estimated: ['Estimated', 'amber'],
  notSetUp: ['Not set up', 'amber'], poolCheck: ['Pool check', 'amber'], completed: ['Completed', 'green'] };
let params = new URLSearchParams(location.search);
const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SOURCE = { pms: 'Completed in the PMS', finance: "Accounting's statement (Payment To Owner)", summary: "Accounting's statement (unit sheet summary)" };
const pctIn = v => (v === '' || v == null ? null : Number(v) / 100);
const pctOut = v => (v == null ? '' : +(v * 100).toFixed(4));

// The statement record (saved on completion, shown either way) is statementRecord in lib/summaries.js.
// The list comes from the unit month summaries; a unit's bookings are read only when its statement is opened.
const msOf = t => (t?.toMillis ? t.toMillis() : (t?.seconds != null ? t.seconds * 1000 : null));

import OptionPicker from '@/components/OptionPicker.vue';
import PropertyPicker from '@/components/PropertyPicker.vue';
import MonthPicker from '@/components/MonthPicker.vue';
import AddBookingModal from '@/components/AddBookingModal.vue';
import RemoveBookingsModal from '@/components/RemoveBookingsModal.vue';
import RemovedBookings from '@/components/RemovedBookings.vue';
import StatementLines from '@/components/StatementLines.vue';
import ConfirmReason from '@/components/ConfirmReason.vue';
import FormulaInfo from '@/components/FormulaInfo.vue';
import DateInput from '@/components/DateInput.vue';
export default {
  components: { DateInput, PropertyPicker, OptionPicker, MonthPicker, AddBookingModal, RemoveBookingsModal, RemovedBookings, StatementLines, ConfirmReason, FormulaInfo },
  beforeCreate() { params = new URLSearchParams(location.search); },
  data() {
    return {
      starterAsk: false,
      STATUS, FEE_TYPES, SHORT, rm, amt, pct, dmy, monthName, nextMonth, pctOut, arrangementName,
      poolZero: {},   // Pool Sharing: units with 0 bookings confirmed by hand this month { unitId: { by, byName, at } }
      role: me.role,
      properties: [], propertyId: params.get('property') || lastProperty(), month: params.get('month') || monthOffset(-1),
      months: Array.from({ length: 13 }, (_, i) => monthOffset(1 - i)),
      prop: null, ums: [], unitFull: {}, rateVersions: null, payHistory: {},
      rows: [], checklist: [], summary: { income: 0, fixed: 0, share: 0, balToPay: 0, carried: 0 },
      completed: false,
      loading: true, busy: false, error: '', okMsg: '',
      search: '', filter: 'all',
      filters: [{ key: 'all', label: 'All' }, { key: 'open', label: 'Open' }, { key: 'sent', label: 'Sent to Director' }, { key: 'done', label: 'Completed' }, { key: 'attention', label: 'Needs attention' }, { key: 'negative', label: 'Negative' },
        { key: 'fixed', label: 'Fixed rent' }, { key: 'share', label: 'Sharing' }, { key: 'pool', label: 'Pool Sharing' }],
      toast, sel: null, selOpen: false, ctripInput: {}, ctripKind: {}, ctripEdit: null, editing: false, editAsk: false, draft: {}, draft0: {}, editReason: '',
      settingsOpen: false, set: {}, confirming: false, reopening: false, overrideReason: '',
      dlOpen: false, approvals: {}, pulling: false, pullReason: '',
      menuOpen: false, removing: false, picked: [], removeAsk: false, addOpen: false
    };
  },
  // Remember the property for the next page (see lib/last-property.js)
  watch: { propertyId(v) { rememberProperty(v); } },
  async mounted() {
    try {
      this.properties = await loadProperties();
      if (!this.properties.some(p => p.id === this.propertyId)) this.propertyId = this.properties[0]?.id || '';
      if (!this.months.includes(this.month)) this.months.push(this.month);
      this.months.sort().reverse();
      await this.load();
      // Opened from Invoices & Receipts (Recall): go straight to the unit, with the reopen box open for a Director
      const unit = params.get('unit');
      if (unit && this.rows.some(x => x.unitId === unit)) { await this.reloadAt(unit); if (params.get('recall') && can(me, 'statementRecall.view') && !this.paidOut(this.sel)) this.reopening = true; }
    } catch (e) { this.error = friendlyError(e, 'load the page'); this.loading = false; }
  },
  computed: {
    filterOptions() { return this.filters.map(f => ({ value: f.key, label: `${f.label} (${this.rows.filter(r => this.match(r, f.key)).length})` })); },
    propertyOptions() { return [...this.properties.map(p => ({ value: p.id, label: p.name }))]; }
  },
  methods: {
    // Summary cards: set the list's filter (if any) and scroll to it.
    kpiGo(key, ref = 'list') { if (key) this.filter = key; this.$nextTick(() => this.$refs[ref]?.scrollIntoView({ behavior: 'smooth', block: 'start' })); },
    propertyName() { return this.properties.find(p => p.id === this.propertyId)?.name || ''; },
    property() { return this.properties.find(p => p.id === this.propertyId) || {}; },

    async load() {
      if (!this.propertyId) { this.loading = false; return; }
      this.loading = true; this.error = ''; this.selOpen = false; this.confirming = false; this.reopening = false;
      try {
        // The property is read again here: its counters say which summaries are stale, and this page changes them.
        const ps = await getDoc(doc(db, 'properties', this.propertyId));
        this.prop = { id: this.propertyId, ...(ps.exists() ? ps.data() : {}) };
        const pm = await propertyMonth(this.prop, this.month, { me, canWrite: canWriteSummaries(me), unitSummaries: true });
        this.ums = pm.units; this.unitFull = {}; this.rateVersions = null; this.payHistory = {};
        this.poolZero = pm.month?.poolZero || {};
        await this.loadApprovals();
        this.compute();
      } catch (e) { this.error = friendlyError(e, 'load the month'); }
      this.loading = false;
    },

    // Drafts are worked out by the engine (summaries.js keeps the result per unit, and works it out again when a unit's
    // data changes). Completion is per unit: a completed unit shows what was saved. A reopened unit is a draft again.
    compute() {
      const { rows, drafts, doneCount, activeCount, noUnit } = monthEndFromSummaries(this.ums, this.month);
      this.rows = rows;
      this.completed = this.rows.length > 0 && !drafts.length;
      // Each item names its unit; items with no unit (nothing uploaded, a room not recognised) hold back every unit.
      const c = [];
      if (!activeCount && !doneCount) c.push({ unitId: null, text: `No bookings for ${monthName(this.month)} yet. Upload the eZee report first.`, label: 'Upload', action: () => this.$router.push('/Finance/upload') });
      for (const b of noUnit) c.push({ unitId: null, text: `${b.reservationNo}: room "${b.roomRaw}" not recognised` });
      for (const r of drafts.filter(r => r.status === 'notSetUp')) c.push({ unitId: r.unitId, text: `${r.unitCode}: not set up (no arrangement)`, label: 'Set up', action: () => this.openSettings(this.unitById(r.unitId)) });
      for (const r of drafts.filter(r => !r.fixed)) for (const no of r.estimatedLines)
        c.push({ unitId: r.unitId, text: `${r.unitCode}: Ctrip ${no} needs the Trip.com amount`, label: 'Open', action: () => this.open(r) });
      if (this.poolRows().some(r => r.status !== 'completed')) {
        if (this.poolMissing().length) c.push({ unitId: '__pool', text: `Pool Sharing: purchase price missing for ${this.poolMissing().map(r => r.unitCode).join(', ')}`, label: 'Units tab', action: () => this.$router.push(`/Portfolio/properties?property=${this.propertyId}&ptab=units`) });
        for (const r of this.poolUnconfirmed()) c.push({ unitId: '__pool', text: `Pool Sharing: ${r.unitCode} has 0 bookings, not confirmed`, label: 'Confirm', action: () => this.confirmZero(r, true) });
      }
      this.checklist = c;
      this.summary = paymentSummary(this.rows.map(r => ({ fixed: r.fixed, payout: r.totals.payout, totalReceivable: r.totals.totalReceivable })));
      if (this.sel) { const again = this.rows.find(r => r.unitId === this.sel.unitId) && this.fullRecord(this.sel.unitId); if (again) this.sel = again; else this.selOpen = false; }
    },
    // ---- one unit's full data (its statement page) ----
    async loadUnitFull(unitId) {
      if (this.unitFull[unitId]) return this.unitFull[unitId];
      const um = this.ums.find(u => u.unitId === unitId);
      const d = await readUnit(this.propertyId, this.month, unitId, this.rateVersions, um?.row?.status === 'completed' ? (ref => this.cachedStatement(ref, um)) : null);
      this.rateVersions = d.rateVersions;
      const ph = await getDocs(query(collection(db, 'payoutHistory'), where('propertyId', '==', this.propertyId), where('unitId', '==', unitId), where('year', '==', this.month.slice(0, 4))));
      ph.docs.forEach(x => { if (x.data().propertyId === this.propertyId) this.payHistory[x.id] = x.data(); });
      this.unitFull[unitId] = d;
      return d;
    },
    // A completed statement never changes except by a Director reopen, so the copy saved in this browser is used
    // when it matches the unit's summary (same status, revision and completion time); otherwise it is read again.
    async cachedStatement(ref, um) {
      try {
        const c = await getDocFromCache(ref);
        const s = c.exists() ? c.data() : null, m = um.statement || {};
        if (s && s.status === 'completed' && m.status === 'completed' && s.revision === m.revision && msOf(s.completedAt) === m.completedAtMs) return c;
      } catch (_) { /* not saved in this browser */ }
      return getDoc(ref);
    },
    // The unit's statement as Month-end payout shows it: the saved one when completed, otherwise the engine's draft.
    fullRecord(unitId) {
      const d = this.unitFull[unitId];
      if (!d) return null;
      if (d.statement?.status === 'completed') return { ...d.statement, status: 'completed' };
      const pool = this.ums.find(u => u.unitId === unitId)?.row?.pool || null;   // Pool Sharing: the share needs every pool unit, so it comes from the summary
      return draftRecord({ propertyId: this.propertyId, month: this.month, unitId, unit: d.unit, propertyRates: d.propertyRates, bookings: d.bookings, expenses: d.expenses, pool });
    },
    // Every row with its booking and expense lines (Download xlsx): the whole month is read, as before.
    async fullRows() {
      const [setup, bookings, expenses, st, ph] = await Promise.all([
        loadSetup(this.propertyId, this.month), loadBookings(this.propertyId, this.month), loadExpenses(this.propertyId, this.month),
        getDocs(query(collection(db, 'statements'), where('propertyId', '==', this.propertyId), where('month', '==', this.month))),
        getDocs(query(collection(db, 'payoutHistory'), where('propertyId', '==', this.propertyId), where('year', '==', this.month.slice(0, 4))))
      ]);
      ph.docs.forEach(d => { this.payHistory[d.id] = d.data(); });
      const done = st.docs.map(d => ({ id: d.id, ...d.data() })).filter(s => s.status === 'completed');
      const doneIds = new Set(done.map(s => s.unitId));
      const units = setup.units.filter(u => !doneIds.has(u.id));
      const active = bookings.filter(b => b.status !== 'cancelled');
      const missing = [];
      for (const b of active) if (b.unitId && !doneIds.has(b.unitId) && !units.some(u => u.id === b.unitId) && !missing.includes(b.unitId)) missing.push(b.unitId);
      const byU = new Map(); for (const b of bookings) { if (!byU.has(b.unitId)) byU.set(b.unitId, []); byU.get(b.unitId).push(b); }
      const pools = poolShares({ propertyRates: setup.rates, units: setup.units, bookingsByUnit: byU });   // once, before the unit statements
      const drafts = [...units.map(u => u.id), ...missing].map(id => draftRecord({ propertyId: this.propertyId, month: this.month, unitId: id,
        unit: units.find(u => u.id === id) || null, propertyRates: setup.rates, bookings: bookings.filter(b => b.unitId === id), expenses: expenses.filter(e => e.unitId === id),
        pool: pools.get(id) || null })).filter(Boolean);
      return [...drafts, ...done.map(s => ({ ...s, status: 'completed' }))].sort((a, b) => byUnit(a.unitCode, b.unitCode));
    },
    // ---- Monthly payout summary (like the strip at the bottom of Finance's unit sheets) ----
    yearTotal(r) { return this.yearMonths().reduce((t, m) => t + (this.payoutFor(r, m)?.value ?? 0), 0); },
    yearMonths() { const y = this.month.slice(0, 4); return SHORT.map((_, i) => `${y}-${String(i + 1).padStart(2, '0')}`); },
    // Finance's FIXED RENT sheet for the property: every fixed-rent unit, its deductions, reimbursements and remark.
    // kind: 'xlsx' or 'pdf' (lib/statement-pdf.js: Finance's PDF of the same sheet)
    async downloadFixedRent(kind = 'xlsx', onlyUnitId = null) {
      this.busy = true;
      try {
        const pdf = kind === 'pdf';
        const [X, tpl, rows] = await Promise.all([pdf ? loadPdfKit() : loadXlsxLib(), pdf ? null : loadStatementTemplate(FIXED_RENT_TEMPLATE_URL), this.fullRows()]);
        const units = rows.filter(r => r.fixed && (!onlyUnitId || r.unitId === onlyUnitId)).map(r => ({
          unitCode: r.unitCode, rent: r.totals.totalReceivable,
          deductions: r.expenseLines.filter(e => e.amount < 0).map(e => -e.amount),
          reimburse: r.expenseLines.filter(e => e.amount > 0).map(e => e.amount),
          remark: r.expenseLines.map(e => e.description).filter(Boolean).join(' + ')
        }));
        const f = { propertyName: this.property().name || this.propertyName(), month: this.month, units };
        const bytes = pdf ? await buildFixedRentPdf(X.lib, X.fontkit, X.fonts, f) : buildFixedRentXlsx(X, tpl, f);
        const [y, m] = this.month.split('-');
        download(`${this.property().code || this.propertyId} ${onlyUnitId ? (units[0]?.unitCode || 'unit') + ' ' : ''}${SHORT[+m - 1]}${y.slice(2)} Fixed Rent Summary${this.completed ? '' : ' (draft)'}.${kind}`,
          new Blob([bytes], { type: pdf ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      } catch (e) { this.error = e.code ? friendlyError(e, 'make the fixed rent summary') : e.message; }
      this.busy = false;
    },
    // The unit's statement as Finance's xlsx (lib/statement-xlsx.js: their "D 0719" sheet, only names and numbers change).
    async downloadStatement(kind = 'xlsx') {
      const s = this.sel;
      if (s.fixed) { await this.downloadFixedRent(kind, s.unitId); return; }   // the fixed-rent sheet, for this unit only (the Download menu gives the whole property)
      this.busy = true;
      try {
        const pdf = kind === 'pdf';
        const [X, tpl, nb] = await Promise.all([pdf ? loadPdfKit() : loadXlsxLib(), pdf ? null : loadStatementTemplate(),
          getDocs(query(collection(db, 'bookings'), where('propertyId', '==', this.propertyId), where('unitId', '==', s.unitId), where('departureMonth', '==', nextMonth(this.month)))).catch(() => ({ docs: [] }))]);
        // Next booking: the unit's first stay that checks out next month (eZee upload for that month needed)
        const next = nb.docs.map(d => d.data()).filter(b => b.propertyId === this.propertyId && b.status !== 'cancelled' && b.arrival)
          .sort((a, b) => a.arrival.localeCompare(b.arrival))[0] || null;
        const payouts = {};
        for (const m of this.yearMonths()) { const p = this.payoutFor(s, m); if (p) payouts[m] = p.value; }
        const data = {
          unitCode: s.unitCode, month: this.month, rates: s.rates, payout: s.totals.payout, payouts,
          ...fileLines(s),   // booking and expense lines (Profit and Pool Sharing add their own line)
          nextBooking: next && { arrival: next.arrival, departure: next.departure }
        };
        const bytes = pdf ? await buildStatementPdf(X.lib, X.fontkit, X.fonts, data) : buildStatementXlsx(X, tpl, data);
        const [y, m] = this.month.split('-');
        download(`${s.unitCode} ${SHORT[+m - 1]}${y.slice(2)} Rental Income Statement${s.status === 'completed' ? '' : ' (draft)'}.${kind}`,
          new Blob([bytes], { type: pdf ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      } catch (e) { this.error = e.code ? friendlyError(e, 'make the statement') : e.message; }
      this.busy = false;
    },
    payoutFor(r, m) {
      if (m === this.month) return { value: r.totals.payout, label: r.status === 'completed' ? SOURCE.pms : 'This month (draft)', draft: r.status !== 'completed' };
      const h = this.payHistory[`${r.unitId}_${m}`];
      return h ? { value: h.payout, label: `${SOURCE[h.source] || h.source}${h.fileName ? ` · ${h.fileName}` : ''}` } : null;
    },
    bookingCount() { return this.rows.reduce((s, r) => s + r.bookingCount, 0); },
    match(r, key) {
      if (key === 'all') return true;
      if (key === 'attention') return r.status === 'notSetUp' || r.status === 'estimated' || r.status === 'poolCheck';
      if (key === 'pool') return r.rates?.type === 'pool';
      if (key === 'negative') return r.totals.payout < 0;
      if (key === 'fixed') return r.fixed;
      if (key === 'open') return r.status !== 'completed';
      if (key === 'sent') return r.status !== 'completed' && this.sentState(r) === 'submitted';
      if (key === 'done') return r.status === 'completed';
      return !r.fixed;   // 'share': every sharing type
    },
    shown() {
      const q = this.search.trim().toLowerCase();
      return this.rows.filter(r => this.match(r, this.filter) && (!q || r.unitCode.toLowerCase().includes(q)));
    },
    unitById(id) { return this.unitFull[id]?.unit || { id, unitCode: this.rows.find(r => r.unitId === id)?.unitCode || id, termHistory: [], missing: !this.unitFull[id] }; },
    async open(r) {
      this.busy = true; this.error = '';
      try {
        await this.loadUnitFull(r.unitId);
        this.sel = this.fullRecord(r.unitId) || r; this.ctripInput = {}; this.confirming = false; this.reopening = false; this.overrideReason = ''; this.selOpen = true; this.toTop();
      } catch (e) { this.error = friendlyError(e, 'open the statement'); }
      this.busy = false;
    },
    askComplete() { this.confirming = true; this.$nextTick(() => this.$refs.completeBox?.scrollIntoView({ behavior: 'smooth', block: 'center' })); },
    doneCount() { return this.rows.filter(r => r.status === 'completed').length; },
    isDone(unitId) { return this.rows.some(r => r.unitId === unitId && r.status === 'completed'); },
    // What holds back this unit's Approve & complete: its own items, plus month-wide ones (nothing uploaded, unknown rooms)
    blockers(r) { return r && r.status !== 'completed' ? this.checklist.filter(c => !c.unitId || c.unitId === r.unitId || (c.unitId === '__pool' && r.rates?.type === 'pool')) : []; },
    // ---- Pool Sharing (fee type 'pool'): the check before the pool statements ----
    poolRows() { return this.rows.filter(r => r.rates?.type === 'pool'); },
    poolInfo() { return this.poolRows().find(r => r.pool)?.pool || null; },
    poolMissing() { return this.poolRows().filter(r => r.status !== 'completed' && (!r.pool || r.pool.missingPrice)); },
    poolZeroRows() { return this.poolRows().filter(r => !r.bookingCount); },
    poolUnconfirmed() { return this.poolZeroRows().filter(r => r.status !== 'completed' && !this.poolZero[r.unitId]); },
    poolOneOwner() { const o = new Set(this.poolRows().map(r => r.ownerId || '')); return this.poolRows().length > 1 && o.size === 1 && !o.has(''); },
    poolHead() { const p = this.poolInfo(); return p ? `${this.poolRows().length} units · pot RM ${amt(p.pot)} · Net Rental # ${pct(p.netRentalPct)}` : `${this.poolRows().length} units`; },
    canEditPool() { return ['director', 'branchDirector', 'finance'].includes(me.role); },
    canRecall() { return can(me, 'statementRecall.view'); },
    isDir() { return ['director', 'branchDirector'].includes(me.role); },   // 24 Nov 2026: Branch Directors too
    // Tick or untick "Confirmed 0 bookings" (saved on the month document with who and when, and in the audit log)
    async confirmZero(r, on) {
      if (!this.canEditPool()) return;
      this.busy = true; this.error = '';
      try {
        const b = writeBatch(db), ref = doc(db, 'months', `${this.propertyId}_${this.month}`);
        b.set(ref, { propertyId: this.propertyId, month: this.month, ...stateTag(this.propertyId),
          poolZero: { [r.unitId]: on ? { by: me.user.uid, byName: me.name, at: serverTimestamp() } : deleteField() } }, { merge: true });
        audit(b, me, { action: on ? 'pool.confirmZero' : 'pool.unconfirmZero', entity: `months/${this.propertyId}_${this.month}`, propertyId: this.propertyId, month: this.month,
          changes: [{ field: `${r.unitCode} 0 bookings confirmed`, old: on ? 'No' : 'Yes', new: on ? 'Yes' : 'No' }], reason: 'Pool Sharing check' });
        await b.commit();
        const next = { ...this.poolZero };
        if (on) next[r.unitId] = { by: me.user.uid, byName: me.name, at: null }; else delete next[r.unitId];
        this.poolZero = next;
        this.compute();
      } catch (e) { this.error = friendlyError(e, 'save the confirmation'); }
      this.busy = false;
    },
    // Both checks clear: show the pool units' statements (they are worked out by themselves; each is then sent as usual)
    makePool() {
      if (this.poolMissing().length || this.poolUnconfirmed().length) return;
      this.okMsg = `Pool statements made for ${this.poolRows().length} units. Open each one, then send it to the Director.`;
      this.kpiGo('pool');
    },
    // A unit completed before and reopened: completing it again is a new revision (Director Override)
    reopened(r) { return !!r && this.ums.some(u => u.unitId === r.unitId && u.statement?.status === 'reopened'); },
    // A unit's statement for another month is completed (one read)
    async doneIn(unitId, month) { const s = await getDoc(doc(db, 'statements', statementId(unitId, month))); return s.exists() && s.data().status === 'completed'; },
    // This unit's expense lines for another month (the brought-forward line lives there)
    async unitExpenses(unitId, month) {
      const snap = await getDocs(query(collection(db, 'expenses'), where('propertyId', '==', this.propertyId), where('unitId', '==', unitId), where('month', '==', month)));
      return snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(e => e.propertyId === this.propertyId);
    },

    // ---- Cleaning fee inside the site's commission, per booking ----
    async saveCleaning(l, on) {
      if (this.locked(this.sel)) return;
      const id = l.id || l.reservationNo;
      this.busy = true; this.error = '';
      try {
        const b = writeBatch(db);
        const unitId = this.sel.unitId, full = this.unitFull[unitId];
        b.set(doc(db, 'bookings', id), { cleaningInCommission: !!on }, { merge: true });
        markDirty(b, this.propertyId, this.month, [unitId]);
        audit(b, me, { action: 'booking.cleaningInCommission', entity: `bookings/${id}`, propertyId: this.propertyId, month: this.month,
          changes: [{ field: 'cleaningInCommission', old: !on, new: !!on }] });
        await b.commit();
        const bk = full?.bookings.find(x => x.id === id); if (bk) bk.cleaningInCommission = !!on;
        await this.refreshKeepingUnit(unitId);
      } catch (e) { this.error = friendlyError(e, 'save the cleaning fee setting'); }
      this.busy = false;
    },

    // ---- Edit all: any value in the bookings table (ARR-14) ----
    startEdit() {
      const d = {};
      for (const l of this.sel.lines) d[l.id || l.reservationNo] = {
        reservationNo: l.reservationNo, source: l.source, arrival: l.arrival || '', departure: l.departure || '', nights: l.nights,
        guestPaid: l.guestPaid == null ? '' : r2(l.guestPaid), platform: l.platform == null ? '' : r2(l.platform), pto: r2(l.pto)
      };
      this.draft = d; this.draft0 = JSON.parse(JSON.stringify(d)); this.editReason = ''; this.error = ''; this.editing = true;
    },
    completeEdit() {
      if (!this.changedBookings().length) { this.cancelEdit(); return; }
      this.error = ''; this.editAsk = true; this.$nextTick(() => this.$refs.editWhy?.focus());
    },
    cancelEdit() { this.editAsk = false; this.editing = false; this.draft = {}; this.draft0 = {}; this.editReason = ''; },
    async saveEdit() {
      if (this.locked(this.sel)) return;
      const why = this.editReason.trim();
      if (!why) { this.error = 'Add a short reason. It goes in the audit log.'; return; }
      const unitId = this.sel.unitId, full = this.unitFull[unitId];
      const writes = this.changedBookings();
      if (!writes.length) { this.cancelEdit(); return; }
      this.busy = true; this.error = '';
      try {
        const b = writeBatch(db);
        for (const w of writes) {
          const bk = full?.bookings.find(x => x.id === w.id);
          const merged = { ...(bk?.edits || {}), ...w.edits, editedBy: me.user.uid, editedByName: me.name, editReason: why };
          b.set(doc(db, 'bookings', w.id), { edits: merged }, { merge: true });
          audit(b, me, { action: 'booking.edit', entity: `bookings/${w.id}`, propertyId: this.propertyId, month: this.month, changes: w.changes, reason: why });
        }
        markDirty(b, this.propertyId, this.month, [unitId]);
        await b.commit();
        for (const w of writes) { const bk = full?.bookings.find(x => x.id === w.id); if (bk) bk.edits = { ...(bk.edits || {}), ...w.edits }; }
        this.cancelEdit();
        await this.refreshKeepingUnit(unitId);
        this.toTop();
        this.okMsg = `Saved ${writes.length} booking change${writes.length === 1 ? '' : 's'}.`;
      } catch (e) { this.error = friendlyError(e, 'save the booking changes'); }
      this.busy = false;
    },
    changedBookings() {
      const NUM = { guestPaid: 'ovGuestPaid', platform: 'ovPlatform', pto: 'ovPto' };
      const writes = [];
      for (const [id, d] of Object.entries(this.draft)) {
        const o = this.draft0[id], edits = {}, changes = [];
        for (const k of ['reservationNo', 'source', 'arrival', 'departure']) {
          if (String(d[k] ?? '').trim() !== String(o[k] ?? '').trim()) { edits[k] = String(d[k]).trim(); changes.push({ field: k, old: o[k], new: edits[k] }); }
        }
        if (edits.source !== undefined) edits.otaKey = otaKeyOf(edits.source);
        if (Number(d.nights) !== Number(o.nights)) { edits.nights = Number(d.nights); changes.push({ field: 'nights', old: o.nights, new: edits.nights }); }
        for (const [k, f] of Object.entries(NUM)) {
          if (d[k] === '' || d[k] == null) continue;
          if (Math.abs(Number(d[k]) - Number(o[k] === '' ? NaN : o[k])) > 0.004 || o[k] === '') { edits[f] = Number(d[k]); changes.push({ field: f, old: o[k] === '' ? null : o[k], new: edits[f] }); }
        }
        if (changes.length) writes.push({ id, edits, changes });
      }
      return writes;
    },
    // ---- Manage bookings: add, remove (or move) by hand ----
    // Removed: status 'cancelled' + removedByHand, so every total and export ignores it. Moved: unitId changes + movedByHand.
    // Added: a booking with manual: true and typed figures (edits.ov*). A re-upload of the eZee report keeps removals and moves (Upload.vue).
    removedList() { return (this.unitFull[this.sel?.unitId]?.bookings || []).filter(b => b.removedByHand && b.status === 'cancelled'); },
    // Moved out: those bookings now belong to the other unit, so they are looked up by movedByHand.fromUnitId
    // (one small query, only when sending). The Director then sees both sides of a move (Statement Approvals).
    async handChangesOf(unitId) {
      const bk = this.unitFull[unitId]?.bookings || [];
      let movedOut = [];
      try {
        const snap = await getDocs(query(collection(db, 'bookings'), where('propertyId', '==', this.propertyId), where('movedByHand.fromUnitId', '==', unitId), where('departureMonth', '==', this.month)));
        movedOut = snap.docs.map(d => ({ reservationNo: d.id, ...d.data() })).filter(b => b.propertyId === this.propertyId && b.status !== 'cancelled' && b.unitId !== unitId)
          .map(b => ({ reservationNo: String(b.reservationNo), to: b.unitCode || null, reason: b.movedByHand?.reason || '' }));
      } catch (e) { console.warn('Moved-out bookings not checked:', e); }
      // Added = made by hand on THIS unit. A hand-made booking moved in from another unit counts only as Moved in.
      const added = bk.filter(b => b.manual && !b.movedByHand && b.status !== 'cancelled').map(b => b.reservationNo);
      const moved = bk.filter(b => b.movedByHand && b.status !== 'cancelled').map(b => ({ reservationNo: b.reservationNo, from: b.movedByHand.fromUnitCode || null, reason: b.movedByHand.reason || '' }));
      const removed = bk.filter(b => b.removedByHand && b.status === 'cancelled').map(b => ({ reservationNo: b.reservationNo, reason: b.removedByHand.reason || '' }));
      return added.length || moved.length || removed.length || movedOut.length ? { added, moved, movedOut, removed } : null;
    },
    startRemove() { this.menuOpen = false; this.picked = []; this.removing = true; this.error = ''; },
    cancelRemove() { this.removing = false; this.picked = []; this.removeAsk = false; },
    pickedBookings() { return (this.unitFull[this.sel?.unitId]?.bookings || []).filter(b => this.picked.includes(b.id)); },
    openRemove() { this.error = ''; this.removeAsk = true; },
    // Saved by RemoveBookingsModal: drop or mark them in this unit's list, then reload the statement
    async onRemoved({ to, ids, reason }) {
      const unitId = this.sel.unitId, full = this.unitFull[unitId], gone = new Set(ids), n = ids.length;
      if (to) { full.bookings = full.bookings.filter(x => !gone.has(x.id)); delete this.unitFull[to.id]; }
      else for (const x of full.bookings) if (gone.has(x.id)) { x.status = 'cancelled'; x.removedByHand = { reason, byName: me.name }; }
      this.cancelRemove();
      this.busy = true;
      try { await this.refreshKeepingUnit(unitId); } catch (e) { this.error = friendlyError(e, 'reload the statement'); } finally { this.busy = false; }
      this.toTop();
      this.okMsg = to ? `${n} booking${n === 1 ? '' : 's'} moved to ${to.unitCode}.` : `${n} booking${n === 1 ? '' : 's'} removed from this statement.`;
    },
    // Saved by RemovedBookings: mark it active in this unit's list, then reload the statement
    // Deleted permanently (RemovedBookings): drop it from the unit and reload the statement
    async onDeleted(bk) {
      const unitId = this.sel.unitId, list = this.unitFull[unitId]?.bookings;
      if (list) { const i = list.findIndex(y => y.id === bk.id); if (i >= 0) list.splice(i, 1); }
      this.busy = true; this.error = '';
      try { await this.refreshKeepingUnit(unitId); this.okMsg = `${bk.reservationNo} deleted. Upload the eZee report again to bring it back as a new booking.`; }
      catch (e) { this.error = friendlyError(e, 'reload the statement'); } finally { this.busy = false; }
    },
    async onRestored(bk) {
      const unitId = this.sel.unitId, x = this.unitFull[unitId]?.bookings.find(y => y.id === bk.id);
      if (x) { x.status = 'active'; delete x.removedByHand; }
      this.busy = true; this.error = '';
      try { await this.refreshKeepingUnit(unitId); this.okMsg = `${bk.reservationNo} restored.`; } catch (e) { this.error = friendlyError(e, 'reload the statement'); } finally { this.busy = false; }
    },
    openAdd() { this.menuOpen = false; this.error = ''; this.addOpen = true; },
    // A booking saved by AddBookingModal: keep it in this unit's list, then reload the statement
    async onAdded({ id, data, reason }) {
      const unitId = this.sel.unitId;
      this.unitFull[unitId].bookings.push({ id, ...data, addedByHand: { reason, byName: me.name } });
      this.addOpen = false;
      this.busy = true;
      try { await this.refreshKeepingUnit(unitId); } catch (e) { this.error = friendlyError(e, 'reload the statement'); } finally { this.busy = false; }
      this.toTop();
      this.okMsg = `${id} added to ${this.sel.unitCode}.`;
    },
    // The page scrolls inside .main, not the window
    toTop() { const go = () => { window.scrollTo(0, 0); document.querySelector('.main')?.scrollTo(0, 0); }; go(); this.$nextTick(go); setTimeout(go, 60); },
    openCtrip(l) {
      if (this.ctripKind[l.reservationNo] === undefined) this.ctripKind[l.reservationNo] = l.final ? 'owner' : '';
      this.ctripInput[l.reservationNo] = '';
      this.ctripEdit = l;
    },
    async saveCtripModal() {
      const l = this.ctripEdit; if (!l) return;
      await this.saveCtrip(l);
      if (!this.error) this.ctripEdit = null;
    },
    // ---- Ctrip amount typed per booking (ARR-13) ----
    async saveCtrip(l) {
      if (this.locked(this.sel)) return;
      const v = Number(this.ctripInput[l.reservationNo]);
      if (!(v > 0)) { this.error = 'Type the Trip.com amount (above zero) first.'; return; }
      this.busy = true; this.error = '';
      try {
        const b = writeBatch(db);
        const owner = this.ctripKind[l.reservationNo] === 'owner';
        const ctrip = { ...(owner ? { finalPto: v, guestPaid: null } : { guestPaid: v, finalPto: null }), enteredBy: me.user.uid, enteredByName: me.name, enteredAt: serverTimestamp() };
        const unitId = this.sel.unitId, full = this.unitFull[unitId];
        b.set(doc(db, 'bookings', l.reservationNo), { ctrip }, { merge: true });
        markDirty(b, this.propertyId, this.month, [unitId]);   // the unit's summary is worked out again
        audit(b, me, { action: 'ctrip.enter', entity: `bookings/${l.reservationNo}`, propertyId: this.propertyId, month: this.month,
          changes: [{ field: owner ? 'ctrip.finalPto' : 'ctrip.guestPaid', old: full?.bookings.find(x => x.id === l.reservationNo)?.ctrip?.guestPaid ?? null, new: v }] });
        await b.commit();
        const bk = full?.bookings.find(x => x.id === l.reservationNo); if (bk) bk.ctrip = owner ? { finalPto: v } : { guestPaid: v };
        this.ctripInput[l.reservationNo] = '';
        await this.refreshKeepingUnit(unitId);
        this.okMsg = owner ? `Owner share saved for ${l.reservationNo}.` : `Customer paid amount saved for ${l.reservationNo}.`;
      } catch (e) { this.error = friendlyError(e, 'save the Ctrip amount'); }
      this.busy = false;
    },

    // ---- Unit settings (effective-dated terms, ARR-15/16) ----
    async openSettings(u) {
      if (this.isDone(u.id) || this.sentState({ unitId: u.id }) === 'submitted') return;   // a completed or sent unit's settings for this month are read-only
      if (u.missing) { try { await this.loadUnitFull(u.id); } catch (e) { this.error = friendlyError(e, 'open the unit settings'); return; } u = this.unitById(u.id); }
      if (!this.rateVersions) { try { await this.loadUnitFull(u.id); } catch (e) { this.error = friendlyError(e, 'open the unit settings'); return; } }
      const t = u.terms || {};
      this.set = { unitId: u.id, unitCode: u.unitCode, arrangement: t.arrangement || '', fixedRentAmount: t.fixedRentAmount ?? '',
        serviceFeePct: pctOut(t.serviceFeePct), utilityFeePct: pctOut(t.utilityFeePct), sstOnFeePct: pctOut(t.sstOnFeePct),
        effectiveFrom: this.month, reason: '', error: '',
        history: [...(u.termHistory || [])].sort((a, b) => (b.effectiveFrom || '').localeCompare(a.effectiveFrom || '')) };
      this.settingsOpen = true;
    },
    // The property's arrangements for the month the settings apply from (Fees & rates)
    setArrangements() { return arrangementsOf(latestVersion(this.rateVersions || [], this.set.effectiveFrom || this.month)); },
    setOptions() {
      return Object.entries(this.setArrangements()).sort((a, b) => String(a[1].name).localeCompare(String(b[1].name)))
        .map(([k, a]) => { const t = FEE_TYPES[a.type]?.label || a.type; return { value: k, label: a.name === t ? a.name : `${a.name} · ${t}` }; });
    },
    setChosen() { return this.set.arrangement ? this.setArrangements()[this.set.arrangement] || null : null; },
    termsDoc(arrangement, extra = {}) {
      return { arrangement, fixedRentAmount: null, serviceFeePct: null, utilityFeePct: null, sstOnFeePct: null, otaOverrides: null,
        createdBy: me.user.uid, createdByName: me.name, createdAt: serverTimestamp(), ...extra };
    },
    async saveSettings() {
      const s = this.set; s.error = '';
      if (!this.setChosen()) return s.error = 'Choose an arrangement.';
      const fixed = this.setChosen().type === 'fixed';
      if (fixed && !(Number(s.fixedRentAmount) > 0)) return s.error = 'Enter the fixed rent amount.';
      if (!s.reason.trim()) return s.error = 'Add a short reason. It goes in the audit log.';
      const data = this.termsDoc(s.arrangement, {
        effectiveFrom: s.effectiveFrom, reason: s.reason.trim(),
        fixedRentAmount: fixed ? Math.round(Number(s.fixedRentAmount) * 100) / 100 : null,
        serviceFeePct: pctIn(s.serviceFeePct), utilityFeePct: pctIn(s.utilityFeePct), sstOnFeePct: pctIn(s.sstOnFeePct)
      });
      this.busy = true;
      try {
        const b = writeBatch(db);
        // A unit seen only in bookings gets its unit record now
        if (!this.unitFull[s.unitId]?.unit) {
          b.set(doc(db, 'units', s.unitId), { propertyId: this.propertyId, ...stateTag(this.propertyId), unitCode: s.unitCode, ezeeRoomMatch: s.unitCode, aliases: [], ownerId: null, active: true, createdAt: serverTimestamp(), createdBy: me.user.uid });
          markFrom(b, this.propertyId, ALL_MONTHS, s.unitId);
        }
        b.set(doc(db, 'units', s.unitId, 'terms', `${s.effectiveFrom}_${Date.now()}`), data);
        markFrom(b, this.propertyId, s.effectiveFrom, s.unitId);   // summaries from that month on are worked out again
        audit(b, me, { action: 'unitTerms.create', entity: `units/${s.unitId}/terms`, propertyId: this.propertyId, month: s.effectiveFrom,
          changes: [{ field: 'arrangement', old: this.unitById(s.unitId).terms?.arrangement || null, new: s.arrangement }], reason: s.reason.trim() });
        await b.commit(); clearCache();
        this.settingsOpen = false;
        this.okMsg = `${s.unitCode} settings saved, applying from ${monthName(s.effectiveFrom)}.`;
        await this.load();
      } catch (e) { s.error = friendlyError(e, 'save the settings'); }
      this.busy = false;
    },
    starterAvailable() {
      return !this.completed && (this.property().code || '').toUpperCase() === 'DM' && this.rows.some(r => r.status === 'notSetUp' &&
        [...DM_STARTER.units, ...DM_STARTER.fixed].some(x => x[0] === r.unitCode));
    },
    async loadStarter() {
      this.busy = true; this.error = '';
      try {
        const b = writeBatch(db);
        let n = 0;
        const stamp = Date.now();
        const { units } = await loadSetup(this.propertyId, this.month);
        for (const u of units.filter(u => !u.terms && !this.isDone(u.id))) {
          const share = DM_STARTER.units.find(x => x[0] === u.unitCode), fixed = DM_STARTER.fixed.find(x => x[0] === u.unitCode);
          if (!share && !fixed) continue;
          const data = fixed ? this.termsDoc('fixedRent', { fixedRentAmount: fixed[1] }) : this.termsDoc(share[1], share[2] || {});
          b.set(doc(db, 'units', u.id, 'terms', `${this.month}_${stamp}`), { ...data, effectiveFrom: this.month, reason: 'Starter settings (Upload CSV test page, Accounting Sep 2026 set-up)' });
          markFrom(b, this.propertyId, this.month, u.id);
          n++;
        }
        audit(b, me, { action: 'unitTerms.starter', entity: `properties/${this.propertyId}`, propertyId: this.propertyId, month: this.month,
          changes: [{ field: 'units', old: null, new: n }], reason: 'Starter settings loaded' });
        await b.commit(); clearCache();
        this.okMsg = `Starter settings loaded for ${n} units, applying from ${monthName(this.month)}. Fixed rents are Sep 2026 amounts: check them for earlier months.`;
        await this.load();
      } catch (e) { this.error = friendlyError(e, 'load the starter settings'); }
      this.busy = false;
    },

    // ---- Approve & complete, one unit at a time (PTO-09: everything stamped; the unit's statement is frozen) ----
    // The month document is a summary: open, partial (some units completed) or completed (every unit with a statement).
    monthSummaryDoc(doneIds) {
      const sum = monthSummary(this.rows.map(r => r.unitId), doneIds);
      return { propertyId: this.propertyId, month: this.month, ...sum,
        totals: { fixedRent: r2(this.summary.fixed), profitSharing: r2(this.summary.share), balToPay: r2(this.summary.balToPay), carried: r2(this.summary.carried) },
        updatedBy: me.user.uid, updatedByName: me.name, updatedAt: serverTimestamp(),
        ...(sum.status === 'completed' ? { completedBy: me.user.uid, completedByName: me.name, completedAt: serverTimestamp() } : {}) };
    },
    // Everyone (Finance and Director) sends the frozen statement to Statement Approvals; only the Director approves it there.
    async complete() {
      const r = this.sel;
      if (!r || r.status === 'completed' || this.blockers(r).length) return;
      this.busy = true; this.error = '';
      try {
        await this.sendToDirector(r);
        this.okMsg = `${r.unitCode} sent for approval for ${monthName(this.month)}. Approve it on the Statement Approvals page.`;
        this.confirming = false; this.overrideReason = '';
        await this.reloadAt(r.unitId);
        this.toTop();
      } catch (e) { this.error = e.code ? friendlyError(e, 'send the statement') : e.message; }
      this.busy = false;
    },
    // ---- Finance to Director (approvals/{unitId}_{month}) ----
    async loadApprovals() {
      const snap = await getDocs(query(collection(db, 'approvals'), where('propertyId', '==', this.propertyId), where('month', '==', this.month)));
      this.approvals = Object.fromEntries(snap.docs.map(d => [d.data().unitId, { id: d.id, ...d.data() }]));
    },
    // submitted / returned / withdrawn / approved, or null. An approved one only counts while the statement is completed.
    waitingCount() { return Object.values(this.approvals).filter(a => a && a.status === 'submitted').length; },
    sentState(r) { const a = r && this.approvals[r.unitId]; return a && a.status !== 'approved' ? a.status : null; },
    locked(r) { return !!r && (r.status === 'completed' || this.sentState(r) === 'submitted'); },
    async sendToDirector(r) {
      const id = statementId(r.unitId, this.month), old = this.approvals[r.unitId];
      const b = writeBatch(db);
      const data = { propertyId: this.propertyId, ...stateTag(this.propertyId), unitId: r.unitId, unitCode: r.unitCode, month: this.month, status: 'submitted', snapshot: JSON.parse(JSON.stringify(r)), handChanges: await this.handChangesOf(r.unitId),
        payout: r.totals.payout, submittedBy: me.user.uid, submittedByName: me.name, submittedAt: serverTimestamp(), again: this.reopened(r),
        returnReason: null, returnedBy: null, returnedByName: '', withdrawReason: null };
      if (old) b.update(doc(db, 'approvals', id), data); else b.set(doc(db, 'approvals', id), data);
      audit(b, me, { action: 'statement.send', entity: `approvals/${id}`, propertyId: this.propertyId, month: this.month,
        changes: [{ field: 'status', old: old?.status || 'open', new: 'submitted' }], reason: '' });
      await b.commit();
      notifyGroup({ roles: ['director'], propertyId: this.propertyId || null, title: 'Statement waiting for approval', message: `${r.unitCode} · ${monthName(this.month)} · ${this.propertyName()}`,
        type: 'statement', link: '/Finance/statement-approvals', refId: id }).catch(e => console.warn('Director notification not sent:', e));
    },
    async pullBack() {
      const r = this.sel, a = r && this.approvals[r.unitId];
      if (!a || a.status !== 'submitted' || !this.pullReason.trim()) return;
      this.busy = true; this.error = '';
      try {
        const b = writeBatch(db);
        b.update(doc(db, 'approvals', a.id), { status: 'withdrawn', withdrawReason: this.pullReason.trim(), withdrawnBy: me.user.uid, withdrawnByName: me.name, withdrawnAt: serverTimestamp() });
        audit(b, me, { action: 'statement.pullback', entity: `approvals/${a.id}`, propertyId: this.propertyId, month: this.month,
          changes: [{ field: 'status', old: 'submitted', new: 'withdrawn' }], reason: this.pullReason.trim() });
        await b.commit();
        // The Director is told, so it doesn't just vanish from Statement Approvals (3 Nov 2026)
        notifyGroup({ roles: ['director'], propertyId: this.propertyId || null, title: 'Statement pulled back', message: `${r.unitCode} · ${monthName(this.month)} · ${this.propertyName()}: ${this.pullReason.trim()}`,
          type: 'statement', link: '/Finance/statement-approvals', refId: a.id }).catch(e => console.warn('Director notification not sent:', e));
        this.pulling = false; this.pullReason = '';
        this.okMsg = `${r.unitCode} pulled back. You can edit it again.`;
        await this.reloadAt(r.unitId);
        this.toTop();
      } catch (e) { this.error = friendlyError(e, 'pull the statement back'); }
      this.busy = false;
    },
    // Director only: the unit's statement is saved as a revision, then it is a draft again.
    async reopen() {
      const r = this.sel;
      if (!r || r.status !== 'completed' || !can(me, 'statementRecall.view') || !this.overrideReason.trim()) return;
      if (this.paidOut(r)) { this.error = `${r.unitCode} is marked Paid. Undo the payment on Invoices & Receipts before reopening it.`; return; }
      this.busy = true; this.error = '';
      try {
        const next = nextMonth(this.month), id = statementId(r.unitId, this.month);
        if (await this.doneIn(r.unitId, next)) throw new Error(`${r.unitCode} is already completed for ${monthName(next)}, which holds its brought-forward line. Reopen ${monthName(next)} for this unit first.`);
        const reason = this.overrideReason.trim(), s = this.unitFull[r.unitId].statement;
        const { id: _id, ...data } = s;
        await setDoc(doc(db, 'statements', id, 'revisions', String(s.revision || 1)), { ...data, reopenReason: reason, reopenedBy: me.user.uid, reopenedAt: serverTimestamp() });
        const nextExp = await this.unitExpenses(r.unitId, next);
        const b = writeBatch(db);
        b.update(doc(db, 'statements', id), { status: 'reopened', reopenReason: reason, reopenedBy: me.user.uid, reopenedByName: me.name, reopenedAt: serverTimestamp() });
        const bf = nextExp.filter(e => e.auto && e.sourceMonth === this.month && !e.deleted);
        for (const e of bf)
          b.update(doc(db, 'expenses', e.id), { deleted: true, auto: true, deletedReason: `${r.unitCode} ${monthName(this.month)} reopened` });
        // The unit is a draft again: its summary is worked out from the bookings again (and the next month's, if a line went)
        markDirty(b, this.propertyId, this.month, [r.unitId]);
        if (bf.length) markDirty(b, this.propertyId, next, [r.unitId]);
        const doneIds = new Set(this.rows.filter(x => x.status === 'completed' && x.unitId !== r.unitId).map(x => x.unitId));
        b.set(doc(db, 'months', `${this.propertyId}_${this.month}`), { ...this.monthSummaryDoc(doneIds), ...stateTag(this.propertyId), reopenedBy: me.user.uid, reopenedByName: me.name, reopenedAt: serverTimestamp() }, { merge: true });
        audit(b, me, { action: 'statement.reopen', entity: `statements/${id}`, propertyId: this.propertyId, month: this.month,
          changes: [{ field: 'status', old: 'completed', new: 'reopened' }], reason });
        await b.commit();
        // The person who sent it to the Director is told (3 Nov 2026)
        const sender = this.approvals[r.unitId]?.submittedBy;
        if (sender && sender !== me.user.uid)
          notifyUser({ recipientUid: sender, title: 'Statement reopened', message: `${r.unitCode} · ${monthName(this.month)} · ${this.propertyName()} reopened by ${me.name}: ${reason}`,
            type: 'statement', link: `/Finance/month-end?property=${this.propertyId}&month=${this.month}`, refId: id }).catch(e => console.warn('Notification not sent:', e));
        this.reopening = false; this.overrideReason = '';
        this.okMsg = `${r.unitCode} reopened for ${monthName(this.month)}.`;
        await this.reloadAt(r.unitId);
      } catch (e) { this.error = e.code ? friendlyError(e, 'reopen the statement') : e.message; }
      this.busy = false;
    },
    // Marked Paid on Invoices & Receipts: the completed statement can't be reopened until a Director undoes the payment
    paidOut(r) { return !!r && r.status === 'completed' && this.unitFull[r.unitId]?.statement?.paymentStatus === 'paid'; },
    async reloadAt(unitId) {
      await this.load();
      const again = this.rows.find(x => x.unitId === unitId);
      if (again) { await this.loadUnitFull(unitId); this.sel = this.fullRecord(unitId) || again; this.ctripInput = {}; this.selOpen = true; }
    },
    // After a change made on the open statement: the list is read again (the unit's summary is refreshed),
    // the statement stays open and is worked out from the data already in memory.
    async refreshKeepingUnit(unitId) {
      const full = this.unitFull[unitId], ph = this.payHistory, rv = this.rateVersions;
      await this.load();
      this.unitFull[unitId] = full; this.payHistory = ph; this.rateVersions = rv;
      const again = this.rows.find(x => x.unitId === unitId) && this.fullRecord(unitId);
      if (again) { this.sel = again; this.selOpen = true; }
    },

    // ---- xlsx in Finance's order: Payment To Owner, statements, every booking, expenses ----
    async downloadXlsx() {
      this.busy = true;
      try {
        const X = await loadXlsxLib(), wb = X.utils.book_new(), R = v => (typeof v === 'number' ? r2(v) : v);
        const rows = await this.fullRows();   // the export needs every booking line, so the whole month is read here
        const add = (name, aoa, widths) => {
          const ws = X.utils.aoa_to_sheet(aoa.map(r => r.map(R)));
          ws['!cols'] = widths.map(w => ({ wch: w }));
          aoa[0].forEach((_, c) => { const a = X.utils.encode_cell({ r: 0, c }); if (ws[a]) ws[a].s = { font: { bold: true }, fill: { patternType: 'solid', fgColor: { rgb: 'D9D9D9' } } }; });
          X.utils.book_append_sheet(wb, ws, name);
        };
        const pay = [['Unit', 'Arrangement', 'Total Rental Income', 'Service Fees (Include SST) & Charges', 'Payment To Owner', 'Remark', 'Statement']];
        rows.forEach(r => pay.push([r.unitCode, r.arrangementLabel, r.totals.totalReceivable, r.totals.totalReceivable - r.totals.payout, r.totals.payout,
          r.fixed ? 'FIXED' : r.totals.payout < 0 ? 'Negative: carried forward' : STATUS[r.status][0], r.status === 'completed' ? 'Completed' : 'Open']));
        pay.push([], ['Total', '', this.summary.income], ['', '', '', 'Bal to pay', this.summary.balToPay], ['', '', '', 'Fixed Rent', this.summary.fixed], ['', '', '', 'Profit Sharing', this.summary.share]);
        add('Payment To Owner', pay, [12, 18, 18, 22, 18, 26, 11]);
        const st = [['Unit', 'Arrangement', 'Bookings', 'Nights', 'Total Receivable', 'Service Fee', 'Utilities', 'SST on Fee', "Owner's Entitlement", 'Expenses', 'Nett Receivable', 'Rounding', 'Payout', 'Status']];
        rows.forEach(r => st.push([r.unitCode, r.arrangementLabel, r.lines.length, r.totals.nights, r.totals.totalReceivable, -r.totals.serviceFee, -r.totals.utilityFee, -r.totals.sstOnFee,
          r.totals.entitlement, r.totals.totalExpenses, r.totals.netReceivable, r.totals.roundingAdjust, r.totals.payout, STATUS[r.status][0]]));
        add('Statements', st, [12, 18, 9, 8, 15, 12, 12, 11, 16, 12, 15, 10, 12, 12]);
        const bk = [['Unit', 'Source', 'Reservation No', 'Check In', 'Check Out', 'Nights', 'Method', 'Guest paid (before commission)', 'Platform charges', 'PTO (RM)', "Accounting's amount", 'Note']];
        rows.forEach(r => r.lines.forEach(l => bk.push([r.unitCode, l.source, l.reservationNo, dmy(l.arrival), dmy(l.departure), l.nights, l.method, l.guestPaid, l.platform, l.pto, l.financeAmount ?? '', l.note || ''])));
        add('Bookings', bk, [12, 16, 14, 11, 11, 7, 10, 16, 14, 12, 14, 40]);
        const ym = this.yearMonths(), ps = [['Unit', ...ym.map(m => `${SHORT[+m.slice(5) - 1]} ${m.slice(0, 4)}`)]];
        rows.forEach(r => ps.push([r.unitCode, ...ym.map(m => this.payoutFor(r, m)?.value ?? '')]));
        add('Monthly Payout Summary', ps, [12, ...ym.map(() => 11)]);
        const ex = [['Unit', 'Date', 'Kind', 'Description', 'Amount']];
        rows.forEach(r => r.expenseLines.forEach(e => ex.push([r.unitCode, dmy(e.date), e.kind, e.description, e.amount])));
        add('Expenses', ex, [12, 11, 14, 36, 12]);
        const out = X.write(wb, { bookType: 'xlsx', type: 'array' });
        download(`${this.property().code || this.propertyId} ${monthName(this.month)} owner payout${this.completed ? '' : ' (draft)'}.xlsx`, new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      } catch (e) { this.error = e.message || String(e); }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
    .pool-check { margin-bottom: 1.25rem; }
    .pool-box { display: grid; gap: 0.25rem; padding: 0.75rem 0.875rem; border-radius: 0.625rem; margin-bottom: 0.75rem; font-size: 0.8125rem;
      background: color-mix(in srgb, #f59e0b 12%, var(--surface)); border: 1px solid color-mix(in srgb, #f59e0b 45%, var(--border)); }
    .pool-zero { display: grid; gap: 0.375rem; margin-bottom: 0.75rem; }
    .pool-tick { display: flex; align-items: center; gap: 0.5rem; font-size: 0.8125rem; padding: 0.375rem 0.625rem; border-radius: 0.5rem; border: 1px solid var(--border); }
    .pool-tick.warn { border-color: color-mix(in srgb, #f59e0b 55%, var(--border)); background: color-mix(in srgb, #f59e0b 8%, var(--surface)); }
    .pool-total { display: grid; gap: 0.25rem; font-size: 0.8125rem; padding: 0.625rem 0.875rem; border-radius: 0.625rem; background: var(--hover); margin-bottom: 0.75rem; }
    .pool-actions { display: flex; align-items: center; justify-content: flex-end; gap: 0.75rem; flex-wrap: wrap; }
    .starter-btn { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 35%, var(--border)); }
    .starter-btn:hover { background: var(--accent-soft); }
    .starter-strip { display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; margin: -0.25rem 0 0.625rem; padding: 0.5rem 0.625rem 0.5rem 0.75rem;
      border-radius: 0.625rem; background: var(--accent-soft); font-size: 0.75rem; color: var(--text-2); }
    .starter-strip > span:first-child { flex: 1 1 240px; }
    .starter-acts { display: inline-flex; gap: 0.375rem; margin-left: auto; }
    .st-cell .pill + .pill { margin-left: 0.375rem; }
    .actions .rows .row { padding: 0.375rem 0; }
    .dl-wrap { position: relative; }
    .dl-wrap > .btn { display: inline-flex; align-items: center; gap: 0.375rem; }
    .dl-back { position: fixed; inset: 0; z-index: 20; }
    .dl-menu { position: absolute; right: 0; left: auto; width: max-content; min-width: 100%; top: calc(100% + 0.375rem); z-index: 21; white-space: nowrap; background: var(--surface); border: 1px solid var(--border); border-radius: 0.625rem; box-shadow: 0 8px 24px rgba(0,0,0,.12); padding: 0.375rem; display: grid; }
    .dl-menu button { text-align: left; background: none; border: 0; padding: 0.5625rem 0.75rem; border-radius: 0.5rem; font: inherit; font-size: 0.875rem; color: var(--text); cursor: pointer; }
    .dl-menu button:hover { background: var(--accent-soft); color: var(--accent); }
    .head-note { margin-left: auto; text-align: right; font-size: 0.75rem; }
    .side-grid.stmt-grid { grid-template-columns: minmax(0,1fr); }
    .payout-strip { table-layout: fixed; width: 100%; }
    .payout-strip th, .payout-strip td { text-align: right; padding-left: 0.375rem; padding-right: 0.625rem; }
    .stmt-page .table.payout-strip th, .stmt-page .table.payout-strip td { padding-left: 0.25rem; padding-right: 0.375rem; }
    @media (min-width: 601px) { .payout-strip { min-width: 52rem; } }   /* 3 Dec 2026: amounts no longer spill; scrolls in its box when narrow */
    .payout-strip .total-col { border-left: 1px solid var(--border); width: 11%; }
    .stmt-page .table th, .stmt-page .table td { padding: 0.625rem 0.5625rem; white-space: nowrap; }
    .stmt-page .table .tag-est { white-space: normal; max-width: 12.5rem; }
    /* Trip.com amount: one compact box with its Save button (Khairul 27 Oct: the table was squashed) */
    .ctrip-opts { display: grid; gap: 0.625rem; margin: 0.75rem 0 0.875rem; }
    .ctrip-opts label { display: grid; grid-template-columns: auto 1fr; column-gap: 0.5rem; cursor: pointer; }
    .ctrip-opts .help { grid-column: 2; font-size: 0.75rem; color: var(--text-2); }
    .ctrip-btn { height: 1.75rem; padding: 0 0.75rem; font-size: 0.75rem; margin-left: 0.5rem; }
    .edit-btns { display: inline-flex; gap: 0.5rem; }
    .cell-in { height: 2rem; padding: 0 0.5rem; font-size: 0.8125rem; min-width: 6rem; }
    /* 8 Dec 2026: Check-in / Check-out are DateInput boxes now; the class sits on the box inside it */
    .di :deep(.cell-in) { height: 2rem; padding: 0 2rem 0 0.5rem; font-size: 0.8125rem; min-width: 8.25rem; }
    .num-in { width: 5.75rem; min-width: 0; text-align: right; }
    .editing-row td { background: var(--accent-soft); }
    .cl-in { display: inline-flex; align-items: center; gap: 0.375rem; cursor: pointer; font-size: 0.7812rem; }
    .ctrip-in { display: inline-flex; align-items: center; gap: 0.5rem; }
    .ctrip-in .input { width: 6.5rem; height: 2rem; padding: 0 0.5rem; text-align: center; appearance: textfield; -moz-appearance: textfield; }
    .ctrip-combo { display: inline-flex; align-items: stretch; height: 2rem; border: 1px solid var(--border); border-radius: 0.5rem; background: var(--surface, #fff); overflow: hidden; }
    .ctrip-combo:focus-within { border-color: var(--accent); }
    .ctrip-combo select, .ctrip-combo input { border: 0; outline: 0; background: transparent; height: 100%; font: inherit; font-size: 0.7812rem; color: var(--text); }
    .ctrip-combo select { padding: 0 0.25rem 0 0.5rem; border-right: 1px solid var(--border); cursor: pointer; }
    .ctrip-combo input { width: 5.25rem; padding: 0 0.5rem; text-align: center; appearance: textfield; -moz-appearance: textfield; }
    .ctrip-combo input::-webkit-inner-spin-button, .ctrip-combo input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
    .ctrip-in .input::-webkit-inner-spin-button, .ctrip-in .input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
    .ctrip-in .btn { height: 2rem; padding: 0 0.75rem; font-size: 0.75rem; }
    .checks-rows { min-height: 18.25rem; }
    .grid-2 > .card > .card-head { min-height: 2.125rem; display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.875rem; }
    /* Summary goes under the bookings until the table has room beside it */
    @media (max-width: 1600px) { .stmt-grid { grid-template-columns: minmax(0,1fr); } }
    .table tr.est td { background: color-mix(in srgb, var(--amber-soft) 60%, var(--surface)); }
    @media (max-width: 1000px) { .stmt-grid { grid-template-columns: minmax(0,1fr); } }
    .month-empty { margin-top: 1rem; height: 3.5rem; padding: 0 1.25rem; display: flex; align-items: center; text-align: left; box-sizing: border-box; }
    /* the table keeps the height of a full page (10 rows, header and total) so it does not shrink on a quiet month */
    .stmt-wrap { min-height: 28.875rem; }
    .no-rows td { text-align: left; color: var(--muted); padding: 1.25rem 1rem; }
    .fit-picker :deep(.op) { display: block; width: 100%; }
    .fit-picker :deep(.op-btn), .fit-picker :deep(.op-input) { width: 100%; }
    .fit-picker :deep(.op-pop) { width: 100%; max-width: none; }
    .mb-wrap { position: relative; display: inline-block; }
    .mb-back { position: fixed; inset: 0; z-index: 19; }
    .mb-pop { position: absolute; right: 0; top: calc(100% + 0.375rem); z-index: 20; min-width: 11.875rem; background: var(--surface); border: 1px solid var(--border); border-radius: 0.625rem; box-shadow: 0 8px 24px rgba(0,0,0,.12); padding: 0.375rem; }
    .mb-pop button { display: block; width: 100%; text-align: left; padding: 0.5rem 0.625rem; border: 0; background: none; border-radius: 0.375rem; font: inherit; color: var(--text); cursor: pointer; }
    .mb-pop button:disabled { color: var(--muted); cursor: not-allowed; }
    @media (hover: hover) { .mb-pop button:hover:not(:disabled) { background: var(--accent-soft); color: var(--accent); } }
    .mb-pop button:focus-visible { background: var(--accent-soft); color: var(--accent); }
    .stmt-page .table .tag-moved { font-size: 0.6875rem; color: var(--accent); white-space: normal; }
    /* 3 Dec 2026 (Khairul): phones */
    @media (max-width: 600px) {
      .card-head { flex-wrap: wrap; }
      .head-note { margin-left: 0; text-align: left; flex: 1 1 100%; }
      .stmt-page .table td.ct-m { white-space: normal; }
      .mc-pick { width: 1.125rem; height: 1.125rem; margin: 0 0.5rem 0 0; vertical-align: middle; }
      .mc-ctrip { margin: 0.25rem 0 0; justify-self: start; }
      /* Monthly payout summary: three months across instead of thirteen lines */
      .stmt-page .table.payout-strip tr { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; }
      .stmt-page .table.payout-strip td { flex-direction: column; align-items: flex-start; justify-content: flex-start; gap: 0; text-align: left; }
      .stmt-page .table.payout-strip td:empty { display: none; }
      .stmt-page .table.payout-strip td::before { max-width: none; }
      .stmt-page .table.payout-strip .total-col { border: 0; width: auto !important; }
    }
</style>
