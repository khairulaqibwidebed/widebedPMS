<template>
  <main class="content soft-page">
    <div class="page-head">
      <div><h1>Applications</h1><div class="sub">Job applications from the public form and from Fillout. Only HR and Directors see them.</div></div>
      <div class="ap-head-btns">
        <button class="btn btn-primary" type="button" @click="copyLink">Copy form link</button>
        <button class="btn" type="button" @click="settings = true">⚙ Settings</button>
      </div>
    </div>
    <div class="notice error" v-show="loadErr">{{ loadErr }}</div>

    <!-- 22 Dec 2026 (Khairul): the form, the emails and the Fillout import are behind one Settings popup -->
    <div class="modal-back" v-if="settings" @click.self="settings = false" v-esc="() => { settings = false }">
      <div class="modal ap-set" role="dialog" aria-label="Application settings">
        <div class="ap-set-head"><h2>Application settings</h2><button type="button" class="ap-x" aria-label="Close" @click="settings = false">×</button></div>
        <button type="button" class="ap-set-row" @click="goTo('/HR/applications/form')"><span><b>Edit the form</b><small>The questions people answer on the public form</small></span><span aria-hidden="true">›</span></button>
        <button type="button" class="ap-set-row" @click="goTo('/HR/applications/email')"><span><b>Email settings</b><small>The emails sent to HR and to applicants</small></span><span aria-hidden="true">›</span></button>
        <button type="button" class="ap-set-row" @click="settings = false; openImport()"><span><b>Import from Fillout</b><small>Bring in older applications from a Fillout file</small></span><span aria-hidden="true">›</span></button>
      </div>
    </div>

    <section class="card">
      <div class="list-tools">
        <div class="search-box">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          <input class="input" type="search" v-model="q" placeholder="Search name, position, phone or IC" aria-label="Search name, position, phone or IC">
        </div>
        <OptionPicker v-model="status" :options="statusOptions" label="Stage" />
        <OptionPicker v-model="position" :options="positionOptions" label="Position" />
        <OptionPicker v-model="month" :options="monthOptions" label="Month received" />
      </div>
      <div class="loading-bar" v-show="loading"></div>
      <Paged :items="shown" v-slot="{ pageRows }">
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Ref</th><th>Name</th><th>Position</th><th>Phone</th><th>Received</th><th>Stage</th></tr></thead>
            <tbody>
              <tr class="clickable m-row" v-for="a in pageRows" :key="a.id" tabindex="0" @click="open(a)" @keydown.enter="open(a)">
                <td>{{ a.ref }}</td>
                <td>{{ a.name }} <span class="pill grey" v-if="appliedBefore(a)" :title="whyText(a)">Applied before</span> <span class="pill red" v-if="rejectedBefore(a)" title="An earlier application from this person was rejected">Rejected before</span> <span class="pill red" v-if="missing(a).length">Files missing</span></td>
                <td>{{ a.position }}</td>
                <td>{{ a.phone }}</td>
                <td>{{ day(a.receivedAt) }}</td>
                <td><span class="pill" :class="st(a)[1]">{{ st(a)[0] }}</span></td>
                <td class="ct-m"><div class="mc-body">
                  <div class="mc-top"><span class="mc-title">{{ a.name }}</span><span class="mc-tags"><span class="pill" :class="st(a)[1]">{{ st(a)[0] }}</span></span></div>
                  <div class="mc-sub">{{ a.position }}</div>
                  <div class="mc-sub">{{ `${a.ref} · ${day(a.receivedAt)} · ${a.phone}` }}</div>
                  <div v-if="appliedBefore(a) || missing(a).length"><span class="pill grey" v-if="appliedBefore(a)">Applied before</span> <span class="pill red" v-if="rejectedBefore(a)">Rejected before</span> <span class="pill red" v-if="missing(a).length">Files missing</span></div>
                </div></td>
              </tr>
              <SkeletonRows v-if="loading && !list.length" table :cols="6" />
              <tr v-show="!loading && !shown.length"><td colspan="6" class="muted">{{ list.length ? 'Nothing matches.' : 'No applications yet.' }}</td></tr>
            </tbody>
          </table>
        </div>
      </Paged>
      <LoadOlder v-if="hasOlder" :busy="olderBusy" :text="`Newest ${list.length} applications loaded. Search and filters cover only these.`" :buttons="[{ key: 'more', label: 'Load older' }, { key: 'all', label: 'Load all' }]" @pick="loadOlder" />
    </section>

    <!-- One application: stage stepper on top, the person and files on the left, the answers (folded) on the right -->
    <div class="modal-back" v-if="sel" @click.self="close" v-esc="close">
      <div class="modal ap-modal" role="dialog" aria-label="Job application">
        <div class="ap-top">
          <h2>{{ sel.name ? `${sel.ref} · ${sel.name}` : sel.ref }}</h2>
          <button type="button" class="btn ap-print" @click="askPrint">Print / PDF</button>
          <button type="button" class="btn ap-reject" v-if="sel.status !== 'rejected'" :disabled="busy" @click="reject">Reject</button>
          <button type="button" class="btn" v-else :disabled="busy" @click="reopen">Reopen</button>
          <button type="button" class="ap-x" aria-label="Close" @click="close">×</button>
        </div>
        <div class="notice error" v-show="actErr">{{ actErr }}</div>
        <div class="ap-stages">
          <ol class="sa-steps" :style="{ gridTemplateColumns: `repeat(${stages.length}, minmax(0, 1fr))` }" aria-label="Stage">
            <li v-for="s in stages" :key="s.key" :class="s.state">
              <button type="button" class="sa-hit" :disabled="busy || s.state === 'stop'" :aria-current="s.state === 'now' ? 'step' : null" :title="s.state === 'now' || s.state === 'stop' ? '' : `Move to ${s.label}`" @click="pickStage(s.key)">
                <span class="dot">
                  <svg v-if="s.state === 'done'" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>
                  <svg v-else-if="s.state === 'stop'" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
                </span>
                <b>{{ s.label }}</b>
                <small v-if="s.sub">{{ s.sub }}</small>
                <small class="sa-reason" v-if="s.reason">{{ s.reason }}</small>
                <small v-if="s.mailed">Email sent to the applicant</small>
              </button>
              <button type="button" class="ap-sentbtn" v-if="s.mailed && sel.rejectEmailSent" @click="sentOpen = true">View sent email</button>
            </li>
          </ol>
        </div>

        <div class="ap-cols">
          <aside class="ap-left">
            <div class="ap-card ap-person">
              <div class="ap-who">
                <span class="ap-av" aria-hidden="true">{{ initials }}</span>
                <div><b>{{ sel.name || sel.ref }}</b><small>{{ [sel.position, day(sel.receivedAt) + (sel.source === 'fillout' ? ' (from Fillout)' : '')].filter(Boolean).join(' · ') }}</small></div>
              </div>
              <div class="kv" v-if="sel.phone"><span>Phone</span><span><a :href="'tel:' + sel.phone">{{ sel.phone }}</a></span></div>
              <div class="kv" v-if="sel.email"><span>Email</span><span class="ap-val"><a :href="'mailto:' + sel.email">{{ sel.email }}</a></span></div>
            </div>
            <div class="ap-before" v-if="appliedBefore(sel)">
              <b>Applied before</b>
              <div class="ap-prev" v-for="o in (matches.get(sel.id) || [])" :key="o.app.id">
                <button type="button" class="editlink" @click="open(o.app)">{{ `${o.app.ref} · ${day(o.app.receivedAt)}` }}</button>
                <span class="pill" :class="st(o.app)[1]">{{ st(o.app)[0] }}</span>
                <small>{{ `same ${o.why.join(' and ')}` }}</small>
                <p class="ap-prev-note" v-if="rejection(o.app)"><b>Rejected:</b> {{ rejection(o.app) }}</p>
                <p class="ap-prev-note" v-if="o.app.notes"><b>HR notes:</b> {{ o.app.notes }}</p>
              </div>
            </div>

            <div class="ap-card">
              <h3>Files</h3>
              <ul class="ap-files" v-if="sel.files && sel.files.length">
                <li v-for="(f, i) in sel.files" :key="i">
                  <span class="pill grey">{{ kindLabel(f.kind) }}</span><span class="ap-fname">{{ f.name }}</span>
                  <button type="button" class="editlink" v-if="f.id" @click="view(f)">Open</button>
                  <a class="editlink" v-else :href="f.sourceUrl" target="_blank" rel="noopener">Not copied yet (Fillout link)</a>
                </li>
              </ul>
              <p class="help" v-else>No files.</p>
              <div class="notice error" v-if="missing(sel).length">{{ 'The applicant did not upload: ' + missing(sel).join(', ') + '. The upload may have failed. You can ask them to send it.' }}</div>
            </div>

            <div class="ap-card">
              <h3>HR notes</h3>
              <textarea class="input ap-notes" v-model="notes" maxlength="4000" aria-label="HR notes" placeholder="e.g. Called on 10 Dec, can attend next week"></textarea>
              <button type="button" class="btn" :disabled="busy || notes === (sel.notes || '')" @click="keepNotes">Save notes</button>
            </div>
          </aside>

          <section class="ap-right" aria-label="Answers">
            <div class="ap-jumpbar">
              <button type="button" class="editlink ap-all" @click="toggleAll">{{ allOpen ? 'Collapse all' : 'Expand all' }}</button>
            </div>
            <div class="ap-sec" v-for="g in allSections" :key="g.id" :id="'sec-' + g.id" :class="{ open: isOpenSec(g.id) }">
              <button type="button" class="ap-sec-head" :aria-expanded="String(isOpenSec(g.id))" @click="toggleSec(g.id)">
                <span>{{ g.title }}</span><small>{{ g.count }}</small><i aria-hidden="true">▾</i>
              </button>
              <div class="ap-sec-body" v-if="isOpenSec(g.id)">
                <template v-if="g.history">
                  <p class="help" v-if="!(sel.history || []).length">No stage changes yet.</p>
                  <div class="kv" v-for="(h, i) in [...(sel.history || [])].reverse()" :key="i"><span>{{ when(h.at) }}</span><span>{{ `${(statuses[h.status] || [h.status])[0]} by ${h.byName || 'someone'}` + (h.reason ? ` · ${h.reason}${h.reasonNote ? ': ' + h.reasonNote : ''}` : '') }}</span></div>
                </template>
                <template v-else>
                  <div class="kv" v-for="r in g.rows" :key="r.id"><span>{{ r.label }}</span><span class="ap-val" :class="{ short: r.type === 'yesno' || r.type === 'check' }">{{ r.value || '-' }}</span></div>
                  <template v-for="t in g.tables" :key="t.id">
                    <h4 v-if="g.tables.length > 1 || g.rows.length">{{ t.label }}</h4>
                    <div class="ap-scroll" v-if="t.rows.length">
                      <table class="ap-table">
                        <thead><tr><th v-for="c in t.columns" :key="c.id">{{ c.label }}</th></tr></thead>
                        <tbody><tr v-for="(r, i) in t.rows" :key="i"><td v-for="c in t.columns" :key="c.id">{{ r[c.id] || '-' }}</td></tr></tbody>
                      </table>
                    </div>
                    <p class="help ap-hint" v-if="t.rows.length && t.columns.length > 4">Scroll sideways inside the table to see every column.</p>
                    <p class="help" v-else-if="!t.rows.length">Nothing given.</p>
                  </template>
                </template>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>

    <!-- Reject: why -->
    <div class="modal-back ap-rj-back" v-if="rej" ref="rjBack" @click.self="rejClose" v-esc="rejClose">
      <div class="modal ap-rej ap-rj" :class="{ wide: rej.step > 1 }" role="dialog" aria-label="Reject this application">
        <div class="ap-rj-head">
          <h2>{{ rej.step === 3 ? 'Email not sent' : rej.step === 2 ? 'Email the applicant' : 'Reject this application?' }}</h2>
          <p class="help" v-if="rej.step === 3">{{ `${sel.ref} is rejected · ${sel.name || sel.ref}` }}</p>
          <p class="help" v-else-if="rej.step === 2">{{ `Step 2 of 2 · ${sel.name || sel.ref} · ${rej.reason}` }}</p>
          <p class="help" v-else>{{ canEmail ? 'Step 1 of 2 · The rejection' : 'You can reopen it later.' }}</p>
          <div class="ap-rj-steps" v-if="canEmail" aria-hidden="true"><i class="on"></i><i :class="{ on: rej.step > 1 }"></i></div>
        </div>
        <div class="ap-rj-form" v-if="rej.step === 1">
          <div class="ap-rj-who">
            <span class="ap-av" aria-hidden="true">{{ initials }}</span>
            <div><b>{{ sel.name || sel.ref }}</b><small>{{ [sel.ref, sel.position, st(sel)[0]].filter(Boolean).join(' · ') }}</small></div>
          </div>
          <div class="field"><label for="rj-why" class="req">Reason</label>
            <OptionPicker v-model="rej.reason" :options="rejReasons" label="Reason" placeholder="Choose a reason" @update:model-value="rej.err = ''" />
          </div>
          <div class="field ap-rj-note"><label for="rj-note" :class="{ req: rej.reason === 'Other' }">Note <span>{{ rej.reason === 'Other' ? '(only HR sees it)' : '(optional, only HR sees it)' }}</span></label>
            <textarea id="rj-note" class="input" v-model="rej.note" maxlength="300" placeholder="Anything HR should remember" @input="rej.err = ''"></textarea>
          </div>
          <template v-if="!canEmail">
            <p class="help" v-if="sel.email">The rejection email is switched off in Email settings.</p>
            <p class="help" v-else>This applicant gave no email address, so no email can be sent.</p>
          </template>
        </div>
        <div class="notice error ap-rj-err" v-if="rej.step === 3" role="alert">{{ rej.err }}</div>
        <div class="ap-rj-mail" v-if="rej.step > 1">
          <div class="ap-rj-bar">
            <button type="button" class="btn btn-sm" v-if="!rej.edit" :disabled="rej.busy" @click="rejEdit">Edit for this applicant</button>
            <button type="button" class="btn btn-sm" v-else :disabled="rej.busy" @click="rejReset">Reset to template</button>
            <span class="ap-rj-only" v-if="rej.edit">Only for this applicant</span>
            <router-link v-else-if="rej.step === 2" to="/HR/applications/email">Edit the template</router-link>
          </div>
          <template v-if="rej.edit">
            <div class="field"><label for="rj-subject">Subject</label>
              <input id="rj-subject" class="input" v-model="rej.subject" :maxlength="limits.subject" :disabled="rej.busy" @input="rejTyped">
            </div>
            <div class="field"><label for="rj-body">Message</label>
              <textarea id="rj-body" class="input ap-rj-text" v-model="rej.body" :maxlength="limits.body" :disabled="rej.busy" @input="rejTyped"></textarea>
            </div>
            <p class="help" v-if="emailSettings && emailSettings.signature">The signature card is added below the message.</p>
          </template>
          <div class="ap-rj-letter" v-else>
            <dl>
              <dt>From</dt><dd>hr@widebed.com</dd>
              <dt>To</dt><dd>{{ sel.email }}</dd>
              <dt>Subject</dt><dd><b>{{ mailPreview.subject }}</b></dd>
            </dl>
            <MailPreview :html="mailPreviewHtml" />
          </div>
        </div>
        <div class="notice error ap-rj-err" v-if="rej.err && rej.step < 3" role="alert">{{ rej.err }}</div>
        <!-- Imported applications: not emailing is the main button, so old applicants don't get a surprise -->
        <div class="modal-foot" v-if="rej.step === 2">
          <button type="button" class="btn ap-rj-backbtn" :disabled="rej.busy" @click="rejStep(1)">Back</button>
          <button type="button" class="btn" :class="{ 'btn-danger': sel.source !== 'form' }" :disabled="rej.busy" @click="confirmReject(false)">Reject without email</button>
          <button type="button" class="btn" :class="{ 'btn-danger': sel.source === 'form' }" :disabled="rej.busy" @click="confirmReject(true)">{{ rej.busy ? 'Sending…' : 'Reject and send email' }}</button>
        </div>
        <div class="modal-foot" v-else-if="rej.step === 3">
          <button type="button" class="btn" :disabled="rej.busy" @click="rejClose">Close</button>
          <button type="button" class="btn btn-danger" :disabled="rej.busy" @click="sendAgain">{{ rej.busy ? 'Sending…' : 'Try sending again' }}</button>
        </div>
        <div class="modal-foot" v-else>
          <button type="button" class="btn" @click="rejClose">Cancel</button>
          <button type="button" class="btn btn-danger" @click="canEmail ? rejStep(2) : confirmReject(false)">{{ canEmail ? 'Next: email' : 'Reject' }}</button>
        </div>
      </div>
    </div>

    <!-- What the applicant was sent -->
    <div class="modal-back" v-if="sentOpen && sel && sel.rejectEmailSent" @click.self="sentOpen = false" v-esc="() => (sentOpen = false)">
      <div class="modal ap-sent" role="dialog" aria-label="Sent email">
        <h2>Sent email</h2>
        <div class="ap-rj-letter">
          <dl>
            <dt>From</dt><dd>hr@widebed.com</dd>
            <dt>To</dt><dd>{{ sel.email }}</dd>
            <dt>Subject</dt><dd><b>{{ sel.rejectEmailSent.subject }}</b></dd>
          </dl>
          <div class="ap-rj-body"><p>{{ sel.rejectEmailSent.text }}</p></div>
        </div>
        <div class="modal-foot"><button type="button" class="btn" @click="sentOpen = false">Close</button></div>
      </div>
    </div>

    <!-- Print / PDF: whether the HR block goes in, then the progress while the files are fetched -->
    <div class="modal-back" v-if="prn" @click.self="closePrint" v-esc="closePrint">
      <div class="modal ap-rej" role="dialog" aria-label="Print this application">
        <h2>Print / PDF</h2>
        <p class="help">All answers, followed by the attached files.</p>
        <label class="ap-chk"><input type="checkbox" v-model="prn.hr" :disabled="prn.busy"> <span>Include HR use only (stage history, HR notes, applied before)</span></label>
        <p class="help loading-line" v-if="prn.busy">{{ prn.step }}</p>
        <div class="notice error" v-if="prn.err" role="alert">{{ prn.err }}</div>
        <div class="modal-foot">
          <button type="button" class="btn" @click="closePrint">Cancel</button>
          <button type="button" class="btn btn-primary" :disabled="prn.busy" @click="makePdf">{{ prn.busy ? 'Making…' : 'Make PDF' }}</button>
        </div>
      </div>
    </div>

    <!-- Import from Fillout -->
    <!-- 22 Dec 2026 (Khairul, mockup A): drop box, then the file and three counts; a bar while importing -->
    <div class="modal-back" v-if="imp" @click.self="closeImport" v-esc="closeImport" @dragover.prevent @drop.prevent>
      <div class="modal ap-imp" role="dialog" aria-label="Import from Fillout">
        <div class="ap-set-head"><h2>Import from Fillout</h2><button type="button" class="ap-x" aria-label="Close" :disabled="imp.busy" @click="closeImport">×</button></div>
        <p class="ap-imp-sub">In Fillout, download the results as CSV. Importing the same file again adds nothing twice.</p>

        <label class="ap-drop" :class="{ over: imp.over }" v-if="!imp.checking && !imp.counts" @dragover.prevent="imp.over = true" @dragleave="imp.over = false" @drop.prevent="dropCsv">
          <input type="file" class="ap-drop-in" accept=".csv,text/csv" aria-label="Fillout CSV file" @change="pickCsv">
          <span class="ap-drop-ic" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4M6 10l6-6 6 6M4 20h16"/></svg></span>
          <b>Drop the CSV file here</b><small>or <span>choose a file</span></small>
        </label>
        <p class="help loading-line" v-if="imp.checking">Checking the file…</p>

        <template v-if="imp.counts">
          <div class="ap-file">
            <span class="ap-file-tag">CSV</span>
            <div><b>{{ imp.name }}</b><small>{{ imp.busy ? 'Importing…' : freshCount ? 'Ready to import' : retryCount ? `${retryCount} with files still to copy` : 'Nothing new to import' }}</small></div>
            <button type="button" class="ap-x" aria-label="Remove the file" v-if="!imp.busy" @click="openImport">×</button>
          </div>
          <div class="ap-counts" v-if="!imp.progress">
            <div><b>{{ imp.counts.found }}</b><small>found</small></div><div><b>{{ imp.counts.repeated }}</b><small>repeated IC numbers</small></div><div><b>{{ imp.counts.done }}</b><small>already imported</small></div>
          </div>
        </template>
        <template v-if="imp.progress">
          <div class="ap-bar" role="progressbar" :aria-valuenow="pct" aria-valuemin="0" aria-valuemax="100"><i :style="{ width: pct + '%' }"></i></div>
          <p class="help">{{ `Imported ${imp.progress.saved} of ${imp.progress.total}, files ${imp.progress.files} of ${imp.progress.fileTotal}` + (imp.progress.failed ? `, ${imp.progress.failed} failed` : '') }}</p>
        </template>
        <p class="help" v-if="imp.busy">Keep this page open until it finishes.</p>
        <div class="notice" v-if="imp.finished">{{ imp.finished }}</div>
        <div class="notice error" v-if="imp.error">{{ imp.error }}</div>
        <div class="modal-foot">
          <span class="ap-grow"></span>
          <button class="btn" type="button" :disabled="imp.busy" @click="closeImport">Close</button>
          <button class="btn btn-primary" type="button" :disabled="imp.busy || imp.checking || !imp.rows.length || !(freshCount || retryCount)" @click="startImport">{{ imp.busy ? 'Importing…' : freshCount ? `Import ${freshCount}` : retryCount ? 'Copy missing files' : 'Import' }}</button>
        </div>
      </div>
    </div>
    <FileViewer ref="viewer" />
  </main>
</template>

<script>
// HR > Applications (9 Dec 2026, Khairul): Directors and HR only. Data in ./applications.js.
import OptionPicker from '@/components/OptionPicker.vue';
import Paged from '@/components/Paged.vue';
import SkeletonRows from '@/components/SkeletonRows.vue';
import FileViewer from '@/components/FileViewer.vue';
import { watchApplications, setStatus, saveNotes, checkImported, runImport, loadForm, loadEmailSettings, loadDesign, sendRejectEmail } from './applications.js';
import MailPreview from '@/components/MailPreview.vue';
import { MAIL_LIMITS, rejectMail, validEmail, mailHtml, signatureParts } from '@/lib/application-email.js';
import { STATUSES, FILE_KINDS, phoneKey, emailKey } from '@/lib/application-fields.js';
import { DEFAULT_FORM, questions, isShown } from '@/lib/application-form.js';
import { buildApplicationPdf, sectionsOf } from '@/lib/application-pdf.js';
import { fetchFile } from '@/lib/drive.js';
import { readFillout, repeatedIcs } from '@/lib/application-import.js';
import { liveMixin } from '@/lib/use-live.js';
import { friendlyError } from '@/lib/finance-data.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';
import { useSession } from '@/stores/session.js';
import { collection, doc, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import LoadOlder from '@/components/LoadOlder.vue';

const me = useSession();
const toDate = t => (t?.toDate ? t.toDate() : null);
const monthKey = t => { const d = toDate(t); return d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` : ''; };

export default {
  mixins: [liveMixin],
  components: { LoadOlder, OptionPicker, Paged, SkeletonRows, FileViewer, MailPreview },
  data() {
    return { list: [], loading: true, loadErr: '', q: '', status: 'all', position: 'all', month: 'all', selId: '', notes: '', busy: false, actErr: '',
      settings: false, forms: {}, openSec: {}, emailSettings: null, design: '', rej: null, sentOpen: false, limits: MAIL_LIMITS, rejReasons: ['Not suitable for the role', 'Does not meet the requirements', 'Salary expectation too high', 'Cannot start in time', 'No answer from the applicant', 'The applicant withdrew', 'The position is filled', 'Other'].map(v => ({ value: v, label: v })), recentN: 200, hasOlder: false, olderBusy: false, older: {}, imp: null, prn: null, statuses: STATUSES, kinds: FILE_KINDS, form: DEFAULT_FORM };
  },
  computed: {
    // The loaded applications, plus older ones read for "Applied before" or a notification
    pool() {
      const have = new Set(this.list.map(a => a.id));
      return [...this.list, ...Object.values(this.older).filter(a => !have.has(a.id))];
    },
    sel() { return this.pool.find(a => a.id === this.selId) || null; },
    shown() {
      const q = this.q.trim().toLowerCase(), digits = q.replace(/[^a-z0-9]/g, '');
      return this.list.filter(a => (this.status === 'all' || a.status === this.status)
        && (this.position === 'all' || this.positionKey(a) === this.position)
        && (this.month === 'all' || monthKey(a.receivedAt) === this.month)
        && (!q || [a.name, a.position, a.phone, a.ic, a.ref].some(v => String(v || '').toLowerCase().includes(q))
          // phone and IC also match without spaces and dashes
          || (/\d/.test(digits) && [a.phone, a.ic].some(v => String(v || '').toLowerCase().replace(/[^a-z0-9]/g, '').includes(digits)))));
    },
    statusOptions() { return [{ value: 'all', label: `All stages (${this.list.length}${this.hasOlder ? '+' : ''})` }, ...Object.entries(STATUSES).map(([k, v]) => ({ value: k, label: `${v[0]} (${this.list.filter(a => a.status === k).length}${this.hasOlder ? '+' : ''})` }))]; },
    // The steps in order as a pipeline; Rejected stands apart at the bottom, in red
    setOptions() { return Object.entries(STATUSES).map(([k, v]) => ({ value: k, label: v[0], heading: k === 'new' ? 'Stages' : k === 'rejected' ? 'Closed' : '', divider: k === 'rejected', danger: k === 'rejected' })); },
    positionOptions() {
      const names = new Map();
      for (const a of this.list) if (a.position && !names.has(this.positionKey(a))) names.set(this.positionKey(a), a.position);
      return [{ value: 'all', label: 'All positions' }, ...[...names].sort((a, b) => a[1].localeCompare(b[1])).map(([value, label]) => ({ value, label }))];
    },
    monthOptions() {
      const keys = [...new Set(this.list.map(a => monthKey(a.receivedAt)).filter(Boolean))].sort().reverse();
      return [{ value: 'all', label: 'All months' }, ...keys.map(k => ({ value: k, label: new Date(k + '-01T00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) }))];
    },
    // The pipeline as steps (New to Hired) with the date and the person from the history; a rejection takes the next slot, in red
    stages() {
      const a = this.sel;
      if (!a) return [];
      const keys = Object.keys(STATUSES).filter(k => k !== 'rejected'), h = a.history || [];
      const day = t => { const d = toDate(t); return d ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ''; };
      const last = k => [...h].reverse().find(x => x.status === k);
      const rejected = a.status === 'rejected', rej = rejected ? last('rejected') : null;
      let stood = keys.indexOf(a.status);
      if (rejected) { const before = [...h].reverse().find(x => x.status !== 'rejected'); stood = Math.max(0, before ? keys.indexOf(before.status) : 0); }
      const out = keys.map((k, i) => {
        const x = last(k);
        const state = i < stood || (rejected && i === stood) ? 'done' : i === stood ? 'now' : 'todo';
        // A step still ahead shows nothing, even if an earlier move once passed through it
        const sub = state === 'todo' ? '' : k === 'new' ? [day(a.receivedAt), a.source === 'fillout' ? 'Fillout' : 'Form'].filter(Boolean).join(' · ') : x ? [day(x.at), x.byName].filter(Boolean).join(' · ') : '';
        return { key: k, label: STATUSES[k][0], sub, state };
      });
      if (rejected) {
        const stop = { key: 'rejected', label: 'Rejected', sub: [day(rej?.at), rej?.byName].filter(Boolean).join(' · '), reason: [rej?.reason, rej?.reasonNote].filter(Boolean).join(': '), mailed: !!(toDate(a.rejectEmailAt) && toDate(rej?.at) && toDate(a.rejectEmailAt) >= toDate(rej.at)), state: 'stop' };
        if (stood + 1 < out.length) out.splice(stood + 1, 1, stop); else out.push(stop);
      }
      return out;
    },
    // Can this application be sent a rejection email: it has an address and the email is not switched off
    freshCount() { const i = this.imp; return i ? i.rows.filter(r => !i.done[r.filloutId]).length : 0; },
    // Saved already, but a file did not copy: running the import again picks it up
    retryCount() { const i = this.imp; return i ? i.rows.filter(r => i.done[r.filloutId]?.pending?.length).length : 0; },
    pct() { const p = this.imp?.progress, all = p ? p.total + p.fileTotal : 0; return all ? Math.min(100, Math.round((p.saved + p.files + (p.failed || 0)) / all * 100)) : 0; },
    canEmail() { return !!this.sel && validEmail(this.sel.email) && this.emailSettings?.enabled !== false; },
    mailPreview() { return this.sel ? rejectMail(this.emailSettings, this.sel) : { subject: '', text: '' }; },
    mailPreviewHtml() {
      if (!this.sel) return '';
      const card = signatureParts(this.emailSettings?.signature) ? this.emailSettings.signature : '';
      return mailHtml(this.mailPreview.text, { design: this.design, who: this.sel, withCard: !!card }).replace('cid:card', card);
    },
    initials() { return String(this.sel?.name || this.sel?.ref || '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase(); },
    // The answers as foldable sections, then the stage history as the last one
    allSections() {
      const n = (c, w) => c ? `${c} ${w}${c === 1 ? '' : 's'}` : '';
      const list = this.sections.map(g => ({ ...g, count: [n(g.rows.filter(r => r.value).length, 'answer'), n(g.tables.length, 'table')].filter(Boolean).join(', ') || 'empty' }));
      return [...list, { id: '_history', title: 'Stage history', history: true, count: n((this.sel?.history || []).length, 'change') || 'none' }];
    },
    allOpen() { return this.allSections.every(g => this.isOpenSec(g.id)); },
    // Other applications from the same person: the same IC number, phone number or email (written in any way). id -> [{ app, why }]
    matches() {
      const types = ['ic', 'phone', 'email'], words = { ic: 'IC number', phone: 'phone number', email: 'email' };
      const keyOf = a => ({ ic: a.icKey || '', phone: phoneKey(a.phone), email: emailKey(a.email) });
      const by = { ic: new Map(), phone: new Map(), email: new Map() }, keys = new Map();
      for (const a of this.pool) {
        const k = keyOf(a); keys.set(a.id, k);
        for (const t of types) if (k[t]) { if (!by[t].has(k[t])) by[t].set(k[t], []); by[t].get(k[t]).push(a); }
      }
      const out = new Map();
      for (const a of this.pool) {
        const k = keys.get(a.id), found = new Map();
        for (const t of types) for (const o of (k[t] && by[t].get(k[t])) || []) {
          if (o.id === a.id) continue;
          if (!found.has(o.id)) found.set(o.id, { app: o, why: [] });
          found.get(o.id).why.push(words[t]);
        }
        if (found.size) out.set(a.id, [...found.values()]);
      }
      return out;
    },
    // The questions the application was answered against (loaded when it is opened), grouped by step
    sections() { return this.sel ? sectionsOf(this.form, this.sel) : []; }
  },
  mounted() {
    loadEmailSettings().then(v => { this.emailSettings = v; }).catch(() => {});   // only used for the preview; the server reads it itself
    loadDesign().then(v => { this.design = v; }).catch(() => {});
    this.watchList();
  },
  watch: { '$route.query.id'() { this.openFromQuery(); } },   // a notification clicked while already on this page
  methods: {
    watchList() {
      const n = this.recentN;
      this.liveUse('list', watchApplications(rows => {
        this.list = rows; this.hasOlder = rows.length >= n; this.olderBusy = false; this.loading = false; this.loadForms(rows);
        if (this.firstDone) return;
        this.firstDone = true;
        this.openFromQuery();
      }, e => { this.loadErr = friendlyError(e, 'load the applications'); this.loading = false; this.olderBusy = false; }, n));
    },
    loadOlder(to) { this.recentN = to === 'all' ? 2000 : this.recentN + 200; this.olderBusy = true; this.stopLive('list'); this.watchList(); },
    keepOlder(rows) { for (const r of rows) if (r) this.older[r.id] = r; this.loadForms(rows.filter(Boolean)); },
    // Only part of the list is loaded: look up this person's earlier applications by IC, email and phone as typed
    findEarlier(a) {
      if (!this.hasOlder) return;
      for (const field of ['icKey', 'email', 'phone']) {
        const key = `m_${field}_${a[field]}`;
        if (a[field] && !this.liveStops[key]) this.live(key, query(collection(db, 'applications'), where(field, '==', a[field])), rows => this.keepOlder(rows));
      }
    },
    // The questions of every version in the list, so a required file that never arrived can be flagged
    loadForms(rows) {
      for (const v of new Set(rows.filter(a => a.source === 'form').map(a => a.formVersion || 0))) {
        if (!this.forms[v]) loadForm(v).then(f => { this.forms = { ...this.forms, [v]: f }; }).catch(() => {});
      }
    },
    // Required file questions with no file, once the hour for uploading is over (form applications only; imports are not checked)
    missing(a) {
      const f = this.forms[a.formVersion || 0], at = toDate(a.receivedAt);
      if (!f || a.source !== 'form' || !at || Date.now() - at.getTime() < 3600e3) return [];
      const have = new Set((a.files || []).map(x => x.kind));
      return questions(f).filter(q => q.type === 'file' && q.required && isShown(f, q, a) && !have.has(q.id)).map(q => q.label);
    },
    openFromQuery() {
      const id = this.$route.query.id, a = id && this.pool.find(x => x.id === id);
      if (a) { this.open(a); return; }
      if (!id || !this.hasOlder || this.liveStops['m_id_' + id]) return;
      let done = false;   // open it once; later changes only update it
      this.live('m_id_' + id, doc(db, 'applications', id), r => { if (!r) return; this.keepOlder([r]); if (!done) { done = true; this.open(r); } });
    },
    positionKey(a) { return String(a.position || '').trim().toLowerCase(); },
    st(a) { return STATUSES[a.status] || STATUSES.new; },
    // Why an earlier application was rejected, for the notice on a new one ('' when it was not rejected)
    rejection(app) {
      if (app.status !== 'rejected') return '';
      const h = [...(app.history || [])].reverse().find(x => x.status === 'rejected');
      return [h?.reason, h?.reasonNote].filter(Boolean).join(': ') || 'no reason was written';
    },
    rejectedBefore(a) { return (this.matches.get(a.id) || []).some(o => o.app.status === 'rejected'); },
    appliedBefore(a) { return this.matches.has(a.id); },
    whyText(a) { return (this.matches.get(a.id) || []).map(o => `${o.app.ref}: same ${o.why.join(' and ')}`).join('; '); },
    day(t) { const d = toDate(t); return d ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''; },
    when(t) { const d = toDate(t); return d ? d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''; },
    // Sections: the first one starts open; the rest are folded
    isOpenSec(id) { return id in this.openSec ? this.openSec[id] : this.allSections[0]?.id === id; },
    toggleSec(id) { this.openSec = { ...this.openSec, [id]: !this.isOpenSec(id) }; },
    toggleAll() { const on = !this.allOpen; this.openSec = Object.fromEntries(this.allSections.map(g => [g.id, on])); },
    open(a) {
      this.prn = null;
      this.findEarlier(a);
      this.openSec = {};
      this.sentOpen = false;
      this.selId = a.id; this.notes = a.notes || ''; this.actErr = '';
      this.form = DEFAULT_FORM;
      loadForm(a.formVersion).then(f => { if (this.selId === a.id) this.form = f; }).catch(e => { this.actErr = friendlyError(e, 'load the questions of this application'); });
    },
    kindLabel(k) { return questions(this.form).find(q => q.id === k)?.label || FILE_KINDS[k] || k; },
    async close() {
      if (this.sel && this.notes !== (this.sel.notes || '') && !await askConfirm({ title: 'Discard your notes?', message: 'The notes you typed are not saved.', confirmText: 'Discard', danger: true })) return;
      this.selId = ''; this.prn = null;
    },
    // A step is clicked: forward moves go straight through, a step back asks first
    async pickStage(key) {
      const a = this.sel, keys = Object.keys(STATUSES).filter(k => k !== 'rejected');
      if (!a || key === a.status) return;
      if (a.status !== 'rejected' && keys.indexOf(key) < keys.indexOf(a.status)
        && !await askConfirm({ title: `Move back to ${STATUSES[key][0]}?`, message: `${a.ref} is at ${STATUSES[a.status][0]} now.`, confirmText: 'Move back' })) return;
      return this.pickStatus(key);
    },
    // Reject is two steps (23 Dec 2026): the reason and note, then the email. Nothing is saved before the last button.
    reject() { if (this.sel) this.rej = { step: 1, reason: '', note: '', err: '', edit: false, subject: '', body: '', busy: false }; },
    rejProblem() {
      const r = this.rej;
      if (!r.reason) return 'Pick a reason.';
      return r.reason === 'Other' && !r.note.trim() ? 'Write the reason in the note.' : '';
    },
    rejStep(n) {
      if (n === 2 && (this.rej.err = this.rejProblem())) return;
      this.rej.step = n;
      this.$nextTick(() => { if (this.$refs.rjBack) this.$refs.rjBack.scrollTop = 0; });
    },
    // The email for this applicant only: starts as the filled template and is never saved back to it
    rejEdit() { const m = this.mailPreview; Object.assign(this.rej, { edit: true, subject: m.subject, body: m.text }); },
    rejChanged() { const r = this.rej, m = this.mailPreview; return !!r && r.edit && (r.subject !== m.subject || r.body !== m.text); },
    rejTyped() { if (this.rej.step === 2) this.rej.err = ''; },
    async rejReset() {
      if (this.rejChanged() && !await askConfirm({ title: 'Go back to the template?', message: 'Your changes to this email are dropped.', confirmText: 'Reset', danger: true })) return;
      if (this.rej) this.rej.edit = false;
    },
    async rejClose() {
      const r = this.rej;
      if (!r || r.busy) return;
      if (this.rejChanged() && !await askConfirm({ title: 'Discard your changes?', message: 'The email you edited is not saved.', confirmText: 'Discard', danger: true })) return;
      this.rej = null;
    },
    // The edited email, or nothing for the template
    rejMail() { const r = this.rej; return r.edit ? { subject: r.subject.trim(), text: r.body.trim() } : undefined; },
    rejMailProblem() { const m = this.rejMail(); return m && (!m.subject || !m.text) ? 'The email needs a subject and a message.' : ''; },
    async confirmReject(send) {
      const r = this.rej;
      if (!r || r.busy || (r.err = this.rejProblem() || (send ? this.rejMailProblem() : ''))) return;
      const a = this.sel, extra = { reason: r.reason, reasonNote: r.note.trim() };
      if (!send) { this.rej = null; await this.pickStatus('rejected', extra); return; }
      // the popup stays open until the email has gone, so an edited message is not lost
      r.busy = true;
      if (!await this.pickStatus('rejected', extra)) { this.rej = null; return; }
      await this.sendMail(a);
    },
    sendAgain() {
      const r = this.rej;
      if (!r || r.busy) return;
      const problem = this.rejMailProblem();
      if (problem) { r.err = problem; return; }
      r.busy = true;
      return this.sendMail(this.sel);
    },
    async sendMail(a) {
      const r = this.rej;
      try {
        const out = await sendRejectEmail(a.id, this.rejMail());
        toast.ok(out?.already ? 'The email had already been sent' : 'Rejection email sent');
        this.rej = null;
      } catch (e) { Object.assign(r, { step: 3, busy: false, err: e.message }); }
    },
    // Back to the step it was at before it was rejected
    reopen() {
      const a = this.sel, keys = Object.keys(STATUSES).filter(k => k !== 'rejected');
      const before = [...(a.history || [])].reverse().find(x => x.status !== 'rejected');
      return this.pickStatus(before && keys.includes(before.status) ? before.status : 'new');
    },
    async pickStatus(value, extra) {
      const a = this.sel;
      if (!a || value === a.status) return;
      this.busy = true; this.actErr = '';
      let ok = false;
      try { await setStatus(me, a, value, extra); toast.ok(`${a.ref} is now ${STATUSES[value][0]}`); ok = true; }
      catch (e) { this.actErr = friendlyError(e, 'change the stage'); }
      this.busy = false;
      return ok;
    },
    async keepNotes() {
      this.busy = true; this.actErr = '';
      try { await saveNotes(me, this.sel, this.notes); toast.ok('Notes saved'); }
      catch (e) { this.actErr = friendlyError(e, 'save the notes'); }
      this.busy = false;
    },
    view(f) { this.$refs.viewer.open({ id: f.id, name: f.name, kind: 'applications', download: true }); },
    goTo(path) { this.settings = false; this.$router.push(path); },
    async copyLink() {
      const url = location.origin + '/apply';
      try { await navigator.clipboard.writeText(url); toast.ok('Form link copied'); } catch { toast.info(url); }
    },

    askPrint() { this.prn = { hr: false, busy: false, step: '', err: '' }; },
    closePrint() { this.prn = null; },   // a PDF still being made is dropped
    async makePdf() {
      const prn = this.prn, a = this.sel;
      if (!a || prn.busy) return;
      const gone = () => this.prn !== prn;
      Object.assign(prn, { busy: true, err: '', step: 'Loading the questions…' });
      try {
        // strict: with the wrong questions, answers could be missing from the page without anyone noticing
        const form = await loadForm(a.formVersion, true);
        // Three files at a time; files[] keeps the order they were sent in
        const all = a.files || [], files = new Array(all.length);
        let next = 0, got = 0;
        const count = () => { prn.step = `Getting files: ${got} of ${all.length}…`; };
        const worker = async () => {
          while (next < all.length && !gone()) {
            const i = next++, f = all[i];
            const item = { label: questions(form).find(q => q.id === f.kind)?.label || FILE_KINDS[f.kind] || f.kind, name: f.name, bytes: null, problem: '' };
            if (!f.id) item.problem = 'It has not been copied from Fillout yet.';
            else try { item.bytes = new Uint8Array(await (await fetchFile('applications', f.id)).arrayBuffer()); }
            catch (e) { item.problem = `It could not be fetched (${e.message}).`; }
            files[i] = item;
            got++; count();
          }
        };
        if (all.length) count();
        await Promise.all([worker(), worker(), worker()]);
        if (gone()) return;
        prn.step = 'Making the PDF…';
        const { bytes, skipped, locked } = await buildApplicationPdf(this.printData(a, form, files, prn.hr));
        if (gone()) return;
        this.prn = null;
        if (locked.length) await askConfirm({ title: 'Password protected file', alertOnly: true, confirmText: 'OK', lines: locked,
          message: `${locked.length === 1 ? 'This file is password protected and' : 'These files are password protected and'} won't be printed. Open ${locked.length === 1 ? 'it' : 'them'} from the application to print separately.` });
        this.$refs.viewer.openLocal(new Blob([bytes], { type: 'application/pdf' }), `Application ${a.ref} ${a.name || ''}`.replace(/[\\/:*?"<>|]/g, '').trim() + '.pdf');
        if (skipped.length) toast.info(`Not in the PDF, open separately: ${skipped.join(', ')}`);
      } catch (e) {
        console.error('[application pdf]', e);
        if (gone()) return;
        Object.assign(prn, { busy: false, err: e.plain ? e.message : friendlyError(e, 'make the PDF') });
      }
    },
    printData(a, form, files, withHr) {
      const history = a.history || [], at = [...history].reverse().find(x => x.status === a.status);
      const reason = h => [h.reason, h.reasonNote].filter(Boolean).join(': ');
      return {
        title: form.title, ref: a.ref, received: this.day(a.receivedAt), source: a.source === 'fillout' ? 'from Fillout' : 'online form',
        name: a.name || '', position: a.position || '', stage: this.st(a)[0], stageDate: this.day(at?.at || a.receivedAt),
        sections: sectionsOf(form, a), files, notUploaded: this.missing(a),
        hr: withHr ? {
          history: history.map(h => ({ date: this.when(h.at), stage: (STATUSES[h.status] || [h.status])[0], by: h.byName || 'someone', reason: reason(h) })),
          notes: a.notes || '',
          before: (this.matches.get(a.id) || []).map(o => [`${o.app.ref}, ${this.day(o.app.receivedAt)}, ${this.st(o.app)[0]} (same ${o.why.join(' and ')}).`,
            this.rejection(o.app) && `Rejected: ${this.rejection(o.app)}.`, o.app.notes && `HR notes: ${o.app.notes}`].filter(Boolean).join(' '))
        } : null
      };
    },

    openImport() { this.imp = { rows: [], done: {}, name: '', counts: null, over: false, progress: null, finished: '', error: '', checking: false, busy: false }; },
    closeImport() { if (!this.imp?.busy) this.imp = null; },
    pickCsv(e) { const file = e.target.files[0]; e.target.value = ''; this.readCsv(file); },
    dropCsv(e) { this.imp.over = false; this.readCsv(e.dataTransfer.files[0]); },
    async readCsv(file) {
      const imp = this.imp;
      if (!file || imp.checking || imp.busy) return;
      Object.assign(imp, { rows: [], name: file.name, counts: null, progress: null, finished: '', error: '', checking: true });
      try {
        if (!/\.csv$/i.test(file.name)) throw new Error('Pick a CSV file.');
        const rows = readFillout(await file.text());
        imp.done = await checkImported(rows);
        imp.rows = rows;
        imp.counts = { found: rows.length, repeated: repeatedIcs(rows), done: Object.keys(imp.done).length };
      } catch (err) { imp.error = err.message; }
      imp.checking = false;
    },
    async startImport() {
      const imp = this.imp;
      const fresh = imp.rows.filter(r => !imp.done[r.filloutId]).length;
      if (!await askConfirm({ title: 'Import applications?', message: `${fresh} new applications will be added and their files copied to HR's Drive. This can take several minutes.`, confirmText: 'Import' })) return;
      Object.assign(imp, { busy: true, error: '', finished: '' });
      const stay = e => { e.preventDefault(); e.returnValue = ''; };
      window.addEventListener('beforeunload', stay);
      try {
        const p = await runImport(imp.rows, imp.done, v => { imp.progress = v; });
        imp.finished = p.failed ? `Finished. ${p.failed} files could not be copied (${p.lastError}). Pick the file again to retry them.` : 'Finished. Everything was imported.';
        imp.rows = [];
      } catch (err) { imp.error = `${err.message} Pick the file again to carry on where it stopped.`; imp.rows = []; }
      imp.counts = null; imp.progress = null;
      window.removeEventListener('beforeunload', stay);
      imp.busy = false;
    }
  }
};
</script>

<style scoped>
.list-tools { display: flex; gap: 0.625rem; align-items: center; flex-wrap: wrap; margin-bottom: 0.875rem; }
.search-box { position: relative; flex: 1 1 16rem; max-width: 26rem; }
.search-box svg { position: absolute; left: 0.75rem; top: 50%; transform: translateY(-50%); color: var(--muted); pointer-events: none; }
.search-box .input { width: 100%; padding-left: 2.25rem; }
.ap-head-btns { display: flex; gap: 0.5rem; flex-wrap: wrap; align-items: center; }
.ap-set { max-width: 480px; width: calc(100% - 32px); }
.ap-set-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
.ap-set-head h2 { margin: 0; }
.ap-set-row { display: flex; justify-content: space-between; align-items: center; gap: 12px; width: 100%; text-align: left; border: 1px solid var(--border); background: var(--surface); color: var(--text); border-radius: 12px; padding: 12px 14px; margin-top: 8px; font: inherit; cursor: pointer; }
.ap-set-row b { display: block; font-weight: 600; } .ap-set-row small { color: var(--muted); font-size: 0.8125rem; }
.ap-set-row:hover, .ap-set-row:focus-visible { border-color: var(--accent); background: var(--accent-soft); outline: none; }
/* Import from Fillout */
.ap-imp { max-width: 540px; width: calc(100% - 32px); }
.ap-imp-sub { color: var(--muted); font-size: 0.8125rem; margin: -4px 0 14px; line-height: 1.5; }
.ap-drop { position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px; text-align: center; border: 2px dashed var(--border); border-radius: 14px; padding: 26px; cursor: pointer; }
.ap-drop:hover, .ap-drop.over, .ap-drop:focus-within { border-color: var(--accent); background: var(--accent-soft); }
.ap-drop > * { pointer-events: none; }
.ap-drop-in { position: absolute; width: 1px; height: 1px; opacity: 0; }
.ap-drop-ic { width: 46px; height: 46px; border-radius: 50%; background: var(--accent-soft); color: var(--accent); display: inline-flex; align-items: center; justify-content: center; margin-bottom: 8px; }
.ap-drop small { color: var(--muted); font-size: 0.8125rem; } .ap-drop small span { color: var(--accent); font-weight: 600; }
.ap-file { display: flex; align-items: center; gap: 12px; border: 1px solid var(--border); border-radius: 12px; padding: 10px 14px; }
.ap-file > div { min-width: 0; flex: 1; } .ap-file b { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .ap-file small { color: var(--muted); }
.ap-file-tag { background: #e6f4ea; color: #1c7a45; font-weight: 700; font-size: 0.6875rem; border-radius: 8px; padding: 10px 8px; }
.ap-counts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-top: 10px; }
.ap-counts > div { background: var(--surface-2, #f5f6f8); border-radius: 12px; padding: 10px 14px; } .ap-counts b { display: block; font-size: 1.25rem; } .ap-counts small { color: var(--muted); font-size: 0.75rem; }
.ap-bar { height: 8px; background: var(--surface-2, #eef0f3); border-radius: 99px; overflow: hidden; margin: 14px 0 8px; } .ap-bar i { display: block; height: 100%; background: var(--accent); transition: width .3s; }
.ap-grow { flex: 1; }
/* A flex parent shrinks a modal to its smallest content, so the width is set outright */
.ap-rej { max-width: 28rem; }
.ap-print { border-color: var(--accent); color: var(--accent); }
.ap-chk { display: flex; gap: 0.5rem; align-items: center; font-size: 0.875rem; font-weight: 600; }
/* Reject popup, two steps: the rejection, then the email on its own */
.ap-rej.ap-rj { width: min(27.5rem, 100%); max-width: 27.5rem; }
.ap-rej.ap-rj.wide { width: min(37.5rem, 100%); max-width: 37.5rem; }
.ap-rj-head h2 { margin: 0; }
.ap-rj-head .help { margin: 0.25rem 0 0; }
.ap-rj-steps { display: flex; gap: 0.375rem; margin-top: 0.75rem; }
.ap-rj-steps i { flex: 1; height: 0.25rem; border-radius: 99px; background: var(--border); }
.ap-rj-steps i.on { background: var(--accent); }
.ap-rj-form { display: flex; flex-direction: column; gap: 1rem; min-width: 0; margin-top: 1rem; }
.ap-rj-form .field, .ap-rj-form .help { margin: 0; }
.ap-rj-who { display: flex; align-items: center; gap: 0.75rem; padding: 0.75rem; border-radius: 0.75rem; background: var(--bg); }
.ap-rj-who > div { display: grid; min-width: 0; overflow-wrap: anywhere; }
.ap-rj-who small { color: var(--muted); font-size: 0.75rem; }
.ap-rj-note label span { color: var(--muted); font-weight: 400; }
.ap-rj-note textarea { width: 100%; height: 6rem; padding-top: 0.5rem; resize: vertical; }
.ap-rj-mail { min-width: 0; margin-top: 1rem; padding: 0.875rem; border-radius: 0.75rem; background: var(--bg); }
.ap-rj-bar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem; font-size: 0.8125rem; font-weight: 600; }
.ap-rj-only { color: var(--muted); font-weight: 400; }
.ap-rj-mail .field { margin: 0.625rem 0 0; }
.ap-rj-mail .field .input { width: 100%; }
.ap-rj-mail .help { margin: 0.5rem 0 0; }
.ap-rj-text { height: 20rem; padding-top: 0.5rem; line-height: 1.55; resize: vertical; }
.ap-sent .ap-rj-letter { margin: 0; }
.ap-sentbtn { display: block; margin: 0.25rem auto 0; padding: 0.125rem 0.25rem; border: 0; background: transparent; font: inherit; font-size: 0.75rem; font-weight: 600; color: var(--accent); text-decoration: underline; cursor: pointer; }
.ap-rj-letter { margin-top: 0.625rem; background: var(--surface); border: 1px solid var(--border); border-radius: 0.75rem; overflow-wrap: anywhere; }
.ap-rj-letter dl { display: grid; grid-template-columns: 4rem minmax(0, 1fr); gap: 0.25rem 0.5rem; margin: 0; padding: 0.75rem 1rem; border-bottom: 1px solid var(--border); font-size: 0.8125rem; }
.ap-rj-letter dt { color: var(--muted); }
.ap-rj-letter dd { margin: 0; }
.ap-rj-body { padding: 1rem; font-family: Arial, Helvetica, sans-serif; font-size: 0.875rem; line-height: 1.6; }
.ap-rj-body p { margin: 0; white-space: pre-wrap; }
.ap-rj-body img { display: block; width: 100%; max-width: 30rem; height: auto; margin-top: 1.25rem; }
.ap-rj-err { margin: 0.75rem 0 0; }
.ap-rj .ap-rj-backbtn { margin-right: auto; }
@media (min-width: 601px) {
  /* no gap under the stuck buttons, or the message shows through below them */
  .ap-rj-back { padding-bottom: 0; }
  .ap-rej.ap-rj { padding: 0; margin-bottom: 1rem; }
  .ap-rj-head { padding: 1.25rem 1.5rem 1rem; border-bottom: 1px solid var(--border); }
  .ap-rj-form { padding: 1.25rem 1.5rem; margin: 0; }
  .ap-rj-mail { padding: 1rem 1.5rem 1.25rem; margin: 0; border-radius: 0; }
  .ap-rj-err { margin: 0.75rem 1.5rem 0; }
  /* a long message scrolls the popup; the buttons stay in view */
  .ap-rj .modal-foot { position: sticky; bottom: 0; margin: 0; padding: 0.875rem 1.5rem; flex-wrap: wrap; background: var(--surface); border-top: 1px solid var(--border); border-radius: 0 0 0.875rem 0.875rem; }
}
/* the reason drop-down fills the popup, and its list is as wide as the box */
.ap-rej :deep(.op) { display: block; }
.ap-rej :deep(.op-btn) { width: 100%; }
.ap-rej :deep(.op-val) { max-width: none; }
.ap-rej :deep(.op-pop) { width: 100%; max-width: 100%; }
.sa-reason { color: var(--danger) !important; font-weight: 600; }
.ap-modal { width: min(70rem, 100%); max-width: 70rem; }
.ap-top { display: flex; align-items: center; gap: 0.75rem; margin-bottom: 0.5rem; }
.ap-top h2 { flex: 1; margin: 0; min-width: 0; overflow-wrap: anywhere; }
.ap-x { border: 0; background: transparent; font-size: 1.625rem; line-height: 1; color: var(--muted); cursor: pointer; padding: 0 0.25rem; min-width: 2.25rem; min-height: 2.25rem; }
.ap-cols { display: grid; grid-template-columns: 19rem minmax(0, 1fr); gap: 1rem; align-items: start; margin-top: 0.25rem; }
.ap-left { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.75rem; min-width: 0; }
.ap-left .ap-card { margin: 0; }
.ap-who { display: flex; align-items: center; gap: 0.75rem; margin-bottom: 0.375rem; min-width: 0; }
.ap-who > div { display: grid; min-width: 0; }
.ap-who small { color: var(--muted); font-size: 0.75rem; }
.ap-av { flex: none; width: 2.5rem; height: 2.5rem; border-radius: 50%; display: grid; place-items: center; background: var(--accent-soft); color: var(--accent); font-weight: 700; font-size: 0.875rem; }
.ap-before { margin: 0; padding: 0.625rem 0.75rem; border-radius: 0.75rem; background: var(--accent-soft); border: 1px solid color-mix(in srgb, var(--accent) 25%, transparent); font-size: 0.8125rem; line-height: 1.5; }
.ap-before b { color: var(--accent); }
.ap-before { text-align: left; }
.ap-prev { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.5rem; margin-top: 0.5rem; padding-top: 0.5rem; border-top: 1px solid color-mix(in srgb, var(--accent) 22%, transparent); }
.ap-prev small { color: var(--muted); }
.ap-prev-note { flex-basis: 100%; margin: 0; font-size: 0.78rem; line-height: 1.45; color: var(--text-2); white-space: pre-wrap; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
.ap-prev-note b { color: var(--text); }
.ap-right { min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.5rem; align-content: start; }
.ap-jumpbar { display: flex; align-items: center; justify-content: flex-end; gap: 0.75rem; }
.ap-all { flex: none; white-space: nowrap; }
.ap-sec { border: 1px solid var(--border); border-radius: 0.75rem; background: var(--surface); overflow: hidden; scroll-margin-top: 0.5rem; }
.ap-sec-head { width: 100%; display: flex; align-items: center; gap: 0.625rem; padding: 0.6875rem 0.875rem; border: 0; background: transparent; font: inherit; color: inherit; text-align: left; cursor: pointer; min-height: 2.75rem; }
.ap-sec-head span { flex: 1; font-weight: 700; font-size: 0.8438rem; }
.ap-sec-head small { color: var(--muted); font-size: 0.75rem; }
.ap-sec-head i { font-style: normal; color: var(--muted); transition: transform 0.2s ease; }
.ap-sec.open .ap-sec-head { background: var(--accent-soft); }
.ap-sec.open .ap-sec-head span { color: var(--accent); }
.ap-sec.open .ap-sec-head i { transform: rotate(180deg); }
.ap-sec-body { padding: 0.25rem 0.875rem 0.75rem; }
.ap-hint { margin: 0.375rem 0 0; font-size: 0.75rem; }
@media (max-width: 980px) {
  .ap-cols { grid-template-columns: minmax(0, 1fr); }
  .ap-left { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .ap-left > .ap-before { grid-column: 1 / -1; }
}
@media (max-width: 600px) {
  .ap-left { grid-template-columns: minmax(0, 1fr); }
  .ap-jumpbar { flex-direction: column; align-items: stretch; gap: 0.375rem; }
  .ap-all { align-self: flex-end; }
}
.ap-stages { display: grid; gap: 0.5rem; margin-bottom: 0.75rem; }
.ap-stage-acts { display: flex; justify-content: flex-end; }
.ap-reject { color: var(--danger); }
.sa-steps { list-style: none; margin: 0; padding: 14px 8px 12px; display: grid; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); }
.sa-steps li { position: relative; min-width: 0; }
.sa-steps li::before { content: ''; position: absolute; top: 25px; left: -50%; width: 100%; height: 2px; background: var(--border); z-index: 0; }
.sa-steps li:first-child::before { display: none; }
.sa-steps li.done::before, .sa-steps li.now::before, .sa-steps li.stop::before { background: var(--accent); }
.sa-hit { position: relative; z-index: 1; width: 100%; display: grid; justify-items: center; align-content: start; gap: 3px; text-align: center; padding: 11px 4px 0; border: 0; background: transparent; font: inherit; color: inherit; cursor: pointer; }
.sa-hit:disabled { cursor: default; }
.sa-hit:not(:disabled):hover b { color: var(--accent); }
.sa-hit:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 10px; }
.sa-steps .dot { position: relative; z-index: 1; width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; background: var(--surface); border: 2px solid var(--border); color: var(--muted); }
.sa-steps li.done .dot { background: var(--accent); border-color: var(--accent); color: #fff; }
.sa-steps li.now .dot { border-color: var(--accent); box-shadow: 0 0 0 4px var(--accent-soft); }
.sa-steps li.stop .dot { background: var(--danger); border-color: var(--danger); color: #fff; }
.sa-steps b { font-size: 12px; font-weight: 600; overflow-wrap: anywhere; }
.sa-steps li.todo b { color: var(--muted); font-weight: 500; }
.sa-steps li.now b { color: var(--accent); }
.sa-steps li.stop b { color: var(--danger); }
.sa-steps small { font-size: 11px; color: var(--muted); line-height: 1.3; overflow-wrap: anywhere; }
@media (max-width: 600px) { .sa-steps { padding-left: 2px; padding-right: 2px; } .sa-steps b { font-size: 11px; } .sa-steps small { font-size: 10px; } }
.ap-card { border: 1px solid var(--border); border-radius: 0.75rem; padding: 0.875rem 1rem; margin-bottom: 0.75rem; }
.ap-card h3 { margin: 0 0 0.5rem; font-size: 0.9375rem; }
.ap-card h4 { margin: 0.75rem 0 0.375rem; font-size: 0.8125rem; color: var(--text-2); }
.ap-val { overflow-wrap: anywhere; white-space: pre-wrap; }
.ap-val.short { flex: none; white-space: nowrap; }   /* or a long question squeezes Yes / No onto two lines */
.ap-scroll { overflow-x: auto; border: 1px solid var(--border); border-radius: 0.625rem; }
.ap-table { width: 100%; min-width: 34rem; border-collapse: collapse; font-size: 0.8125rem; }
.ap-table th, .ap-table td { text-align: left; padding: 0.375rem 0.5rem; border-bottom: 1px solid var(--line); vertical-align: top; }
.ap-table th { color: var(--text-2); font-weight: 600; white-space: nowrap; }
.ap-files { list-style: none; margin: 0; padding: 0; }
.ap-files li { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 0.125rem 0.5rem; padding: 0.4375rem 0; border-bottom: 1px solid var(--line); }
.ap-files li .pill { grid-column: 1 / -1; justify-self: start; max-width: 100%; white-space: normal; text-align: left; }
.ap-fname { min-width: 0; overflow-wrap: anywhere; word-break: break-word; font-size: 0.8125rem; }
.ap-notes { width: 100%; height: 6rem; padding-top: 0.5rem; margin-bottom: 0.5rem; }
</style>
