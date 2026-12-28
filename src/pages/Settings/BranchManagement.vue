<template>
  <main class="content">
    <!-- 23 Nov 2026 (Khairul): the first page lists the branches; clicking one opens that branch on its own (?b=id) -->
    <a class="bm-back" href="#" v-if="form" @click.prevent="back()">← All branches</a>
    <div class="page-head" v-else>
      <div>
        <h1>Branch Management</h1>
        <div class="sub">Each branch, its properties and its outside links (Google Drive, Google Sheets and others). Who works in a branch is set on Staff accounts.</div>
      </div>
      <div class="bm-head-acts">

      </div>
    </div>

    <div class="loading-bar" v-show="loading" style="margin-bottom:12px"></div>
    <div class="notice error" v-show="error">{{ error }}</div>

    <!-- First set-up: one branch per state, with its properties and Drive folder -->
    <section class="card bm-setup" v-if="!form && !loading && !branches.length && canEdit && !isBD">
      <h2>No branches yet</h2>
      <p class="help">Start with one branch per state: each gets the properties in that state and the state's Google Drive folder. You can rename, split and move properties afterwards.</p>
      <button class="btn btn-primary" type="button" :disabled="busy || !seedCount" @click="seed()">{{ busy ? 'Creating…' : `Create ${seedCount} branch${seedCount === 1 ? '' : 'es'} from states` }}</button>
    </section>
    <p class="muted" v-else-if="!form && !loading && !branches.length">No branches yet.</p>

    <BranchGuide v-if="guideOpen" @close="guideOpen = false" />

    <!-- Payment tab: add or edit one bank account (kept on the page; saved by the branch's Save) -->
    <div class="modal-back" v-if="ae && pay" @click.self="ae.crop || (ae = null)" v-esc="() => { if (ae.crop) endCrop(); else ae = null; }">
      <form class="modal bm-ae" role="dialog" :aria-label="ae.isNew ? 'Add bank account' : 'Edit bank account'" @submit.prevent="ae.crop || doneAcct()">
        <h2>{{ ae.isNew ? 'Add bank account' : 'Edit bank account' }}</h2>
        <div class="notice error" v-show="ae.error">{{ ae.error }}</div>
        <div class="field"><label>Bank logo <span class="muted">(optional, tenants see it)</span></label>
          <!-- 7 Dec 2026: a picked picture is cropped to a square first (components/ImageCrop.vue) -->
          <ImageCrop v-if="ae.crop" :src="ae.crop" :size="160" :max="LOGO_MAX" @done="endCrop($event)" @cancel="endCrop()" />
          <div class="bm-ae-logo" v-else>
            <span class="bm-logo big" :class="{ none: !ae.logo }"><img v-if="ae.logo" :src="ae.logo" alt="Bank logo"><template v-else>{{ initials(ae.bankName) }}</template></span>
            <label class="btn btn-sm bm-file">{{ ae.logo ? 'Replace' : 'Upload logo' }}<input type="file" accept="image/*" @change="pickLogo"></label>
            <button type="button" class="btn btn-sm" v-if="ae.logo" @click="ae.crop = ae.logo">Crop</button>
            <button type="button" class="link rm" v-if="ae.logo" @click="ae.logo = ''">Remove</button>
          </div></div>
        <div class="field"><label class="req" for="bmAeBank">Bank</label>
          <input class="input" id="bmAeBank" v-model="ae.bankName" maxlength="60" placeholder="e.g. Maybank"></div>
        <div class="field"><label class="req" for="bmAeNo">Account no.</label>
          <input class="input mono" id="bmAeNo" v-model="ae.accountNo" maxlength="30" inputmode="numeric" placeholder="Numbers only"></div>
        <div class="field"><label class="req" for="bmAeName">Account name</label>
          <input class="input" id="bmAeName" v-model="ae.accountName" maxlength="100" placeholder="As the bank shows it"></div>
        <p class="help" v-if="ae.i === 0">This is the main account: its name is also shown with the QR.</p>
        <div class="modal-foot">
          <button type="button" class="link rm" v-if="ae.i > 0" @click="removeAcct(ae.i)">Remove account</button>
          <span style="flex:1"></span>
          <button type="button" class="btn" @click="ae = null">Cancel</button>
          <button class="btn btn-primary" :disabled="!!ae.crop" :title="ae.crop ? 'Finish the crop first' : ''">{{ ae.isNew ? 'Add' : 'Done' }}</button>
        </div>
      </form>
    </div>

    <!-- Move a property to another branch: saved straight away (both branches), the rest of the open form is kept -->
    <div class="modal-back" v-if="mv" @click.self="mv.busy || (mv = null)" v-esc="() => { if (!mv.busy) mv = null; }">
      <form class="modal bm-mv" role="dialog" :aria-label="`Move ${mv.p.name}`" @submit.prevent="doMove()">
        <h2>Move property</h2>
        <p class="help">{{ `${mv.p.name} moves from ${form.name || 'this branch'} to the branch you pick. This is saved straight away.` }}</p>
        <div class="notice error" v-show="mv.error">{{ mv.error }}</div>
        <div class="field"><label class="req">Move to</label>
          <OptionPicker class="bm-pick" v-model="mv.to" :options="moveOptions" label="Move to" placeholder="Choose a branch" /></div>
        <p class="help">Staff access doesn't change by itself: on Staff accounts, untick it for people who should lose it and tick it for the new branch's staff.</p>
        <div class="modal-foot">
          <span style="flex:1"></span>
          <button type="button" class="btn" :disabled="mv.busy" @click="mv = null">Cancel</button>
          <button class="btn btn-primary" :disabled="mv.busy || !mv.to">{{ mv.busy ? 'Moving…' : 'Move' }}</button>
        </div>
      </form>
    </div>

    <!-- Skeletons while loading (23 Nov 2026): the list, or the branch opened from the address -->
    <div class="card table-wrap bm-overview" v-if="loading && !branches.length && !$route.query.b">
      <table class="table bm-table"><thead><tr><th>Branch</th><th>State</th><th>Drive folder</th><th class="num">Links</th><th class="num">Properties</th><th>Staff</th><th></th></tr></thead>
        <tbody><SkeletonRows table :cols="7" :rows="3" /></tbody></table>
    </div>
    <section class="card bm-detail bm-skel" v-if="loading && !form && $route.query.b">
      <div class="bm-top"><div class="bm-title"><span class="bm-av"></span><div class="bm-skcol"><span class="sk" style="width:180px;height:18px"></span><span class="sk" style="width:120px;height:10px"></span></div></div></div>
      <div class="bm-tabs"><span class="sk" v-for="n in 5" :key="n" style="width:80px;height:10px;margin:16px 0"></span></div>
      <div class="bm-body"><SkeletonRows :rows="4" :avatar="false" :cols="2" /></div>
    </section>

    <!-- Branch list -->
    <div class="bm-toolbar" v-if="!form && branches.length">
      <span class="muted">{{ `${branches.length} ${branches.length === 1 ? 'branch' : 'branches'}` }}</span>
      <div class="bm-tool-acts">
        <button class="btn bm-info" type="button" @click="guideOpen = true" aria-label="How Branch Management works" title="How Branch Management works">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
        </button>
        <button class="btn btn-primary" type="button" v-if="canEdit && !isBD" @click="startNew()">+ New branch</button>
      </div>
    </div>
    <div class="card table-wrap bm-overview" v-if="!form && branches.length">
      <table class="table bm-table">
        <thead><tr><th>Branch</th><th>State</th><th>Drive folder</th><th>QR</th><th class="num">Links</th><th class="num">Properties</th><th>Staff</th><th></th></tr></thead>
        <tbody>
          <tr v-for="(b, i) in branches" :key="b.id" class="bm-row m-row" :style="{ animationDelay: `${Math.min(i, 10) * 40}ms` }" :class="{ off: !b.active }" @click="open(b)">
            <!-- 24 Nov 2026 (Khairul): fuller rows: property names under the branch, Drive folder, links, staff initials -->
            <td><span class="bm-cell-name"><span class="bm-av md">{{ initials(b.name) }}</span>
              <span class="bm-name-col"><span><b>{{ b.name }}</b><span class="tag bm-arch" v-if="!b.active">Archived</span></span>
                <span class="bm-sub">{{ propSummary(b) }}</span></span></span></td>
            <td><span class="bm-pill" v-if="b.state">{{ b.state }}</span><span class="muted" v-else>—</span></td>
            <td><span class="bm-pill" :class="b.driveLink ? 'on' : 'warn'">{{ b.driveLink ? 'Linked' : 'Not linked' }}</span></td>
            <td><span class="bm-pill" :class="qrFlags[b.id] ? 'on' : ''">{{ qrFlags[b.id] ? 'Set' : 'Not set' }}</span></td>
            <td class="num">{{ b.links.length }}</td>
            <td class="num">{{ b.propertyIds.length }}</td>
            <td><span class="bm-faces" v-if="staffIn(b.id).length" :title="staffIn(b.id).map(u => u.displayName || u.email).join(', ')">
                <span class="bm-face" v-for="u in staffIn(b.id).slice(0, 3)" :key="u.id">{{ initials(u.displayName || u.email) }}</span>
                <span class="bm-face more" v-if="staffIn(b.id).length > 3">{{ `+${staffIn(b.id).length - 3}` }}</span></span>
              <span class="muted" v-else>None</span></td>
            <td class="bm-rmcell"><button type="button" class="btn btn-sm" @click.stop="open(b)">{{ canEdit ? 'Edit' : 'View' }}</button></td>
            <!-- 3 Dec 2026 (Khairul): phone card; tap to open the branch -->
            <td class="ct-m"><div class="mc-body">
              <div class="bm-m-head"><span class="bm-av md">{{ initials(b.name) }}</span>
                <div class="bm-m-name"><span class="mc-title">{{ b.name }}<span class="tag bm-arch" v-if="!b.active">Archived</span></span>
                  <span class="mc-sub">{{ `${b.state || 'No state'} · ${b.propertyIds.length} ${b.propertyIds.length === 1 ? 'property' : 'properties'}` }}</span></div></div>
              <div class="mc-sub">{{ propSummary(b) }}</div>
              <div class="bm-m-pills">
                <span class="bm-pill" :class="b.driveLink ? 'on' : 'warn'">{{ b.driveLink ? 'Drive linked' : 'Drive not linked' }}</span>
                <span class="bm-pill" :class="qrFlags[b.id] ? 'on' : ''">{{ qrFlags[b.id] ? 'QR set' : 'QR not set' }}</span>
                <span class="bm-pill">{{ `${b.links.length} ${b.links.length === 1 ? 'link' : 'links'}` }}</span>
                <span class="bm-pill">{{ `${staffIn(b.id).length} staff` }}</span>
              </div>
            </div></td>
          </tr>
        </tbody>
      </table>
    </div>

      <section class="card bm-detail bm-enter" v-if="form" :key="form.id">
        <div class="bm-top">
          <div class="bm-title">
            <span class="bm-av">{{ initials(form.name || 'New') }}</span>
            <div>
              <h2>{{ form.isNew ? (form.name || 'New branch') : form.name || 'Branch' }}</h2>
              <div class="bm-meta"><span class="bm-pill">{{ form.state || 'No state' }}</span>
                <span class="muted" v-if="!form.isNew">{{ `${form.propertyIds.length + hidden.length} properties · ${staffIn(form.id).length} staff` }}</span></div>
            </div>
          </div>
          <label class="bm-switch" :class="{ dis: !canEdit }" :title="form.active ? 'Active' : 'Archived (hidden on Staff accounts)'">
            <span>{{ form.active ? 'Active' : 'Archived' }}</span>
            <input type="checkbox" v-model="form.active" :disabled="!canEdit || isBD"><i aria-hidden="true"></i>
          </label>
        </div>

        <div class="bm-tabs" role="tablist">
          <button v-for="t in tabs" :key="t.key" type="button" role="tab" class="bm-tab" :class="{ on: tab === t.key }" :aria-selected="String(tab === t.key)" :data-name="t.label" @click="tab = t.key">
            <svg class="bm-ti" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path v-for="(d, k) in ICONS[t.key]" :key="k" :d="d" /></svg>
            {{ t.label }}<span class="bm-cnt" v-if="t.count !== undefined">{{ t.count }}</span>
          </button>
        </div>

        <div class="bm-body bm-pane" :key="tab">
          <div class="notice error" v-show="formError">{{ formError }}</div>

          <!-- Details -->
          <div v-if="tab === 'details'" class="bm-grid">
            <div class="field"><label class="req" for="bmName">Name</label><input class="input" id="bmName" v-model="form.name" maxlength="60" :disabled="!canEdit" placeholder="e.g. KL Central"></div>
            <div class="field"><label>State</label><OptionPicker class="bm-pick" v-model="form.state" :options="stateOptions" label="State" :disabled="!canEdit" searchable /></div>
            <p class="help bm-full">Archived branches are hidden on Staff accounts. Use the switch at the top right.</p>
            <div class="bm-tiles bm-full" v-if="!form.isNew">
              <button type="button" class="bm-tile" v-for="(t, i) in tiles" :key="t.key" :style="{ animationDelay: `${60 + i * 50}ms` }" @click="tab = t.key">
                <span class="bm-tile-ico" :class="t.tone"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path v-for="(d, k) in ICONS[t.key]" :key="k" :d="d" /></svg></span>
                <span><span class="bm-tile-k">{{ t.label }}</span><b class="bm-tile-v" :class="{ txt: typeof t.value === 'string' }" :title="String(t.value)">{{ t.value }}</b></span>
              </button>
            </div>
            <div class="bm-tms bm-full" v-if="isDirector && !form.isNew">
              <button type="button" class="btn" :disabled="!!(tmsSend && tmsSend.busy)" @click="sendTickets">Send to task system</button>
              <p class="help" v-if="tmsSend && tmsSend.id === form.id" role="status">{{ tmsSend.note }}</p>
            </div>
            <div class="bm-full" v-if="canDeleteBranch && !form.isNew">
              <button type="button" class="link rm" :disabled="busy" @click="removeBranch()">Delete branch</button>
            </div>
          </div>

          <!-- Properties -->
          <template v-else-if="tab === 'properties'">
            <div class="bm-bar">
              <input class="input bm-search" type="search" v-model="q" placeholder="Search properties…" aria-label="Search properties">
              <OptionPicker v-if="canEdit" class="bm-add" multiple searchable picked-first v-model="form.propertyIds" :options="propertyOptions" label="Add properties" display="+ Add properties" />
            </div>
            <Paged :items="shownProps" v-slot="{ pageRows }" v-if="shownProps.length">
              <div class="table-wrap">
                <table class="table bm-table">
                  <thead><tr><th>Property</th><th>Code</th><th>State</th><th v-if="canEdit && !isBD"></th></tr></thead>
                  <tbody>
                    <tr class="m-row" v-for="p in pageRows" :key="p.id">
                      <td class="strong">{{ p.name }}<span class="tag bm-move" v-if="testingIds.includes(p.id)">Testing</span><span class="tag bm-move" v-if="movingFrom(p.id)">{{ `moves from ${movingFrom(p.id)}` }}</span></td>
                      <td><span class="bm-code">{{ p.code || '—' }}</span></td>
                      <td class="muted">{{ shortState(p.state) || '—' }}</td>
                      <td v-if="canEdit && !isBD" class="bm-rmcell"><button type="button" class="bm-dots" :aria-label="`More for ${p.name}`" aria-haspopup="menu" :aria-expanded="String(menu && menu.id === p.id)" @click="openMenu($event, p)">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg></button></td>
                      <td class="ct-m"><div class="mc-body"><div class="bm-m-line">
                        <div class="bm-m-name"><span class="mc-title">{{ p.name }}</span>
                          <span class="mc-warn" v-if="testingIds.includes(p.id)">Testing</span>
                          <span class="mc-sub">{{ [p.code || '—', shortState(p.state)].filter(Boolean).join(' · ') }}</span>
                          <span class="mc-warn" v-if="movingFrom(p.id)">{{ `Moves from ${movingFrom(p.id)}` }}</span></div>
                        <button v-if="canEdit && !isBD" type="button" class="bm-dots" :aria-label="`More for ${p.name}`" aria-haspopup="menu" :aria-expanded="String(menu && menu.id === p.id)" @click="openMenu($event, p)">
                          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg></button>
                      </div></div></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </Paged>
            <p class="muted bm-none" v-else>{{ q ? 'No property matches.' : hidden.length ? 'None of this branch\'s properties are on your account.' : 'No properties in this branch yet.' }}</p>
            <p class="help">A property is in one branch. Adding one from another branch moves it here when you save.<template v-if="hidden.length">{{ ` ${hidden.length} more ${hidden.length === 1 ? 'property is' : 'properties are'} in this branch that you can't see; they stay.` }}</template></p>
          </template>

          <!-- Links -->
          <template v-else-if="tab === 'links'">
            <!-- 24 Nov 2026 (Khairul): the "Maintenance Google Sheet" link box was removed. Open Sheet on the Maintenance page uses
                 the address the Apps Script sends back on each sync (right file every year); a link already saved stays as a fallback. -->
            <!-- 23 Nov 2026 (Khairul): each branch its own Maintenance Master Record Sheet (Directors). lib/maintenance-sheet.js -->
            <div class="bm-sync" v-if="isDirector && !form.isNew">
              <div class="bm-sync-head"><b>Sheet sync</b>
                <span class="bm-pill" :class="syncState.cls" v-if="sync && !sync.loading">{{ syncState.label }}</span></div>
              <p class="help">Keeps this branch's Maintenance Master Record Sheet in step with the PMS: only this branch's properties' tickets go to it. Sheet edits to Area, Action Date, Solution and Cost Remarks come back; money always comes from the PMS. Set-up steps: apps-script-maintenance-sheet/SETUP.md (one Apps Script per Sheet).</p>
              <SkeletonRows v-if="!sync || sync.loading" :rows="2" :avatar="false" :cols="1" />
              <template v-else>
                <div class="notice warn" v-if="sync.legacy">This branch's tickets sync through the old single Sheet settings for now. Press Save to move them here. Nothing changes in the Sheet.</div>
                <div class="notice error" v-show="sync.error">{{ sync.error }}</div>
                <div class="notice ok" v-show="sync.ok">{{ sync.ok }}</div>
                <div class="field"><label for="bmScript">Apps Script web app URL</label>
                  <input class="input" id="bmScript" v-model="sync.scriptUrl" placeholder="https://script.google.com/macros/s/…/exec"></div>
                <p class="help">"Open Sheet" on the Maintenance page goes to this script's Sheet for the year shown.</p>
                <div class="bm-sync-acts">
                  <button type="button" class="btn" v-if="sync.saved" :disabled="sync.busy" @click="makeYear()">{{ `Make ${nextYear} file now` }}</button>
                  <span style="flex:1"></span>
                  <button type="button" class="link rm" v-if="sync.saved" :disabled="sync.busy" @click="saveSync(true)">Turn off</button>
                  <button type="button" class="btn btn-primary" :disabled="sync.busy || !sync.scriptUrl.trim()" @click="saveSync(false)">{{ sync.busy ? 'Saving…' : 'Save Sheet sync' }}</button>
                </div>
                <p class="help" v-if="sync.yearMade">Ready: <a :href="sync.yearMade.url" target="_blank" rel="noopener">{{ sync.yearMade.name }}</a></p>
              </template>
            </div>
            <div class="bm-links">
              <div class="bm-k">Other links</div>
              <p class="help" v-if="!form.links.length">None yet.</p>
              <div class="bm-link" v-for="(l, i) in form.links" :key="i">
                <input class="input" v-model="l.label" maxlength="60" placeholder="Name, e.g. Housekeeping roster" :disabled="!canEdit" :aria-label="`Link ${i + 1} name`">
                <div class="bm-url"><input class="input" v-model="l.url" placeholder="https://…" :disabled="!canEdit" :aria-label="`Link ${i + 1} address`"><a v-if="isUrl(l.url)" :href="l.url" target="_blank" rel="noopener" class="bm-open">Open ↗</a></div>
                <button type="button" class="link rm" v-if="canEdit" @click="form.links.splice(i, 1)">Remove</button>
              </div>
              <button type="button" class="btn btn-sm" v-if="canEdit && form.links.length < MAX_LINKS" @click="form.links.push({ label: '', url: '' })">+ Add link</button>
            </div>
          </template>

          <!-- Drive folder: the state's folder (the Google Drive Folders page, for this branch's state only) -->
          <template v-else-if="tab === 'drive'">
            <DriveStates v-if="form.state" embedded :only-state="form.state" :key="form.state" />
            <p class="muted bm-none" v-else>Choose the branch's state on Details first.</p>
          </template>

          <!-- 2 Dec 2026 (Khairul): Payment: the branch's company QR, account name and cleaning prices (tenant cleaning link) -->
          <template v-else-if="tab === 'payment'">
            <SkeletonRows v-if="!pay || pay.loading" :rows="3" :avatar="false" :cols="1" />
            <template v-else>
              <div class="notice error" v-show="pay.error">{{ pay.error }}</div>
              <p class="help">Used by the tenant cleaning link for every property in this branch. QR payments must upload a screenshot, which goes to Offline Payments as Pending. Cash is paid to the housekeeper after the cleaning.</p>
              <!-- 2 Dec 2026 (Khairul, redo): QR and account name on one row; the price list full width below, with a search -->
              <div class="bm-qr-full" v-if="qrBig && pay.qrShown" @click="qrBig = false" role="dialog" aria-label="Company QR, full size">
                <img :src="pay.qrShown" alt="Payment QR, full size">
                <button type="button" class="btn btn-sm">Close</button>
              </div>
              <div class="bm-pay">
                <!-- 7 Dec 2026 (Khairul, mockup B): the QR and each bank account as cards; an account is changed in a popup.
                     The main account (accountName / bankName / accountNo) is also the QR's name; the others are `accounts`.
                     Tenants paying a bill by bank transfer pick one. Saved by the branch's Save button like the rest of the tab. -->
                <div class="bm-accts">
                  <div class="bm-accts-head">
                    <div><div class="bm-k">Where tenants pay</div>
                      <p class="help">The QR and up to {{ MAX_ACCOUNTS + 1 }} bank accounts ({{ acctCards.length }} added). Tenants pick one, then upload the receipt.</p></div>
                    <button type="button" class="btn btn-sm" v-if="canEdit && acctCards.length < MAX_ACCOUNTS + 1" @click="addAcct">+ Add bank account</button>
                  </div>
                  <div class="bm-cards">
                    <div class="bm-card bm-qr-card">
                      <div class="bm-qr-box" :class="{ empty: !pay.qrShown }">
                        <img v-if="pay.qrShown" :src="pay.qrShown" alt="Payment QR" @click="qrBig = true">
                        <span v-else class="muted">No QR yet</span>
                      </div>
                      <div class="bm-qr-side">
                        <div class="bm-card-tag muted">DuitNow QR</div>
                        <div class="bm-card-bank">Company QR</div>
                        <div class="bm-qr-acts">
                          <button type="button" class="btn btn-sm" v-if="pay.qrShown" @click="qrBig = true">View</button>
                          <label class="btn btn-sm bm-file" v-if="canEdit">{{ pay.qrShown ? 'Replace' : 'Upload QR' }}<input type="file" accept="image/*" @change="pickQr"></label>
                          <button type="button" class="link rm" v-if="canEdit && pay.qrShown" @click="pay.qr = ''; pay.qrShown = ''">Remove</button>
                        </div>
                      </div>
                    </div>
                    <div class="bm-card" :class="{ main: c.i === 0 }" v-for="c in acctCards" :key="c.k">
                      <div class="bm-card-top">
                        <span class="bm-logo" :class="{ none: !c.logo }"><img v-if="c.logo" :src="c.logo" alt=""><template v-else>{{ initials(c.bankName) }}</template></span>
                        <span class="bm-card-bank">{{ c.bankName || 'Bank not set' }}</span>
                        <!-- 7 Dec 2026 (Khairul): Make main removed; to change the main account, edit its card -->
                        <span class="bm-card-main" v-if="c.i === 0">Main · QR name</span>
                      </div>
                      <div class="bm-card-no mono">{{ fmtNo(c.accountNo) || 'No account no.' }}</div>
                      <div class="bm-card-name muted">{{ c.accountName || 'No account name' }}</div>
                      <div class="bm-card-acts" v-if="canEdit">
                        <button type="button" class="btn btn-sm" @click="openAcct(c.i)" :aria-label="`Edit ${c.bankName || 'bank account'}`">Edit</button>
                        <button type="button" class="link rm" v-if="c.i > 0" @click="removeAcct(c.i)" :aria-label="`Remove ${c.bankName || 'bank account'}`">Remove</button>
                      </div>
                    </div>
                    <div class="bm-card bm-card-none muted" v-if="!acctCards.length">No bank account yet. Tenants can only pay by QR.</div>
                  </div>
                  <p class="help bm-qr-note">Changes here are kept when you press Save.</p>
                </div>
              </div>
              <p class="help bm-pay-by" v-if="canEdit">{{ pay.updatedByName ? `Payment settings last changed by ${pay.updatedByName}` : pay.saved ? '' : 'Not saved yet: the starting prices are used.' }}</p>
            </template>
          </template>


          <!-- 7 Dec 2026 (Khairul, mockup "Cleaning price groups"): cleaning prices by group, on their own tab. Each group has a price;
               a unit type in it pays that, unless it has its own price. Types in no group pay the starting price. Groups start closed.
               Saved by the branch's Save button with the Payment tab (lib/branch-pay.js priceGroups; prices are worked out from them). -->
          <template v-else-if="tab === 'prices'">
            <SkeletonRows v-if="!pay || pay.loading" :rows="3" :avatar="false" :cols="1" />
            <template v-else>
              <div class="notice error" v-show="pay.error">{{ pay.error }}</div>
              <div class="pg-head">
                <div><div class="bm-k">Cleaning price groups</div>
                  <p class="help" style="margin: 2px 0 0">What a tenant pays for one standard cleaning. Each group has a group price; a unit type in it pays the group price unless you give it its own.</p></div>
                <button type="button" class="btn btn-primary btn-sm" v-if="canEdit && pay.groups.length < MAX_GROUPS" @click="newGroup">+ New group</button>
              </div>
              <p class="muted pg-none" v-if="!pay.groups.length">No price groups yet. Every unit type pays its starting price.</p>
              <div class="pgc" v-for="g in pay.groups" :key="g.k">
                <div class="pg-h" :class="{ open: grpOpen[g.k] }">
                  <button type="button" class="pg-chev" :class="{ on: grpOpen[g.k] }" :aria-expanded="String(!!grpOpen[g.k])" :aria-label="`Show or hide ${g.name || 'this group'}`" @click="flipGrp(g.k)">
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg></button>
                  <input v-if="grpOpen[g.k] && canEdit" class="input pg-name" v-model="g.name" maxlength="60" placeholder="Group name" aria-label="Group name">
                  <button v-else type="button" class="pg-title" @click="flipGrp(g.k)">{{ g.name || 'Unnamed group' }}</button>
                  <span class="muted pg-sub">{{ grpSub(g) }}</span>
                  <span class="pg-ownct" v-if="ownCount(g)">{{ ownCount(g) }} own {{ ownCount(g) === 1 ? 'price' : 'prices' }}</span>
                  <span class="pg-fill" @click="flipGrp(g.k)"></span>
                  <span class="muted pg-gl">Group price</span>
                  <label class="bm-rm pg-big"><span>RM</span><input v-model="g.price" inputmode="decimal" :disabled="!canEdit" :aria-label="`Group price for ${g.name || 'this group'}`"></label>
                </div>
                <template v-if="grpOpen[g.k]">
                  <div class="pg-rows" v-if="g.types.length">
                    <div class="pg-row" v-for="t in grpTypes(g)" :key="t" :class="{ own: isOwn(g, t) }">
                      <span class="pg-tn"><b>{{ t }}</b><small>{{ unitsText(t) }}<template v-if="isOwn(g, t)"><span class="pg-dot">·</span><em>Own price</em></template></small></span>
                      <s class="pg-was" v-if="isOwn(g, t)" title="Group price">RM {{ g.price }}</s>
                      <label class="bm-rm pg-rm" :class="{ own: isOwn(g, t) }"><span>RM</span><input :value="g.own[t] ?? ''" :placeholder="g.price" inputmode="decimal" :disabled="!canEdit" :aria-label="`Price for ${t}`" @input="setOwn(g, t, $event.target.value)"></label>
                      <button v-if="canEdit && isOwn(g, t)" type="button" class="pg-undo" :title="`Back to the group price (RM ${g.price})`" :aria-label="`Use the group price for ${t}`" @click="setOwn(g, t, '')">↺</button>
                      <span v-else class="pg-undo-sp"></span>
                      <button v-if="canEdit" type="button" class="pg-x" :aria-label="`Remove ${t} from ${g.name || 'this group'}`" @click="removeType(g, t)">×</button>
                    </div>
                  </div>
                  <p class="muted pg-empty" v-else>No unit types in this group yet.</p>
                  <div class="pg-foot" v-if="canEdit">
                    <button type="button" class="pg-add" @click="openAdd(g.k)">+ Add unit types</button>
                    <span class="pg-fill"></span>
                    <button type="button" class="btn btn-sm" v-if="ownCount(g)" @click="g.own = {}">Use group price for all</button>
                    <button type="button" class="link rm" @click="removeGroup(g)">Delete group</button>
                  </div>
                  <div class="pg-pick" v-if="addFor === g.k">
                    <div class="pg-pick-top"><input class="input" v-model="addQ" placeholder="Search unit types" aria-label="Search unit types"><button type="button" class="btn btn-sm" @click="addFor = ''">Done</button></div>
                    <div class="pg-opts">
                      <button type="button" class="pg-opt" v-for="o in addOptions(g)" :key="o.type" @click="addType(g, o.type)"><b>{{ o.type }}</b><span class="muted">{{ o.u }}</span><small>{{ o.from }}</small></button>
                      <p class="muted pg-empty" v-if="!addOptions(g).length">Nothing matches.</p>
                    </div>
                  </div>
                </template>
              </div>
              <!-- Types in no group: a list of its own that empties as they are added to groups, and goes away when empty -->
              <div class="pgc pg-loose" v-if="looseTypes.length">
                <div class="pg-h" :class="{ open: grpOpen.loose }">
                  <button type="button" class="pg-chev" :class="{ on: grpOpen.loose }" :aria-expanded="String(!!grpOpen.loose)" aria-label="Show or hide Not in a group" @click="flipGrp('loose')">
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg></button>
                  <button type="button" class="pg-title" @click="flipGrp('loose')">Not in a group</button>
                  <span class="muted pg-sub">{{ looseSub }}</span>
                  <span class="pg-fill" @click="flipGrp('loose')"></span>
                  <span class="muted pg-gl">Starting price (RM 100, or RM 150 for 3+ bedrooms, dual key, penthouse)</span>
                </div>
                <div class="pg-rows" v-if="grpOpen.loose">
                  <div class="pg-row" v-for="t in looseTypes" :key="t">
                    <span class="pg-tn"><b>{{ t }}</b><small>{{ unitsText(t) }}<span class="pg-dot">·</span>RM {{ startOf(t) }}</small></span>
                    <select v-if="canEdit && pay.groups.length" class="input pg-mv" value="" :aria-label="`Add ${t} to a group`" @change="moveLoose(t, $event)">
                      <option value="">Add to group…</option>
                      <option v-for="g in pay.groups" :key="g.k" :value="g.k">{{ g.name || 'Unnamed group' }}</option>
                    </select>
                  </div>
                </div>
              </div>
              <p class="help bm-pay-by">Unit types come from Portfolio › a unit. Changes here are kept when you press Save.{{ pay.updatedByName ? ` Last changed by ${pay.updatedByName}.` : '' }}</p>
            </template>
          </template>
          <!-- Staff (read-only; set on Staff accounts) -->
          <template v-else-if="tab === 'staff'">
            <p class="help">Who is in a branch is set on Settings › Staff accounts (their branches, then their properties).</p>
            <!-- 7 Dec 2026 (Khairul): roles whose staff in this branch get every property of it (lib/firebase.js autoProperties) -->
            <fieldset class="bm-roles" v-if="isDirector">
              <legend class="bm-k">These roles get every property in this branch</legend>
              <div class="bm-role-list">
                <label v-for="r in autoRoleList" :key="r.key" class="bm-role" :class="{ on: form.autoRoles.includes(r.key) }"><input type="checkbox" :value="r.key" v-model="form.autoRoles" :disabled="!canEdit"><span class="bm-role-tick" aria-hidden="true">✓</span>{{ r.label }}</label>
              </div>
              <p class="help">For staff set to this branch, including properties added later. They are added when you press Save. Unticking removes nothing.</p>
            </fieldset>
            <div class="table-wrap" v-if="staffIn(form.id).length">
              <table class="table bm-table">
                <thead><tr><th>Name</th><th>Role</th><th>Properties in this branch</th></tr></thead>
                <tbody>
                  <tr class="m-row" v-for="u in staffIn(form.id)" :key="u.id">
                    <td class="strong"><RouterLink v-if="canStaff" :to="{ path: '/Settings/staff', query: { open: u.id } }">{{ u.displayName || u.email }}</RouterLink><template v-else>{{ u.displayName || u.email }}</template></td>
                    <td>{{ ROLE_LABEL[u.role] || u.role }}</td>
                    <td>{{ u.role === 'director' ? 'All' : u.role === 'branchDirector' ? 'All in branch' : `${(u.properties || []).filter(p => allIds(form).includes(p)).length} of ${allIds(form).length}` }}</td>
                    <td class="ct-m"><div class="mc-body">
                      <span class="mc-title"><RouterLink v-if="canStaff" :to="{ path: '/Settings/staff', query: { open: u.id } }">{{ u.displayName || u.email }}</RouterLink><template v-else>{{ u.displayName || u.email }}</template></span>
                      <span class="mc-sub">{{ ROLE_LABEL[u.role] || u.role }}</span>
                      <span class="mc-sub">{{ u.role === 'director' ? 'All properties' : u.role === 'branchDirector' ? 'All in branch' : `${(u.properties || []).filter(p => allIds(form).includes(p)).length} of ${allIds(form).length} properties in this branch` }}</span>
                    </div></td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p class="muted bm-none" v-else>Nobody is set to this branch yet.</p>
          </template>
        </div>

        <!-- 3-dots menu on a property row (23 Nov 2026, Khairul): Move to another branch, or Remove from this one -->
        <Teleport to="body" v-if="menu">
          <div class="bm-menu-back" @click="menu = null"></div>
          <div class="bm-menu" role="menu" :style="{ top: menu.y + 'px', left: menu.x + 'px' }" @keydown.esc="menu = null">
            <button type="button" role="menuitem" :disabled="form.isNew" :title="form.isNew ? 'Save the new branch first' : ''" @click="startMove(menu.p)">Move to another branch…</button>
            <button type="button" role="menuitem" v-if="isTop" :disabled="movingFrom(menu.p.id) || !savedHas(menu.p.id)" :title="savedHas(menu.p.id) ? '' : 'Save the branch first'" @click="toggleTesting(menu.p)">{{ testingIds.includes(menu.p.id) ? 'Unmark testing' : 'Mark as testing' }}</button>
            <button type="button" role="menuitem" class="rm" @click="removeProp(menu.p.id); menu = null">Remove from this branch</button>
          </div>
        </Teleport>

        <div class="bm-foot">
          <span class="muted bm-upd">{{ !form.isNew && form.updatedByName ? `Last changed by ${form.updatedByName}` : form.isNew ? 'Not saved yet' : '' }}</span>
          <div class="bm-foot-btns" v-if="canEdit">
            <button type="button" class="btn" @click="back()">Cancel</button>
            <button type="button" class="btn btn-primary" :disabled="busy" @click="save()">{{ busy ? 'Saving…' : form.isNew ? 'Create branch' : 'Save' }}</button>
          </div>
        </div>
      </section>
    <Teleport to="body">
      <div class="modal-back tr-back" v-if="tmsReview" @click.self="answerReview(false)">
        <div class="modal tr" role="dialog" aria-modal="true" aria-label="Send to the task system" v-esc="() => answerReview(false)">
          <h2>Send to the task system</h2>
          <div class="tr-body">
            <details open>
              <summary><b>Maintenance tickets</b><span class="tr-n">{{ tmsReview.count }}</span></summary>
              <p class="help" v-if="!tmsReview.count">No open Customer tickets.</p>
              <div v-for="g in tmsReview.groups" :key="g.name">
                <div class="tr-group">{{ g.name }} · {{ g.list.length }}</div>
                <div class="tr-row" v-for="t in g.list" :key="t.id">
                  <span class="tr-id">{{ t.id }}</span>
                  <span class="tr-main"><span class="tr-title" :title="t.title">{{ t.title }}</span><span class="muted small" v-if="t.unit">{{ t.unit }}</span></span>
                  <span class="pill" :class="t.open ? 'amber' : 'blue'">{{ t.open ? 'Open' : 'In progress' }}</span>
                </div>
              </div>
            </details>
            <details>
              <summary><b>Aircon services</b><span class="tr-n">{{ tmsReview.aircon.length }}</span></summary>
              <p class="help">Properties with service records. Only units due or overdue get a card.</p>
              <div class="tr-row" v-for="n in tmsReview.aircon" :key="n"><span class="tr-main">{{ n }}</span></div>
            </details>
            <details>
              <summary><b>Staff profiles</b><span class="tr-n">{{ tmsReview.staff.length }}</span></summary>
              <p class="help">No cards. Their name, role and department are updated.</p>
              <div class="tr-row" v-for="(u, i) in tmsReview.staff" :key="i"><span class="tr-main">{{ u.name }}</span><span class="muted small">{{ u.role }}</span></div>
            </details>
          </div>
          <p class="help">Cards that already exist are only brought up to date. Keep this page open until it finishes.</p>
          <div class="modal-foot">
            <button type="button" class="btn" @click="answerReview(false)">Cancel</button>
            <button type="button" class="btn btn-primary" @click="answerReview(true)">Send</button>
          </div>
        </div>
      </div>
    </Teleport>
  </main>
</template>

<script>
import { until } from '@/lib/drafts.js';
// Settings > Branch Management (23 Nov 2026, Khairul). Replaces "Google Drive Folders" in the sidebar; the per-state Drive
// folders page is still there (Drive folders by state) because uploads use it. Access: the Google Drive Folders tick
// (Base: see; Full: change). Data: lib/branches.js. Staff are set to branches on Staff accounts, not here.
import { collection, getDocs, query, where } from 'firebase/firestore';
import { syncIssue, syncAircon, syncStaff } from '@/lib/tms.js';
import { db, ROLE_LABEL } from '@/lib/firebase.js';
import { useSession } from '@/stores/session.js';
import { can } from '@/lib/access.js';
import { STATES, stateOf, shortState } from '@/lib/states.js';
import { loadProperties, loadUnits, friendlyError } from '@/lib/finance-data.js';
import { loadDriveStates } from '@/lib/drive-states.js';
import { loadBranches, saveBranch, branchesFromStates, branchProblem, canEditBranches, newBranchId, accessText, loadTesting, setTesting, deleteBranch, MAX_LINKS } from '@/lib/branches.js';
import OptionPicker from '@/components/OptionPicker.vue';
import Paged from '@/components/Paged.vue';
import DriveStates from '@/pages/Settings/DriveStates.vue';
import BranchGuide from '@/components/BranchGuide.vue';
import ImageCrop from '@/components/ImageCrop.vue';
import { loadBranchSheet, loadSheetSettings, saveBranchSheet, makeYearFile } from '@/lib/maintenance-sheet.js';
import { normState } from '@/lib/states.js';
import { toast } from '@/lib/toast.js';
import { askConfirm } from '@/lib/confirm.js';
import { loadBranchPay, loadBranchQr, loadQrFlags, saveBranchPay, shrinkQr, LOGO_MAX, loadPriceTypes, typeKey, startPrice, MAX_ACCOUNTS, MAX_GROUPS, groupsFromPrices } from '@/lib/branch-pay.js';
let acctKey = 0;   // a row key for each other bank account on the Payment tab
let grpKey = 0;    // a key for each price group on the Cleaning prices tab
// Saved groups -> the tab's own copy: price as text, own prices as { type: text }
const grpRows = list => (list || []).map(g => ({ k: ++grpKey, id: g.id, name: g.name || '', price: String(g.price ?? ''), types: [...(g.types || [])],
  own: Object.fromEntries((g.own || []).map(x => [x.type, String(x.amount)])) }));
// The tab's groups -> what is saved
const grpSave = list => (list || []).map(g => ({ id: g.id, name: String(g.name || '').trim(), price: g.price, types: g.types,
  own: g.types.filter(t => String(g.own[t] ?? '').trim() !== '').map(t => ({ type: t, amount: g.own[t] })) }));
const acctRows = list => (list || []).map(a => ({ k: ++acctKey, accountName: a.accountName || '', bankName: a.bankName || '', accountNo: a.accountNo || '', logo: a.logo || '' }));
// A logo in the change check: its size and end are enough (the whole picture would make the text huge)
const logoMark = s => s ? s.length + ':' + s.slice(-16) : '';
// The bank's first letters, shown when it has no logo: Maybank Berhad -> MB
const bankInitials = s => String(s || '').replace(/\b(berhad|bhd|bank)\b/gi, ' ').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || 'B';

// Tab and tile icons (stroke paths)
const ICONS = {
  details: ['M12 20h9', 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z'],
  properties: ['M3 21h18', 'M5 21V7l7-4 7 4v14', 'M9 9h1', 'M14 9h1', 'M9 13h1', 'M14 13h1', 'M10 21v-4h4v4'],
  links: ['M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7', 'M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7'],
  drive: ['M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z'],
  staff: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M9 7a4 4 0 1 0 0 .01', 'M22 21v-2a4 4 0 0 0-3-3.9', 'M16 3.1a4 4 0 0 1 0 7.8'],
  payment: ['M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z', 'M3 10h18', 'M7 15h4'],
  prices: ['M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z', 'M7.5 7.5h.01']
};
const copy = b => ({ ...b, propertyIds: [...b.propertyIds], autoRoles: [...(b.autoRoles || [])], links: b.links.map(l => ({ ...l })) });

export default {
  components: { OptionPicker, Paged, DriveStates, BranchGuide, ImageCrop },
  // 4 Dec 2026 (lib/drafts.js): unsaved changes on the open branch (and its Payment tab) come back after a reload or
  // update. The branch is in the address. A picked QR picture is not kept (no automatic update while one is waiting).
  draft: {
    name() { return 'branch'; }, label: 'the branch',
    save() {
      const x = this.form;
      if (!x) return null;
      const dirty = x.isNew ? !!(x.name || x.state || x.propertyIds.length || x.links.length) : this.branchText(x) !== this.savedText(x.id);
      const pay = this.changedPay(x.id);
      if (!dirty && !pay && this.tab === 'details') return null;   // the tab alone is kept too (the Drive folder popup is on one)
      return { id: x.isNew ? 'new' : x.id, tab: this.tab, form: dirty ? this.branchFields(x) : null,
        pay: pay ? { accountName: pay.accountName, bankName: pay.bankName, accountNo: pay.accountNo, bankLogo: pay.bankLogo || '', accounts: pay.accounts.map(({ accountName, bankName, accountNo, logo }) => ({ accountName, bankName, accountNo, logo })), groups: grpSave(pay.groups), was: pay.was } : null };
    },
    ready() { return !this.loading && (!this.$route.query.b || !!this.form); },
    sending() { return this.busy || !!this.pay?.qr; },
    quiet(d) { return !d.form && !d.pay; },
    stamp(d) {
      const id = d ? d.id : this.form?.isNew ? 'new' : this.form?.id;
      const typed = d ? d.form || d.pay : this.form && (this.branchText(this.form) !== this.savedText(id) || this.changedPay(id));
      return id === 'new' || !typed ? '' : this.savedText(id);
    },
    async restore(d) {
      const x = this.form;
      if (!x || (d.id === 'new' ? !x.isNew : x.id !== d.id)) return;
      if (d.form) Object.assign(x, d.form);
      this.tab = d.tab;
      if (!d.pay) return;
      this.tab = d.tab === 'prices' ? 'prices' : 'payment';
      await this.$nextTick(); await this.loadPay();
      await until(() => this.pay && !this.pay.loading);
      if (this.pay.was !== d.pay.was) { toast.warn('Your payment changes were not put back: someone changed them after you started.'); return; }
      this.pay.accountName = d.pay.accountName;
      this.pay.bankName = d.pay.bankName || ''; this.pay.accountNo = d.pay.accountNo || ''; this.pay.bankLogo = d.pay.bankLogo || '';
      if (Array.isArray(d.pay.accounts)) this.pay.accounts = acctRows(d.pay.accounts);
      if (Array.isArray(d.pay.groups)) this.pay.groups = grpRows(d.pay.groups.map(g => ({ ...g, own: (g.own || []).map(x => ({ type: x.type, amount: x.amount })) })));
      this.tab = d.tab;
    },
    discard() { const id = this.form?.id; const b = this.branches.find(y => y.id === id); this.pay = null; if (b) { this.form = null; this.setForm(b); } else this.back(); }
  },
  data() {
    const me = useSession();
    return { ROLE_LABEL, MAX_LINKS, MAX_ACCOUNTS, ICONS, LOGO_MAX, MAX_GROUPS, pay: null, ae: null, grpOpen: {}, addFor: '', addQ: '', branchTypes: null, branchTypesLoading: false, qrBig: false, qrFlags: {}, loading: true, busy: false, error: '', formError: '', branches: [], properties: [], users: [], driveStates: {},
      tmsSend: null, tmsReview: null, testingIds: [], isTop: me.role === 'director', form: null, guideOpen: false, menu: null, mv: null, sync: null, isDirector: ['director', 'branchDirector'].includes(me.role), isBD: me.role === 'branchDirector', nextYear: String(new Date().getFullYear() + 1), tab: 'details', q: '', canEdit: canEditBranches(me), canStaff: ['director', 'branchDirector', 'hr'].includes(me.role) };
  },
  computed: {
    canDeleteBranch() { return can(useSession(), 'branchDelete.view'); },
    // Payment tab: the bank accounts as cards. i: 0 = the main account (pay.bankName...), n = pay.accounts[n - 1]
    acctCards() {
      const p = this.pay; if (!p || p.loading) return [];
      const out = (p.bankName || p.accountNo || p.accountName) ? [{ i: 0, k: 'main', bankName: p.bankName, accountNo: p.accountNo, accountName: p.accountName, logo: p.bankLogo || '' }] : [];
      (p.accounts || []).forEach((a, j) => out.push({ i: j + 1, k: a.k, bankName: a.bankName, accountNo: a.accountNo, accountName: a.accountName, logo: a.logo || '' }));
      return out;
    },
    // Cleaning prices tab (7 Dec 2026): unit types in no group (most units in this branch first)
    looseTypes() {
      const p = this.pay; if (!p || p.loading) return [];
      const inG = new Set(p.groups.flatMap(g => g.types.map(typeKey)));
      return this.byUnits(p.types.filter(t => !inG.has(typeKey(t))));
    },
    looseSub() { const n = this.looseTypes.reduce((s, t) => s + this.unitsOf(t), 0); return `${this.looseTypes.length} ${this.looseTypes.length === 1 ? 'type' : 'types'} · ${n === 1 ? '1 unit' : n + ' units'}`; },
    stateOptions() { return [{ value: '', label: 'No state' }, ...STATES.map(s => ({ value: s, label: s }))]; },
    visibleIds() { return new Set(this.properties.map(p => p.id)); },
    // Property ids on the open branch that this person can't see (kept on save)
    hidden() { if (!this.form || this.form.isNew) return []; const b = this.branches.find(x => x.id === this.form.id); return b ? b.propertyIds.filter(id => !this.visibleIds.has(id)) : []; },
    propertyOptions() {
      return this.properties.map(p => {
        const other = this.branches.find(b => b.id !== this.form?.id && b.propertyIds.includes(p.id));
        return { value: p.id, label: `${p.name} (${p.code || p.id})${other ? ` · in ${other.name}` : ''}` };
      });
    },
    autoRoleList() { return Object.keys(ROLE_LABEL).filter(k => !['director', 'branchDirector', 'ai'].includes(k)).map(key => ({ key, label: ROLE_LABEL[key] })); },
    tabs() {
      const f = this.form; if (!f) return [];
      const t = [{ key: 'details', label: 'Details' }, { key: 'properties', label: 'Properties', count: f.propertyIds.length + this.hidden.length },
        { key: 'links', label: 'Links', count: (f.sheetLink ? 1 : 0) + f.links.filter(l => l.url).length }];
      if (!f.isNew) t.push({ key: 'drive', label: 'Drive folder' }, { key: 'payment', label: 'Payment' }, { key: 'prices', label: 'Cleaning prices' }, { key: 'staff', label: 'Staff', count: this.staffIn(f.id).length });
      return t;
    },
    // Details tab: a quick look at the other tabs (click to open)
    tiles() {
      const f = this.form; if (!f) return [];
      const links = (f.sheetLink ? 1 : 0) + f.links.filter(l => l.url).length;   // the Drive folder is on its own tab (the state's folder)
      return [
        { key: 'properties', label: 'Properties', value: f.propertyIds.length + this.hidden.length, tone: 't1' },
        { key: 'staff', label: 'Staff', value: this.staffIn(f.id).length, tone: 't2' },
        { key: 'links', label: 'Links', value: links, tone: 't3' },
        { key: 'drive', label: 'State Drive folder', value: f.state && this.driveStates[f.state] ? (this.driveStates[f.state].folderName || 'Set up') : 'Not set up', tone: 't4' }
      ];
    },
    // The branch's properties as rows (A to Z), filtered by the search box
    shownProps() {
      if (!this.form) return [];
      const q = this.q.trim().toLowerCase();
      return this.form.propertyIds.map(id => { const p = this.properties.find(x => x.id === id) || { id, name: id }; return { id, name: p.name || id, code: p.code || '', state: stateOf(p) }; })
        .filter(p => !q || `${p.name} ${p.code}`.toLowerCase().includes(q))
        .sort((a, b) => a.name.localeCompare(b.name));
    },
    syncState() {
      const x = this.sync || {};
      return x.saved ? { label: 'Connected', cls: 'on' } : x.legacy ? { label: 'Old settings', cls: 'warn' } : { label: 'Not connected', cls: '' };
    },
    moveOptions() { return this.branches.filter(b => b.id !== this.form?.id).map(b => ({ value: b.id, label: `${b.name}${b.active ? '' : ' (archived)'} · ${b.propertyIds.length} properties` })); },
    seedCount() {
      const s = new Set(Object.keys(this.driveStates)); this.properties.forEach(p => { if (stateOf(p)) s.add(stateOf(p)); }); return s.size;
    }
  },
  async created() { await this.load(); this.fromRoute(); },
  watch: { '$route.query.b'() { this.fromRoute(); }, tab(t) { if (t === 'links') this.loadSync(); if (t === 'payment' || t === 'prices') this.loadPay(); } },
  methods: {
    // 10 Dec 2026 (Khairul): the task system only hears about a record when it changes; this sends everything of this branch:
    // its open Customer tickets, its properties' aircon services that are due, and its staff's names and roles.
    answerReview(yes) { const r = this.tmsReview; this.tmsReview = null; r?.resolve(yes); },
    async sendTickets() {
      const f = this.form;
      this.tmsSend = { id: f.id, busy: true, note: 'Looking for what to send…' };
      const say = (note, busy = false) => { this.tmsSend = { id: f.id, busy, note }; };
      try {
        const ids = [...f.propertyIds], tickets = [], details = [];   // details: for the review popup
        for (let i = 0; i < ids.length; i += 10) {
          const snap = await getDocs(query(collection(db, 'issues'), where('propertyId', 'in', ids.slice(i, i + 10)), where('status', 'in', ['open', 'progress'])));
          snap.docs.forEach(d => { const t = d.data(); if (t.type !== 'inhouse' && (t.type === 'customer' || t.unit)) {
            tickets.push(d.id);
            details.push({ id: d.id, open: t.status !== 'progress', title: t.title || 'No title', property: t.property || this.propName(t.propertyId), unit: t.unit || '' });
          } });
        }
        // Aircon: only properties with a service record (a never-serviced unit gets no card, so asking would be wasted)
        const serviced = new Set();
        for (let i = 0; i < ids.length; i += 10) {
          const snap = await getDocs(query(collection(db, 'airconServices'), where('propertyId', 'in', ids.slice(i, i + 10))));
          snap.docs.forEach(d => serviced.add(d.data().propertyId));
        }
        const aircon = ids.filter(id => serviced.has(id));
        const staff = this.staffIn(f.id).map(u => u.uid || u.id);
        const jobs = [
          ...tickets.map(id => ({ name: id, run: () => syncIssue(id) })),
          ...aircon.map(id => ({ name: `Aircon, ${this.propName(id)}`, run: () => syncAircon(id) })),
          ...Array.from({ length: Math.ceil(staff.length / 20) }, (_, i) => ({ name: 'Staff', run: () => syncStaff(staff.slice(i * 20, i * 20 + 20)) }))
        ];
        const groups = {};
        details.sort((x, y) => x.id.localeCompare(y.id)).forEach(t => (groups[t.property] ||= []).push(t));
        const what = `${tickets.length} open ${tickets.length === 1 ? 'ticket' : 'tickets'}, aircon services of ${aircon.length} ${aircon.length === 1 ? 'property' : 'properties'} and ${staff.length} staff`;
        const yes = await new Promise(resolve => {
          this.tmsReview = {
            resolve, count: tickets.length,
            groups: Object.keys(groups).sort().map(name => ({ name, list: groups[name] })),
            aircon: aircon.map(id => this.propName(id)).sort(),
            staff: this.staffIn(f.id).map(u => ({ name: u.displayName || u.email || 'No name', role: ROLE_LABEL[u.role] || u.role || '' }))
          };
        });
        if (!yes) { this.tmsSend = null; return; }
        let done = 0, row = 0; const failed = [];
        for (const [i, job] of jobs.entries()) {
          say(`Sending ${i + 1} of ${jobs.length}…`, true);
          try { await job.run(); done++; row = 0; }
          catch (e) { failed.push(`${job.name}: ${e.message}`); if (++row >= 3) break; }   // the task system is down or out of reads
        }
        const left = jobs.length - done - failed.length;
        say(`Finished: ${done} of ${jobs.length} sent (${what}).${failed.length ? ` Not sent: ${failed.slice(0, 5).join('; ')}${failed.length > 5 ? ' and more' : ''}.` : ''}${left ? ` Stopped after 3 failures in a row; ${left} not tried.` : ''}`);
      } catch (e) { say(friendlyError(e, 'read what to send')); }
    },
    branchFields(x) { return { name: x.name, state: x.state, active: x.active, propertyIds: x.propertyIds, autoRoles: [...(x.autoRoles || [])].sort(), driveLink: x.driveLink, sheetLink: x.sheetLink, links: x.links }; },
    branchText(x) { return JSON.stringify(this.branchFields(x)); },
    savedText(id) { const b = this.branches.find(y => y.id === id); return b ? this.branchText(this.editable(b)) : ''; },
    // 2 Dec 2026 (Khairul): Payment tab (lib/branch-pay.js). 3 Dec: saved by the branch's Save button, only when changed.
    async loadPay() {
      const f = this.form;
      if (!f || f.isNew || this.pay?.id === f.id) return;
      this.pay = { id: f.id, loading: true }; this.qrBig = false; this.ae = null;
      Object.assign(this, { grpOpen: {}, addFor: '', addQ: '' });   // every group starts closed
      this.loadBranchTypes(f);
      // types: every unit type (the PMS list, Portfolio's extra types, types already saved, "Type not set").
      // groups: the saved price groups; a branch saved before groups existed gets one group per saved price (lib groupsFromPrices).
      const setUp = async p => {
        const named = [...(p.prices || []).map(x => x.type), ...(p.priceGroups || []).flatMap(g => g.types)].map(type => ({ type }));
        const types = await loadPriceTypes(named);
        return { types, groups: grpRows(p.priceGroups || groupsFromPrices(p.prices, types)) };
      };
      try {
        const [p, qr] = await Promise.all([loadBranchPay(f.id), loadBranchQr(f.id).catch(() => '')]);
        const extra = await setUp(p);
        if (this.form?.id !== f.id) return;
        this.pay = { id: f.id, loading: false, error: '', ...p, ...extra, accounts: acctRows(p.accounts), qrShown: qr, qr: undefined };
        this.pay.was = this.payText(this.pay);
      } catch (e) {
        const extra = await setUp({ prices: [] });
        if (this.form?.id !== f.id) return;
        this.pay = { id: f.id, loading: false, error: friendlyError(e, 'load the payment settings'), accountName: '', bankName: '', accountNo: '', bankLogo: '', accounts: [], ...extra, hasQr: false, saved: false, qrShown: '', qr: undefined };
        this.pay.was = this.payText(this.pay);
      }
    },
    // 7 Dec 2026: { typeKey: number of units } for the branch's properties (the units list is cached for a few minutes).
    // Failing (no access, offline) leaves null: then every type shows in one list, as before.
    async loadBranchTypes(f) {
      this.branchTypes = null; this.branchTypesLoading = true;
      try {
        const lists = await Promise.all((f.propertyIds || []).map(id => loadUnits(id).catch(() => [])));
        if (this.form?.id !== f.id) return;
        const m = {};
        for (const u of lists.flat()) { const t = String(u.info?.type || '').trim(); if (t) m[typeKey(t)] = (m[typeKey(t)] || 0) + 1; }
        this.branchTypes = m;
      } catch { if (this.form?.id === f.id) this.branchTypes = null; }
      finally { if (this.form?.id === f.id) this.branchTypesLoading = false; }
    },
    // ---- Cleaning prices tab (7 Dec 2026). Changes are kept on this.pay and saved by the branch's Save button. ----
    unitsOf(t) { return this.branchTypes?.[typeKey(t)] || 0; },
    unitsText(t) { if (!this.branchTypes) return ''; const n = this.unitsOf(t); return n ? `${n} ${n === 1 ? 'unit' : 'units'}` : 'none in this branch'; },
    byUnits(list) { return [...list].sort((a, b) => this.unitsOf(b) - this.unitsOf(a) || a.localeCompare(b)); },
    startOf(t) { return startPrice(t); },
    grpTypes(g) { return this.byUnits(g.types); },
    grpSub(g) { const n = g.types.reduce((s, t) => s + this.unitsOf(t), 0); return `${g.types.length} ${g.types.length === 1 ? 'type' : 'types'}` + (this.branchTypes ? ` · ${n === 1 ? '1 unit' : n + ' units'}` : ''); },
    isOwn(g, t) { return String(g.own[t] ?? '').trim() !== ''; },
    ownCount(g) { return g.types.filter(t => this.isOwn(g, t)).length; },
    setOwn(g, t, v) { const next = { ...g.own }; if (String(v).trim() === '') delete next[t]; else next[t] = v; g.own = next; },
    flipGrp(k) { const on = !this.grpOpen[k]; this.grpOpen = { ...this.grpOpen, [k]: on }; if (!on && this.addFor === k) this.addFor = ''; },
    openAdd(k) { this.addFor = this.addFor === k ? '' : k; this.addQ = ''; },
    // Types that can be added to g: every other type, with where it comes from
    addOptions(g) {
      const q = this.addQ.trim().toLowerCase(), mine = new Set(g.types.map(typeKey));
      return this.byUnits(this.pay.types.filter(t => !mine.has(typeKey(t)) && (!q || t.toLowerCase().includes(q)))).map(t => {
        const from = this.pay.groups.find(x => x !== g && x.types.some(y => typeKey(y) === typeKey(t)));
        return { type: t, u: this.unitsText(t), from: from ? `moves from ${from.name || 'Unnamed group'}` : 'not in a group' };
      });
    },
    // A type is in one group at a time: adding it takes it out of the other (its own price there is dropped)
    addType(g, t) {
      for (const x of this.pay.groups) {
        if (x === g) continue;
        const at = x.types.findIndex(y => typeKey(y) === typeKey(t));
        if (at >= 0) { x.types.splice(at, 1); this.setOwn(x, t, ''); }
      }
      if (!g.types.some(y => typeKey(y) === typeKey(t))) g.types.push(t);
    },
    removeType(g, t) { g.types = g.types.filter(y => y !== t); this.setOwn(g, t, ''); },
    moveLoose(t, e) { const g = this.pay.groups.find(x => String(x.k) === e.target.value); e.target.value = ''; if (g) this.addType(g, t); },
    newGroup() {
      const g = grpRows([{ id: 'g' + Date.now().toString(36), name: 'New group', price: 100, types: [], own: [] }])[0];
      this.pay.groups.push(g);
      this.grpOpen = { ...this.grpOpen, [g.k]: true }; this.addFor = g.k; this.addQ = '';
    },
    async removeGroup(g) {
      if (g.types.length && !(await askConfirm({ title: 'Delete this price group?', message: `${g.name || 'This group'} will be deleted. Its ${g.types.length} unit ${g.types.length === 1 ? 'type goes' : 'types go'} to Not in a group and pay the starting price. Nothing changes until you press Save.`, confirmText: 'Delete group', danger: true }))) return;
      this.pay.groups = this.pay.groups.filter(x => x !== g);
      if (this.addFor === g.k) this.addFor = '';
    },
    async pickQr(e) {
      const file = e.target.files?.[0]; e.target.value = '';
      if (!file) return;
      this.pay.error = '';
      try { const d = await shrinkQr(file); this.pay.qr = d; this.pay.qrShown = d; }
      catch (err) { this.pay.error = err.message; }
    },
    payText(p) { return JSON.stringify([p.accountName || '', p.bankName || '', p.accountNo || '', logoMark(p.bankLogo), (p.accounts || []).map(a => [a.accountName, a.bankName, a.accountNo, logoMark(a.logo)]), grpSave(p.groups)]); },
    // Bank account popup (7 Dec 2026). i: 0 = main, n = pay.accounts[n - 1], -1 = a new extra account
    openAcct(i, isNew = false) {
      const p = this.pay, src = i === 0 ? p : i > 0 ? p.accounts[i - 1] : {};
      this.ae = { i, isNew, bankName: src.bankName || '', accountNo: src.accountNo || '', accountName: src.accountName || '', logo: (i === 0 ? src.bankLogo : src.logo) || '', crop: '', error: '' };
      this.$nextTick(() => document.getElementById('bmAeBank')?.focus());
    },
    // A new account fills the main one first when it is empty
    addAcct() { const p = this.pay; this.openAcct(p.bankName || p.accountNo || p.accountName ? -1 : 0, true); },
    doneAcct() {
      const a = this.ae, p = this.pay;
      const v = { bankName: a.bankName.trim(), accountNo: a.accountNo.trim(), accountName: a.accountName.trim() };
      if (!v.bankName) { a.error = 'Enter the bank.'; return; }
      if (!/^[0-9][0-9-]{4,29}$/.test(v.accountNo)) { a.error = 'The account no. can only have numbers and dashes (5 or more).'; return; }
      if (!v.accountName) { a.error = 'Enter the account name.'; return; }
      if (a.i === 0) Object.assign(p, v, { bankLogo: a.logo || '' });
      else if (a.i > 0) Object.assign(p.accounts[a.i - 1], v, { logo: a.logo || '' });
      else if (p.accounts.length < MAX_ACCOUNTS) p.accounts.push(...acctRows([{ ...v, logo: a.logo || '' }]));
      this.ae = null;
    },
    // The bank logo tenants see (in the popup; kept with the account when Done is pressed). The picture opens in the crop tool first.
    pickLogo(e) {
      const file = e.target.files?.[0]; e.target.value = '';
      if (!file || !this.ae) return;
      this.ae.error = '';
      if (!/^image\//.test(file.type || '')) { this.ae.error = 'Choose a picture (PNG or JPG) of the bank logo.'; return; }
      this.ae.crop = URL.createObjectURL(file);
    },
    // The crop tool closed: out = the square logo, or nothing when cancelled
    endCrop(out) {
      const a = this.ae; if (!a) return;
      if (a.crop?.startsWith('blob:')) URL.revokeObjectURL(a.crop);
      a.crop = '';
      if (out) a.logo = out;
    },
    // 7 Dec 2026: asks first (from the card or the edit popup). Still only gone for tenants once the Payment tab is saved.
    async removeAcct(i) {
      const a = this.pay.accounts[i - 1]; if (!(i > 0) || !a) return;
      const what = [a.bankName, this.fmtNo(a.accountNo)].filter(Boolean).join(' ') || 'this bank account';
      if (!(await askConfirm({ title: 'Remove this bank account?', message: `${what} will be taken off. Tenants stop seeing it once you save the Payment tab.`, confirmText: 'Remove', danger: true }))) return;
      const at = this.pay.accounts.indexOf(a); if (at >= 0) this.pay.accounts.splice(at, 1);
      this.ae = null;
    },
    // 514422433606 -> 5144 2243 3606 (only plain digits)
    initials(s) { return bankInitials(s); },
    fmtNo(n) { const s = String(n || ''); return /^\d+$/.test(s) ? s.replace(/(\d{4})(?=\d)/g, '$1 ') : s; },
    // The open branch's payment settings, when something on that tab was changed
    changedPay(id) { const p = this.pay; return p && p.id === id && !p.loading && (p.qr !== undefined || this.payText(p) !== p.was) ? p : null; },
    payProblem(p) {
      if (p.accountNo && !/^[0-9][0-9-]{4,29}$/.test(String(p.accountNo).trim())) return 'The account no. can only have numbers and dashes.';
      // Other bank accounts: an empty one is dropped on save; a started one needs its bank and a proper account no.
      for (const [i, a] of (p.accounts || []).entries()) {
        const no = String(a.accountNo || '').trim();
        if (!no && !String(a.accountName || '').trim() && !String(a.bankName || '').trim()) continue;
        if (!String(a.bankName || '').trim()) return `Enter the bank for bank account ${i + 2}.`;
        if (!/^[0-9][0-9-]{4,29}$/.test(no)) return `Bank account ${i + 2}: the account no. can only have numbers and dashes.`;
      }
      // Cleaning price groups: a name and a price each; own prices must be numbers
      const okNum = v => /^\d+(\.\d{1,2})?$/.test(String(v ?? '').trim());
      for (const g of p.groups || []) {
        if (!String(g.name || '').trim()) return 'Cleaning prices: every group needs a name.';
        if (!okNum(g.price)) return `Cleaning prices: enter a group price (0 or more) for ${g.name.trim()}.`;
        const bad = g.types.find(t => this.isOwn(g, t) && !okNum(g.own[t]));
        if (bad) return `Cleaning prices: the price for ${bad} in ${g.name.trim()} must be a number.`;
      }
      return ''; },
    async savePay(p) {
      p.error = '';
      try {
        await saveBranchPay(useSession(), p.id, { accountName: p.accountName, bankName: p.bankName, accountNo: p.accountNo, bankLogo: p.bankLogo, accounts: p.accounts, groups: grpSave(p.groups), qr: p.qr, hasQr: p.hasQr });
        p.accounts = p.accounts.filter(a => String(a.accountNo || '').trim());   // empty rows were not saved
        p.hasQr = p.qr === undefined ? p.hasQr : !!p.qr; p.qr = undefined; p.saved = true; p.updatedByName = useSession().name || '';
        p.was = this.payText(p);
        this.qrFlags = { ...this.qrFlags, [p.id]: p.hasQr };
        return true;
      } catch (e) { p.error = friendlyError(e, 'save the payment settings'); return false; }
    },
    shortState(s) { return s ? shortState(s) : ''; },
    isUrl(v) { return /^https?:\/\/\S+$/i.test(String(v || '').trim()); },
    initials(n) { const w = String(n || '').replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean); return ((w[0] || '?')[0] + (w[1] ? w[1][0] : (w[0] || '').slice(1, 2))).toUpperCase(); },
    openMenu(e, p) {
      if (this.menu && this.menu.id === p.id) { this.menu = null; return; }
      const r = e.currentTarget.getBoundingClientRect();
      this.menu = { id: p.id, p, x: Math.max(8, r.right - 220), y: Math.min(window.innerHeight - 160, r.bottom + 6) };
    },
    savedHas(id) { return !!this.branches.find(b => b.id === this.form?.id)?.propertyIds.includes(id); },
    // 7 Dec 2026: Directors only. Saved at once, not with the branch's Save button.
    async toggleTesting(p) {
      this.menu = null;
      const on = !this.testingIds.includes(p.id), b = this.branches.find(x => x.id === this.form.id);
      if (!(await askConfirm({ title: on ? `Mark ${p.name} as testing?` : `Unmark ${p.name}?`, message: on ? 'It will never be added automatically. Staff who get every property in this branch lose it now, including any ticked by hand.' : 'Staff who get every property in this branch get it now.', confirmText: on ? 'Mark as testing' : 'Unmark', danger: on }))) return;
      try {
        const access = await setTesting(useSession(), b, p.id, on);
        this.testingIds = await loadTesting();
        this.users = (await getDocs(collection(db, 'users'))).docs.map(d => ({ id: d.id, ...d.data() }));
        toast(`${p.name} ${on ? 'marked as testing' : 'is no longer testing'}.${accessText(access)}`);
      } catch (e) { this.formError = friendlyError(e, 'change the testing mark'); }
    },
    // 7 Dec 2026: Directors only, and only an empty branch (lib deleteBranch)
    async removeBranch() {
      const id = this.form.id, name = this.branches.find(b => b.id === id)?.name || this.form.name;
      if (!(await askConfirm({ title: `Delete ${name}?`, message: 'The branch is removed for good. This cannot be undone. Its Google Drive folder and Google Sheet are not touched.', confirmText: 'Delete branch', danger: true }))) return;
      this.busy = true; this.formError = '';
      try {
        const why = await deleteBranch(useSession(), id);
        if (why) this.formError = why;
        else { this.form = null; this.pay = null; this.$router.replace({ query: {} }); await this.load(); toast(`${name} deleted.`); }
      } catch (e) { this.formError = friendlyError(e, 'delete the branch'); }
      this.busy = false;
    },
    startMove(p) { this.menu = null; this.mv = { p, to: '', busy: false, error: '' }; },
    // Adds the property to the chosen branch (lib saveBranch takes it out of this one in the same batch)
    async doMove() {
      const m = this.mv, to = this.branches.find(b => b.id === m.to);
      if (!to) return m.error = 'Choose a branch.';
      m.busy = true; m.error = '';
      try {
        const access = await saveBranch(useSession(), { ...copy(to), propertyIds: [...new Set([...to.propertyIds, m.p.id])] }, { all: this.branches });
        this.branches = (await loadBranches(true)).filter(b => !this.isBD || (useSession().branches || []).includes(b.id));
        this.form.propertyIds = this.form.propertyIds.filter(x => x !== m.p.id);   // unsaved edits on this branch are kept
        toast(`${m.p.name} moved to ${to.name}.${accessText(access)}`);
        this.mv = null;
      } catch (e) { m.error = friendlyError(e, 'move the property'); m.busy = false; }
    },
    // Links tab (Directors): this branch's Sheet sync, or the old single-Sheet settings when they cover its state
    async loadSync() {
      const f = this.form;
      if (!this.isDirector || !f || f.isNew || this.sync?.id === f.id) return;
      this.sync = { id: f.id, loading: true };
      const [own, old] = await Promise.all([loadBranchSheet(f.id), loadSheetSettings()]);
      const st = (old?.states || []).map(normState);
      const legacy = !own?.scriptUrl && !!old?.scriptUrl && (!st.length || st.includes(normState(f.state)));
      if (this.form?.id !== f.id) return;
      this.sync = { id: f.id, loading: false, saved: own?.scriptUrl || '', legacy, scriptUrl: own?.scriptUrl || (legacy ? old.scriptUrl : ''), error: '', ok: '', busy: false, yearMade: null };
      if (legacy && !f.sheetLink && old.sheetUrl) f.sheetLink = old.sheetUrl;   // shown; saved with the branch
    },
    async saveSync(off) {
      const x = this.sync, f = this.form; x.error = ''; x.ok = ''; x.busy = true;
      try {
        await saveBranchSheet(useSession(), { id: f.id, state: f.state }, { scriptUrl: off ? '' : x.scriptUrl, sheetUrl: f.sheetLink });
        x.saved = off ? '' : x.scriptUrl.trim(); x.legacy = false; if (off) x.scriptUrl = '';
        x.ok = off ? 'Sheet sync turned off for this branch.' : 'Saved. The Maintenance page syncs this Sheet next time it opens.';
      } catch (e) { x.error = e.plain ? e.message : friendlyError(e, 'save the Sheet sync'); }
      x.busy = false;
    },
    async makeYear() {
      const x = this.sync; x.error = ''; x.busy = true;
      try { x.yearMade = await makeYearFile(x.saved, this.nextYear); } catch (e) { x.error = e.plain ? e.message : friendlyError(e, 'make the file'); }
      x.busy = false;
    },
    removeProp(id) { this.form.propertyIds = this.form.propertyIds.filter(x => x !== id); },
    // Name of the other (saved) branch a newly added property comes from
    movingFrom(id) { const b = this.branches.find(x => x.id !== this.form.id && x.propertyIds.includes(id)); return b ? b.name : ''; },
    propName(id) { const p = this.properties.find(x => x.id === id); return p ? p.name : id; },
    allIds(f) { return [...f.propertyIds, ...this.hidden]; },
    // Branch list: the first property names, then "+N more" (24 Nov 2026)
    propSummary(b) {
      const names = b.propertyIds.map(id => this.properties.find(p => p.id === id)?.name).filter(Boolean);
      if (!b.propertyIds.length) return 'No properties yet';
      const more = b.propertyIds.length - Math.min(names.length, 3);
      return names.slice(0, 3).join(', ') + (more > 0 ? ` +${more} more` : '');
    },
    staffIn(id) { return this.users.filter(u => u.active !== false && Array.isArray(u.branches) && u.branches.includes(id)).sort((a, b) => (a.displayName || '').localeCompare(b.displayName || '')); },
    async load() {
      this.loading = true; this.error = '';
      loadTesting().then(ids => { this.testingIds = ids; });
      try {
        const [branches, properties, users, driveStates] = await Promise.all([
          loadBranches(true), loadProperties().catch(() => []),
          getDocs(collection(db, 'users')).then(s => s.docs.map(d => ({ id: d.id, ...d.data() }))).catch(() => []),
          loadDriveStates().catch(() => ({}))
        ]);
        loadQrFlags().then(f => { this.qrFlags = f; }).catch(() => {});   // 2 Dec 2026: the QR column (needs rules Draft 1.33)
        Object.assign(this, { branches: this.isBD ? branches.filter(b => (useSession().branches || []).includes(b.id)) : branches, properties, users, driveStates });   // Branch Directors: their own branches only (24 Nov 2026)
        if (this.form && !this.form.isNew) { const b = branches.find(x => x.id === this.form.id); this.form = b ? this.editable(b) : null; }
      } catch (e) { this.error = friendlyError(e, 'load the branches'); }
      this.loading = false;
    },
    // The open branch follows the address (?b=id, ?b=new), so Back and refresh work
    fromRoute() {
      const id = this.$route.query.b;
      if (!id) { this.form = null; this.pay = null; this.formError = ''; return; }
      if (id === 'new') { if (!this.form?.isNew && this.canEdit && !this.isBD) this.newForm(); return; }
      const b = this.branches.find(x => x.id === id);
      if (b && this.form?.id !== id) this.setForm(b);
    },
    back() { this.$router.push({ query: {} }); },
    open(b) { if (this.$route.query.b === b.id) this.setForm(b); else this.$router.push({ query: { b: b.id } }); },
    startNew() { this.$router.push({ query: { b: 'new' } }); },
    // The editable copy holds only the properties this person can see; the rest are `hidden` and added back on save (4 Dec 2026)
    editable(b) { const f = copy(b); f.propertyIds = f.propertyIds.filter(id => this.visibleIds.has(id)); return f; },
    setForm(b) { const same = this.form && this.form.id === b.id; this.form = this.editable(b); this.formError = ''; if (!same) { this.tab = 'details'; this.q = ''; } },
    newForm() { this.form = { id: newBranchId(), isNew: true, name: '', state: '', active: true, propertyIds: [], autoRoles: [], driveLink: '', sheetLink: '', links: [] }; this.formError = ''; this.tab = 'details'; this.q = ''; },
    async save() {
      const f = this.form, me = useSession();
      this.formError = branchProblem(f, this.branches);
      if (this.formError) { this.tab = /link/i.test(this.formError) ? 'links' : 'details'; return; }
      const pay = f.isNew ? null : this.changedPay(f.id);
      if (pay) { pay.error = this.payProblem(pay); if (pay.error) { this.tab = pay.error.startsWith('Cleaning prices') ? 'prices' : 'payment'; return; } }
      const moving = f.propertyIds.filter(id => this.branches.some(b => b.id !== f.id && b.propertyIds.includes(id)));
      // 7 Dec 2026: leaving a branch takes the property off staff accounts, so ask first
      const old = this.branches.find(b => b.id === f.id), kept = new Set([...f.propertyIds, ...this.hidden]);
      const out = new Set([...(old?.propertyIds || []).filter(id => !kept.has(id)), ...moving]).size;
      if (out && !(await askConfirm({ title: `Move ${out} ${out === 1 ? 'property' : 'properties'} out of a branch?`, message: 'Staff who have them lose access. Staff set to "always give all properties" of the new branch keep it.', confirmText: 'Save', danger: true }))) return;
      this.busy = true;
      try {
        const access = await saveBranch(me, f, { all: this.branches, isNew: !!f.isNew, hidden: this.hidden });
        const payOk = pay ? await this.savePay(pay) : true;
        toast(payOk ? `${f.name.trim()} saved.${moving.length ? ` ${moving.length} ${moving.length === 1 ? 'property' : 'properties'} moved here.` : ''}${accessText(access)}` : `Branch saved, but the payment settings were not. See the Payment tab.${accessText(access)}`);
        const id = f.id, keepTab = this.tab; this.form = null; await this.load();
        const b = this.branches.find(x => x.id === id);
        if (b) { this.setForm(b); this.tab = payOk ? keepTab : 'payment'; if (this.$route.query.b !== id) this.$router.replace({ query: { b: id } }); }
      } catch (e) { this.formError = friendlyError(e, 'save the branch'); }
      this.busy = false;
    },
    async seed() {
      this.busy = true; this.error = '';
      try {
        const made = await branchesFromStates(useSession(), { driveStates: this.driveStates, properties: this.properties, stateOf, shortState });
        toast(made.length ? `Created ${made.join(', ')}.` : 'Nothing to create.');
        await this.load();
      } catch (e) { this.error = friendlyError(e, 'create the branches'); }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.bm-roles { border: 0; padding: 0; margin: 0; min-width: 0; }
.bm-roles legend { padding: 0; }
.bm-roles .help { margin: 0; }
.bm-role-list { display: flex; flex-wrap: wrap; gap: 6px; padding: 8px 0; }
.bm-role { position: relative; display: inline-flex; align-items: center; gap: 6px; min-height: 30px; padding: 0 11px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 13px; cursor: pointer; user-select: none; }
.bm-role input { position: absolute; opacity: 0; width: 1px; height: 1px; }
.bm-role-tick { display: none; font-size: 12px; font-weight: 700; }
.bm-role.on { border-color: transparent; background: var(--accent-soft); color: var(--accent); }
.bm-role.on .bm-role-tick { display: inline; }
.bm-role:has(input:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }
.bm-role:has(input:disabled) { opacity: .6; cursor: default; }
@media (hover: hover) { .bm-role:not(.on):hover { background: var(--bg-soft, #f9fafb); } }
.bm-overview .bm-pill { white-space: nowrap; }
.bm-head-acts { display: flex; gap: 8px; flex-wrap: wrap; }
/* 2 Dec 2026: Payment tab */
.bm-pay { display: grid; gap: 22px; margin-top: 8px; align-content: start; }
.bm-pay-qr { display: grid; grid-template-columns: 170px minmax(0, 380px); gap: 20px; align-items: start; }
.bm-qr-side { display: grid; gap: 10px; align-content: start; }
.bm-qr-side .field { margin: 0; }
/* 7 Dec 2026: the QR and bank accounts as cards (mockup B); an account opens in a popup */
.bm-qr-note { margin: 0; }
.bm-accts { display: grid; gap: 12px; align-content: start; }
.bm-accts-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; flex-wrap: wrap; }
.bm-accts-head .help { margin: 2px 0 0; }
.bm-cards { display: flex; flex-wrap: wrap; gap: 14px; align-content: flex-start; align-items: flex-start; }
/* Every card the same size: a set height (stretching to the row made them run down the page), buttons at the bottom */
.bm-card { box-sizing: border-box; border: 1px solid var(--border); border-radius: 14px; padding: 12px 14px; display: flex; flex-direction: column; gap: 2px; flex: 0 1 290px; height: 156px; background: var(--surface); min-width: 0; overflow: hidden; }
.bm-card.main { border: 2px solid var(--accent); padding: 11px 13px; }
.bm-card-top { display: flex; align-items: center; gap: 8px; }
.bm-card-top .bm-card-bank { flex: 1; min-width: 0; }
/* Bank logo (or the bank's first letters) */
.bm-logo { flex: none; width: 28px; height: 28px; padding: 0; box-sizing: border-box; border-radius: 7px; border: 1px solid var(--border); background: #fff; display: flex; align-items: center; justify-content: center; overflow: hidden; }
.bm-logo img { display: block; max-width: 100%; max-height: 100%; width: auto; height: auto; object-fit: contain; }   /* the whole logo, never cropped */
.bm-logo.none { background: var(--chip); color: var(--text-2); font-size: 11px; font-weight: 700; }
.bm-logo.big { width: 56px; height: 56px; padding: 0; border-radius: 10px; }
.bm-logo.big.none { font-size: 16px; }
.bm-ae-logo { display: flex; align-items: center; gap: 12px; }
.bm-card-bank { font-weight: 700; font-size: 14px; overflow-wrap: anywhere; }
.bm-card-main { font-size: 11.5px; font-weight: 600; background: var(--accent-soft); color: var(--accent); padding: 2px 8px; border-radius: 99px; white-space: nowrap; }
.bm-card-top .link { font-size: 12.5px; white-space: nowrap; }
.bm-card-no { font-size: 16px; font-weight: 600; letter-spacing: .03em; margin-top: 2px; overflow-wrap: anywhere; }
.bm-card-name { font-size: 13px; overflow-wrap: anywhere; }
.bm-card-acts { display: flex; align-items: center; gap: 12px; margin-top: auto; padding-top: 8px; }
.bm-card-tag { font-size: 11px; text-transform: uppercase; letter-spacing: .05em; }
.bm-card-none { display: flex; align-items: center; justify-content: center; text-align: center; border-style: dashed; font-size: 14px; min-height: 120px; }
.bm-qr-card { display: grid; grid-template-columns: 84px minmax(0, 1fr); gap: 12px; align-items: center; }
.bm-qr-card .bm-qr-box { width: 84px; height: 112px; padding: 4px; border-radius: 10px; }
.bm-qr-card .bm-qr-box.empty { padding: 8px; font-size: 12px; }
.bm-qr-card .bm-qr-acts { flex-wrap: wrap; gap: 6px; margin-top: 4px; }
.bm-qr-card .bm-card-bank { font-size: 14px; }
.bm-qr-card .bm-qr-side { gap: 4px; }
.bm-ae { max-width: 440px; }
/* Tall box (most bank QRs are posters); the picture always fits inside it, never cropped */
.bm-qr-box { box-sizing: border-box; width: 170px; height: 230px; border: 1px solid var(--border); border-radius: 12px; background: #fff;
  display: flex; align-items: center; justify-content: center; padding: 8px; overflow: hidden; }
.bm-qr-box.empty { background: var(--chip); border-style: dashed; padding: 16px; text-align: center; font-size: 13px; }
.bm-qr-box img { display: block; max-width: 100%; max-height: 100%; width: auto; height: auto; object-fit: contain; cursor: zoom-in; }
.bm-qr-full { position: fixed; inset: 0; z-index: 1000; background: rgba(0, 0, 0, .7); display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 14px; padding: 24px; cursor: zoom-out; }
.bm-qr-full img { max-width: min(520px, 100%); max-height: calc(100vh - 110px); object-fit: contain; background: #fff; border-radius: 12px; padding: 10px; }
.bm-qr-acts { display: flex; align-items: center; gap: 12px; }
.bm-file { position: relative; overflow: hidden; cursor: pointer; }
.bm-file input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
/* RM box (inside the price boxes; no arrows) */
.bm-rm { display: flex; align-items: center; height: 34px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface, #fff);
  overflow: hidden; font-size: 13px; cursor: text; }
.bm-rm:focus-within { border-color: var(--accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 18%, transparent); }
.bm-rm span { padding: 0 2px 0 9px; color: var(--text-2, #888); font-size: 12px; font-weight: 600; }
.bm-rm input { flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: transparent; text-align: right;
  padding: 0 9px 0 4px; font: inherit; font-variant-numeric: tabular-nums; -moz-appearance: textfield; appearance: textfield; }
.bm-rm input::placeholder { color: var(--text-2, #9ca3af); opacity: .75; }
.bm-rm input::-webkit-outer-spin-button, .bm-rm input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
.bm-rm:has(input:disabled) { background: var(--bg-soft, #f6f6f6); cursor: default; }
/* Cleaning prices tab (7 Dec 2026): price groups, closed at first */
.pg-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; flex-wrap: wrap; margin: 4px 0 14px; }
.pg-none { font-size: 13px; margin: 0 0 12px; }
/* not .pg: app.css uses that for pager buttons (2rem tall) */
.pgc { border: 1px solid var(--border); border-radius: 12px; background: var(--surface, #fff); overflow: hidden; margin-bottom: 10px; }
.pg-loose { border-style: dashed; }
.pg-h { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 10px 14px; min-height: 58px; box-sizing: border-box; }
.pg-h.open { background: var(--bg-soft, #f9fafb); border-bottom: 1px solid var(--border); }
@media (hover: hover) { .pg-h:not(.open):hover { background: var(--bg-soft, #fafafa); } }
.pg-chev { width: 30px; height: 30px; flex: none; display: grid; place-items: center; border: 1px solid var(--border); border-radius: 8px;
  background: var(--surface, #fff); color: var(--text); cursor: pointer; transition: transform .15s; }
.pg-chev.on { transform: rotate(90deg); }
.pg-title { border: 0; background: none; padding: 4px 0; font: inherit; font-size: 15px; font-weight: 700; color: var(--text); text-align: left; cursor: pointer; }
.pg-name { width: 260px; max-width: 100%; height: 34px; font-weight: 700; }
.pg-sub { font-size: 13px; }
.pg-ownct { font-size: 12px; font-weight: 600; color: #c2410c; background: #fff7ed; border: 1px solid #fed7aa; border-radius: 999px; padding: 1px 8px; }
.pg-fill { flex: 1; align-self: stretch; min-width: 8px; cursor: pointer; }
.pg-foot .pg-fill { cursor: default; }
.pg-gl { font-size: 13px; }
.pg-big { width: 120px; height: 40px; }
.pg-big input { font-size: 16px; font-weight: 700; }
.pg-rows { display: grid; grid-template-columns: repeat(auto-fill, minmax(380px, 1fr)); }
.pg-row { display: flex; align-items: center; gap: 10px; padding: 7px 10px 7px 14px; min-height: 52px; box-sizing: border-box;
  box-shadow: 1px 1px 0 var(--line); font-size: 14px; }
.pg-row.own { background: #fffaf5; box-shadow: inset 3px 0 0 #ea580c, 1px 1px 0 var(--line); }
.pg-tn { flex: 1; min-width: 0; display: grid; gap: 1px; }
.pg-tn b { font-weight: 600; line-height: 1.3; overflow-wrap: anywhere; }
.pg-tn small { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; font-size: 12px; color: var(--text-2, #6b7280); }
.pg-tn em { font-style: normal; font-weight: 600; color: #c2410c; }
.pg-dot { opacity: .6; }
.pg-was { font-size: 12.5px; color: var(--text-2, #9ca3af); font-variant-numeric: tabular-nums; white-space: nowrap; }
.pg-rm { flex: none; width: 104px; }
.pg-rm.own { border-color: #fdba74; background: #fff7ed; }
.pg-undo, .pg-x { width: 30px; height: 30px; flex: none; display: grid; place-items: center; border-radius: 8px; font-size: 16px; line-height: 1; cursor: pointer; }
.pg-undo { border: 1px solid #fed7aa; background: var(--surface, #fff); color: #c2410c; }
.pg-undo:hover { background: #ffedd5; }
.pg-undo-sp { width: 30px; flex: none; }
.pg-x { border: 0; background: transparent; color: var(--text-2, #9ca3af); font-size: 18px; }
.pg-x:hover { background: #fee2e2; color: #b91c1c; }
.pg-empty { margin: 0; padding: 12px 14px; font-size: 13px; }
.pg-foot { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 10px 14px; border-top: 1px solid var(--line); }
.pg-add { height: 34px; padding: 0 12px; border-radius: 8px; border: 1px dashed var(--accent); background: var(--surface, #fff); color: var(--accent);
  font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
.pg-pick { margin: 0 14px 14px; max-width: 620px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface, #fff);
  box-shadow: 0 8px 24px rgba(0, 0, 0, .08); padding: 10px; display: grid; gap: 8px; }
.pg-pick-top { display: flex; gap: 8px; }
.pg-pick-top .input { flex: 1; height: 36px; }
.pg-opts { display: grid; gap: 2px; max-height: 260px; overflow-y: auto; }
.pg-opt { display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 10px; border: 0; border-radius: 8px; background: none;
  font: inherit; font-size: 14px; text-align: left; color: var(--text); cursor: pointer; }
.pg-opt:hover { background: #fff7ed; }
.pg-opt b { font-weight: 500; }
.pg-opt span { font-size: 12.5px; }
.pg-opt small { margin-left: auto; font-size: 12px; color: var(--text-2, #6b7280); white-space: nowrap; }
.pg-mv { flex: none; width: auto; max-width: 200px; height: 34px; font-size: 13px; }
.bm-pay-by { margin: 12px 0 0; }
@media (max-width: 760px) { .bm-pay-qr { grid-template-columns: 1fr; } }
.bm-setup { max-width: 640px; display: grid; gap: 10px; justify-items: start; }
.bm-setup h2 { margin: 0; font-size: 16px; }
.bm-setup .help { margin: 0; }
/* 23 Nov 2026: mockup B (tabs). No sideways scroll: every column may shrink. */
.bm-name { font-weight: 600; font-size: 13px; display: flex; align-items: center; gap: 8px; min-width: 0; }
.bm-arch { background: var(--chip); color: var(--muted); margin-left: 8px; }
.bm-info { display: inline-grid; place-items: center; width: 40px; height: 40px; padding: 0; border-radius: 50%; color: var(--accent); }
.bm-tool-acts { display: flex; align-items: center; gap: 8px; }
.bm-toolbar { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 12px; font-size: 13px; }
.bm-skcol { display: grid; gap: 10px; }
/* 23 Nov 2026 (Khairul): same back link as Issues ("← All tickets") */
.bm-back { display: inline-block; margin-bottom: 8px; font-size: 13px; font-weight: 600; color: var(--accent); text-decoration: none; }
.bm-back:hover { text-decoration: underline; }
.bm-overview { padding: 0; overflow-x: auto; }
.bm-row { cursor: pointer; }
@media (hover: hover) { .bm-row:hover td { background: var(--accent-soft); } }
.bm-row.off td { color: var(--muted); }
.bm-table .num { text-align: right; width: 1%; white-space: nowrap; }
.bm-cell-name { display: inline-flex; align-items: center; gap: 10px; }
.bm-av { width: 48px; height: 48px; border-radius: 12px; display: grid; place-items: center; flex: none; font-weight: 700; font-size: 16px; background: var(--accent-soft); color: var(--accent); }
.bm-av.sm { width: 32px; height: 32px; border-radius: 9px; font-size: 12px; }
.bm-av.md { width: 40px; height: 40px; border-radius: 11px; font-size: 13px; }
.bm-name-col { display: grid; gap: 3px; min-width: 0; }
.bm-sub { font-size: 12.5px; color: var(--muted); max-width: 420px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bm-faces { display: inline-flex; align-items: center; }
.bm-face { width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; font-size: 10.5px; font-weight: 700; background: var(--accent-soft); color: var(--accent); border: 2px solid var(--surface); margin-left: -6px; }
.bm-face:first-child { margin-left: 0; }
.bm-face.more { background: var(--chip, #f3f4f6); color: var(--text-2); }
.bm-overview .bm-table td { padding-top: 14px; padding-bottom: 14px; }
.bm-pill { display: inline-block; padding: 2px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; background: var(--chip, #f3f4f6); color: var(--text-2); }
.bm-meta { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 6px; font-size: 13px; }
.bm-ti { flex: none; }
.bm-tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-top: 8px; }
.bm-tile { display: flex; align-items: flex-start; gap: 12px; text-align: left; padding: 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); font: inherit; cursor: pointer; min-width: 0; transition: border-color .15s, box-shadow .15s; }
@media (hover: hover) { .bm-tile:hover { border-color: var(--accent); box-shadow: 0 2px 8px rgba(0,0,0,.05); } }
.bm-tile > span:last-child { display: grid; min-width: 0; }
.bm-tile-ico { width: 38px; height: 38px; border-radius: 10px; display: grid; place-items: center; flex: none; }
.bm-tile-ico { background: var(--chip, #f3f4f6); color: var(--text-2); }   /* 23 Nov 2026 (Khairul): plain, not coloured */
@media (hover: hover) { .bm-tile:hover .bm-tile-ico { color: var(--accent); } }
.bm-tile-k { font-size: 12px; color: var(--muted); }
.bm-tile-v { font-size: 18px; overflow-wrap: anywhere; line-height: 1.25; }
.bm-tile-v.txt { font-size: 14px; }   /* a folder name wraps instead of being cut off */
.bm-detail { padding: 0; min-width: 0; overflow: visible; }
.bm-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; padding: 22px 24px 0; }
.bm-title { display: flex; align-items: center; gap: 14px; min-width: 0; }
.bm-title h2 { margin: 0; font-size: 22px; }
.bm-state { font-size: 13px; margin-top: 4px; }
.bm-switch { display: inline-flex; align-items: center; gap: 10px; font-size: 13px; cursor: pointer; user-select: none; }
.bm-switch.dis { cursor: default; opacity: .7; }
.bm-switch input { position: absolute; opacity: 0; pointer-events: none; }
.bm-switch i { width: 38px; height: 22px; border-radius: 999px; background: var(--border); position: relative; transition: background .15s; }
.bm-switch i::after { content: ''; position: absolute; left: 3px; top: 3px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: left .15s; box-shadow: 0 1px 2px rgba(0,0,0,.2); }
.bm-switch input:checked + i { background: var(--accent); }
.bm-switch input:checked + i::after { left: 19px; }
.bm-switch input:focus-visible + i { outline: 2px solid var(--accent); outline-offset: 2px; }
.bm-tabs { display: flex; gap: 24px; padding: 0 24px; margin-top: 18px; border-bottom: 1px solid var(--border); overflow-x: auto; overflow-y: hidden; scrollbar-width: none; }
.bm-tabs::-webkit-scrollbar { display: none; }
.bm-tab { background: none; border: 0; border-bottom: 2px solid transparent; padding: 12px 0; font: inherit; font-weight: 600; color: var(--text-2); cursor: pointer; white-space: nowrap; display: inline-flex; align-items: center; gap: 7px; }
@media (hover: hover) { .bm-tab:hover { color: var(--text); } }
.bm-tab.on { color: var(--accent); border-bottom-color: var(--accent); }
.bm-cnt { display: inline-block; margin-left: 6px; padding: 1px 8px; border-radius: 999px; background: var(--chip, #f3f4f6); color: var(--text-2); font-size: 12px; font-weight: 600; }
.bm-body { padding: 18px 24px; display: grid; gap: 12px; min-height: 260px; align-content: start; }
.bm-body > * { min-width: 0; }
.bm-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 20px; align-items: end; }
.bm-grid .field { margin: 0; }
.bm-stack { display: grid; gap: 12px; max-width: 720px; }
.bm-stack .field { margin: 0; }
.bm-full { grid-column: 1 / -1; margin: 0; }
.bm-pick { display: block; width: 100%; }
.bm-pick :deep(.op-btn) { width: 100%; max-width: 100%; min-height: 42px; overflow: hidden; }
.bm-pick :deep(.op-val) { max-width: none; min-width: 0; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bm-bar { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.bm-search { max-width: 320px; flex: 1; min-width: 180px; }
.bm-add :deep(.op-btn) { font-weight: 600; min-height: 40px; }
.bm-add :deep(.op-val) { max-width: none; color: var(--text); }
.bm-add :deep(.op-pop) { right: 0; left: auto; min-width: 360px; max-width: 440px; }
.bm-table td, .bm-table th { padding: 11px 14px; }
.bm-table .strong { font-weight: 600; }
.bm-code { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 12px; background: var(--chip, #f3f4f6); padding: 2px 7px; border-radius: 6px; }
.bm-move { margin-left: 8px; background: var(--amber-soft); color: var(--amber); font-weight: 600; }
.bm-sync { display: grid; gap: 10px; max-width: 720px; padding: 16px; border: 1px solid var(--border); border-radius: 12px; margin-top: 4px; }
.bm-sync .help, .bm-sync .notice { margin: 0; }
.bm-sync .field { margin: 0; }
.bm-sync-head { display: flex; align-items: center; gap: 10px; font-size: 15px; }
.bm-pill.on { background: var(--green-soft); color: var(--green); }
.bm-pill.warn { background: var(--amber-soft); color: var(--amber); }
.bm-sync-acts { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.bm-dots { display: inline-grid; place-items: center; width: 32px; height: 32px; padding: 0; border: 1px solid transparent; border-radius: 8px; background: none; color: var(--text-2); cursor: pointer; }
.bm-dots:hover, .bm-dots[aria-expanded="true"] { background: var(--accent-soft); color: var(--accent); }
.bm-menu-back { position: fixed; inset: 0; z-index: 30; }
.bm-menu { position: fixed; z-index: 31; width: 220px; display: grid; padding: 6px; background: var(--surface); border: 1px solid var(--border); border-radius: 10px; box-shadow: 0 8px 24px rgba(0,0,0,.12); }
.bm-menu button { text-align: left; background: none; border: 0; padding: 9px 12px; border-radius: 8px; font: inherit; font-size: 14px; color: var(--text); cursor: pointer; }
.bm-menu button:hover:not(:disabled) { background: var(--accent-soft); color: var(--accent); }
.bm-menu button.rm { color: var(--danger); }
.bm-menu button.rm:hover { background: color-mix(in srgb, var(--danger) 10%, transparent); color: var(--danger); }
.bm-menu button:disabled { opacity: .55; cursor: default; }
.bm-mv { max-width: 480px; }
.bm-rmcell { text-align: right; width: 1%; white-space: nowrap; }
.bm-none { margin: 6px 0; }
.bm-url { display: flex; align-items: center; gap: 10px; }
.bm-url .input { flex: 1; min-width: 0; }
.bm-open { white-space: nowrap; font-size: 13px; font-weight: 600; color: var(--accent); }
.bm-links { display: grid; gap: 8px; justify-items: start; margin-top: 6px; max-width: 720px; }
.bm-k { font-size: 14px; color: var(--text-2); }
.bm-link { display: grid; grid-template-columns: minmax(160px, .8fr) minmax(0, 1.6fr) auto; gap: 10px; align-items: center; width: 100%; }
.rm { color: var(--danger); }
.bm-foot { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 14px 24px; border-top: 1px solid var(--border); }
.bm-foot-btns { display: flex; gap: 8px; margin-left: auto; }
.bm-upd { font-size: 13px; }
.bm-empty { min-height: 200px; display: grid; place-items: center; padding: 24px; }
/* Animations (23 Nov 2026, Khairul). Off for people who ask their device for less motion. */
@keyframes bm-rise { from { opacity: 0; transform: translateY(8px); } }
@keyframes bm-fade { from { opacity: 0; } }
.bm-enter { animation: bm-rise .28s cubic-bezier(.2,.7,.3,1) backwards; }
.bm-overview { animation: bm-rise .28s cubic-bezier(.2,.7,.3,1) both; }
.bm-row { animation: bm-rise .3s cubic-bezier(.2,.7,.3,1) both; }
.bm-row td { transition: background-color .15s; }
.bm-pane { animation: bm-fade .22s ease-out backwards, bm-rise .22s cubic-bezier(.2,.7,.3,1) backwards; }
.bm-tile { animation: bm-rise .3s cubic-bezier(.2,.7,.3,1) both; }
@media (hover: hover) { .bm-tile:hover { transform: translateY(-2px); } }
.bm-tile { transition: border-color .15s, box-shadow .15s, transform .15s; }
.bm-tab { position: relative; border-bottom-color: transparent !important; transition: color .15s; }
.bm-tab::after { content: ''; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; background: var(--accent); transform: scaleX(0); transition: transform .22s cubic-bezier(.2,.7,.3,1); }
.bm-tab.on::after { transform: scaleX(1); }
.bm-tab .bm-ti { transition: transform .2s; }
@media (hover: hover) { .bm-tab:hover .bm-ti { transform: translateY(-1px); } }
.bm-menu { animation: bm-pop .14s ease-out both; transform-origin: top right; }
@keyframes bm-pop { from { opacity: 0; transform: translateY(-4px) scale(.97); } }
.bm-dots svg { transition: transform .15s; }
.bm-dots[aria-expanded="true"] svg { transform: rotate(90deg); }
.bm-back { transition: transform .15s; }
@media (hover: hover) { .bm-back:hover { transform: translateX(-2px); } }
@media (prefers-reduced-motion: reduce) {
  .bm-enter, .bm-overview, .bm-row, .bm-pane, .bm-tile, .bm-menu { animation: none; }
  .bm-tile:hover, .bm-back:hover, .bm-tab:hover .bm-ti { transform: none; }
  .bm-tab::after { transition: none; }
}
/* 3 Dec 2026 (Khairul): phones */
.bm-m-head, .bm-m-line { display: flex; align-items: center; gap: 10px; }
.bm-m-line { justify-content: space-between; }
.bm-m-name { display: grid; gap: 2px; min-width: 0; }
.bm-m-pills { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
@media (max-width: 600px) {
  .bm-top { padding: 14px 14px 0; align-items: center; }
  .bm-title { gap: 10px; }
  .bm-title h2 { font-size: 17px; overflow-wrap: anywhere; }
  .bm-title .bm-av { width: 40px; height: 40px; font-size: 13px; }
  .bm-switch { flex: none; }
  .bm-tabs { gap: 18px; padding: 0 14px; margin-top: 10px; }
  .bm-body { padding: 14px; }
  .bm-pane { animation: none; }   /* the swipe already moves it; fading in again would flash */
  .bm-tile { padding: 10px; gap: 8px; }
  .bm-tile-ico { width: 32px; height: 32px; }
  .bm-bar { flex-direction: column; align-items: stretch; }
  .bm-search { max-width: none; width: 100%; flex: none; }
  .bm-add { width: 100%; }
  .bm-add :deep(.op-btn) { width: 100%; max-width: 100%; justify-content: center; }
  .bm-add :deep(.op-pop) { min-width: 0; width: 100%; max-width: 100%; left: 0; }
  .bm-dots { flex: none; width: 40px; height: 40px; }
  .bm-menu-back { background: rgba(0, 0, 0, .35); z-index: 1000; }
  .bm-menu { z-index: 1001; top: auto !important; left: 0 !important; right: 0; bottom: 0; width: auto; border-radius: 16px 16px 0 0; padding: 10px 10px max(14px, env(safe-area-inset-bottom, 0px)); }
  .bm-menu button { padding: 14px 12px; font-size: 15px; }
  .bm-link { border: 1px solid var(--border); border-radius: 12px; padding: 10px; justify-items: stretch; }
  .bm-link .rm { justify-self: start; }
  .bm-sync { padding: 12px; }
  .bm-sync-acts .btn-primary { flex: 1 1 100%; }
  .bm-qr-box { justify-self: center; }
  .bm-rm { height: 40px; }
  .pg-h { padding: 10px 12px; gap: 8px 10px; }
  .pg-gl { display: none; }
  .pg-loose .pg-gl { display: block; flex-basis: 100%; font-size: 12px; }
  .pg-name { width: 100%; order: 5; }
  .pg-rows { grid-template-columns: minmax(0, 1fr); }
  .pg-row { padding: 8px 8px 8px 12px; gap: 8px; }
  .pg-was { display: none; }
  .pg-rm { width: 96px; }
  .pg-pick { margin: 0 10px 12px; }
  .pg-mv { max-width: 150px; height: 40px; }
  /* Save and Cancel stay at the bottom of the screen */
  .bm-foot { position: sticky; bottom: 0; z-index: 4; flex-direction: column; align-items: stretch; gap: 6px; background: var(--surface); border-radius: 0 0 12px 12px; padding: 10px 14px max(10px, env(safe-area-inset-bottom, 0px)); }
  .bm-upd { font-size: 12px; text-align: center; }
  .bm-upd:empty { display: none; }
  .bm-foot-btns { margin-left: 0; }
  .bm-foot-btns .btn { flex: 1 1 0; min-height: 42px; }
}
@media (max-width: 900px) { .bm-tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } .bm-grid, .bm-link { grid-template-columns: minmax(0, 1fr); } }
.bm-tms { margin: 1rem 0 0.5rem; display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; }
.bm-tms .help { margin: 0; }
.tr-back { z-index: 80; align-items: center; padding-top: 1rem; }
.tr { max-width: 38rem; }
.tr-body { max-height: 60vh; overflow-y: auto; }
.tr details { border: 1px solid var(--border); border-radius: 10px; margin-bottom: 0.5rem; padding: 0 0.875rem; }
.tr summary { display: flex; align-items: center; gap: 0.5rem; padding: 0.75rem 0; cursor: pointer; }
.tr-n { margin-left: auto; background: var(--chip); border-radius: 999px; padding: 0 0.625rem; font-size: 0.8125rem; }
.tr-group { font-size: 0.75rem; font-weight: 700; color: var(--muted); padding: 0.625rem 0 0.25rem; }
.tr-row { display: flex; align-items: center; gap: 0.75rem; padding: 0.375rem 0; border-top: 1px solid var(--border); font-size: 0.875rem; }
.tr-id { flex: none; width: 4.5rem; color: var(--muted); font-size: 0.8125rem; }
.tr-main { flex: 1; min-width: 0; display: flex; align-items: baseline; gap: 0.5rem; }
.tr-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
