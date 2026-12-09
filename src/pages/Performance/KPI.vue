<template>
  <main class="content">
    <div class="loading-bar" v-show="loading"></div>
    <div class="page-head">
      <div>
        <h1>KPI Management</h1>
        <div class="sub">Self-assessment, review and discussion. Each employee's KPI weightages must total 100% before activation.</div>
      </div>
      <div class="head-tools">
        <select class="select" v-model="quarterId" v-if="quarters.length">
          <option v-for="q in quarters" :key="q.id" :value="q.id">{{ q.name }}</option>
        </select>
      </div>
    </div>


    <div class="pills" role="group" style="margin-bottom:12px;" v-if="canAssignKpi">
      <button class="pill-btn" :class="{ on: tab === 'mine' }" @click="tab = 'mine'">My KPIs</button>
      <button class="pill-btn" v-if="canManageKpi" :class="{ on: tab === 'admin' }" @click="tab = 'admin'">Review KPIs</button>
      <button class="pill-btn" :class="{ on: tab === 'director' }" @click="tab = 'director'">All employees</button>
    </div>

    <template v-if="!loading && tab === 'mine'">
      <div class="kpi-panel">
        <h2 class="sr-only">KPI self-evaluation</h2>

        <div class="kpi-summary">
          <div class="kpi-summary-score">
            <div class="kpi-summary-value">{{ myScore.score != null ? myScore.score.toFixed(2) : '—' }}<small> / {{ kpiMaxMarks }}</small></div>
            <div class="kpi-muted">{{ myScoreStatusText }}</div>
          </div>
          <div class="kpi-summary-stats">
            <div class="kpi-stat"><b>{{ myDoneCount }}</b><span class="kpi-muted">done</span></div>
            <div class="kpi-stat"><b>{{ myAssignments.length - myDoneCount }}</b><span class="kpi-muted">in progress</span></div>
            <div class="kpi-stat"><b :class="{ 'kpi-warn': myAssignments.length > 0 && myTotalWeightage !== 100 }">{{ myTotalWeightage }}%</b><span class="kpi-muted">weightage</span></div>
          </div>
        </div>

        <div class="notice warn" v-if="myAssignments.length > 0 && myTotalWeightage !== 100">
          Your assigned KPIs total {{ myTotalWeightage }}%, not 100% — ask your supervisor to fix the weightages before you can submit.
        </div>

        <div class="kpi-cards">
          <div class="kpi-task-card" v-for="a in myAssignments" :key="a.id" :class="{ 'with-chat': inDiscussion(mySub(a.id)) }">
            <div class="kpi-task-main">
              <div class="kpi-task-head">
                <div style="min-width:0;">
                  <div class="kpi-task-title">{{ a.title }}</div>
                  <p class="kpi-task-desc" v-if="a.description">{{ a.description }}</p>
                </div>
                <span class="kpi-status-badge" :class="simpleStatusClass(mySub(a.id)?.status)">{{ simpleStatus(mySub(a.id)?.status) }}</span>
              </div>

              <div class="kpi-task-meta">
                <div><span class="kpi-muted">Due</span><b>{{ a.deadline || 'No deadline' }}</b></div>
                <div><span class="kpi-muted">Weight</span><b>{{ a.weightage }}%</b></div>
                <div><span class="kpi-muted">Task score</span><b>{{ taskScoreText(a) }}</b></div>
              </div>

              <div class="kpi-task-details" v-if="a.target || a.description || a.completionCriteria">
                <details style="margin-bottom: 12px;">
                  <summary style="cursor: pointer; font-weight: 500; color: var(--text); margin-bottom: 8px;">KPI Details</summary>
                  <div style="padding-left: 12px; border-left: 2px solid var(--border);">
                    <div v-if="a.target" style="margin-bottom: 8px;">
                      <span class="kpi-muted">Target</span>
                      <p style="margin: 4px 0; color: var(--text);">{{ a.target }}</p>
                    </div>
                    <div v-if="a.description" style="margin-bottom: 8px;">
                      <span class="kpi-muted">Description</span>
                      <p style="margin: 4px 0; color: var(--text);">{{ a.description }}</p>
                    </div>
                    <div v-if="a.completionCriteria">
                      <span class="kpi-muted">Completion Criteria</span>
                      <p style="margin: 4px 0; color: var(--text);">{{ a.completionCriteria }}</p>
                    </div>
                  </div>
                </details>
              </div>

              <template v-if="!['approved', 'rejected', 'done'].includes(mySub(a.id)?.status)">
                <div class="field"><label>Your completed date</label><DateInput v-model="drafts[a.id].completionTimestamp" /></div>
                <div class="field"><label>Self-rating (1–5)</label>
                  <RatingPicker variant="buttons" v-model="drafts[a.id].selfRating" label="Self-rating" />
                  <span class="kpi-muted" style="font-size:12px; display:block; margin-top:6px;" v-if="suggestion(a) != null">Deadline-based suggestion: {{ suggestion(a) }} — you still choose your own rating.</span>
                </div>
                <button class="btn btn-primary" :disabled="saving || myTotalWeightage !== 100 || drafts[a.id].selfRating == null" @click="submitMine(a)">
                  {{ mySub(a.id) ? 'Resubmit self-assessment' : 'Submit self-assessment' }}
                </button>
              </template>
              <template v-else>
                <!-- Rating comparison section with integrated chat for discussion status -->
                <div class="kpi-rating-section" :class="{ 'discussion-needed': mySub(a.id)?.status === 'discussionRequested' || mySub(a.id)?.status === 'resubmitted' }">
                  <div class="kpi-rating-compare">
                    <div>
                      <span class="kpi-muted">Your rating</span>
                      <div style="margin-top: 6px;">
                        <RatingPicker :model-value="mySub(a.id)?.selfRating" disabled label="Your rating" />
                      </div>
                    </div>
                    <div>
                      <span class="kpi-muted">Supervisor rating</span>
                      <div style="margin-top: 6px;">
                        <RatingPicker :model-value="mySub(a.id)?.directorRating || mySub(a.id)?.finalApprovedRating" disabled label="Supervisor rating" />
                      </div>
                    </div>
                  </div>
                </div>
              </template>
            </div>
            <!-- Chat only appears while the Director has sent this KPI back for discussion -->
            <KpiDiscussionChat v-if="inDiscussion(mySub(a.id))" class="kpi-task-chat" :assignment-id="a.id"
              :subtitle="`Direct channel · ${quarter?.name || ''}`" other-name="Director" placeholder="Write a message to director…" />
          </div>
          <div class="kpi-card-empty" v-if="!myAssignments.length">No KPIs assigned to you this quarter.</div>
        </div>
      </div>
    </template>

    <!-- Director Review Dashboard -->
    <template v-if="!loading && tab === 'admin' && canManageKpi">
      <div class="card" style="margin-bottom: 16px;">
        <h3 style="margin-top: 0;">Submissions pending review</h3>
        <p class="sub" style="margin: 0 0 12px;">KPIs awaiting your rating and decision.</p>
        <div class="table-wrap">
          <table class="table hover-rows">
            <thead><tr><th>Employee</th><th>KPI</th><th>Self-rating</th><th>Status</th><th></th></tr></thead>
            <tbody>
              <tr v-for="row in allRows.filter(r => ['submitted', 'discussionRequested', 'resubmitted'].includes(r.submission?.status))" :key="row.assignment.id">
                <td>{{ row.assignment.employeeName }}</td>
                <td>{{ row.assignment.title }}</td>
                <td>{{ row.submission.selfRating }} / 5</td>
                <td><span class="pill" :class="statusClass(row.submission.status)">{{ statusLabel(row.submission.status) }}</span></td>
                <td><button class="act-pill" @click="openReview(row)">Review</button></td>
              </tr>
              <tr v-if="!allRows.some(r => ['submitted', 'discussionRequested', 'resubmitted'].includes(r.submission?.status))"><td colspan="5" class="muted">Nothing pending.</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <h3 style="margin-top: 0;">Approved KPIs</h3>
        <div class="table-wrap">
          <table class="table hover-rows">
            <thead><tr><th>Employee</th><th>KPI</th><th>Self-rating</th><th>Your rating</th><th>Final score</th><th></th></tr></thead>
            <tbody>
              <tr v-for="row in allRows.filter(r => r.submission?.status === 'done')" :key="row.assignment.id" class="clickable" @click="openReview(row)">
                <td>{{ row.assignment.employeeName }}</td>
                <td>{{ row.assignment.title }}</td>
                <td>{{ row.submission.selfRating }} / 5</td>
                <td>{{ row.submission.finalApprovedRating }} / 5</td>
                <td>{{ taskScoreText(row.assignment, row.submission) }}</td>
                <td class="chev-col"><ViewChevron label="Open KPI review" @click.stop="openReview(row)" /></td>
              </tr>
              <tr v-if="!allRows.some(r => r.submission?.status === 'done')"><td colspan="6" class="muted">No approved KPIs yet.</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>

    <template v-if="!loading && tab === 'director' && canAssignKpi">
      <div class="card" style="margin-bottom:16px;">
        <h3 style="margin-top:0;">All employees — {{ participants.length }}</h3>
        <p class="sub" style="margin:0 0 12px;">Click an employee to see their assigned KPIs, add a new one, or edit an existing one.</p>
        <div class="table-wrap">
          <table class="table hover-rows">
            <thead><tr><th>Employee</th><th>KPIs assigned</th><th>Weightage</th><th v-if="canManageKpi">Pending review</th><th></th></tr></thead>
            <tbody>
              <tr v-for="p in participants" :key="p.employeeId" style="cursor:pointer;" @click="openEmployeeKpis(p)">
                <td>{{ p.employeeName }}</td>
                <td>{{ kpisFor(p.employeeId).length }}</td>
                <td>
                  <span class="pill" :class="totalWeightage(kpisFor(p.employeeId)) === 100 ? 'green' : 'amber'">{{ totalWeightage(kpisFor(p.employeeId)) }}%</span>
                </td>
                <td v-if="canManageKpi">{{ kpisFor(p.employeeId).filter(a => subOf(a.id)?.status === 'submitted').length }}</td>
                <td><button class="act-pill" @click.stop="openEmployeeKpis(p)">View KPIs</button></td>
              </tr>
              <tr v-if="!participants.length"><td colspan="5" class="muted">No participants in this quarter yet.</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card" v-if="canManageKpi">
        <h3 style="margin-top:0;">Submissions awaiting review</h3>
        <div class="table-wrap">
          <table class="table hover-rows">
            <thead><tr><th>Employee</th><th>KPI</th><th>Self-rating</th><th>Status</th><th></th></tr></thead>
            <tbody>
              <tr v-for="row in allRows.filter(r => r.submission?.status === 'submitted')" :key="row.assignment.id">
                <td>{{ row.assignment.employeeName }}</td>
                <td>{{ row.assignment.title }}</td>
                <td>{{ row.submission.selfRating }}</td>
                <td><span class="pill amber">Submitted</span></td>
                <td><button class="act-pill" @click="openReview(row)">Review</button></td>
              </tr>
              <tr v-if="!allRows.some(r => r.submission?.status === 'submitted')"><td colspan="5" class="muted">Nothing pending.</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>

    <!-- One employee's assigned KPIs: view, add, edit -->
    <div class="modal-back" v-if="employeeKpis" @click.self="employeeKpis = null" v-esc="() => { employeeKpis = null }">
      <div class="modal" style="width: min(1000px, 96vw); max-width: 1000px;">
        <h2>{{ employeeKpis.employeeName }}'s KPIs</h2>
        <div class="notice warn" v-if="error" style="margin-bottom:10px;">{{ error }}</div>
        <div class="table-wrap">
          <table class="table hover-rows">
            <thead><tr><th>KPI</th><th>Weight</th><th>Deadline</th><template v-if="canManageKpi"><th>Self</th><th>Supervisor</th><th>Score</th><th>Status</th></template><th></th></tr></thead>
            <tbody>
              <tr v-for="a in kpisFor(employeeKpis.employeeId)" :key="a.id" :class="{ 'row-selected': editingId === a.id }">
                <td>{{ a.title }}</td>
                <td>{{ a.weightage }}%</td>
                <td>{{ a.deadline || '—' }}</td>
                <template v-if="canManageKpi">
                  <td>{{ subOf(a.id)?.selfRating ?? '—' }}</td>
                  <td>{{ subOf(a.id)?.finalApprovedRating ?? '—' }}</td>
                  <td>{{ taskScoreText(a) }}</td>
                  <td><span class="kpi-status-badge" :class="simpleStatusClass(subOf(a.id)?.status)">{{ simpleStatus(subOf(a.id)?.status) }}</span></td>
                </template>
                <td style="white-space:nowrap;">
                  <div style="display:flex; gap:6px; justify-content:flex-end;">
                    <button class="act-pill" @click="startEdit(a)">Edit</button>
                    <button class="act-pill act-danger" :disabled="saving" @click="removeAssignment(a)">Delete</button>
                    <button class="act-pill" v-if="canManageKpi && subOf(a.id)?.status === 'submitted'" @click="openReview({ assignment: a, submission: subOf(a.id) }); employeeKpis = null">Review</button>
                  </div>
                </td>
              </tr>
              <tr v-if="!kpisFor(employeeKpis.employeeId).length"><td :colspan="canManageKpi ? 8 : 4" class="muted">No KPIs assigned yet.</td></tr>
            </tbody>
          </table>
        </div>

        <div style="border-top:1px solid var(--border); margin-top:16px; padding-top:14px;">
          <h3 style="margin:0 0 10px;">{{ editingId ? 'Edit KPI' : 'Add a KPI' }}</h3>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
            <FormField label="Title" req v-model="assignForm.title" />
            <FormField label="Weightage %" req type="number" min="0" max="100" v-model="assignForm.weightage" />
            <FormField label="Target" v-model="assignForm.target" />
            <FormField label="Deadline" type="date" v-model="assignForm.deadline" />
          </div>
          <FormField label="Description" v-model="assignForm.description" />
          <FormField label="Completion criteria" v-model="assignForm.completionCriteria" />
          <p class="note" :class="{ error: Number(otherWeightage) + Number(assignForm.weightage || 0) !== 100 }">
            Weightage so far (excluding this one): {{ otherWeightage }}% + {{ assignForm.weightage || 0 }}% here
            = {{ Number(otherWeightage) + Number(assignForm.weightage || 0) }}% (must reach exactly 100% across all this employee's KPIs)
          </p>

          <p class="kpi-muted" style="font-size:12px; margin:12px 0 8px;">Deadline-based scoring for this task (optional — leave blank to use the default: 7+ days early = 5, 4–6 early = 4, 1–3 early = 4, on-time = 3, late = 1).</p>
          <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:10px;">
            <FormField label="Early if ≥ (days)" type="number" min="1" v-model="assignForm.scoringRules.earlyDays" />
            <FormField label="Early rating" type="number" min="1" max="5" v-model="assignForm.scoringRules.earlyRating" />
            <FormField label="On-time rating" type="number" min="1" max="5" v-model="assignForm.scoringRules.onTimeRating" />
            <FormField label="Overdue rating" type="number" min="1" max="5" v-model="assignForm.scoringRules.overdueRating" />
          </div>

        </div>

        <!-- 20 Nov 2026: Add KPI / Save changes sit at the bottom right, next to Close -->
        <div class="modal-foot" style="display:flex; justify-content:flex-end; gap:8px;">
          <button class="btn" @click="employeeKpis = null">Close</button>
          <button class="btn" v-if="editingId" @click="startAdd">Cancel edit</button>
          <button class="btn btn-primary" :disabled="saving" @click="saveAssignForm">{{ editingId ? 'Save changes' : 'Add KPI' }}</button>
        </div>
      </div>
    </div>

    <!-- 20 Nov 2026: Delete KPI dialog (replaces the browser's confirm pop-up) -->
    <div class="modal-back kpi-del-back" v-if="confirmDelete" @click.self="!saving && (confirmDelete = null)" v-esc="() => { !saving && (confirmDelete = null) }">
      <div class="modal kpi-del-modal" role="alertdialog" aria-labelledby="kpiDelTitle">
        <div class="kpi-del-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>
        </div>
        <h3 id="kpiDelTitle">Delete this KPI?</h3>
        <p class="kpi-del-name">{{ confirmDelete.title }}</p>
        <p class="kpi-del-meta">{{ employeeKpis?.employeeName }} · {{ confirmDelete.weightage }}% weight</p>
        <div class="notice warn kpi-del-warn" v-if="subOf(confirmDelete.id)">
          {{ employeeKpis?.employeeName || 'The employee' }} has already submitted a self-assessment for this KPI. It will no longer count.
        </div>
        <p class="kpi-del-note">This can't be undone. Their KPI weightage will drop by {{ confirmDelete.weightage }}%.</p>
        <div class="notice error" v-if="deleteError" style="margin-top:10px;">{{ deleteError }}</div>
        <div class="kpi-del-actions">
          <button class="btn" :disabled="saving" @click="confirmDelete = null">Cancel</button>
          <button class="btn kpi-del-btn" :disabled="saving" @click="doRemoveAssignment">{{ saving ? 'Deleting…' : 'Delete KPI' }}</button>
        </div>
      </div>
    </div>

    <!-- Director Review Modal — single column normally; review on the left + chat on the right while in discussion -->
    <div class="modal-back" v-if="reviewing" @click.self="reviewing = null" v-esc="() => { reviewing = null }">
      <div class="modal kpi-review-modal" :class="{ 'with-chat': inDiscussion(reviewing.submission) }">
        <div class="kpi-review-main">
          <h2 style="margin-top: 0;">Review KPI — {{ reviewing.assignment.title }}</h2>
          <p class="muted">{{ reviewing.assignment.employeeName }} | Completed: {{ reviewing.submission.completionTimestamp || '—' }} | Due: {{ reviewing.assignment.deadline || '—' }}</p>

          <!-- Employee Self-Assessment Section -->
          <div class="kpi-review-section" style="margin: 12px 0 16px;">
            <h3 style="margin: 0 0 12px;">Employee self-assessment</h3>
            <div class="kpi-rating-compare">
              <div><span class="kpi-muted">Self-rating</span><b>{{ reviewing.submission.selfRating }} / 5</b></div>
              <div><span class="kpi-muted">Completion date</span><b>{{ reviewing.submission.completionTimestamp || '—' }}</b></div>
            </div>
          </div>

          <div class="kpi-review-form">
            <h3 style="margin: 0 0 12px;">Your review</h3>
            <div class="field"><label>Your rating (1–5)</label>
              <RatingPicker v-model="reviewRating" label="Director rating" />
            </div>
            <div class="modal-foot" style="display: flex; gap: 8px; flex-wrap: wrap;">
              <button class="btn" @click="reviewing = null" style="flex: 0 0 auto;">Cancel</button>

              <!-- For pending/discussion KPIs -->
              <template v-if="['submitted', 'discussionRequested', 'resubmitted', 'pendingReview'].includes(reviewing.submission.status)">
                <button class="btn" @click="sendBack" style="flex: 1; min-width: 120px;">Send Back</button>
                <button class="btn btn-primary" @click="approve" style="flex: 1; min-width: 120px;">Approve Rating</button>
              </template>

              <!-- For done KPIs - allow reopening -->
              <template v-else-if="reviewing.submission.status === 'done'">
                <button class="btn" @click="rerateOnly" style="flex: 1; min-width: 100px;">Just Re-rate</button>
                <button class="btn btn-primary" @click="reopenForDiscussion" style="flex: 1; min-width: 160px;">Reopen & Send Back</button>
              </template>
            </div>
          </div>
        </div>

        <KpiDiscussionChat v-if="inDiscussion(reviewing.submission)" class="kpi-review-chat"
          :assignment-id="reviewing.assignment.id" :title="`Discussion with ${reviewing.assignment.employeeName}`"
          :subtitle="quarter?.name || ''" :other-name="reviewing.assignment.employeeName" />
      </div>
    </div>

  </main>
</template>

<script setup>
import { useDraft, until } from '@/lib/drafts.js';
import { nextTick } from 'vue';
import { ref, reactive, computed, watch, onMounted } from 'vue';
import FormField from '@/components/FormField.vue';
import RatingPicker from '@/components/RatingPicker.vue';
import KpiDiscussionChat from '@/components/KpiDiscussionChat.vue';
import { useSession } from '@/stores/session.js';
import { doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { listQuarters, listParticipants, getQuarter } from '@/lib/performance/quarters.js';
import {
  listAssignmentsFor, listAllAssignments, listSubmissionsFor, totalWeightage, kpiScoreFor,
  createAssignment, updateAssignment, submitSelfAssessment, provideDirectorReview, sendBackForDiscussion,
  approveKpiRating, rerateKpi, reopenAndSendBack,
  suggestDeadlineRating, customThresholds, getSubmission
} from '@/lib/performance/kpi.js';
import { avatarSrc, initialOf, roleColor } from '@/lib/avatars.js';
import { computeResult } from '@/lib/performance/results.js';
import { listStaff } from '@/lib/agreements/data.js';
import { isCohOnly } from '@/lib/performance/calc.js';
import DateInput from '@/components/DateInput.vue';

const session = useSession();
// KPI review, rating and discussions: Directors only. can('performance.edit') doesn't grant it; firestore.rules agrees.
const canManageKpi = computed(() => ['director', 'branchDirector'].includes(session.role));
// 19 Nov 2026 (firestore.rules Draft 0.90): HR also assign and edit KPIs on the "All employees" tab, for everyone except
// themselves and the Directors (a Director assigns HR's). HR don't see ratings or review status (kpiSubmissions stay Director only).
const canAssignKpi = computed(() => ['director', 'branchDirector', 'hr'].includes(session.role));

const loading = ref(true);
const saving = ref(false);
const error = ref('');
const okMsg = ref('');
// Director lands on the review dashboard by default; everyone else only ever sees their own KPIs.
const tab = ref(['director', 'branchDirector'].includes(session.role) ? 'admin' : 'mine');

const quarters = ref([]);
const quarterId = ref('');
const quarter = ref(null);
const myAssignments = ref([]);
const mySubs = ref({});
const allRows = ref([]);
const participants = ref([]);
const staffRoles = ref(null);
const employeeKpis = ref(null);
const drafts = reactive({});

const editingId = ref(null);
const blankScoringRules = () => ({ earlyDays: '', earlyRating: '', onTimeRating: '', overdueRating: '' });
const assignForm = ref({ title: '', description: '', target: '', weightage: '', deadline: '', completionCriteria: '', scoringRules: blankScoringRules() });
const otherWeightage = computed(() => {
  if (!employeeKpis.value) return 0;
  return totalWeightage(kpisFor(employeeKpis.value.employeeId).filter(a => a.id !== editingId.value));
});

const reviewing = ref(null);
const reviewRating = ref(3);

const mySub = id => mySubs.value[id] || null;
// Only these statuses show the discussion chat; every other status keeps the plain single-column card.
const DISCUSSION_STATUSES = ['discussionRequested', 'resubmitted'];
const inDiscussion = sub => DISCUSSION_STATUSES.includes(sub?.status);
// Uses this specific task's Director-configured early/on-time/overdue rule when set, otherwise the app-wide
// default (DEFAULT_DEADLINE_THRESHOLDS, unchanged) — suggestDeadlineRating itself never changed.
const suggestion = a => suggestDeadlineRating(a.deadline, drafts[a.id]?.completionTimestamp || null, a.scoringRules ? customThresholds(a.scoringRules) : undefined);

// Four display-only buckets (Not Submitted / Submitted / Pending / Done) over the five real stored statuses —
// the underlying kpiSubmissions.status values and the scoring they feed are unchanged, only how they're shown.
function simpleStatus(s) {
  // Handle new status values
  if (s === 'submitted') return 'Submitted';
  if (s === 'pendingReview') return 'Pending Review';
  if (s === 'discussionRequested') return 'Discussion Requested';
  if (s === 'resubmitted') return 'Resubmitted';
  if (s === 'done') return 'Done';
  // Handle old status values for backwards compatibility
  if (s === 'approved' || s === 'rejected') return 'Done';
  if (s === 'revisionRequested' || s === 'underReview') return 'Pending Review';
  if (s === 'inProgress') return 'Submitted';
  return 'Not Submitted';
}
function simpleStatusClass(s) {
  // Handle new status values
  if (s === 'submitted') return 'amber';
  if (s === 'pendingReview') return 'blue';
  if (s === 'discussionRequested') return 'orange';
  if (s === 'resubmitted') return 'blue';
  if (s === 'done') return 'green';
  // Handle old status values
  if (s === 'approved' || s === 'rejected') return 'green';
  if (s === 'revisionRequested' || s === 'underReview') return 'blue';
  if (s === 'inProgress') return 'amber';
  return 'grey';
}

function statusLabel(s) {
  return { 'submitted': 'Submitted', 'pendingReview': 'Pending Review', 'discussionRequested': 'Discussion Requested', 'resubmitted': 'Resubmitted', 'done': 'Done' }[s] || 'Not Submitted';
}
function statusClass(s) {
  return { 'submitted': 'amber', 'pendingReview': 'blue', 'discussionRequested': 'orange', 'resubmitted': 'blue', 'done': 'green' }[s] || 'grey';
}

function formatWhen(timestamp) {
  if (!timestamp) return '';
  const d = new Date(timestamp);
  return d.toLocaleString();
}

// Max 40 marks (or whatever the quarter's actually configured for KPI) split across tasks by weightage; each
// task's live score uses the supervisor's rating once reviewed, else the employee's own self-rating as a
// provisional preview — never silently zero before either exists.
const kpiMaxMarks = computed(() => quarter.value?.weights?.kpi ?? 40);
const taskMaxPoints = a => Math.round((Number(a.weightage || 0) / 100) * kpiMaxMarks.value * 100) / 100;
function taskScoreText(a, sub) {
  if (sub) {
    // Handle both new (directorRating/finalApprovedRating) and old field names
    const dirRating = sub.directorRating ?? sub.finalApprovedRating;
    const ratingUsed = dirRating ?? sub.selfRating ?? null;
    const max = taskMaxPoints(a);
    if (ratingUsed == null) return `— / ${max}`;
    return `${Math.round((ratingUsed / 5) * max * 100) / 100} / ${max}`;
  }
  const subFromMap = (employeeKpis.value ? subOf(a.id) : mySub(a.id));
  const dirRating = subFromMap?.directorRating ?? subFromMap?.finalApprovedRating;
  const ratingUsed = dirRating ?? subFromMap?.selfRating ?? null;
  const max = taskMaxPoints(a);
  if (ratingUsed == null) return `— / ${max}`;
  return `${Math.round((ratingUsed / 5) * max * 100) / 100} / ${max}`;
}

const myTotalWeightage = computed(() => totalWeightage(myAssignments.value));
const myDoneCount = computed(() => myAssignments.value.filter(a => ['approved', 'rejected'].includes(mySub(a.id)?.status)).length);
const myScore = computed(() => kpiScoreFor(myAssignments.value, mySubs.value, kpiMaxMarks.value));
const myScoreStatusText = computed(() => {
  const s = myScore.value;
  if (s.status === 'n/a') return 'No KPIs assigned this quarter';
  if (s.status === 'pending') return `${s.rated} of ${s.total} tasks reviewed so far`;
  return 'All tasks reviewed';
});

async function load() {
  loading.value = true;
  try {
    quarters.value = (await listQuarters()).filter(q => q.status !== 'draft' && q.status !== 'archived');
    if (!quarterId.value && quarters.value.length) quarterId.value = quarters.value[0].id;
    if (!quarterId.value) return;
    quarter.value = await getQuarter(quarterId.value);
    myAssignments.value = await listAssignmentsFor(quarterId.value, session.user.uid);
    // Seed a blank draft for every assignment IMMEDIATELY, before the next await — myAssignments.value just
    // changed, which can trigger a re-render on the next microtask tick (any await is a scheduler checkpoint).
    // If drafts[a.id] isn't guaranteed to exist yet at that point, the template crashes reading
    // drafts[a.id].completionTimestamp. This also means a transient failure fetching submissions below (e.g.
    // a permission hiccup on a brand-new, not-yet-submitted task) can no longer break the whole page.
    for (const a of myAssignments.value) if (!drafts[a.id]) drafts[a.id] = { selfRating: null, completionTimestamp: '', seeded: false };
    const subRows = await listSubmissionsFor(myAssignments.value);
    mySubs.value = Object.fromEntries(subRows.map(r => [r.assignment.id, r.submission]));
    // selfRating starts null, not a default of 3 — a pre-highlighted "Good" that nobody actually chose would
    // let an employee submit without ever touching the rating picker (same category of bug fixed in the COH
    // redesign). The Submit button stays disabled until a real rating is picked. Only seed from the existing
    // submission once, so this doesn't clobber whatever the employee is already mid-typing on a later reload.
    for (const a of myAssignments.value) {
      const d = drafts[a.id];
      if (!d.seeded) {
        const existing = mySubs.value[a.id];
        Object.assign(d, { selfRating: existing?.selfRating ?? null, completionTimestamp: existing?.completionTimestamp || '', seeded: true });
      }
    }
    if (canAssignKpi.value) {
      // Directors are scored on COH only, so they have no KPIs / TMS tasks to set and are left out of this list.
      // Role comes from the participant record, or the staff list for participants saved before roles were stored.
      if (!staffRoles.value) { try { staffRoles.value = new Map((await listStaff()).map(e => [e.uid, e.role])); } catch (_) { staffRoles.value = new Map(); } }
      participants.value = (await listParticipants(quarterId.value))
        .filter(p => p.participationStatus === 'active' && !isCohOnly(p.role || staffRoles.value.get(p.employeeId)))
        // HR don't set their own KPIs (a Director does)
        .filter(p => canManageKpi.value || p.employeeId !== session.user.uid);
      const all = await listAllAssignments(quarterId.value);
      // Submissions (ratings, review status) only for Directors; HR get the assignments alone
      allRows.value = canManageKpi.value ? await listSubmissionsFor(all) : all.map(a => ({ assignment: a, submission: null }));
    }
  } catch (e) { error.value = e.message; } finally { loading.value = false; }
}
onMounted(load);
watch(quarterId, load);

const kpisFor = uid => allRows.value.filter(r => r.assignment.employeeId === uid).map(r => r.assignment);
const subOf = assignmentId => allRows.value.find(r => r.assignment.id === assignmentId)?.submission || null;
function openEmployeeKpis(p) { employeeKpis.value = p; startAdd(); }

function startAdd() {
  editingId.value = null;
  assignForm.value = { title: '', description: '', target: '', weightage: '', deadline: '', completionCriteria: '', scoringRules: blankScoringRules() };
}
function startEdit(a) {
  editingId.value = a.id;
  assignForm.value = {
    title: a.title, description: a.description || '', target: a.target || '', weightage: a.weightage,
    deadline: a.deadline || '', completionCriteria: a.completionCriteria || '',
    scoringRules: a.scoringRules ? { ...a.scoringRules } : blankScoringRules()
  };
}
// null unless every field was actually filled in — a half-filled override would silently apply default values
// for the fields left blank, which isn't what "leave blank to use the default" should mean.
function builtScoringRules() {
  const r = assignForm.value.scoringRules;
  const filled = ['earlyDays', 'earlyRating', 'onTimeRating', 'overdueRating'].every(k => r[k] !== '' && r[k] != null);
  if (!filled) return null;
  return { earlyDays: Number(r.earlyDays), earlyRating: Number(r.earlyRating), onTimeRating: Number(r.onTimeRating), overdueRating: Number(r.overdueRating) };
}
async function saveAssignForm() {
  if (!assignForm.value.title || !assignForm.value.weightage) { error.value = 'Title and weightage are required.'; return; }
  saving.value = true; error.value = '';
  try {
    const patch = {
      title: assignForm.value.title, description: assignForm.value.description, target: assignForm.value.target,
      weightage: Number(assignForm.value.weightage), deadline: assignForm.value.deadline,
      completionCriteria: assignForm.value.completionCriteria, scoringRules: builtScoringRules()
    };
    if (editingId.value) {
      await updateAssignment(editingId.value, patch);
      okMsg.value = 'KPI updated.';
    } else {
      await createAssignment({ ...patch, quarterId: quarterId.value, employeeId: employeeKpis.value.employeeId, employeeName: employeeKpis.value.employeeName });
      okMsg.value = 'KPI added.';
    }
    const keepOpenFor = employeeKpis.value;
    await load();
    employeeKpis.value = keepOpenFor;
    startAdd();
  } catch (e) { error.value = e.message; } finally { saving.value = false; }
}

// 19 Nov 2026: delete a KPI entered by mistake (Directors any; HR the same people they assign, firestore.rules Draft 0.95).
// 20 Nov 2026: asks in the app's own dialog (confirmDelete), not the browser's pop-up. A Director is warned when the
// employee has already submitted a self-assessment for it.
const confirmDelete = ref(null);   // the KPI waiting for "Delete" in the dialog
const deleteError = ref('');
function removeAssignment(a) { deleteError.value = ''; confirmDelete.value = a; }
async function doRemoveAssignment() {
  const a = confirmDelete.value;
  if (!a) return;
  saving.value = true; error.value = ''; deleteError.value = '';
  try {
    await deleteDoc(doc(db, 'kpiAssignments', a.id));
    confirmDelete.value = null;
    if (editingId.value === a.id) startAdd();
    okMsg.value = 'KPI deleted.';
    const keepOpenFor = employeeKpis.value;
    await load();
    employeeKpis.value = keepOpenFor;
  } catch (e) {
    deleteError.value = e.code === 'permission-denied' ? 'You can\'t delete this KPI. Publish Firestore rules Draft 0.95 first.' : e.message;
  } finally { saving.value = false; }
}

async function submitMine(a) {
  const d = drafts[a.id];
  if (d.selfRating == null) { error.value = 'Choose a self-rating before submitting.'; return; }
  if (myTotalWeightage.value !== 100) { error.value = 'Your KPI weightages must total 100% before you can submit.'; return; }
  saving.value = true; error.value = '';
  try {
    await submitSelfAssessment(a, { selfRating: d.selfRating, completionTimestamp: d.completionTimestamp });
    okMsg.value = 'Self-assessment submitted.'; await load();
  } catch (e) { error.value = e.message; } finally { saving.value = false; }
}

async function openReview(row) {
  reviewing.value = row;
  const dirRating = row.submission?.directorRating ?? row.submission?.finalApprovedRating;
  reviewRating.value = dirRating || row.submission?.selfRating || 3;
}

async function sendBack() {
  if (!reviewRating.value) { error.value = 'Please provide a rating.'; return; }
  saving.value = true; error.value = '';
  try {
    await sendBackForDiscussion(reviewing.value.assignment.id, { directorRating: reviewRating.value, directorComments: '' });
    okMsg.value = 'KPI sent back for discussion.'; reviewing.value = null; await load();
  } catch (e) { error.value = e.message; } finally { saving.value = false; }
}

// After a Director rating change, refresh that employee's saved result so My Performance picks up their
// COH mark too (employees can't calculate COH themselves). Best-effort: a failure here never blocks the rating.
async function refreshResultFor(employeeId) {
  if (!quarter.value || ['finalized', 'archived'].includes(quarter.value.status)) return;
  try { await computeResult(quarter.value, employeeId); } catch (e) { console.warn('refresh result', e); }
}

async function approve() {
  if (!reviewRating.value) { error.value = 'Please provide a final rating.'; return; }
  saving.value = true; error.value = '';
  try {
    await approveKpiRating(reviewing.value.assignment.id, { directorRating: reviewRating.value, directorComments: '' });
    await refreshResultFor(reviewing.value.assignment.employeeId);
    okMsg.value = 'KPI approved and finalized.'; reviewing.value = null; await load();
  } catch (e) { error.value = e.message; } finally { saving.value = false; }
}


async function rerateOnly() {
  if (!reviewRating.value) { error.value = 'Please provide a rating.'; return; }
  saving.value = true; error.value = '';
  try {
    await rerateKpi(reviewing.value.assignment.id, reviewRating.value);
    await refreshResultFor(reviewing.value.assignment.employeeId);
    okMsg.value = 'Rating updated.'; reviewing.value = null; await load();
  } catch (e) { error.value = e.message; } finally { saving.value = false; }
}

async function reopenForDiscussion() {
  if (!reviewRating.value) { error.value = 'Please provide a rating.'; return; }
  saving.value = true; error.value = '';
  try {
    await reopenAndSendBack(reviewing.value.assignment.id, { directorRating: reviewRating.value, directorComments: '' });
    okMsg.value = 'KPI reopened and sent back for discussion.'; reviewing.value = null; await load();
  } catch (e) { error.value = e.message; } finally { saving.value = false; }
}



// 4 Dec 2026 (lib/drafts.js): after a reload or update the quarter and tab, your unsubmitted self-ratings and dates,
// the KPI being added or edited and an open review come back
const myTyped = () => Object.fromEntries(myAssignments.value.filter(a => {
  const d = drafts[a.id], s = mySubs.value[a.id];
  return d && ((d.selfRating ?? null) !== (s?.selfRating ?? null) || (d.completionTimestamp || '') !== (s?.completionTimestamp || ''));
}).map(a => [a.id, { selfRating: drafts[a.id].selfRating, completionTimestamp: drafts[a.id].completionTimestamp }]));
const kpiNow = () => {
  const p = employeeKpis.value, r = reviewing.value, x = assignForm.value;
  const adding = p && (editingId.value || x.title || x.description || x.target || x.weightage || x.deadline || x.completionCriteria);
  const mine = myTyped();
  return { quarterId: quarterId.value, tab: tab.value, mine,
    emp: p ? { id: p.employeeId, editingId: editingId.value, form: adding ? x : null } : null,
    review: r ? { id: r.assignment.id, rating: reviewRating.value } : null,
    typed: !!(adding || r || Object.keys(mine).length) };
};
useDraft({
  name: 'kpi', label: 'KPIs',
  save: kpiNow,
  stamp: d => {
    const x = d || kpiNow(), id = x.review?.id || x.emp?.editingId;
    const r = id && allRows.value.find(y => y.assignment.id === id);
    const a = r?.assignment, s = r?.submission;
    // another quarter is checked after it has loaded (restore finds nothing if the KPI is gone)
    return id && x.quarterId === quarterId.value ? JSON.stringify(a ? [a.title, a.weightage, s?.status, s?.directorRating] : '-') : '';
  },
  ready: () => !loading.value, sending: () => saving.value,
  quiet: d => !d.typed,
  async restore(d) {
    if (d.quarterId && d.quarterId !== quarterId.value && quarters.value.some(q => q.id === d.quarterId)) {
      quarterId.value = d.quarterId; await nextTick(); await until(() => !loading.value);
    }
    if (d.quarterId !== quarterId.value) return;
    tab.value = d.tab;
    for (const [id, v] of Object.entries(d.mine || {})) if (drafts[id]) Object.assign(drafts[id], v);
    const p = d.emp && participants.value.find(y => y.employeeId === d.emp.id);
    if (p) {
      openEmployeeKpis(p);
      const a = d.emp.editingId && allRows.value.find(y => y.assignment.id === d.emp.editingId)?.assignment;
      if (a) startEdit(a);
      if (d.emp.form && (a || !d.emp.editingId)) assignForm.value = d.emp.form;
    }
    const row = d.review && allRows.value.find(y => y.assignment.id === d.review.id);
    if (row) { await openReview(row); reviewRating.value = d.review.rating; }
  },
  discard() {
    reviewing.value = null; employeeKpis.value = null; startAdd();
    for (const a of myAssignments.value) { const s = mySubs.value[a.id]; if (drafts[a.id]) Object.assign(drafts[a.id], { selfRating: s?.selfRating ?? null, completionTimestamp: s?.completionTimestamp || '' }); }
  }
});
</script>

<style scoped>
.row-selected { background: var(--hover); }
.act-pill.act-danger { color: var(--red); }
/* Delete KPI dialog (20 Nov 2026) */
.kpi-del-back { z-index: 120; }
.kpi-del-modal { max-width: 400px; width: 100%; text-align: center; padding: 26px 24px 20px; }
.kpi-del-icon { width: 48px; height: 48px; margin: 0 auto 12px; border-radius: 50%; background: var(--red-soft); color: var(--red);
  display: flex; align-items: center; justify-content: center; }
.kpi-del-icon svg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.kpi-del-modal h3 { margin: 0 0 6px; font-size: 17px; }
.kpi-del-name { margin: 0; font-weight: 600; color: var(--text); word-break: break-word; }
.kpi-del-meta { margin: 2px 0 12px; font-size: 13px; color: var(--text-2); }
.kpi-del-warn { text-align: left; margin-bottom: 10px; }
.kpi-del-note { margin: 0; font-size: 13px; color: var(--text-2); }
.kpi-del-actions { display: flex; gap: 8px; margin-top: 18px; }
.kpi-del-actions .btn { flex: 1; }
.kpi-del-btn { background: var(--red); border-color: var(--red); color: #fff; }
.kpi-del-btn:hover:not(:disabled) { filter: brightness(1.08); }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }

/* Follows the account's theme (Settings > Appearance) throughout, same as the COH redesign — var(--surface),
   var(--accent) etc. already flip for light/dark mode, nothing here is a fixed palette. */
.kpi-muted { color: var(--text-2); font-size: 12px; }

.kpi-summary {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px;
  background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 16px 20px; margin-bottom: 16px;
}
.kpi-summary-value { font-size: 28px; font-weight: 700; color: var(--text); }
.kpi-summary-value small { font-size: 14px; font-weight: 500; color: var(--text-2); }
.kpi-summary-stats { display: flex; gap: 22px; }
.kpi-stat { display: flex; flex-direction: column; align-items: center; gap: 2px; }
.kpi-stat b { font-size: 18px; color: var(--text); }
.kpi-stat .kpi-warn { color: var(--amber); }

.kpi-cards { display: flex; flex-direction: column; gap: 12px; }
.kpi-card-empty { color: var(--text-2); background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 18px; text-align: center; }

.kpi-task-card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 16px; }
.kpi-task-card.with-chat { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(min(300px, 100%), 1fr); padding: 0; overflow: hidden; }
.kpi-task-card.with-chat .kpi-task-main { padding: 20px 24px; }
.kpi-task-chat { border-left: 1px solid var(--border); padding: 16px 20px; background: var(--bg, var(--chip)); }
.kpi-review-modal { max-width: 720px; max-height: 90vh; overflow-y: auto; }
.kpi-review-modal.with-chat {
  width: min(1080px, 100%); max-width: 1080px; height: min(640px, 90vh); padding: 0; overflow: hidden;
  display: grid; grid-template-columns: minmax(0, 1fr) minmax(min(340px, 100%), 1fr); grid-template-rows: minmax(0, 1fr);
}
.kpi-review-modal.with-chat .kpi-review-main { padding: 24px; overflow-y: auto; display: flex; flex-direction: column; }
.kpi-review-modal.with-chat .kpi-review-form { margin-top: auto; }
.kpi-review-chat { border-left: 1px solid var(--border); padding: 20px; background: var(--bg, var(--chip)); min-height: 0; }
/* In the modal the chat fills the whole right column instead of the card's capped height. */
.kpi-review-chat :deep(.kchat-list) { max-height: none; }
.kpi-task-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 8px; }
.kpi-task-title { font-weight: 600; font-size: 15px; color: var(--text); }
.kpi-task-desc { font-size: 13px; color: var(--text-2); margin: 4px 0 0; }

.kpi-status-badge { font-size: 11px; font-weight: 700; padding: 3px 10px; border-radius: 999px; white-space: nowrap; background: var(--chip); color: var(--text-2); }
.kpi-status-badge.amber { background: var(--amber-soft); color: var(--amber); }
.kpi-status-badge.blue { background: var(--blue-soft); color: var(--blue); }
.kpi-status-badge.green { background: var(--green-soft); color: var(--green); }
.kpi-status-badge.red { background: var(--red-soft); color: var(--red); }

.kpi-task-meta { display: flex; gap: 20px; flex-wrap: wrap; margin: 10px 0 14px; padding: 10px 0; border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); }
.kpi-task-meta > div { display: flex; flex-direction: column; gap: 2px; font-size: 13px; }
.kpi-task-meta b { color: var(--text); }

.kpi-rating-compare { display: flex; gap: 24px; margin-bottom: 8px; }
.kpi-rating-compare > div { display: flex; flex-direction: column; gap: 2px; font-size: 13px; }
.kpi-rating-compare b { font-size: 16px; color: var(--text); }

.kpi-review-section {
  padding: 12px; background: var(--chip); border-radius: var(--radius);
}

.kpi-review-section.discussion-needed {
  background: var(--orange-soft); border: 2px solid var(--orange);
}

.kpi-rating-section {
  padding: 12px; background: var(--surface); border-radius: var(--radius);
  border: 1px solid var(--border);
}

.kpi-rating-section.discussion-needed {
  border: 2px solid var(--orange); background: var(--orange-soft);
  box-shadow: 0 0 0 4px rgba(255, 152, 0, 0.1);
}

.kpi-chat-container {
  display: flex; flex-direction: column; gap: 12px;
}

.kpi-discussion-chat {
  display: flex; flex-direction: column; gap: 12px;
  background: var(--chip); padding: 16px; border-radius: var(--radius);
  max-height: 400px; overflow-y: auto; min-height: 120px;
}

.kpi-chat-empty {
  text-align: center; color: var(--text-2); padding: 24px;
  font-style: italic;
}

.kpi-chat-msg {
  display: flex; gap: 10px; align-items: flex-end;
}

.kpi-chat-msg.by-me {
  flex-direction: row-reverse;
}

.kpi-chat-avatar {
  width: 36px; height: 36px; min-width: 36px;
  border-radius: 50%; display: flex; align-items: center; justify-content: center;
  color: white; font-weight: 600; font-size: 14px;
}

.kpi-chat-bubble {
  flex: 1; max-width: 70%;
  background: var(--surface); border: 1px solid var(--border);
  border-radius: 12px; padding: 10px 12px;
}

.kpi-chat-msg.by-me .kpi-chat-bubble {
  background: var(--accent); border: 1px solid var(--accent);
}

.kpi-chat-msg-header {
  display: flex; align-items: center; gap: 8px; margin-bottom: 6px;
  flex-wrap: wrap; font-size: 12px;
}


.kpi-chat-sender {
  font-weight: 600; color: var(--text);
}

.kpi-chat-msg.by-me .kpi-chat-sender {
  color: white;
}

.kpi-chat-badge {
  background: var(--chip); padding: 2px 6px; border-radius: 3px;
  font-size: 10px; color: var(--text-2); font-weight: 500;
}

.kpi-chat-msg.by-me .kpi-chat-badge {
  background: rgba(255,255,255,0.2); color: white;
}

.kpi-chat-time {
  color: var(--text-2); font-size: 11px;
}

.kpi-chat-msg.by-me .kpi-chat-time {
  color: rgba(255,255,255,0.7);
}

.kpi-chat-edited {
  color: var(--text-2); font-size: 10px; font-style: italic;
}

.kpi-chat-msg.by-me .kpi-chat-edited {
  color: rgba(255,255,255,0.7);
}

.kpi-chat-msg-text {
  margin: 0; color: var(--text); line-height: 1.5;
  word-wrap: break-word; white-space: pre-wrap;
}

.kpi-chat-msg.by-me .kpi-chat-msg-text {
  color: white;
}

.kpi-chat-actions {
  display: flex; gap: 8px; margin-top: 8px;
}

.kpi-chat-action {
  background: none; border: none; font-size: 11px; cursor: pointer;
  padding: 0; color: var(--text-2); text-decoration: none;
}

.kpi-chat-msg.by-me .kpi-chat-action {
  color: rgba(255,255,255,0.8);
}

.kpi-chat-action:hover {
  color: var(--text);
}

.kpi-chat-msg.by-me .kpi-chat-action:hover {
  color: white;
}

.kpi-chat-input-section {
  display: flex; flex-direction: column; gap: 8px;
  background: var(--chip); padding: 12px; border-radius: var(--radius);
}

.kpi-chat-input {
  width: 100%; padding: 10px; font-size: 13px;
  border: 1px solid var(--border); border-radius: 6px;
  background: var(--surface); color: var(--text);
  font-family: inherit; resize: vertical; min-height: 60px;
}

.kpi-chat-input:focus {
  outline: none; border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent-soft);
}

.kpi-chat-input-actions {
  display: flex; justify-content: space-between; align-items: center;
}

.kpi-chat-hint {
  font-size: 11px; color: var(--text-2);
}

.kpi-chat-box {
  background: var(--chip); border-radius: var(--radius); padding: 10px;
  max-height: 200px; overflow-y: auto;
}

.kpi-chat-message {
  background: var(--surface); padding: 10px; border-radius: 6px;
  margin-bottom: 8px; font-size: 13px;
}

.kpi-chat-message.supervisor {
  border-left: 4px solid var(--accent);
}

.kpi-chat-header {
  display: flex; justify-content: space-between; gap: 8px;
  margin-bottom: 6px; font-size: 12px;
}

.kpi-chat-name {
  font-weight: 600; color: var(--text);
}

.kpi-chat-time {
  color: var(--text-2); font-size: 11px;
}

.kpi-chat-text {
  margin: 0; color: var(--text); line-height: 1.4; word-wrap: break-word;
}

.kpi-discussion-thread {
  display: flex; flex-direction: column; gap: 10px; background: var(--chip); padding: 10px; border-radius: var(--radius);
}

.kpi-thread-msg {
  background: var(--surface); padding: 10px 12px; border-radius: 6px; font-size: 13px;
}

.kpi-thread-msg.by-director { border-left: 3px solid var(--accent); }

.kpi-thread-head {
  display: flex; justify-content: space-between; gap: 8px; margin-bottom: 4px; font-size: 12px;
}

.kpi-thread-head b { color: var(--text); }

.kpi-thread-text {
  margin: 0; color: var(--text); line-height: 1.4;
}

@media (max-width: 860px) {
  .kpi-task-card.with-chat { grid-template-columns: 1fr; }
  .kpi-task-chat { border-left: none; border-top: 1px solid var(--border); }
  .kpi-review-modal.with-chat { display: block; height: auto; overflow-y: auto; }
  .kpi-review-chat { border-left: none; border-top: 1px solid var(--border); }
  .kpi-review-chat :deep(.kchat-list) { max-height: 320px; }
}
@media (max-width: 640px) {
  .kpi-summary { flex-direction: column; align-items: flex-start; }
  .kpi-task-meta { gap: 12px; }
}
</style>