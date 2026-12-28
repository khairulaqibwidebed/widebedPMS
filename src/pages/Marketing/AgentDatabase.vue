<template>
  <main class="content ag">
    <div class="loading-bar" v-show="loading || busy"></div>

    <div class="page-head">
      <div>
        <h1>Agent Database</h1>
        <div class="sub">Marketing › Agent Database · property agents, travel agents and MM2H partners who send us guests and owners</div>
      </div>
      <div class="head-tools">
        <RefreshButton @refresh="go()" />
        <button type="button" class="btn btn-primary" v-if="canEdit" @click="openForm(null)">+ Add agent</button>
      </div>
    </div>

    <section class="card">
      <div class="card-head"><h2>{{ `Agents · ${shown.length}` }}</h2></div>
      <p class="card-intro">Agents' contact and bank details are personal data (PDPA). The list shows only the last 4 digits of the bank account{{ canEdit ? '; open an agent to see the full number.' : '.' }}</p>
      <div class="toolbar tb-split">
        <div class="pills" role="group" aria-label="Filter by agency">
          <button type="button" class="pill-btn" v-for="t in filters" :key="t.id" :class="{ on: filter === t.id }" :aria-pressed="String(filter === t.id)" @click="filter = t.id">{{ `${t.label} · ${t.n}` }}</button>
        </div>
        <input class="input" type="search" v-model="search" placeholder="Search name, company, phone, email" aria-label="Search agents">
      </div>
      <Paged :items="shown" v-slot="{ pageRows }">
        <div class="table-wrap">
          <!-- 24 Nov 2026 (Khairul): fixed column widths, everything after Agent centred -->
          <table class="table agt-list cards-tablet">
            <colgroup><col style="width:20%"><col style="width:15%"><col style="width:15%"><col style="width:13%"><col style="width:12%"><col v-if="lines" style="width:12%"><col style="width:9%"><col style="width:4%"></colgroup>
            <thead><tr><th>Agent</th><th>Agency</th><th>Mobile</th><th>Email</th><th>Commission</th><th v-if="lines">Unpaid commission</th><th>Bank</th><th></th></tr></thead>
            <tbody>
              <tr class="clickable m-row" v-for="a in pageRows" :key="a.id" @click="openView(a)">
                <td class="ag-cut ct-title"><div class="strong" :title="a.name">{{ a.name }}</div><div class="muted small" :title="a.company">{{ a.company || '—' }}</div></td>
                <td><span class="pill nowrap" :class="agencyColor(a)">{{ agencyLabel(a) }}</span></td>
                <td class="nowrap">{{ a.mobile || '—' }}</td>
                <td class="ag-cut"><div :title="a.email">{{ a.email || '—' }}</div></td>
                <td class="nowrap ag-multi"><template v-if="a.commDaily != null || a.commMonthly != null || a.commYearly != null"><div>{{ `Daily ${pctText(a.commDaily)}` }}</div><div>{{ `Monthly ${pctText(a.commMonthly)}` }}</div><div>{{ `Yearly ${pctText(a.commYearly)}` }}</div></template><span class="muted" v-else>Not set</span></td>
                <!-- 24 Nov 2026 (Khairul): what is still owed to the agent, from their booking commission lines -->
                <td v-if="lines" class="nowrap ag-multi"><template v-if="sumOf(a.id).nUnpaid"><div class="strong">{{ rm(sumOf(a.id).unpaid) }}</div><div class="muted small">{{ `${sumOf(a.id).nUnpaid} booking${sumOf(a.id).nUnpaid > 1 ? 's' : ''}` }}</div></template><span class="muted" v-else>—</span></td>
                <td class="nowrap ag-multi">{{ a.bankName || '—' }}<div class="muted small" v-if="a.acctLast4">{{ `···${a.acctLast4}` }}</div></td>
                <td class="chev-col"><ViewChevron :label="`Open ${a.name}`" @click.stop="openView(a)" /></td>
                <td class="ct-m"><div class="mc"><div class="mc-body">
                  <div class="mc-top"><span class="mc-title">{{ a.name }}</span><span class="mc-tags"><span class="pill nowrap" :class="agencyColor(a)">{{ agencyLabel(a) }}</span></span></div>
                  <div class="mc-sub" v-if="a.company">{{ a.company }}</div>
                  <div class="mc-sub" v-if="a.mobile || a.email">{{ [a.mobile, a.email].filter(Boolean).join(' · ') }}</div>
                  <div class="mc-sub" v-if="a.commDaily != null || a.commMonthly != null || a.commYearly != null">{{ `Daily ${pctText(a.commDaily)} · Monthly ${pctText(a.commMonthly)} · Yearly ${pctText(a.commYearly)}` }}</div>
                  <div class="mc-sub" v-if="a.bankName">{{ [a.bankName, a.acctLast4 ? `···${a.acctLast4}` : ''].filter(Boolean).join(' ') }}</div>
                  <div class="mc-warn" v-if="lines && sumOf(a.id).nUnpaid">{{ `Unpaid ${rm(sumOf(a.id).unpaid)} · ${sumOf(a.id).nUnpaid} booking${sumOf(a.id).nUnpaid > 1 ? 's' : ''}` }}</div>
                </div><ViewChevron :label="`Open ${a.name}`" @click.stop="openView(a)" /></div></td>
              </tr>
              <SkeletonRows v-if="loading && !agents.length" table :cols="lines ? 8 : 7" />
              <tr v-show="!loading && !shown.length"><td :colspan="lines ? 8 : 7" class="muted">{{ agents.length ? 'No agents match this search.' : canEdit ? 'No agents yet. Use + Add agent.' : 'No agents yet.' }}</td></tr>
            </tbody>
          </table>
        </div>
      </Paged>
      <div class="card-foot"><span>{{ `Showing ${shown.length} of ${agents.length} agents` }}</span></div>
    </section>

    <!-- One agent: profile (view) or the add / edit form -->
    <div v-if="drawer">
      <div class="drawer-back" @click="closeDrawer()"></div>
      <aside class="drawer wide ag-fixed" role="dialog" :aria-label="drawer.mode === 'view' ? drawer.agent.name : 'Agent'" v-esc="closeDrawer">
        <div class="drawer-head">
          <h2>{{ drawer.mode === 'view' ? drawer.agent.name : drawer.agent ? `Edit ${drawer.agent.name}` : 'Add agent' }}</h2>
          <button type="button" class="icon-btn" @click="closeDrawer()" aria-label="Close">×</button>
        </div>

        <!-- Profile: 24 Nov 2026 (Khairul) in tabs: Contact (with the business card), Commissions (settings and bookings), Bank details -->
        <div class="drawer-body" v-if="drawer.mode === 'view'">
          <div class="ag-tags"><span class="pill" :class="agencyColor(drawer.agent)">{{ agencyLabel(drawer.agent) }}</span><span class="muted">{{ drawer.agent.company }}</span></div>
          <div class="tabs ag-tabs" role="tablist">
            <button type="button" v-for="t in VIEW_TABS" :key="t.key" role="tab" :aria-selected="String(drawer.tab === t.key)" :class="{ on: drawer.tab === t.key }" @click="drawer.tab = t.key">{{ t.label }}<span class="muted" v-if="t.key === 'comm' && drawer.sum.nUnpaid">{{ ` · ${drawer.sum.nUnpaid} unpaid` }}</span></button>
          </div>

          <!-- Contact: details left, business card right (stacked on a phone) -->
          <div class="ag-view ag-tab" v-show="drawer.tab === 'contact'">
          <div class="ag-view-info">
            <div class="form-sec">Contact</div>
            <div class="kv"><span>Mobile number</span><span><a :href="`tel:${drawer.agent.mobile}`">{{ drawer.agent.mobile }}</a></span></div>
            <div class="kv"><span>Email</span><span><a v-if="drawer.agent.email" :href="`mailto:${drawer.agent.email}`">{{ drawer.agent.email }}</a><template v-else>—</template></span></div>
            <div class="kv"><span>Company name</span><span>{{ drawer.agent.company || '—' }}</span></div>
            <div class="kv"><span>License number</span><span>{{ drawer.agent.licenseNo || '—' }}</span></div>
            <div class="kv"><span>Address</span><span class="pre">{{ drawer.agent.address || '—' }}</span></div>
            <div class="kv"><span>Remarks</span><span class="pre">{{ drawer.agent.remarks || '—' }}</span></div>

            <div class="form-sec ag-sec-row">Bank details
              <button type="button" class="link" v-if="drawer.bank && drawer.bank.accountNo" @click="drawer.showAcct = !drawer.showAcct">{{ drawer.showAcct ? 'Hide number' : 'Show number' }}</button>
            </div>
            <div class="kv"><span>Bank</span><span>{{ drawer.agent.bankName || '—' }}</span></div>
            <template v-if="canEdit">
              <div class="kv"><span>Account holder</span><span>{{ drawer.bankLoading ? 'Loading…' : drawer.bank?.holder || '—' }}</span></div>
              <div class="kv"><span>Account number</span><span class="mono">{{ drawer.bankLoading ? 'Loading…' : acctText }}</span></div>
              <p class="help" v-if="drawer.bankError">{{ drawer.bankError }}</p>
            </template>
            <div class="kv" v-else><span>Account number</span><span class="mono">{{ drawer.agent.acctLast4 ? `···· ${drawer.agent.acctLast4}` : '—' }}</span></div>
            <p class="help ag-meta">{{ metaText }}</p>
          </div>

          <div class="ag-view-card">
            <div class="form-sec">Business card</div>
            <div class="ag-card-stack" v-if="drawer.agent.cardFront || drawer.agent.cardBack">
              <template v-for="side in SIDES" :key="side.key">
                <button type="button" class="ag-card" v-if="drawer.agent[side.key]" @click="viewCard(drawer.agent[side.key])" :aria-label="`Open ${side.label.toLowerCase()} of the business card`">
                  <img v-if="drawer.previews[side.key]" :src="drawer.previews[side.key]" :alt="`${side.label} of ${drawer.agent.name}'s business card`">
                  <span class="ag-card-ph" v-else>{{ drawer.previewError[side.key] ? 'Click to open' : isPdf(drawer.agent[side.key]) ? 'PDF · click to open' : 'Loading…' }}</span>
                  <span class="ag-card-label">{{ side.label }}</span>
                </button>
              </template>
              <p class="help">Click a card to see it full size.</p>
            </div>
            <div class="ag-card-none" v-else>No business card attached.</div>
          </div>
          </div>

          <!-- Commissions: the agent's % (settings) and one line per booking -->
          <div class="ag-tab" v-show="drawer.tab === 'comm'">
            <div class="form-sec">Booking commissions</div>
            <p class="help" v-if="drawer.linesLoading">Loading…</p>
            <p class="help" v-else-if="drawer.linesError">{{ drawer.linesError }}</p>
            <template v-else>
            <!-- 10 Dec 2026 (Khairul, layout B): totals and filters on one line, then one collapsible card per booking -->
            <div class="cm-top">
              <div class="cm-totals">
                <div><span>Unpaid</span><b>{{ rm(drawer.sum.unpaid) }}</b></div>
                <div><span>Paid</span><b class="cm-quiet">{{ rm(drawer.sum.paid) }}</b></div>
                <FormulaInfo :steps="RULE_STEPS" heading="Commission: how it is worked out" note="The amount is kept on each line, so later changes never change a paid one." />
              </div>
              <div class="pills cm-filter" role="group" aria-label="Filter commissions">
                <button type="button" class="pill-btn" v-for="t in lineFilters" :key="t.id" :class="{ on: drawer.cFilter === t.id }" :aria-pressed="String(drawer.cFilter === t.id)" @click="drawer.cFilter = t.id">{{ `${t.label} · ${t.n}` }}</button>
              </div>
            </div>
            <p class="help" v-if="!shownLines.length">{{ drawer.lines.length ? 'No commissions with this status.' : 'No bookings with this agent yet. A line is added when a booking is saved with booking source Agent and this agent picked.' }}</p>
            <div class="cm-card" v-for="g in cards" :key="g.id">
              <div class="cm-head" @click="toggleCard(g.id)">
                <button type="button" class="cm-toggle" :aria-expanded="String(isOpen(g.id))">
                  <svg class="cm-chev" :class="{ open: isOpen(g.id) }" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>
                  <span class="cm-what"><span><b>{{ g.first.bookingNo || g.id }}</b> {{ [g.first.unitCode, g.first.propertyName].filter(Boolean).join(' · ') }}</span>
                    <span class="muted small">{{ `${dateText(g.first.arrival)} to ${dateText(g.first.departure)} · ${typeLabel(g.first.rentType)}` }}</span></span>
                </button>
                <div class="cm-total">
                  <template v-if="g.monthly != null"><b>{{ rm(g.monthly) }} a month</b><span class="muted small">{{ `${rm(g.total)} total` }}</span></template>
                  <b v-else>{{ rm(g.total) }}</b>
                </div>
                <span class="pill cm-count" :class="g.pill">{{ g.count }}</span>
                <button type="button" class="btn btn-sm cm-eye" v-if="canRentalForm && g.live" @click.stop="rentalFor = g.id" aria-label="View Rental Submission Form" title="View Rental Submission Form"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg></button>
              </div>
              <div v-show="isOpen(g.id)">
                <div class="cm-line" v-for="l in g.lines" :key="l.id">
                  <div class="cm-label">{{ monthText(l) }}
                    <div class="muted small" v-if="!l.manual">{{ l.rate == null ? 'No % set' : `${l.rate}% of ${rm(l.base)}` }}</div></div>
                  <b class="cm-amt">{{ rm(l.amount) }}</b>
                  <div>
                    <span class="pill" :class="STATUS_PILL[l.status]">{{ STATUS_LABEL[l.status] || l.status }}</span>
                    <div class="muted small" v-if="l.status === 'paid' && l.paid">{{ `${dateText(l.paid.date)} · ${rm(l.paid.amount)} · ${l.paid.bankRef}` }}</div>
                    <div class="muted small" v-if="l.status === 'cancelled' && l.cancelReason">{{ l.cancelReason }}</div>
                    <div class="ag-warn small" v-if="l.status === 'paid' && l.bookingChanged">{{ `Booking changed after payment${l.bookingChangeNote ? ': ' + l.bookingChangeNote : ''}` }}</div>
                    <div class="muted small" v-if="l.status === 'unpaid' && l.lastUndo">{{ `Payment undone: ${l.lastUndo.reason}` }}</div>
                  </div>
                  <div class="cm-act">
                    <button type="button" class="btn btn-sm" v-if="canPay && l.status === 'unpaid'" @click="startPay(l)">Mark paid</button>
                    <button type="button" class="link" v-if="l.status === 'paid' && l.paid?.slip" @click="viewSlip(l.paid.slip)">Pay slip</button>
                    <button type="button" class="link" v-if="canUndoPay && l.status === 'paid'" @click="startUndo(l)">Undo</button>
                  </div>
                </div>
              </div>
            </div>
            </template>

            <div class="form-sec ag-sec-row">Commission settings
              <button type="button" class="link" @click="drawer.histOpen = true">View commission history<span class="muted" v-if="!drawer.histLoading && drawer.history.length">{{ ` · ${drawer.history.length}` }}</span></button>
            </div>
            <div class="ag-rates">
              <div class="ag-rate"><span>Daily rental</span><b>{{ pctText(drawer.agent.commDaily) }}</b></div>
              <div class="ag-rate"><span>Monthly rental</span><b>{{ pctText(drawer.agent.commMonthly) }}</b></div>
              <div class="ag-rate"><span>Yearly rental</span><b>{{ pctText(drawer.agent.commYearly) }}</b></div>
            </div>
          </div>

        </div>
        <div class="drawer-foot" v-if="drawer.mode === 'view'">
          <button type="button" class="btn btn-danger" v-if="canRemove" @click="remove(drawer.agent)" :disabled="busy">Delete</button>
          <span class="grow"></span>
          <button type="button" class="btn" @click="closeDrawer()">Close</button>
          <button type="button" class="btn btn-primary" v-if="canEdit" @click="openForm(drawer.agent)">Edit</button>
        </div>

        <!-- Add / edit -->
        <form class="drawer-body" v-if="drawer.mode === 'edit'" id="agentForm" @submit.prevent="save()" novalidate>
          <div class="notice error" v-show="f.error">{{ f.error }}</div>
          <!-- 24 Nov 2026 (Khairul): the form in the same tabs as the profile -->
          <div class="tabs ag-tabs" role="tablist">
            <button type="button" v-for="t in VIEW_TABS" :key="t.key" role="tab" :aria-selected="String(f.tab === t.key)" :class="{ on: f.tab === t.key }" @click="f.tab = t.key">{{ t.label }}</button>
          </div>
          <div class="ag-tab" v-show="f.tab === 'contact'">
            <div class="form-sec">Agent details</div>
            <div class="grid-fields">
              <div class="field"><label for="agName" class="req">Name</label><input class="input" id="agName" v-model="f.name" placeholder="Full name" maxlength="120"></div>
              <div class="field"><label for="agCompany">Company name</label><input class="input" id="agCompany" v-model="f.company" placeholder="e.g. Bayu Properties Sdn Bhd" maxlength="120"></div>
            </div>
            <fieldset class="field ag-fs">
              <legend class="req">Agency</legend>
              <div class="ag-agency">
                <label v-for="t in AGENCIES" :key="t.id" :class="{ on: f.agency === t.id }"><input type="radio" name="agency" :value="t.id" v-model="f.agency">{{ t.label }}</label>
              </div>
            </fieldset>
            <div class="field" v-if="f.agency === 'other'"><label for="agOther" class="req">Please specify</label><input class="input" id="agOther" v-model="f.agencyOther" placeholder="e.g. Relocation company, Corporate HR" maxlength="60"></div>
            <div class="grid-fields">
              <div class="field"><label for="agMobile" class="req">Mobile number</label><input class="input" id="agMobile" type="tel" v-model="f.mobile" placeholder="e.g. 012-345 6789" maxlength="30"></div>
              <div class="field"><label for="agEmail">Email</label><input class="input" id="agEmail" type="email" v-model="f.email" placeholder="name@company.com" maxlength="120"></div>
            </div>
            <!-- 20 Nov 2026 (Khairul): the agent's license number (e.g. REN 37139) -->
          <div class="grid-fields">
              <div class="field"><label for="agLicense">License number</label><input class="input" id="agLicense" v-model="f.licenseNo" placeholder="e.g. REN 37139" maxlength="60"></div>
              <div class="field" v-if="branchList.length"><label :class="{ req: isBD }">Branches</label>
                <OptionPicker class="fld-pick" v-model="f.branchIds" multiple :options="branchList.map(b => ({ value: b.id, label: b.name }))" label="Branches" placeholder="Choose branches…" />
              </div>
          </div>
            <div class="field"><label for="agAddress">Address</label><textarea class="input" id="agAddress" v-model="f.address" rows="3" placeholder="Street, city, postcode, state" maxlength="500"></textarea></div>
            <!-- 20 Nov 2026 (Khairul): free-text remarks about the agent -->
            <!-- 24 Nov 2026 (Khairul): the agent's branches. Branch Directors see only agents in their branches. -->
            <div class="field"><label for="agRemarks">Remarks</label><textarea class="input" id="agRemarks" v-model="f.remarks" rows="3" placeholder="e.g. Prefers WhatsApp, covers Mont Kiara and Bangsar" maxlength="1000"></textarea></div>

            <div class="form-sec">Bank details <span class="help ag-sec-note">· kept private: the list shows only the last 4 digits</span></div>
            <p class="help" v-if="f.bankLoading">Loading the saved bank details…</p>
            <div class="ag-bank">
              <div class="field"><label for="agBank">Bank</label>
                <input class="input" id="agBank" v-model="f.bankName" placeholder="e.g. Maybank" maxlength="60"></div>
              <div class="field"><label for="agHolder">Bank account holder</label><input class="input" id="agHolder" v-model="f.holder" placeholder="e.g. Ahmad bin Ali" maxlength="120" :disabled="f.bankLoading"></div>
              <div class="field"><label for="agAcct">Bank account number</label><input class="input mono" id="agAcct" v-model="f.accountNo" inputmode="numeric" placeholder="e.g. 512345678901" maxlength="24" :disabled="f.bankLoading"></div>
            </div>
            <div class="form-sec">Business card</div>
            <div class="ag-cards">
              <div class="ag-up" v-for="side in SIDES" :key="side.key">
                <template v-if="f[side.key]">
                  <div class="file-line"><span class="ag-file">{{ f[side.key].name }}</span>
                    <span><button type="button" class="link" @click="viewCard(f[side.key])">View</button> · <button type="button" class="link" @click="f[side.key] = null">Remove</button></span></div>
                  <span class="help">{{ side.label }}</span>
                </template>
                <label class="filedrop" v-else :class="{ off: f.uploading[side.key] }">
                  <b>{{ f.uploading[side.key] ? `Uploading ${f.pct[side.key]}%` : side.label + (side.optional ? ' (optional)' : '') }}</b>
                  Image or PDF, click to upload · saved to Google Drive
                  <input type="file" hidden accept="image/*,application/pdf" :disabled="f.uploading[side.key]" @change="upload(side.key, $event)">
                </label>
              </div>
            </div>
          </div>
          <div class="ag-tab" v-show="f.tab === 'comm'">
            <div class="form-sec">Commission <span class="help ag-sec-note">· % the agent earns; leave empty if not agreed</span></div>
            <div class="ag-bank">
              <div class="field"><label for="agDaily">Daily rental (%)</label><input class="input" id="agDaily" type="number" inputmode="decimal" min="0" max="100" step="0.01" v-model="f.commDaily" placeholder="e.g. 10"></div>
              <div class="field"><label for="agMonthly">Monthly rental (%)</label><input class="input" id="agMonthly" type="number" inputmode="decimal" min="0" max="100" step="0.01" v-model="f.commMonthly" placeholder="e.g. 5"></div>
              <!-- 24 Nov 2026 (Khairul): Yearly rental % too -->
              <div class="field"><label for="agYearly">Yearly rental (%)</label><input class="input" id="agYearly" type="number" inputmode="decimal" min="0" max="100" step="0.01" v-model="f.commYearly" placeholder="e.g. 5"></div>
            </div>
            <div class="ag-bank" v-if="commChanged">
              <div class="field"><label for="agFrom" class="req">Effective from</label><DateInput id="agFrom" v-model="f.commFrom" /></div>
              <div class="field ag-span2" v-if="drawer.agent"><label for="agNote">Reason for change</label><input class="input" id="agNote" v-model="f.commNote" placeholder="e.g. New agreement signed" maxlength="200"></div>
            </div>
            <p class="help" v-if="commChanged">This change is added to the commission history when you save. Bookings already made keep the % they were made with.</p>
          </div>
        </form>
        <div class="drawer-foot" v-if="drawer.mode === 'edit'">
          <button type="button" class="btn" @click="drawer.agent ? openView(drawer.agent) : closeDrawer()">Cancel</button>
          <button type="submit" form="agentForm" class="btn btn-primary" :disabled="busy || f.bankLoading || anyUploading">{{ busy ? 'Saving…' : drawer.agent ? 'Save changes' : 'Save agent' }}</button>
        </div>
      </aside>

      <!-- Commission history popup, on top of the agent profile -->
      <div class="ag-pop-back" v-if="drawer.mode === 'view' && drawer.histOpen" @click.self="drawer.histOpen = false">
        <div class="ag-pop" role="dialog" aria-modal="true" :aria-label="`Commission history of ${drawer.agent.name}`">
          <div class="ag-pop-head">
            <div>
              <h3>Commission history</h3>
              <div class="muted small">{{ `${drawer.agent.name} · now Daily ${pctText(drawer.agent.commDaily)}, Monthly ${pctText(drawer.agent.commMonthly)}, Yearly ${pctText(drawer.agent.commYearly)}` }}</div>
            </div>
            <button type="button" class="icon-btn" @click="drawer.histOpen = false" aria-label="Close">×</button>
          </div>
          <div class="ag-pop-body">
            <p class="help" v-if="drawer.histLoading">Loading…</p>
            <p class="help" v-else-if="drawer.histError">{{ drawer.histError }}</p>
            <p class="help" v-else-if="!drawer.history.length">No commission set yet.</p>
            <div class="table-wrap" v-else>
              <table class="table ag-hist-table">
                <thead><tr><th>Effective from</th><th class="num">Daily</th><th class="num">Monthly</th><th class="num">Yearly</th><th>Changed by</th></tr></thead>
                <tbody>
                  <tr v-for="h in drawer.history" :key="h.id">
                    <td class="nowrap">{{ dateText(h.effectiveFrom) }}<div class="muted small" v-if="h.note">{{ h.note }}</div></td>
                    <td class="num">{{ pctText(h.daily) }}<div class="muted small" v-if="h.rev > 1 && h.daily !== h.prevDaily">{{ `was ${pctText(h.prevDaily)}` }}</div></td>
                    <td class="num">{{ pctText(h.monthly) }}<div class="muted small" v-if="h.rev > 1 && h.monthly !== h.prevMonthly">{{ `was ${pctText(h.prevMonthly)}` }}</div></td>
                    <td class="num">{{ pctText(h.yearly) }}<div class="muted small" v-if="h.rev > 1 && (h.yearly ?? null) !== (h.prevYearly ?? null)">{{ `was ${pctText(h.prevYearly)}` }}</div></td>
                    <td>{{ h.byName || '—' }}<div class="muted small">{{ stampText(h.at) }}</div></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <div class="ag-pop-foot">
            <button type="button" class="btn" @click="drawer.histOpen = false">Close</button>
          </div>
        </div>
      </div>


      <!-- 24 Nov 2026 (Khairul): Mark paid / Undo payment in its own popup, on top of the agent profile -->
      <div class="ag-pop-back" v-if="drawer.mode === 'view' && pay.line" @click.self="closePay()">
        <div class="ag-pop" role="dialog" aria-modal="true" :aria-label="pay.mode === 'paid' ? 'Mark commission paid' : 'Undo payment'">
          <div class="ag-pop-head">
            <div>
              <h3>{{ pay.mode === 'paid' ? 'Mark commission paid' : 'Undo payment' }}</h3>
              <div class="muted small">{{ `${pay.line.bookingNo || pay.line.bookingId} · ${[pay.line.unitCode, pay.line.propertyName].filter(Boolean).join(' · ')} · commission ${rm(pay.line.amount)}` }}</div>
            </div>
            <button type="button" class="icon-btn" @click="closePay()" aria-label="Close">×</button>
          </div>
          <!-- Mark paid / undo, for one line -->
          <form class="ag-pop-body" id="payForm" @submit.prevent="pay.mode === 'paid' ? savePaid() : saveUndo()" novalidate>
            <div class="notice error" v-show="pay.error">{{ pay.error }}</div>
            <template v-if="pay.mode === 'paid'">
              <div class="ag-bank">
                <div class="field"><label for="cpDate" class="req">Date paid</label><DateInput id="cpDate" v-model="pay.date" /></div>
                <div class="field"><label for="cpAmt" class="req">Amount paid (RM)</label><input class="input" id="cpAmt" type="number" min="0" step="0.01" v-model="pay.amount"></div>
                <div class="field"><label for="cpRef" class="req">Bank reference</label><input class="input" id="cpRef" v-model="pay.bankRef" maxlength="100" placeholder="e.g. IBG 123456"></div>
              </div>
              <div class="field"><label class="req">Pay slip</label>
                <div class="file-line" v-if="pay.slip"><span class="ag-file">{{ pay.slip.name }}</span><span><button type="button" class="link" @click="viewSlip(pay.slip)">View</button> · <button type="button" class="link" @click="pay.slip = null">Remove</button></span></div>
                <label class="filedrop" v-else :class="{ off: pay.uploading }"><b>{{ pay.uploading ? `Uploading ${pay.pct}%` : 'Upload pay slip' }}</b>Image or PDF · saved to Google Drive<input type="file" hidden accept="image/*,application/pdf" :disabled="pay.uploading" @change="uploadSlip($event)"></label>
              </div>
              <div class="field"><label for="cpNote">Note</label><input class="input" id="cpNote" v-model="pay.note" maxlength="300" placeholder="Optional"></div>
            </template>
            <div class="field" v-else><label for="cpWhy" class="req">Why undo this payment?</label><input class="input" id="cpWhy" v-model="pay.reason" maxlength="300" placeholder="e.g. Paid to the wrong account"></div>
          </form>
          <div class="ag-pop-foot ag-pay-foot">
            <button type="button" class="btn" @click="closePay()">Cancel</button>
            <button type="submit" form="payForm" class="btn" :class="pay.mode === 'paid' ? 'btn-primary' : 'btn-danger'" :disabled="busy || pay.uploading">{{ busy ? 'Saving…' : pay.mode === 'paid' ? 'Save as paid' : 'Undo payment' }}</button>
          </div>
        </div>
      </div>
    </div>

    <FileViewer ref="viewer" />
    <RentalFormDialog v-if="rentalFor" :booking-id="rentalFor" @close="rentalFor = ''" />
  </main>
</template>

<script>
// Marketing > Agent Database (/Marketing/agents), 20 Nov 2026 (Khairul). Agent Database Base: the list and profiles.
// Full: add and edit, and see the bank account holder and number. Directors also delete. Firestore rules Draft 0.94.
// Business cards go to Google Drive > Agent Business Cards (api/drive.js kind 'agents'); only their file ids are saved.
import { useSession } from '@/stores/session.js';
import { can } from '@/lib/access.js';
import { friendlyError } from '@/lib/finance-data.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';
import { ensureFolders, uploadForLink, fileBlob } from '@/lib/drive.js';
import RefreshButton from '@/components/RefreshButton.vue';
import FileViewer from '@/components/FileViewer.vue';
import { loadBranches } from '@/lib/branches.js';
import { AGENCIES, BANKS, agencyLabel, agencyColor, loadAgents, loadBank, loadCommissionHistory, pct, pctText, saveAgent, deleteAgent, newAgentId } from './agents.js';
import FormulaInfo from '@/components/FormulaInfo.vue';
import OptionPicker from '@/components/OptionPicker.vue';
import { loadAllLines, loadAgentLines, totals, stepsOf, markPaid, undoPaid, canPayCommission, STATUS_LABEL, COMM_TYPES, todayYmd } from '@/lib/agent-commission.js';
import RentalFormDialog from '@/components/RentalFormDialog.vue';
import { canMakeRentalForm } from '@/lib/rental-form.js';
import DateInput from '@/components/DateInput.vue';

// 24 Nov 2026: the general rule, on the (i) of the booking commissions popup
const RULE_STEPS = [
  'New bookings: Operations types the amount. Monthly rental has one line for each full month; Yearly rental, Daily rental and stays under 30 nights have one line, paid once.',
  'The points below are for older bookings, worked out from the agent\'s %.',
  'The % follows the booking\'s Type of rent: Daily, Monthly or Yearly rental. It is the % that applies on the day the booking is made.',
  'Daily rental: % of the total rental of the stay. Monthly and Yearly rental: % of one month\'s rent. Deposit and other fees are not counted.',
  'Booking edited before payment: worked out again with the same %. Booking cancelled or deleted: the line is Cancelled.',
  'Accounting or a Director marks it Paid with the date, amount, bank reference and pay slip.'
];
// 24 Nov 2026 (Khairul): the agent profile in tabs
const VIEW_TABS = [{ key: 'contact', label: 'Profile' }, { key: 'comm', label: 'Commissions' }];   // bank details moved into Profile (Khairul)
const STATUS_PILL = { unpaid: 'amber', paid: 'green', cancelled: 'grey' };
const rm = n => `RM ${(Number(n) || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const me = useSession();
const SIDES = [{ key: 'cardFront', label: 'Front of card' }, { key: 'cardBack', label: 'Back of card', optional: true }];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const numOrEmpty = v => (v === null || v === undefined ? '' : v);
function blankForm() {
  return { id: '', name: '', company: '', agency: 'property', agencyOther: '', mobile: '', email: '', licenseNo: '', address: '', remarks: '', bankName: '', holder: '', accountNo: '',
    commDaily: '', commMonthly: '', commYearly: '', commFrom: today(), commNote: '', commStart: [null, null, null],
    cardFront: null, cardBack: null, active: true, branchIds: [], tab: 'contact', error: '', bankLoading: false, uploading: { cardFront: false, cardBack: false }, pct: { cardFront: 0, cardBack: 0 } };
}

export default {
  components: { RentalFormDialog, DateInput, RefreshButton, FileViewer, FormulaInfo, OptionPicker },
  // 4 Dec 2026 (lib/drafts.js): after a reload or update the open agent (and its tab) opens again, and an unsaved add or
  // edit comes back. The bank account holder and number are never kept (an edit reads them again). An edit is dropped
  // with a warning if someone saved the agent in between.
  draft: {
    name: 'agents', label: 'the agent',
    when() { return !!(this.drawer || this.search || this.filter !== 'all'); },
    save() {
      const dr = this.drawer, edit = dr?.mode === 'edit' && this.dirty();
      const f = edit ? Object.fromEntries(Object.entries(this.f).filter(([k]) => !['holder', 'accountNo', 'error', 'bankLoading', 'uploading', 'pct', 'commStart'].includes(k))) : null;
      return { filter: this.filter, search: this.search, id: dr ? dr.agent?.id || '' : null, mode: dr?.mode || '', tab: dr?.mode === 'view' ? dr.tab : '', f };
    },
    ready() { return !this.loading; },
    sending() { return this.busy; },
    quiet(d) { return !d.f; },
    stamp(d) { const x = d || this.$options.draft.save.call(this); const a = x.f && x.id ? this.agents.find(y => y.id === x.id) : null; return a?.updatedAt?.seconds || ''; },
    async restore(d) {
      this.filter = d.filter || 'all'; this.search = d.search || '';
      if (d.id == null) return;
      const a = d.id ? this.agents.find(x => x.id === d.id) : null;
      if (d.id && !a) return;
      if (d.mode === 'view' && a) { await this.openView(a); if (d.tab) this.drawer.tab = d.tab; return; }
      if (d.mode === 'edit') { await this.openForm(a); if (d.f) Object.assign(this.f, d.f); }
    },
    discard() { if (this.drawer?.mode === 'edit') this.openForm(this.drawer.agent); }
  },
  data() {
    return { VIEW_TABS, RULE_STEPS, STATUS_PILL, STATUS_LABEL, lines: null, openCards: {}, rentalFor: '', canRentalForm: canMakeRentalForm(me), pay: { line: null }, AGENCIES, BANKS, SIDES, branchList: [], isBD: me.role === 'branchDirector', agents: [], loading: true, busy: false, error: '', okMsg: '', filter: 'all', search: '', drawer: null, f: blankForm() };
  },
  computed: {
    canEdit() { return can(me, 'agents.edit'); },
    canPay() { return canPayCommission(me); },
    // 24 Nov 2026: commission lines by agent (list column); null when they can't be read
    linesBy() { const m = {}; (this.lines || []).forEach(l => { (m[l.agentId] ||= []).push(l); }); return m; },
    lineFilters() {
      const ls = this.drawer?.lines || [];
      return [{ id: 'all', label: 'All', n: ls.length }, ...['unpaid', 'paid', 'cancelled'].map(s => ({ id: s, label: STATUS_LABEL[s], n: ls.filter(l => l.status === s).length }))];
    },
    shownLines() { const d = this.drawer; return d ? d.lines.filter(l => d.cFilter === 'all' || l.status === d.cFilter) : []; },
    // One card per booking. The count is of all the booking's payments, whatever the filter shows
    cards() {
      const out = new Map();
      this.shownLines.forEach(l => {
        const id = l.bookingId || l.id;
        if (!out.has(id)) out.set(id, { id, first: l, lines: [] });
        out.get(id).lines.push(l);
      });
      return [...out.values()].map(g => {
        const live = this.drawer.lines.filter(l => (l.bookingId || l.id) === g.id && l.status !== 'cancelled');
        const months = g.lines.filter(l => l.monthNo), monthly = months.length && months.every(l => l.amount === months[0].amount) ? months[0].amount : null;
        return { ...g, monthly, total: g.lines.reduce((a, l) => a + (Number(l.amount) || 0), 0), live: live.length, count: live.length ? `${live.filter(l => l.status === 'paid').length} of ${live.length} paid` : 'Cancelled', pill: !live.length ? 'grey' : live.every(l => l.status === 'paid') ? 'green' : 'amber' };
      });
    },
    canUndoPay() { return can(me, 'payUndo.view'); },
    canRemove() { return can(me, 'agentDelete.view'); },
    filters() {
      return [{ id: 'all', label: 'All', n: this.agents.length }, ...AGENCIES.map(t => ({ id: t.id, label: t.label, n: this.agents.filter(a => a.agency === t.id).length }))];
    },
    shown() {
      const q = this.search.trim().toLowerCase();
      return this.agents.filter(a => (this.filter === 'all' || a.agency === this.filter)
        && (!q || [a.name, a.company, a.mobile, a.email, a.licenseNo, a.agencyOther].some(v => (v || '').toLowerCase().includes(q))
          || (a.mobile || '').replace(/\D/g, '').includes(q.replace(/\D/g, '') || '¬')));
    },
    // The rates differ from what was saved (or are set on a new agent)
    commChanged() { return pct(this.f.commDaily) !== this.f.commStart[0] || pct(this.f.commMonthly) !== this.f.commStart[1] || pct(this.f.commYearly) !== this.f.commStart[2]; },
    anyUploading() { return this.f.uploading.cardFront || this.f.uploading.cardBack; },
    acctText() {
      const n = this.drawer?.bank?.accountNo || '';
      if (!n) return '—';
      return this.drawer.showAcct ? n.replace(/(\d{4})(?=\d)/g, '$1 ') : `···· ${n.slice(-4)}`;
    },
    metaText() {
      const a = this.drawer?.agent; if (!a) return '';
      const d = t => (t?.toDate ? t.toDate().toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
      const added = `Added${a.createdByName ? ' by ' + a.createdByName : ''}${d(a.createdAt) ? ', ' + d(a.createdAt) : ''}`;
      const edited = a.updatedAt && d(a.updatedAt) !== d(a.createdAt) ? ` · Last edited${a.updatedByName ? ' by ' + a.updatedByName : ''}, ${d(a.updatedAt)}` : '';
      return added + edited;
    }
  },
  async mounted() {
    if (this.canEdit) ensureFolders();
    // Branches to pick on the form (24 Nov 2026). A Branch Director: only their own.
    loadBranches().then(all => { this.branchList = all.filter(b => b.active && (!this.isBD || (me.branches || []).includes(b.id))); }).catch(() => {});
    await this.go();
  },
  unmounted() { this.dropPreviews(); },
  methods: {
    agencyLabel, agencyColor, pctText, rm, stepsOf,
    typeLabel(v) { return (COMM_TYPES.find(t => t.value === v) || {}).label || v || '—'; },
    sumOf(agentId) { return totals(this.linesBy[agentId] || []); },
    dateText(ymd) {
      if (!ymd) return '—';
      const [y, m, d] = ymd.split('-').map(Number);
      return new Date(y, m - 1, d).toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' });
    },
    stampText(t) { return t?.toDate ? t.toDate().toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' }) : ''; },
    async go() {
      this.loading = true; this.error = '';
      try {
        const all = await loadAgents();
        // Branch Directors (24 Nov 2026): only agents in one of their branches (agents with no branch: Directors only)
        this.agents = this.isBD ? all.filter(a => (a.branchIds || []).some(b => (me.branches || []).includes(b))) : all;
        this.lines = await loadAllLines().catch(() => null);   // 24 Nov 2026: no access or rules not published: the column is hidden
      }
      catch (e) { this.error = friendlyError(e, 'load the agents'); }
      this.loading = false;
    },
    isPdf(c) { return (c?.mimeType || '').includes('pdf') || /\.pdf$/i.test(c?.name || ''); },

    // ---- Profile ----
    async openView(a) {
      this.dropPreviews();
      this.drawer = { mode: 'view', agent: a, bank: null, bankLoading: this.canEdit, bankError: '', showAcct: false, previews: {}, previewError: {},
        history: [], histLoading: true, histError: '', histOpen: false,
        lines: [], sum: totals([]), linesLoading: true, linesError: '', cFilter: 'all', tab: 'contact' };
      const d = this.drawer;
      this.loadLines(d);
      loadCommissionHistory(a.id).then(h => { d.history = h; }).catch(e => { d.histError = friendlyError(e, 'load the commission history'); })
        .finally(() => { d.histLoading = false; });
      if (this.canEdit) {
        try { d.bank = await loadBank(a.id); }
        catch (e) { d.bankError = friendlyError(e, 'load the bank details'); }
        d.bankLoading = false;
      }
      // Small previews of image cards (PDFs open in the viewer)
      for (const s of SIDES) {
        const c = a[s.key];
        if (!c || this.isPdf(c)) continue;
        fileBlob('agents', c.fileId, '', 600).then(u => { if (this.drawer === d) d.previews[s.key] = u; else URL.revokeObjectURL(u); })
          .catch(() => { d.previewError[s.key] = true; });
      }
    },
    dropPreviews() { Object.values(this.drawer?.previews || {}).forEach(u => URL.revokeObjectURL(u)); },
    viewCard(c) { this.$refs.viewer.open({ name: c.name, id: c.fileId, kind: 'agents' }); },
    async closeDrawer() {
      // Esc / backdrop with the commission history open: close just the popup
      if (this.drawer?.histOpen) { this.drawer.histOpen = false; return; }
      if (this.pay.line) { this.closePay(); return; }   // Esc with the Mark paid popup open: close just the popup
      if (this.drawer?.mode === 'edit' && this.dirty() && !await askConfirm({ title: 'Close without saving?', message: 'Your changes to this agent will be lost.', confirmText: 'Close', danger: true })) return;
      this.dropPreviews();
      this.drawer = null;
    },

    // ---- Booking commissions (24 Nov 2026) ----
    async loadLines(d) {
      d.linesLoading = true; d.linesError = '';
      try {
        d.lines = await loadAgentLines(d.agent.id);
        d.sum = totals(d.lines);
      } catch (e) { d.linesError = friendlyError(e, 'load the booking commissions'); }
      d.linesLoading = false;
    },
    // Cards start closed, except when the agent has only one booking
    // "Month 1 · 13 Dec to 11 Jan": up to the day before the booking's next month, the last one up to check-out
    monthText(l) {
      if (!l.monthNo) return 'One payment';
      const next = this.drawer.lines.find(x => x.bookingId === l.bookingId && x.monthNo === l.monthNo + 1);
      const end = next ? new Date(Date.parse(next.monthFrom) - 86400000).toISOString().slice(0, 10) : l.departure;
      const short = d => String(this.dateText(d)).replace(/ \d{4}$/, '');
      return `Month ${l.monthNo} · ${short(l.monthFrom)} to ${short(end)}`;
    },
    isOpen(id) { return this.openCards[id] ?? this.cards.length === 1; },
    toggleCard(id) { this.openCards = { ...this.openCards, [id]: !this.isOpen(id) }; },
    startPay(l) { this.pay = { line: l, mode: 'paid', date: todayYmd(), amount: String(l.amount ?? ''), bankRef: '', note: '', slip: null, uploading: false, pct: 0, error: '' }; },
    closePay() { if (!this.pay.uploading && !this.busy) this.pay = { line: null }; },
    startUndo(l) { this.pay = { line: l, mode: 'undo', reason: '', error: '' }; },
    async uploadSlip(e) {
      const file = e.target.files[0]; e.target.value = '';
      if (!file) return;
      const p = this.pay;
      if (!/^image\//.test(file.type) && file.type !== 'application/pdf') { p.error = 'The pay slip must be an image (JPG, PNG) or a PDF.'; return; }
      p.error = ''; p.uploading = true; p.pct = 0;
      try {
        // Google Drive > Agent Commission Payments > <agent id>
        const [got] = await uploadForLink('agent-commissions', [file], x => { p.pct = Math.round(x * 100); }, this.drawer.agent.id, this.drawer.agent.name);
        if (!got?.id) throw new Error('Drive did not return the file.');
        p.slip = { name: got.name, fileId: got.id, mimeType: got.mimeType || file.type };
      } catch (err) { p.error = `Could not upload the pay slip: ${err.message}`; }
      p.uploading = false;
    },
    viewSlip(c) { this.$refs.viewer.open({ name: c.name, id: c.fileId, kind: 'agent-commissions' }); },
    async savePaid() {
      const p = this.pay;
      p.error = !/^\d{4}-\d{2}-\d{2}$/.test(p.date || '') ? 'Pick the date paid.'
        : !(Number(p.amount) > 0) ? 'Enter the amount paid.'
        : !String(p.bankRef || '').trim() ? 'Enter the bank reference.'
        : !p.slip ? 'Upload the pay slip.' : '';
      if (p.error) return;
      this.busy = true;
      try {
        await markPaid(me, p.line, { date: p.date, amount: Number(p.amount), bankRef: p.bankRef, note: p.note, slip: p.slip });
        this.pay = { line: null };
        await this.afterPay();
      } catch (e) { p.error = e.code === 'permission-denied' ? 'Saving was refused. Only Accounting and Directors can mark a commission paid, and Firestore rules Draft 1.10 must be published.' : friendlyError(e, 'mark the commission paid'); }
      this.busy = false;
    },
    async saveUndo() {
      const p = this.pay;
      p.error = String(p.reason || '').trim() ? '' : 'Add the reason for undoing the payment.';
      if (p.error) return;
      this.busy = true;
      try {
        await undoPaid(me, p.line, p.reason);
        this.pay = { line: null };
        await this.afterPay();
      } catch (e) { p.error = friendlyError(e, 'undo the payment'); }
      this.busy = false;
    },
    async afterPay() {
      await this.loadLines(this.drawer);
      this.lines = await loadAllLines().catch(() => this.lines);
    },

    // ---- Add / edit ----
    async openForm(a) {
      this.dropPreviews();
      this.f = blankForm();
      const f = this.f;   // the reactive copy, so the form updates as the bank details arrive
      if (a) Object.assign(f, { id: a.id, name: a.name || '', company: a.company || '', agency: a.agency || 'property', agencyOther: a.agencyOther || '', mobile: a.mobile || '',
        email: a.email || '', licenseNo: a.licenseNo || '', address: a.address || '', remarks: a.remarks || '', bankName: a.bankName || '', cardFront: a.cardFront || null, cardBack: a.cardBack || null, active: a.active !== false, bankLoading: true,
        commDaily: numOrEmpty(a.commDaily), commMonthly: numOrEmpty(a.commMonthly), commYearly: numOrEmpty(a.commYearly), commStart: [a.commDaily ?? null, a.commMonthly ?? null, a.commYearly ?? null] });
      else f.id = newAgentId();
      f.tab = this.drawer?.mode === 'view' && this.drawer.tab ? this.drawer.tab : 'contact';   // Edit opens on the tab being viewed
      f.branchIds = a ? [...(a.branchIds || [])] : this.isBD ? [...(me.branches || [])] : [];   // a Branch Director's new agent starts in their branches
      this.drawer = { mode: 'edit', agent: a };
      if (a) {
        try { const b = await loadBank(a.id); if (b) { f.holder = b.holder || ''; f.accountNo = b.accountNo || ''; } }
        catch (e) { f.error = friendlyError(e, 'load the saved bank details') + ' Close and try again before saving, so they are not lost.'; f.bankLoading = false; this.drawer.bankFailed = true; return; }
        f.bankLoading = false;
      }
      this.start = this.snap();
    },
    snap() { const f = this.f; return JSON.stringify([(f.branchIds || []).join(), f.name, f.company, f.agency, f.agencyOther, f.mobile, f.email, f.licenseNo, f.address, f.remarks, f.bankName, f.holder, f.accountNo, f.cardFront?.fileId, f.cardBack?.fileId, pct(f.commDaily), pct(f.commMonthly), pct(f.commYearly)]); },
    dirty() { return this.drawer?.mode === 'edit' && this.snap() !== this.start; },
    async upload(key, e) {
      const file = e.target.files[0]; e.target.value = '';
      if (!file) return;
      const f = this.f;
      if (!/^image\//.test(file.type) && file.type !== 'application/pdf') { f.error = 'Business cards must be an image (JPG, PNG) or a PDF.'; return; }
      f.error = ''; f.uploading[key] = true; f.pct[key] = 0;
      try {
        const [got] = await uploadForLink('agents', [file], p => { f.pct[key] = Math.round(p * 100); }, f.id, f.name.trim() || 'New agent');
        if (!got?.id) throw new Error('Drive did not return the file.');
        f[key] = { name: got.name, fileId: got.id, mimeType: got.mimeType || file.type };
      } catch (err) { f.error = `Could not upload the business card: ${err.message}`; }
      f.uploading[key] = false;
    },
    validate() {
      const f = this.f;
      if (!f.name.trim()) return 'Enter the agent\'s name.';
      if (f.agency === 'other' && !f.agencyOther.trim()) return 'Agency is Others: say what kind (e.g. Relocation company).';
      if (!f.mobile.trim()) return 'Enter a mobile number.';
      if (f.email.trim() && !EMAIL.test(f.email.trim())) return 'The email address doesn\'t look right.';
      for (const [v, label] of [[f.commDaily, 'Daily'], [f.commMonthly, 'Monthly'], [f.commYearly, 'Yearly']]) {
        if (String(v ?? '').trim() === '') continue;
        const n = Number(v);
        if (!Number.isFinite(n) || n < 0 || n > 100) return `${label} commission must be a % from 0 to 100.`;
      }
      if (this.commChanged && !/^\d{4}-\d{2}-\d{2}$/.test(f.commFrom || '')) return 'Pick the date the new commission starts (Effective from).';
      if (f.accountNo && /[^\d\s-]/.test(f.accountNo)) return 'The bank account number may have digits only.';
      if (f.accountNo.replace(/\D/g, '').length > 20) return 'The bank account number is too long (20 digits at most).';
      return '';
    },
    async save() {
      if (this.drawer?.bankFailed) return;
      this.f.error = this.validate() || (this.isBD && !this.f.branchIds.some(b => (me.branches || []).includes(b)) ? 'Tick at least one of your branches.' : '');
      if (this.f.error) { this.f.tab = /commission|Effective from/i.test(this.f.error) ? 'comm' : 'contact'; return; }
      this.busy = true; this.okMsg = '';
      try {
        const existing = this.drawer.agent;
        const saved = await saveAgent(me, this.f.id, this.f, existing);
        await this.go();
        this.start = this.snap();
        this.okMsg = existing ? `${saved.name} saved.` : `${saved.name} added to the Agent Database.`;
        const tab = this.f.tab;
        await this.openView(this.agents.find(x => x.id === saved.id) || saved);
        if (this.drawer) this.drawer.tab = tab;   // back on the tab that was edited
      } catch (e) {
        this.f.error = e.code === 'permission-denied' ? 'Saving was refused. You need Agent Database Full access, and Firestore rules Draft 0.94 must be published.' : friendlyError(e, 'save the agent');
      }
      this.busy = false;
    },
    async remove(a) {
      if (!await askConfirm({ title: `Delete ${a.name}?`, message: 'The agent and their bank details are removed from the PMS. Their business card files stay in Google Drive. An audit log line is kept.', confirmText: 'Delete agent', danger: true })) return;
      this.busy = true;
      try {
        await deleteAgent(me, a);
        this.dropPreviews(); this.drawer = null;
        this.okMsg = `${a.name} deleted.`;
        await this.go();
      } catch (e) { this.error = friendlyError(e, 'delete the agent'); }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.fld-pick { display: block; width: 100%; }
.fld-pick :deep(.op-btn) { width: 100%; min-height: 40px; }
.ag-branches .check { display: inline-flex; align-items: center; gap: 6px; font-weight: 400; }
.form-sec { font-size: 12px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: var(--muted); margin: 24px 0 10px; padding-bottom: 8px; border-bottom: 1px solid var(--border); }
.drawer-body > .form-sec:first-child, .notice + .form-sec { margin-top: 0; }
.head-tools { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.toolbar .input { max-width: 320px; }
.small { font-size: 12px; }
.strong { font-weight: 600; }
.nowrap { white-space: nowrap; }
.mono { font-variant-numeric: tabular-nums; letter-spacing: .03em; }
.pre { white-space: pre-line; }
.grow { flex: 1; }
.ag-tags { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 4px; }
.ag-sec-row { display: flex; align-items: center; justify-content: space-between; }
.ag-sec-row .link { text-transform: none; letter-spacing: 0; font-weight: 500; font-size: 12px; }
.ag-sec-note { text-transform: none; letter-spacing: 0; font-weight: 400; }
.ag-fs { border: 0; padding: 0; margin: 0 0 16px; }
.ag-fs legend { font-weight: 500; font-size: 13px; color: var(--text-2); padding: 0; margin-bottom: 6px; }
.ag-agency { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.ag-agency label { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; cursor: pointer; font-size: 13px; color: var(--text-2); }
.ag-agency label.on { border-color: var(--accent); background: var(--accent-soft); color: var(--text); font-weight: 600; }
.ag-agency input { accent-color: var(--accent); margin: 0; }
.ag-bank { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0 14px; }
.ag-cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.ag-up .filedrop { min-height: 96px; display: flex; flex-direction: column; justify-content: center; gap: 4px; }
.ag-up .filedrop.off { pointer-events: none; opacity: .8; }
.ag-up .file-line { display: flex; justify-content: space-between; gap: 8px; align-items: center; border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; font-size: 13px; }
.ag-file { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.ag-card { position: relative; aspect-ratio: 1.75 / 1; border: 1px solid var(--border); border-radius: 10px; overflow: hidden; background: var(--hover); padding: 0; cursor: pointer; display: flex; align-items: center; justify-content: center; }
.ag-card img { width: 100%; height: 100%; object-fit: contain; }
.ag-card-ph { color: var(--muted); font-size: 12px; }
.ag-card-label { position: absolute; left: 8px; bottom: 8px; background: rgba(0,0,0,.6); color: #fff; font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 999px; }
.ag-meta { margin-top: 16px; }
.ag-hist-btn { margin: 8px 0 4px; width: 100%; justify-content: center; }
.ag-fixed { height: min(800px, 90vh); height: min(800px, 90dvh); }   /* 24 Nov 2026 (Khairul): same height on every tab */
.ag-tabs { margin: 10px 0 18px; }
/* 25 Nov 2026 (Khairul): was .ag-list, which clashed with .ag-list { display: grid } in Agreements/agreements.css (loaded once
   Agreements is opened) and pulled the header away from the rows */
.agt-list { table-layout: fixed; width: 100%; }
.agt-list th, .agt-list td { text-align: center; vertical-align: middle; }
.agt-list th:first-child, .agt-list td:first-child { text-align: left; }
.agt-list .ag-cut > div { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* 3 Dec 2026: desktop: tighter cells and two-line headings so columns don't run into each other; narrower than 52rem scrolls in its box */
@media (min-width: 1024.02px) {
  .agt-list { min-width: 52rem; }
  .agt-list.table th, .agt-list.table td { padding-left: 0.5rem; padding-right: 0.5rem; }
  .agt-list.table th { white-space: normal; }
}
/* 3 Dec 2026: phone and tablet cards fit the screen: name over agency name, long values wrap, two-line values stack on the right */
@media (max-width: 1024px) {
  .agt-list.table td { text-align: right; }
  .agt-list.table td.ct-title { flex-direction: column; align-items: flex-start; gap: 2px; text-align: left; }
  .agt-list .ag-cut > div { white-space: normal; overflow-wrap: anywhere; min-width: 0; max-width: 100%; }
  .agt-list.table td.ag-multi { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 0 0.75rem; }
  .agt-list.table td.ag-multi::before { grid-row: 1 / span 3; max-width: none; white-space: nowrap; }
  .agt-list.table td.ag-multi > * { grid-column: 2; justify-self: end; }
}
.ag-tabs button { padding: 10px 14px; }
.ag-tab > .form-sec:first-child, .ag-tab .ag-view-info > .form-sec:first-child, .ag-tab .ag-view-card > .form-sec:first-child { margin-top: 0; }
.ag-bank-tab { max-width: 560px; }
.ag-rates { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-bottom: 12px; align-items: stretch; }
.ag-rate { display: flex; flex-direction: column; gap: 2px; border: 1px solid var(--border); border-radius: 10px; padding: 10px 14px; font-size: 13px; color: var(--text-2); }
.ag-rate b { font-size: 18px; color: var(--text); }
.ag-rate-hist { justify-content: center; align-items: center; align-self: stretch; height: auto; min-height: 0; border-radius: 10px; }
.cm-top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem; margin-bottom: 0.875rem; }
.cm-totals { display: flex; align-items: flex-end; gap: 1.75rem; }
.cm-totals span { display: block; font-size: 0.8125rem; color: var(--text-2); }
.cm-totals b { font-size: 1.375rem; }
.cm-quiet { color: var(--muted); }
.cm-card { border: 1px solid var(--border); border-radius: 12px; margin-bottom: 0.625rem; overflow: hidden; }
.cm-head, .cm-line { display: grid; grid-template-columns: minmax(0, 1fr) 10rem 7rem 6rem; gap: 0.875rem; align-items: center; padding: 0 0.75rem; transition: background var(--fast); }
.cm-head { cursor: pointer; }
.cm-head:hover, .cm-line:hover { background: color-mix(in srgb, var(--accent) 8%, transparent); }
.cm-toggle { min-width: 0; display: flex; align-items: center; gap: 0.75rem; border: 0; background: none; padding: 0.75rem 0; text-align: left; font: inherit; color: var(--text); cursor: pointer; }
.cm-chev { flex: none; transition: transform var(--fast); }
.cm-chev.open { transform: rotate(90deg); }
.cm-what { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.cm-total { display: flex; flex-direction: column; text-align: right; font-variant-numeric: tabular-nums; }
.cm-count { justify-self: start; }
.cm-eye { grid-column: 4; justify-self: end; }
.cm-line { padding-top: 0.375rem; padding-bottom: 0.375rem; border-top: 1px solid var(--border); }
.cm-label { padding-left: 1.75rem; }
.cm-amt { text-align: right; }
.cm-act { display: flex; justify-content: flex-end; gap: 0.75rem; }
@media (max-width: 600px) { .cm-head, .cm-line { grid-template-columns: minmax(0, 1fr) auto; } .cm-eye { grid-column: auto; } .cm-label { padding-left: 0; } .cm-act { justify-content: flex-start; } }
.ag-warn { color: var(--amber); font-weight: 600; }
.ag-span2 { grid-column: span 2; }

#payForm .file-line { display: flex; justify-content: space-between; gap: 8px; align-items: center; border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; font-size: 13px; background: var(--surface); }
#payForm .filedrop.off { pointer-events: none; opacity: .8; }
.ag-pay-foot { gap: 8px; }
.ag-hist-table { font-size: 13px; }
.ag-hist-table th, .ag-hist-table td { padding: 8px 10px; vertical-align: top; }
/* Commission history popup */
.ag-pop-back { position: fixed; inset: 0; z-index: 1000; background: rgba(0,0,0,.35); display: flex; align-items: center; justify-content: center; padding: 16px; }
.ag-pop { background: var(--card, #fff); border-radius: 12px; box-shadow: 0 20px 50px rgba(0,0,0,.25); width: min(640px, 100%); max-height: 85vh; display: flex; flex-direction: column; }
.ag-pop-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; padding: 18px 20px 14px; border-bottom: 1px solid var(--border); }
.ag-pop-head h3 { margin: 0 0 2px; font-size: 17px; }
.ag-pop-body { padding: 16px 20px; overflow: auto; }
.ag-pop-foot { display: flex; justify-content: flex-end; padding: 12px 20px; border-top: 1px solid var(--border); }
/* Profile: details left, business card right */
.ag-view { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 32px; align-items: start; }
.ag-view .kv span:last-child { overflow-wrap: anywhere; }
.ag-view-card { position: sticky; top: 0; }
.ag-card-stack { display: grid; gap: 10px; justify-items: center; }   /* 24 Nov 2026 (Khairul): front on top, back under it (fills the Profile tab's right side) */
.ag-card-stack > .help { margin: 0; text-align: center; }
.ag-card-stack .ag-card { width: 100%; max-width: 320px; }   /* 24 Nov 2026 (Khairul): smaller, so both cards sit beside the details without scrolling */
.ag-card-none { border: 1.5px dashed var(--border); border-radius: 10px; aspect-ratio: 1.75 / 1; display: flex; align-items: center; justify-content: center; color: var(--muted); font-size: 13px; }
@media (max-width: 860px) { .ag-view { grid-template-columns: minmax(0, 1fr); gap: 8px; } .ag-view-card { position: static; } }
@media (max-width: 720px) { .ag-agency, .ag-bank, .ag-cards { grid-template-columns: minmax(0, 1fr); } }
@media (min-width: 721px) { .drawer.wide.ag-fixed { width: 84rem; } }   /* 10 Dec 2026: room for the commissions table */
</style>