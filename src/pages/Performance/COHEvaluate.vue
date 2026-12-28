<template>
  <main class="content">
    <div class="loading-bar" v-show="loading"></div>
    <!-- 3 Dec 2026: page heading added (the page had none; it matches the sidebar) -->
    <div class="page-head"><div><h1>COH Reviews</h1><div class="sub">Code of Honor reviews for the quarter.</div></div></div>

    <!-- 3 Dec 2026: the shared page tabs (app.css .tabs), same as Leave; the open tab is in the address (?tab=) -->
    <div class="tabs" role="tablist" aria-label="COH Reviews" v-if="canQuestions">
      <button type="button" role="tab" v-for="t in shownTabs" :key="t.key" :class="{ on: tab === t.key }" :aria-selected="String(tab === t.key)" @click="tab = t.key">{{ t.label }}</button>
    </div>


    <template v-if="tab === 'evaluate'">
      <div class="coh-panel">
        <h2 class="sr-only">Code of conduct peer evaluation</h2>

        <div class="coh-card" v-if="!loading && !quarter">
          <p class="coh-muted">No COH evaluation period is currently open.</p>
        </div>

        <div class="coh-card" v-else-if="!loading && !amParticipant">
          <p class="coh-strong">You are not included in this quarter's performance evaluation.</p>
        </div>

        <!-- ===================== Screen 1: colleague dashboard ===================== -->
        <template v-else-if="!loading && !activeEvaluatee">
          <div class="coh-header">
            <div>
              <div class="coh-greeting">Hello, {{ session.name }}</div>
              <div class="coh-sub">Quarter {{ quarter.name }}</div>
            </div>
          </div>

          <div class="coh-standing">
            <div class="coh-standing-item">
              <div class="coh-standing-value">{{ evaluatedMeCount }}</div>
              <div class="coh-muted">How many Evaluated You</div>
            </div>
            <div class="coh-standing-item">
              <div class="coh-standing-value">{{ notYetEvaluatedMeCount }}</div>
              <div class="coh-muted">Ready to Evaluate</div>
            </div>
            <div class="coh-standing-item">
              <div class="coh-standing-value">{{ totalCount }}</div>
              <div class="coh-muted">eligible this quarter · your overall score is on My Performance</div>
            </div>
          </div>

          <div class="coh-progress-card">
            <div class="coh-progress-top">
              <div>
                <div class="coh-progress-count">{{ evaluatedCount }} <span class="coh-muted">of {{ totalCount }} evaluated</span></div>
                <div class="coh-muted" style="font-size:13px;">{{ remaining }} remaining</div>
              </div>
              <div class="coh-progress-pct">{{ pct }}%</div>
            </div>
            <div class="coh-bar"><div class="coh-bar-fill" :style="{ width: pct + '%' }"></div></div>
          </div>

          <div class="coh-toolbar">
            <div class="coh-search">
              <svg viewBox="0 0 24 24" aria-hidden="true" v-html="NAV_ICONS.search"></svg>
              <input v-model="search" type="text" placeholder="Search colleagues…" aria-label="Search colleagues">
            </div>
            <div class="coh-filters" role="group" aria-label="Filter by status">
              <button v-for="f in FILTERS" :key="f.key" class="coh-filter-btn" :class="{ on: statusFilter === f.key }" @click="statusFilter = f.key">{{ f.label }}</button>
            </div>
            <select class="coh-sort" v-model="sortBy" aria-label="Sort colleagues">
              <option value="name">Sort: name</option>
              <option value="status">Sort: status</option>
            </select>
          </div>

          <div class="coh-list">
            <button v-for="p in filteredEvaluatees" :key="p.employeeId" class="coh-colleague-card" @click="openEvaluatee(p)">
              <div class="coh-avatar">{{ initials(p.employeeName) }}</div>
              <div class="coh-colleague-info">
                <div class="coh-colleague-name">{{ p.employeeName }}</div>
                <div class="coh-status-row">
                  <span class="coh-status-dot" :class="statusOf(p.employeeId)"></span>
                  <span class="coh-muted">{{ STATUS_TEXT[statusOf(p.employeeId)] }}</span>
                </div>
              </div>
              <svg class="coh-chevron" viewBox="0 0 24 24" aria-hidden="true" v-html="NAV_ICONS.chevronRight"></svg>
            </button>
            <div class="coh-card" v-if="!filteredEvaluatees.length">
              <p class="coh-muted">{{ evaluatees.length ? 'No colleagues match your search.' : 'No colleagues to evaluate this quarter.' }}</p>
            </div>
          </div>

          <div class="coh-received" v-if="received.length">
            <div class="coh-received-title">Evaluations you've received this quarter</div>
            <div class="coh-received-row" v-for="e in received" :key="e.id">
              <span>{{ e.evaluatorNameSnapshot }}</span>
              <span class="coh-muted">{{ formatWhen(e.submittedAt) }}</span>
            </div>
          </div>
        </template>

        <!-- ===================== Screen 2: questionnaire ===================== -->
        <template v-else-if="activeEvaluatee">
          <div class="coh-header">
            <button class="coh-icon-btn" @click="backToDashboard" aria-label="Back to colleague list">
              <svg viewBox="0 0 24 24" aria-hidden="true" v-html="NAV_ICONS.arrowLeft"></svg>
              <span>Back</span>
            </button>
            <div class="coh-q-title">
              <div class="coh-greeting" style="font-size:18px;">{{ activeEvaluatee.employeeName }}</div>
              <div class="coh-sub">Quarter {{ quarter.name }} · COH Evaluation</div>
            </div>
            <span class="coh-badge" :class="{ submitted: readOnly, update: !readOnly && lockedIds.size }">{{ readOnly ? 'Submitted' : (lockedIds.size ? 'New questions' : 'Draft') }}</span>
          </div>

          <div class="notice warn" v-if="!readOnly && lockedIds.size" style="margin-bottom:16px;">
            {{ remainingQuestions }} new question{{ remainingQuestions === 1 ? ' was' : 's were' }} added after you submitted.
            Your earlier answers are kept — answer the new one{{ remainingQuestions === 1 ? '' : 's' }} and submit again.
          </div>

          <div class="coh-progress-card">
            <div class="coh-progress-top">
              <div>
                <div class="coh-progress-count">{{ answeredCount }} <span class="coh-muted">of {{ questions.length }} answered</span></div>
                <div class="coh-muted" style="font-size:13px;">{{ remainingQuestions }} remaining</div>
              </div>
            </div>
            <div class="coh-bar"><div class="coh-bar-fill" :style="{ width: (questions.length ? answeredCount / questions.length * 100 : 0) + '%' }"></div></div>
          </div>

          <div class="coh-legend">
            <span v-for="l in LEGEND" :key="l.n" class="coh-legend-item"><b>{{ l.n }}</b> {{ l.label }}</span>
            <!-- 17 Nov 2026: one click gives 5 (Excellent) on every question still open; Undo puts the earlier marks back -->
            <span class="coh-all5" v-if="!readOnly && editableIdx.length">
              <button type="button" class="coh-all5-btn" :class="{ on: allFive }" :disabled="allFive" @click="giveAllFive">
                <span aria-hidden="true">★</span> {{ allFive ? 'All 5 stars' : 'Give all 5 stars' }}
              </button>
              <button type="button" class="coh-all5-undo" v-if="beforeAllFive" @click="undoAllFive">Undo</button>
            </span>
          </div>

          <div class="coh-card" v-if="!questions.length">
            <p class="coh-muted">No COH questions have been configured for this quarter yet.</p>
          </div>

          <div class="coh-questions">
            <div v-for="(q, i) in questions" :key="q.id" ref="questionRefs" class="coh-q-card" :class="{ unanswered: scores[i] == null }">
              <div class="coh-q-head">
                <div class="coh-q-title-row">{{ String(i + 1).padStart(2, '0') }}. {{ q.title }}</div>
                <span class="coh-q-status" :class="{ answered: scores[i] != null, new: lockedIds.size && !lockedIds.has(q.id) && scores[i] == null }">
                  {{ scores[i] != null ? 'Answered' : (lockedIds.size && !lockedIds.has(q.id) ? 'New' : 'Not answered') }}
                </span>
              </div>
              <p class="coh-q-desc" v-if="q.description">{{ q.description }}</p>
              <!-- Questions answered in the earlier submission stay locked; only new ones can be rated. -->
              <RatingPicker variant="buttons" :model-value="scores[i]" :disabled="readOnly || lockedIds.has(q.id)" :label="q.title" @update:model-value="n => selectScore(i, n)" />
            </div>
          </div>

          <div class="coh-sticky-bar">
            <div class="coh-sticky-counts">
              <span class="coh-strong">{{ answeredCount }}</span> answered · <span class="coh-muted">{{ remainingQuestions }} remaining</span>
            </div>
            <div class="coh-sticky-actions">
              <button class="coh-btn-ghost" :disabled="currentIndex <= 0" @click="goTo(currentIndex - 1)">Previous</button>
              <button class="coh-btn-ghost" :disabled="currentIndex >= questions.length - 1" @click="goTo(currentIndex + 1)">Next</button>
              <button v-if="!readOnly" class="coh-btn-primary" :disabled="!canSubmit || submitting" @click="showConfirm = true">Submit evaluation</button>
            </div>
          </div>
        </template>

        <!-- Confirm submit -->
        <div class="coh-overlay" v-if="showConfirm" @click.self="showConfirm = false">
          <div class="coh-dialog">
            <h3>{{ lockedIds.size ? 'Submit your new answers?' : 'Submit this evaluation?' }}</h3>
            <p class="coh-muted" v-if="lockedIds.size">Your answers to the new question{{ lockedIds.size === questions.length - 1 ? '' : 's' }} are added to your earlier evaluation of {{ activeEvaluatee?.employeeName }}. Your earlier answers don't change. HR/Director will review it again.</p>
            <p class="coh-muted" v-else>You rated {{ activeEvaluatee?.employeeName }} on all {{ questions.length }} questions. Your name and ratings will be visible to them, and this cannot be edited once HR/Director reviews it.</p>
            <div class="coh-dialog-actions">
              <button class="coh-btn-ghost" @click="showConfirm = false">Cancel</button>
              <button class="coh-btn-primary" :disabled="submitting" @click="doSubmit">Confirm &amp; submit</button>
            </div>
          </div>
        </div>

        <!-- Success -->
        <div class="coh-overlay" v-if="showSuccess">
          <div class="coh-dialog coh-success">
            <svg viewBox="0 0 24 24" aria-hidden="true" v-html="NAV_ICONS.check"></svg>
            <h3>Evaluate Done</h3>
          </div>
        </div>
      </div>
    </template>

    <!-- 19 Nov 2026 (Khairul): who rated who and each mark, any quarter, for data cleaning -->
    <!-- Settings (20 Nov 2026): rater groups for quick picking on Assigned raters -->
    <template v-else-if="tab === 'settings' && canManageQuestions">
      <CohGroupsSettings />
    </template>

    <template v-else-if="tab === 'monitor' && canManageQuestions">
      <div class="card">
        <h3 style="margin-top:0;">Team COH overview — {{ quarter ? quarter.name : 'no evaluation period open' }}</h3>
        <p class="sub" style="margin:0 0 14px;">Per employee: how many colleagues have rated them, how many haven't yet, and their average rating so far this quarter.</p>
        <div class="table-wrap" v-if="quarter">
          <table class="table hover-rows">
            <thead><tr><th>Employee</th><th>Evaluated by</th><th>Not yet</th><th>Average</th></tr></thead>
            <tbody>
              <tr v-for="r in monitorRows" :key="r.employeeId">
                <td>{{ r.employeeName }}</td>
                <td>{{ r.evaluatedBy }}</td>
                <td>
                  <span class="pill" :class="r.notYet === 0 ? 'green' : 'amber'">{{ r.notYet }}</span>
                </td>
                <td>{{ r.average != null ? r.average.toFixed(2) + ' / 5' : '—' }}</td>
              </tr>
              <tr v-if="!monitorRows.length"><td colspan="4" class="muted">No participants in this quarter.</td></tr>
            </tbody>
          </table>
        </div>
        <p class="muted" v-else>No COH evaluation period is currently open.</p>
      </div>
    </template>

    <template v-else-if="tab === 'questions' && canQuestions">
      <!-- Questions per quarter (12 Nov 2026): each quarter has its own set; a new quarter can start from another quarter's. -->
      <div class="card" style="margin-bottom:16px;">
        <h3 style="margin-top:0;">Questions for a quarter</h3>
        <div class="coh-q-bar">
          <label for="mqQuarter">Quarter</label>
          <select id="mqQuarter" class="select" v-model="manageQuarterId" :disabled="saving">
            <option v-for="q in quartersAll" :key="q.id" :value="q.id">{{ q.name }}</option>
          </select>
          <span class="pill" :class="manage.own ? 'green' : 'amber'" v-if="manageQuarterId && !manageLoading">
            {{ manage.own ? `Its own questions · ${manage.questions.length}` : `Shared questions · ${manage.questions.length}` }}
          </span>
        </div>
        <p class="note" v-if="manageQuarterId && !manage.own && manage.questions.length">
          This quarter has no set of its own yet, so it uses the shared questions. The first change you make here gives it its own set; other quarters are not changed.
        </p>
        <p class="note" v-if="manageQuarterId && manage.hasEvaluations">Evaluations have started in this quarter. You can still add, edit or delete questions, but not replace them with another quarter's.</p>
        <div class="coh-q-bar" v-if="otherQuarters.length">
          <label for="mqFrom">Use the questions of</label>
          <select id="mqFrom" class="select" v-model="copyFrom" :disabled="saving || manage.hasEvaluations">
            <option value="">Choose a quarter</option>
            <option v-for="q in otherQuarters" :key="q.id" :value="q.id">{{ q.name }}</option>
          </select>
          <template v-if="confirmCopy">
            <span class="muted">Replace this quarter's {{ manage.questions.length }} question{{ manage.questions.length === 1 ? '' : 's' }}?</span>
            <button class="btn btn-sm btn-danger" :disabled="saving" @click="copyQuarter">Yes, replace</button>
            <button class="btn btn-sm" :disabled="saving" @click="confirmCopy = false">No</button>
          </template>
          <button v-else class="btn" :disabled="saving || !copyFrom || manage.hasEvaluations" @click="manage.own && manage.questions.length ? (confirmCopy = true) : copyQuarter()">Copy questions</button>
        </div>
      </div>

      <div class="card" style="margin-bottom:16px;" v-if="manageQuarterId">
        <h3 style="margin-top:0;">Add a question</h3>
        <FormField label="Title" req v-model="newQ.title" placeholder="Demonstrates responsibility and accountability" />
        <FormField label="Description (optional)" v-model="newQ.description" />
        <button class="btn btn-primary" :disabled="saving || !newQ.title" @click="addQuestion">Add question</button>
      </div>

      <div class="card" v-if="manageQuarterId">
        <h3 style="margin-top:0;">{{ manageQuarterName }} questions</h3>
        <div class="table-wrap">
          <table class="table hover-rows">
            <thead><tr><th>Order</th><th>Title</th><th>Description</th><th>Active</th><th></th></tr></thead>
            <tbody>
              <!-- Drag and drop (12 Nov 2026): drag a row by its grip; the line shows where it lands. The arrows still work. -->
              <tr v-for="(q, i) in manage.questions" :key="q.id"
                :class="{ 'coh-ghost': dragId === q.id, 'coh-before': showLine && dropAt === i, 'coh-after': showLine && dropAt === manage.questions.length && i === manage.questions.length - 1 }"
                @dragover="overRow($event, i)" @drop.prevent="dropRow">
                <td class="coh-order">
                  <span class="coh-grip" draggable="true" title="Drag to move" aria-hidden="true" @dragstart="startRowDrag($event, q)" @dragend="endRowDrag">⠿</span>
                  <button class="act-pill" :disabled="i === 0" @click="moveQuestion(i, -1)">↑</button>
                  <button class="act-pill" :disabled="i === manage.questions.length - 1" @click="moveQuestion(i, 1)">↓</button>
                </td>
                <td><input class="input" v-model="q.title" @change="saveEdit(q, { title: q.title })"></td>
                <td><input class="input" v-model="q.description" @change="saveEdit(q, { description: q.description })"></td>
                <td><input type="checkbox" :checked="q.active !== false" @change="saveEdit(q, { active: $event.target.checked })"></td>
                <!-- Delete (12 Nov 2026): asks first; the question then leaves every list -->
                <td class="coh-del">
                  <template v-if="deleting === q.id">
                    <span class="muted">Delete it?</span>
                    <button class="btn btn-sm btn-danger" :disabled="saving" @click="removeQuestion(q)">Yes, delete</button>
                    <button class="btn btn-sm" :disabled="saving" @click="deleting = ''">No</button>
                  </template>
                  <button v-else class="btn btn-sm" :disabled="saving" @click="deleting = q.id">Delete</button>
                </td>
              </tr>
              <tr v-if="!manage.questions.length"><td colspan="5" class="muted">{{ manageLoading ? 'Loading…' : 'No questions for this quarter yet. Add one above, or use another quarter\'s.' }}</td></tr>
            </tbody>
          </table>
        </div>
        <p class="note">Changes here are for {{ manageQuarterName }} only. Disabling a question (unticking Active) keeps its history intact but stops it appearing in new evaluations.
          Delete removes it from this quarter's list, its new evaluations and its One To One forms; marks already given for it are kept in the evaluations.</p>
      </div>
    </template>

    <!-- Assigned raters (17 Nov 2026 Housekeeping; 19 Nov 2026 three groups: Interns, Housekeeping, General). HR picks who
         rates each person in a group, and whom they rate. Nobody else rates them, and they rate nobody else
         (firestore.rules hkPairOk checks the same pairs, Draft 0.92). -->
    <template v-else-if="tab === 'housekeeping' && canManageQuestions">
      <div class="card" style="margin-bottom:16px;">
        <h3 style="margin-top:0;">Assigned raters</h3>
        <p class="sub" style="margin:0 0 12px;">Interns, housekeepers and anyone in General use the same questions as everyone else. Only the people you pick here rate them, and they rate only the people you pick for them. Other staff don't see them on their list.</p>
        <div class="coh-q-bar">
          <label for="hkQuarter">Quarter</label>
          <select id="hkQuarter" class="select" v-model="hk.quarterId" :disabled="hk.saving">
            <option v-for="q in quartersAll" :key="q.id" :value="q.id">{{ q.name }}</option>
          </select>
          <span class="pill amber" v-if="hk.dirty">Not saved yet</span>
          <span class="push"></span>
          <button class="btn btn-primary" :disabled="hk.saving || !hk.dirty" @click="hkSave">{{ hk.saving ? 'Saving…' : 'Save' }}</button>
        </div>
        <div class="notice error" v-if="hk.error">{{ hk.error }}</div>
        <div class="notice ok" v-if="hk.ok">{{ hk.ok }}</div>
      </div>

      <p class="muted" v-if="hk.loading">Loading…</p>
      <template v-else><div class="card" style="margin-bottom:16px;" v-for="sec in hkSections" :key="sec.key">
        <div class="coh-q-bar hk-sec-bar" style="margin-bottom:8px;">
          <h3 style="margin:0;">{{ sec.title }} <small class="hk-count" style="display:inline;">{{ sec.rows.length }}</small></h3>
          <span class="push"></span>
          <!-- General: HR adds people by hand (not interns or housekeepers, who have their own groups) -->
          <template v-if="sec.key === 'general'">
            <label class="sr-only" for="hkGenAdd">Add a person to General</label>
            <select id="hkGenAdd" class="select" :disabled="hk.saving || !hkGeneralLeft.length" @change="hkAddGeneral($event)">
              <option value="">{{ hkGeneralLeft.length ? '+ Add a person to General' : 'Everyone added' }}</option>
              <option v-for="p in hkGeneralLeft" :key="p.uid" :value="p.uid">{{ p.name }}</option>
            </select>
          </template>
          <button class="btn" :disabled="hk.saving || !sec.rows.length || !hkBosses.length" @click="hkAddBosses(sec.rows)"
            :title="'Adds ' + hkBosses.map(p => p.name).join(', ') + ' to the raters of everyone in ' + sec.title">Directors and HR rate everyone here</button>
        </div>
        <p class="sub" style="margin:0 0 12px;">{{ sec.hint }}</p>
        <!-- 20 Nov 2026: one block per person instead of a table. Names read as plain text; "Choose people" (tick several,
             type to search) and "+ Add group" edit each list. -->
        <div class="hk-list" v-if="sec.rows.length">
          <div class="hk-person" v-for="r in sec.rows" :key="r.uid">
            <!-- 20 Nov 2026 (option D, scales to many people): one compact line per person with the two counts; click a count
                 to open that list underneath (names in columns) with Choose people and + Add group -->
            <div class="hk-row">
              <span class="hk-who"><b>{{ r.name }}</b>
                <button v-if="sec.key === 'general'" type="button" class="link-btn" :disabled="hk.saving" @click="hkRemoveGeneral(r.uid)">Remove from General</button></span>
              <button v-for="side in HK_SIDES" :key="side.key" type="button" class="hk-tog" :class="{ on: hkOpen[r.uid] === side.key, zero: !r[side.key].length }"
                :aria-expanded="String(hkOpen[r.uid] === side.key)" @click="hkOpen[r.uid] = hkOpen[r.uid] === side.key ? '' : side.key">
                {{ side.label }} <b>{{ r[side.key].length }}</b> <span aria-hidden="true">{{ hkOpen[r.uid] === side.key ? '▴' : '▾' }}</span></button>
            </div>
            <template v-for="side in HK_SIDES" :key="side.key">
              <div class="hk-panel" v-if="hkOpen[r.uid] === side.key">
                <div class="hk-panel-bar">
                  <span class="hk-lbl">{{ side.key === 'ratedBy' ? `Who rates ${r.name}` : `Who ${r.name} rates` }}</span>
                  <span class="hk-ctl">
                    <OptionPicker multiple searchable picked-first down display="Choose people" :model-value="r[side.key].map(p => p.uid)" :options="hkOptions(r.uid)"
                      :label="side.label + ': ' + r.name" :disabled="hk.saving" @update:model-value="list => hkSetSide(r.uid, side.key, list)" />
                    <OptionPicker v-if="hk.groups.length" down display="+ Add group" model-value="" :options="hkGroupOptions(r, side.key)"
                      :label="'Add a group to ' + side.label + ': ' + r.name" :disabled="hk.saving" @update:model-value="g => hkAddGroup(r, side.key, g)" />
                  </span>
                </div>
                <ul class="hk-cols" v-if="r[side.key].length"><li v-for="p in [...r[side.key]].sort((x, y) => x.name.localeCompare(y.name))" :key="p.uid">{{ p.name }}</li></ul>
                <p class="hk-none" v-else>Nobody yet. Use Choose people or + Add group.</p>
              </div>
            </template>
          </div>
        </div>
        <p class="muted" v-else>{{ sec.empty }}</p>
      </div></template>
      <p class="note" v-if="!hk.loading">Only people taking part in this quarter can be picked. Someone in a group with nobody under "Rated by" gets no COH marks.</p>
    </template>
  </main>
</template>

<script setup>
import { can } from '@/lib/access.js';
import { toast } from '@/lib/toast.js';
import { useDraft, until } from '@/lib/drafts.js';
import { ref, reactive, computed, watch, onMounted, nextTick } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import RatingPicker from '@/components/RatingPicker.vue';
import FormField from '@/components/FormField.vue';
import CohGroupsSettings from '@/components/CohGroupsSettings.vue';
import { NAV_ICONS } from '@/components/NavIcons.js';
import { useSession } from '@/stores/session.js';
import { listQuarters, listParticipants } from '@/lib/performance/quarters.js';
import { normalizeStatus } from '@/lib/performance/quarterStatus.js';
import {
  listQuestions, listQuestionsFor, quarterHasEvaluations, ensureOwnSet, copyQuestionsFrom, createQuestion, saveQuestion, deleteQuestion,
  listEvaluatees, listGiven, listReceived, listAllForQuarter, getEvaluation, submitEvaluation, loadRatingRules, savePairs, listGroups
} from '@/lib/performance/coh.js';
import { nextOrder } from '@/lib/performance/cohQuestions.js';
import OptionPicker from '@/components/OptionPicker.vue';
import { HK_ROLE, ratersOf, ratedByList, ratesList, setRatedBy, setRates } from '@/lib/housekeeping.js';
import { ROLE_LABEL } from '@/lib/firebase.js';
import { dropIndex, moveTo } from '@/lib/agreements/fields.js';
import { startDragScroll } from '@/lib/agreements/drag-scroll.js';

const session = useSession();
// Confirmed business rule: only Director and HR may configure COH questions — not whoever happens to hold the
// generic performance.edit tick (that tick still governs Quarters/KPI/TMS admin elsewhere).
const canManageQuestions = computed(() => session.role === 'director' || session.role === 'hr');
// 28 Dec 2026: the COH questions tick opens Manage questions only, never other people's reviews
const canQuestions = computed(() => canManageQuestions.value || can(session, 'cohQuestions.view'));
const tab = ref('evaluate');
const COH_TABS = [{ key: 'evaluate', label: 'Evaluate' }, { key: 'monitor', label: 'Team overview' }, { key: 'questions', label: 'Manage questions' },
  { key: 'housekeeping', label: 'Assigned raters' }, { key: 'settings', label: 'Settings' }];
const shownTabs = computed(() => (canManageQuestions.value ? COH_TABS : COH_TABS.filter(t => t.key === 'evaluate' || t.key === 'questions')));
const route = useRoute(), router = useRouter();

const loading = ref(true);
const saving = ref(false);
const submitting = ref(false);
const error = ref('');

const quarter = ref(null);
const amParticipant = ref(false);
const evaluatees = ref([]);
const givenList = ref([]);
const received = ref([]);
// Manage questions: the quarter being managed and its set (12 Nov 2026: each quarter has its own questions).
const quartersAll = ref([]);
const manageQuarterId = ref('');
const manage = ref({ questions: [], own: true, hasEvaluations: false });
const manageLoading = ref(false);
const copyFrom = ref('');
const confirmCopy = ref(false);
const manageQuarterName = computed(() => quartersAll.value.find(q => q.id === manageQuarterId.value)?.name || 'This quarter');
const otherQuarters = computed(() => quartersAll.value.filter(q => q.id !== manageQuarterId.value));
async function reloadManage() {
  const id = manageQuarterId.value;
  if (!id) { manage.value = { questions: [], own: true, hasEvaluations: false }; return; }
  manageLoading.value = true;
  try {
    const [set, hasEvaluations] = await Promise.all([listQuestionsFor(id), quarterHasEvaluations(id)]);
    if (id === manageQuarterId.value) manage.value = { questions: set.questions, own: set.own || !set.shared, hasEvaluations };
  } catch (e) { error.value = e.message; }
  manageLoading.value = false;
}
watch(manageQuarterId, () => { copyFrom.value = ''; confirmCopy.value = false; deleting.value = ''; reloadManage(); });
// Before a change: make sure the managed quarter has its own set. Returns a function that gives a question's id in that set.
async function ownSetFirst() {
  if (manage.value.own) return id => id;
  const map = await ensureOwnSet(manageQuarterId.value, quartersAll.value.map(q => q.id));
  return id => map[id] || id;
}
const deleting = ref('');   // id of the question being asked "Delete it?"
const newQ = ref({ title: '', description: '' });

// ---- Screen 1: dashboard ----
const search = ref('');
const statusFilter = ref('all');
const sortBy = ref('name');
const FILTERS = [{ key: 'all', label: 'All' }, { key: 'pending', label: 'Pending' }, { key: 'completed', label: 'Completed' }];

const given = uid => givenList.value.some(g => g.evaluateeId === uid);

// Which of this quarter's active questions you've already answered for each colleague. If a question is added
// (or switched back to Active) after you submitted, that colleague goes back to "New questions" until you answer it.
const activeQuestionIds = ref([]);
const answeredBy = ref(new Map());   // evaluateeId -> Set of questionIds you answered
const STATUS_TEXT = { pending: 'Pending', update: 'New questions to answer', done: 'Completed' };
function statusOf(uid) {
  if (!given(uid)) return 'pending';
  const answered = answeredBy.value.get(uid);
  if (!answered) return 'done';   // answers couldn't be loaded: don't block the person
  return activeQuestionIds.value.every(id => answered.has(id)) ? 'done' : 'update';
}
async function loadAnswered() {
  activeQuestionIds.value = (await listQuestions(quarter.value.id)).map(q => q.id);
  const entries = await Promise.all(givenList.value.map(async g => {
    try {
      const ev = await getEvaluation(quarter.value.id, session.user.uid, g.evaluateeId);
      return [g.evaluateeId, new Set((ev?.ratings || []).map(r => r.questionId))];
    } catch { return null; }
  }));
  answeredBy.value = new Map(entries.filter(Boolean));
}

const evaluatedCount = computed(() => evaluatees.value.filter(p => statusOf(p.employeeId) === 'done').length);
const totalCount = computed(() => evaluatees.value.length);
const remaining = computed(() => totalCount.value - evaluatedCount.value);
const pct = computed(() => totalCount.value ? Math.round((evaluatedCount.value / totalCount.value) * 1000) / 10 : 0);

const filteredEvaluatees = computed(() => {
  const q = search.value.trim().toLowerCase();
  let list = evaluatees.value.filter(p => {
    if (q && !p.employeeName.toLowerCase().includes(q)) return false;
    // "Pending" includes colleagues you rated before but who now have new questions.
    if (statusFilter.value === 'pending') return statusOf(p.employeeId) !== 'done';
    if (statusFilter.value === 'completed') return statusOf(p.employeeId) === 'done';
    return true;
  });
  list = [...list];
  const rank = { pending: 0, update: 1, done: 2 };
  if (sortBy.value === 'name') list.sort((a, b) => a.employeeName.localeCompare(b.employeeName));
  else list.sort((a, b) => rank[statusOf(a.employeeId)] - rank[statusOf(b.employeeId)] || a.employeeName.localeCompare(b.employeeName));
  return list;
});

const initials = name => (name || '?').split(' ').filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
const formatWhen = ts => ts?.toDate ? ts.toDate().toLocaleDateString() : '—';

// "How many people evaluated me" is scoped to THIS quarter's own participant roster (totalCount, computed
// above from listParticipants(quarterId)) — if only 10 people are in Q3, the denominator is 10, not however
// many employees exist company-wide. received.length never exceeds totalCount since evaluatorId/evaluateeId
// are both drawn from that same roster.
const evaluatedMeCount = computed(() => received.value.length);
// 17 Nov 2026: out of the people who should rate me (for a housekeeper, only the ones HR assigned)
const myRaterCount = ref(0);
const notYetEvaluatedMeCount = computed(() => Math.max(0, myRaterCount.value - evaluatedMeCount.value));

// ---- Director/HR: team overview (every employee's received-evaluation count and average, not just your own) ----
const monitorParticipants = ref([]);
const allEvaluations = ref([]);
const rateRules = ref({ roleOf: () => '', special: () => false, pairs: {} });
const monitorRows = computed(() => {
  const uids = monitorParticipants.value.map(p => p.employeeId), { roleOf, pairs, special } = rateRules.value;
  return monitorParticipants.value.map(p => {
    const theirs = allEvaluations.value.filter(e => e.evaluateeId === p.employeeId && (e.status === 'submitted' || e.status === 'approved'));
    return {
      employeeId: p.employeeId, employeeName: p.employeeName,
      evaluatedBy: theirs.length,
      notYet: Math.max(0, ratersOf(p.employeeId, uids, roleOf, pairs, special).length - theirs.length),
      average: theirs.length ? Math.round((theirs.reduce((s, e) => s + e.averageRating, 0) / theirs.length) * 100) / 100 : null
    };
  }).sort((a, b) => a.employeeName.localeCompare(b.employeeName));
});

// ---- Screen 2: questionnaire ----
const activeEvaluatee = ref(null);
const questions = ref([]);
const scores = ref([]);
const readOnly = ref(false);
// Questions answered in an earlier submission: shown, but locked. Empty for a first-time evaluation.
const lockedIds = ref(new Set());
// The earlier submission's ratings, kept so answers to since-disabled questions aren't dropped on resubmit.
const existingRatings = ref([]);
const currentIndex = ref(0);
const showConfirm = ref(false);
const showSuccess = ref(false);
const questionRefs = ref([]);

const LEGEND = [{ n: 1, label: 'Attention' }, { n: 2, label: 'Fair' }, { n: 3, label: 'Good' }, { n: 4, label: 'Very Good' }, { n: 5, label: 'Excellent' }];

const answeredCount = computed(() => scores.value.filter(s => s != null).length);
const remainingQuestions = computed(() => questions.value.length - answeredCount.value);
const canSubmit = computed(() => !readOnly.value && questions.value.length > 0 && answeredCount.value === questions.value.length);

const draftKey = uid => `coh-draft-${quarter.value.id}-${session.user.uid}-${uid}`;
function loadDraft(uid) {
  try { return JSON.parse(localStorage.getItem(draftKey(uid)) || 'null'); } catch { return null; }
}
// Drafts are saved by question id (not position), so adding or reordering questions doesn't shift answers.
function saveDraft(uid) {
  try {
    const byId = Object.fromEntries(questions.value.map((q, i) => [q.id, scores.value[i]]));
    localStorage.setItem(draftKey(uid), JSON.stringify({ byId, savedAt: Date.now() }));
  } catch { /* storage unavailable, autosave is best-effort */ }
}
// Reads both the new by-id drafts and older drafts saved by position.
const draftScore = (draft, q, i) => (draft?.byId ? draft.byId[q.id] : draft?.scores?.[i]) ?? null;
function clearDraft(uid) {
  try { localStorage.removeItem(draftKey(uid)); } catch { /* ignore */ }
}

async function load() {
  loading.value = true;
  try {
    const quarters = await listQuarters();
    // COH is open while the quarter is Active (old 'evaluation' / 'pendingApproval' quarters count as Active too).
    quarter.value = quarters.find(q => normalizeStatus(q.status) === 'active') || null;
    if (canQuestions.value) {
      quartersAll.value = quarters;
      if (!manageQuarterId.value) manageQuarterId.value = (quarter.value || quarters[0])?.id || '';   // its watcher loads the questions
    }
    if (!quarter.value) return;
    const [parts, rules] = await Promise.all([listParticipants(quarter.value.id), loadRatingRules(quarter.value.id)]);
    const activeParts = parts.filter(p => p.participationStatus === 'active');
    rateRules.value = rules;
    myRaterCount.value = ratersOf(session.user.uid, activeParts.map(p => p.employeeId), rules.roleOf, rules.pairs, rules.special).length;
    if (canManageQuestions.value) {
      monitorParticipants.value = activeParts;
      allEvaluations.value = await listAllForQuarter(quarter.value.id);
    }
    amParticipant.value = activeParts.some(p => p.employeeId === session.user.uid);
    if (!amParticipant.value) return;
    evaluatees.value = await listEvaluatees(quarter.value.id, session.user.uid, rules);
    givenList.value = await listGiven(quarter.value.id, session.user.uid);
    received.value = await listReceived(quarter.value.id, session.user.uid);
    await loadAnswered();
  } catch (e) { error.value = e.message; } finally { loading.value = false; }
}
// 3 Dec 2026: after loading, open the tab in the address (Directors and HR only); switching tabs writes it back
onMounted(async () => {
  await load();
  const t = route.query.tab;
  if (canQuestions.value && t !== 'evaluate' && shownTabs.value.some(x => x.key === t)) tab.value = t;
});
watch(() => route.query.tab, t => {
  if (route.path !== '/Performance/coh') return;
  const v = canQuestions.value && shownTabs.value.some(x => x.key === t) ? t : 'evaluate';
  if (v !== tab.value) tab.value = v;
});
watch(tab, t => { if ((route.query.tab || 'evaluate') === t) return; const q = { ...route.query }; if (t === 'evaluate') delete q.tab; else q.tab = t; router.replace({ query: q }); });

// ---- Assigned raters (17 Nov 2026 Housekeeping; 19 Nov 2026 Interns, Housekeeping, General), HR and Directors ----
const hk = reactive({ quarterId: '', parts: [], groups: [], roleOf: () => '', nameOf: () => '', isIntern: () => false, general: [], pairs: {}, dirty: false, loading: false, saving: false, error: '', ok: '' });
// 20 Nov 2026: names from Staff accounts first (a participant can be saved with just "Staff"); someone still in a list
// who no longer takes part in this quarter shows as "(not in this quarter)" and is dropped when you save
const hkPeople = computed(() => hk.parts.map(p => ({ uid: p.employeeId, name: hk.nameOf(p.employeeId) || (p.employeeName !== 'Staff' && p.employeeName) || 'No name on Staff accounts', role: hk.roleOf(p.employeeId) || p.role || '' })));
const nameOfUid = uid => hkPeople.value.find(p => p.uid === uid)?.name || `${hk.nameOf(uid) || 'Former staff'} (not in this quarter)`;
const asPeople = uids => uids.map(uid => ({ uid, name: nameOfUid(uid) }));
// One group each: housekeepers by role, interns by the HR details tick, General by hand (a person can't be in two)
const hkGroupOf = p => p.role === HK_ROLE ? 'housekeeping' : hk.isIntern(p.uid) ? 'intern' : hk.general.includes(p.uid) ? 'general' : '';
const hkRowsOf = key => hkPeople.value.filter(p => hkGroupOf(p) === key)
  .map(p => ({ uid: p.uid, name: p.name, ratedBy: asPeople(ratedByList(p.uid, hk.pairs)), rates: asPeople(ratesList(p.uid, hk.pairs)) }))
  .sort((a, b) => a.name.localeCompare(b.name));
const hkSections = computed(() => [
  { key: 'intern', title: 'Interns', who: 'Intern', rows: hkRowsOf('intern'),
    hint: 'Added on their own: anyone ticked Intern on Staff accounts > HR details who takes part in this quarter.',
    empty: 'No interns in this quarter. Tick Intern on Staff accounts > HR details, and add them as participants on Quarterly Management.' },
  { key: 'housekeeping', title: 'Housekeeping', who: 'Housekeeper', rows: hkRowsOf('housekeeping'),
    hint: 'Added on their own: anyone whose role is Housekeeping on Staff accounts who takes part in this quarter.',
    empty: 'No housekeepers in this quarter. Add them as participants on Quarterly Management first (their role must be Housekeeping on Staff accounts).' },
  { key: 'general', title: 'General', who: 'Person', rows: hkRowsOf('general'),
    hint: 'Anyone else whose raters you want to pick by hand. Once added, only the people you pick rate them.',
    empty: 'Nobody in General. Use "+ Add a person to General".' }
]);
// Who can still go into General: participants not already in a group
const hkGeneralLeft = computed(() => hkPeople.value.filter(p => !hkGroupOf(p)).map(p => ({ ...p, name: `${p.name} (${ROLE_LABEL[p.role] || p.role || 'Staff'})` }))
  .sort((a, b) => a.name.localeCompare(b.name)));
function hkAddGeneral(e) { const uid = e.target.value; e.target.value = ''; if (!uid) return; hk.general = [...hk.general, uid]; hk.dirty = true; hk.ok = ''; }
// Their pairs with people outside the groups are dropped when you save (everyone rates them as usual again)
function hkRemoveGeneral(uid) { hk.general = hk.general.filter(u => u !== uid); hk.dirty = true; hk.ok = ''; }
// Directors and HR taking part in the quarter
const hkBosses = computed(() => hkPeople.value.filter(p => p.role === 'director' || p.role === 'hr'));
const hkBase = ref('');   // Assigned raters as loaded, for the draft
async function hkLoad() {
  const id = hk.quarterId;
  if (!id) return;
  hk.loading = true; hk.error = ''; hk.ok = ''; hk.dirty = false;
  try {
    const [parts, rules] = await Promise.all([listParticipants(id), loadRatingRules(id)]);
    if (id !== hk.quarterId) return;
    hk.parts = parts.filter(p => p.participationStatus === 'active');
    try { hk.groups = await listGroups(); } catch (e) { hk.groups = []; }   // rater groups (Settings); none before Draft 0.93 is published
    hk.roleOf = rules.roleOf; hk.nameOf = rules.nameOf; hk.isIntern = rules.isIntern; hk.general = [...rules.general]; hk.pairs = rules.pairs;
    hkBase.value = JSON.stringify([rules.general, rules.pairs]);
  } catch (e) { hk.error = e.message; }
  hk.loading = false;
}
watch(() => hk.quarterId, hkLoad);
watch(tab, t => { if (t === 'housekeeping' && !hk.quarterId) hk.quarterId = (quarter.value || quartersAll.value[0])?.id || ''; });
// 20 Nov 2026: the two lists per person, edited with a multi-select (uids) and group quick picks (Settings > Rater groups)
const HK_SIDES = [{ key: 'ratedBy', label: 'Rated by' }, { key: 'rates', label: 'Rates' }];
const hkOpen = reactive({});   // uid -> 'ratedBy' | 'rates' | '' (which list is open under that person)
function hkSetSide(uid, key, uids) { hk.pairs = key === 'ratedBy' ? setRatedBy(hk.pairs, uid, uids) : setRates(hk.pairs, uid, uids); hk.dirty = true; hk.ok = ''; }
const hkOptions = uid => hkPeople.value.filter(p => p.uid !== uid)
  .map(p => ({ value: p.uid, label: `${p.name} (${ROLE_LABEL[p.role] || p.role || 'Staff'})` })).sort((a, b) => a.label.localeCompare(b.label));
// Who a group would add to this list: members taking part in the quarter, not the person themself, not already listed
function hkGroupAdds(r, key, g) {
  const have = new Set(r[key].map(p => p.uid)), inQ = new Set(hkPeople.value.map(p => p.uid));
  return (g.members || []).filter(u => u !== r.uid && inQ.has(u) && !have.has(u));
}
const hkGroupOptions = (r, key) => hk.groups.map(g => { const n = hkGroupAdds(r, key, g).length;
  return { value: g.id, label: n ? `${g.name} (adds ${n})` : `${g.name} (all in already)`, disabled: !n }; });
function hkAddGroup(r, key, gid) {
  const g = hk.groups.find(x => x.id === gid); if (!g) return;
  hkSetSide(r.uid, key, [...r[key].map(p => p.uid), ...hkGroupAdds(r, key, g)]);
}
function hkAddBosses(rows) {
  for (const r of rows) hk.pairs = setRatedBy(hk.pairs, r.uid, [...new Set([...r.ratedBy.map(p => p.uid), ...hkBosses.value.map(p => p.uid)])]);
  hk.dirty = true; hk.ok = '';
}
async function hkSave() {
  hk.saving = true; hk.error = ''; hk.ok = '';
  try {
    const saved = await savePairs(hk.quarterId, hk.pairs, hk.parts.map(p => p.employeeId), hk.roleOf, hk.isIntern, hk.general);
    hk.pairs = saved.pairs; hk.general = saved.general;
    hk.dirty = false; hk.ok = 'Saved. Each person sees the change the next time they open COH Evaluations.';
    if (quarter.value?.id === hk.quarterId) load();   // the overview and your own list follow the new pairs
  } catch (e) { hk.error = e.code === 'permission-denied' ? 'Firestore refused the save. Publish security rules Draft 0.92 first.' : e.message; }
  hk.saving = false;
}

async function openEvaluatee(p) {
  error.value = '';
  activeEvaluatee.value = p;
  currentIndex.value = 0;
  try {
    questions.value = await listQuestions(quarter.value.id);
    const existing = await getEvaluation(quarter.value.id, session.user.uid, p.employeeId);
    existingRatings.value = existing?.ratings || [];
    if (existing) {
      // Submitted already: show exactly what was sent, never a silent default. Any active question that wasn't
      // in that submission (added later) must still be answered, so the form reopens for just those.
      const answered = new Set(existingRatings.value.map(r => r.questionId));
      const hasNew = questions.value.some(q => !answered.has(q.id));
      readOnly.value = !hasNew;
      lockedIds.value = hasNew ? answered : new Set();
      const draft = hasNew ? loadDraft(p.employeeId) : null;
      scores.value = questions.value.map((q, i) =>
        existingRatings.value.find(r => r.questionId === q.id)?.score ?? draftScore(draft, q, i));
    } else {
      readOnly.value = false;
      lockedIds.value = new Set();
      const draft = loadDraft(p.employeeId);
      scores.value = questions.value.map((q, i) => draftScore(draft, q, i));
    }
  } catch (e) { error.value = e.message; activeEvaluatee.value = null; }
}

function selectScore(i, n) {
  if (readOnly.value || lockedIds.value.has(questions.value[i]?.id)) return;
  scores.value[i] = n;
  beforeAllFive.value = null;   // a mark changed by hand: Undo no longer applies
  saveDraft(activeEvaluatee.value.employeeId);
}

// ---- Give all 5 stars (17 Nov 2026) ----
// Questions that can still be rated (not locked from an earlier submission)
const editableIdx = computed(() => questions.value.map((q, i) => i).filter(i => !lockedIds.value.has(questions.value[i].id)));
const allFive = computed(() => editableIdx.value.length > 0 && editableIdx.value.every(i => scores.value[i] === 5));
const beforeAllFive = ref(null);   // the marks before the click, for Undo
function giveAllFive() {
  if (readOnly.value || !editableIdx.value.length) return;
  const before = [...scores.value];
  for (const i of editableIdx.value) scores.value[i] = 5;
  beforeAllFive.value = before;
  saveDraft(activeEvaluatee.value.employeeId);
}
function undoAllFive() {
  if (!beforeAllFive.value) return;
  scores.value = [...beforeAllFive.value];
  beforeAllFive.value = null;
  saveDraft(activeEvaluatee.value.employeeId);
}
watch(activeEvaluatee, () => { beforeAllFive.value = null; });

function backToDashboard() { activeEvaluatee.value = null; }

async function goTo(i) {
  if (i < 0 || i >= questions.value.length) return;
  currentIndex.value = i;
  await nextTick();
  questionRefs.value[i]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function doSubmit() {
  if (!canSubmit.value || submitting.value) return;
  submitting.value = true; error.value = '';
  try {
    const current = questions.value.map((q, i) => ({ questionId: q.id, questionTextSnapshot: q.title, score: scores.value[i] }));
    // Keep earlier answers to questions that have since been switched off, so nothing already submitted is lost.
    const kept = existingRatings.value.filter(r => !questions.value.some(q => q.id === r.questionId));
    const ratings = [...current, ...kept];
    await submitEvaluation(quarter.value.id, activeEvaluatee.value.employeeId, activeEvaluatee.value.employeeName, ratings);
    clearDraft(activeEvaluatee.value.employeeId);
    showConfirm.value = false;
    showSuccess.value = true;
    givenList.value = await listGiven(quarter.value.id, session.user.uid);
    await loadAnswered();
    setTimeout(() => { showSuccess.value = false; activeEvaluatee.value = null; }, 1400);
  } catch (e) { error.value = e.message; showConfirm.value = false; } finally { submitting.value = false; }
}

// ---- Admin: question management (unchanged from the previous implementation) ----
async function addQuestion() {
  saving.value = true; error.value = '';
  try {
    await ownSetFirst();
    await createQuestion({ title: newQ.value.title, description: newQ.value.description, quarterIds: [manageQuarterId.value], order: nextOrder(manage.value.questions) });
    newQ.value = { title: '', description: '' }; await reloadManage();
  } catch (e) { error.value = e.message; } finally { saving.value = false; }
}
async function saveEdit(q, patch) {
  try {
    const wasShared = !manage.value.own;
    const idOf = await ownSetFirst();
    await saveQuestion(idOf(q.id), patch);
    if (wasShared) await reloadManage();   // the rows are now this quarter's own questions
  } catch (e) { error.value = e.message; await reloadManage(); }
}
async function copyQuarter() {
  saving.value = true; error.value = '';
  try { await copyQuestionsFrom(copyFrom.value, manageQuarterId.value); copyFrom.value = ''; confirmCopy.value = false; await reloadManage(); }
  catch (e) { error.value = e.code === 'permission-denied' ? 'You don\'t have permission to change the questions.' : e.message; }
  finally { saving.value = false; }
}
async function removeQuestion(q) {
  saving.value = true; error.value = '';
  try { const idOf = await ownSetFirst(); await deleteQuestion(idOf(q.id), q.title); deleting.value = ''; await reloadManage(); }
  catch (e) { error.value = e.code === 'permission-denied' ? 'You don\'t have permission to delete this question.' : e.message; }
  finally { saving.value = false; }
}
async function moveQuestion(i, dir) {
  const j = i + dir;
  const list = manage.value.questions;
  if (j < 0 || j >= list.length) return;
  const ids = list.map(q => q.id); [ids[i], ids[j]] = [ids[j], ids[i]];
  await saveOrder(ids);
}
// Save a new order of the managed quarter's questions (ids in the order wanted).
async function saveOrder(ids) {
  const list = manage.value.questions;
  if (saving.value || ids.every((id, k) => id === list[k].id)) return;
  saving.value = true;
  // Show the new order at once; the save follows.
  manage.value = { ...manage.value, questions: ids.map(id => list.find(q => q.id === id)) };
  try {
    const idOf = await ownSetFirst();
    // Number the whole set 0, 1, 2…, so equal or missing order numbers can't get in the way.
    await Promise.all(ids.map((id, k) => ({ id, k })).filter(x => list.find(q => q.id === x.id).order !== x.k || !manage.value.own)
      .map(x => saveQuestion(idOf(x.id), { order: x.k })));
    await reloadManage();
  } catch (e) { error.value = e.message; await reloadManage(); } finally { saving.value = false; }
}

// ---- Drag and drop of the question rows ----
const dragId = ref('');
const dropAt = ref(-1);      // where it would land: 0…length (before that row; length = after the last)
let stopScroll = null;
function startRowDrag(e, q) {
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', q.id);
  // Only the grip is draggable (so text in the boxes can still be selected); the whole row is what you see moving.
  const row = e.currentTarget.closest('tr');
  if (row && e.dataTransfer.setDragImage) e.dataTransfer.setDragImage(row, 12, 12);
  stopScroll = startDragScroll(e.currentTarget);   // the page scrolls up and down while dragging near its edges
  setTimeout(() => { if (stopScroll) dragId.value = q.id; });
}
function endRowDrag() { stopScroll?.(); stopScroll = null; dragId.value = ''; dropAt.value = -1; }
function overRow(e, i) {
  if (!dragId.value) return;   // something else is being dragged over the table
  e.preventDefault();
  const r = e.currentTarget.getBoundingClientRect();
  dropAt.value = dropIndex(i, e.clientY, r.top, r.height);
}
const showLine = computed(() => {
  if (!dragId.value || dropAt.value < 0) return false;
  const from = manage.value.questions.findIndex(q => q.id === dragId.value);
  return dropAt.value !== from && dropAt.value !== from + 1;
});
async function dropRow() {
  const ids = manage.value.questions.map(q => q.id), from = ids.indexOf(dragId.value), at = dropAt.value;
  endRowDrag();
  if (from < 0 || at < 0) return;
  await saveOrder(moveTo(ids, from, at));
}

// 4 Dec 2026 (lib/drafts.js): after a reload or update the colleague being rated opens again (the marks were already
// kept by saveDraft above), with the list filters, a new question being typed and unsaved Assigned raters changes.
// The tab is in the address.
const cohNow = () => ({
  search: search.value, status: statusFilter.value, sort: sortBy.value,
  who: activeEvaluatee.value?.employeeId || '', index: currentIndex.value,
  manageId: manageQuarterId.value, newQ: newQ.value.title || newQ.value.description ? newQ.value : null,
  hk: hk.dirty ? { quarterId: hk.quarterId, general: hk.general, pairs: hk.pairs, base: hkBase.value } : null
});
useDraft({
  name: 'coh', label: 'Code of Honor',
  save: cohNow,
  ready: () => !loading.value, sending: () => saving.value || submitting.value || hk.saving,
  quiet: d => !(d.newQ || d.hk),
  async restore(d) {
    search.value = d.search; statusFilter.value = d.status; sortBy.value = d.sort;
    if (d.newQ && canQuestions.value) { manageQuarterId.value = d.manageId; await nextTick(); newQ.value = d.newQ; }
    if (d.hk && canManageQuestions.value) {
      hk.quarterId = d.hk.quarterId; await nextTick(); await until(() => !hk.loading);
      if (hkBase.value !== d.hk.base) toast.warn('Your Assigned raters changes were not put back: someone changed them after you started.');
      else Object.assign(hk, { general: d.hk.general, pairs: d.hk.pairs, dirty: true });
    }
    const p = d.who && evaluatees.value.find(x => x.employeeId === d.who);
    if (p) { await openEvaluatee(p); currentIndex.value = d.index; }
  },
  discard() { newQ.value = { title: '', description: '' }; if (hk.dirty) hkLoad(); }
});
</script>

<style scoped>
/* 20 Nov 2026: Assigned raters as one block per person: name line, then Rated by / Rates with names as text and the pickers on the right */
.hk-sec-bar select { max-width: 100%; }
.hk-list { border: 1px solid var(--border); border-radius: 0.625rem; }
.hk-person { padding: 0.625rem 1rem; border-top: 1px solid var(--border); }
.hk-person:first-child { border-top: 0; }
.hk-count { font-size: 0.75rem; color: var(--muted); }
.hk-row { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 0.5rem; align-items: center; }
.hk-who { display: flex; align-items: baseline; gap: 0.625rem; flex-wrap: wrap; font-size: 0.9375rem; min-width: 0; }
.hk-tog { display: inline-flex; align-items: center; gap: 0.375rem; min-width: 7.5rem; justify-content: space-between; padding: 0.375rem 0.75rem; border: 1px solid var(--border);
  border-radius: 0.5rem; background: var(--surface); font: inherit; font-size: 0.8125rem; color: var(--muted); cursor: pointer; }
.hk-tog b { color: var(--text); font-size: 0.875rem; }
.hk-tog.zero b { color: var(--danger); }
.hk-tog:hover { border-color: var(--accent); }
.hk-tog.on { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); }
.hk-tog.on b { color: var(--accent); }
.hk-panel { margin-top: 0.625rem; padding: 0.75rem 0.875rem; border-radius: 0.625rem; background: var(--bg, #f6f7f9); border: 1px solid var(--border); }
.hk-panel-bar { display: flex; align-items: center; justify-content: space-between; gap: 0.625rem; flex-wrap: wrap; margin-bottom: 0.625rem; }
.hk-lbl { font-size: 0.8125rem; font-weight: 600; color: var(--text); }
.hk-cols { columns: 180px auto; column-gap: 1.5rem; margin: 0; padding: 0; list-style: none; font-size: 0.8125rem; }
.hk-cols li { padding: 0.1875rem 0; break-inside: avoid; border-bottom: 1px dashed var(--border); }
.hk-none { margin: 0; font-size: 0.8125rem; color: var(--muted); font-style: italic; }
.hk-ctl { display: flex; gap: 0.5rem; flex-wrap: wrap; justify-content: flex-end; }
.hk-ctl :deep(.op-btn) { min-width: 9.375rem; }
.hk-ctl :deep(.op-pop) { left: auto; right: 0; }   /* the pickers sit on the right: open the list leftwards so it stays on screen */
@media (max-width: 760px) { .hk-row { grid-template-columns: 1fr 1fr; } .hk-who { grid-column: 1 / -1; } .hk-ctl { justify-content: flex-start; } }
.coh-q-bar .push { flex: 1; }
.coh-q-bar { display: flex; align-items: center; flex-wrap: wrap; gap: 0.625rem; margin-bottom: 0.625rem; }
.coh-q-bar label { font-size: 0.8125rem; font-weight: 600; }
.coh-order { white-space: nowrap; }
.coh-grip { display: inline-block; cursor: grab; color: var(--muted); font-size: 1rem; padding: 0.25rem 0.375rem 0.25rem 0; user-select: none; vertical-align: middle; }
tr.coh-ghost { opacity: .35; }
tr.coh-before td { box-shadow: inset 0 3px 0 var(--accent); }
tr.coh-after td { box-shadow: inset 0 -3px 0 var(--accent); }
.coh-del { white-space: nowrap; text-align: right; }
.coh-del .muted { margin-right: 0.375rem; font-size: 0.75rem; }
/* Follows the account's selected theme (Settings > Appearance) throughout — var(--bg)/var(--surface)/
   var(--accent) etc. already flip for light/dark mode and brand colour, so nothing here is a fixed palette. */
.hk-who .link-btn { display: inline; background: none; border: 0; padding: 0; margin-top: 0; font: inherit; font-size: 0.75rem; color: var(--danger); cursor: pointer; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -0.0625rem; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
.coh-panel { position: relative; }
.coh-muted { color: var(--muted); }
.coh-strong { color: var(--text); font-weight: 600; }
.coh-card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 1.125rem; }

.coh-header { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; margin-bottom: 1.125rem; flex-wrap: wrap; }
.coh-greeting { font-size: 1.25rem; font-weight: 600; color: var(--text); }
.coh-sub { color: var(--text-2); font-size: 0.8125rem; margin-top: 0.125rem; }
.coh-q-title { flex: 1; min-width: 0; text-align: center; }
.coh-icon-btn {
  display: inline-flex; align-items: center; gap: 0.375rem; background: var(--surface); color: var(--text);
  border: 1px solid var(--border); border-radius: 0.625rem; padding: 0.5rem 0.75rem; font-size: 0.8125rem; font-weight: 500;
  cursor: pointer; transition: border-color .18s ease, background .18s ease;
}
.coh-icon-btn:hover { border-color: var(--accent); background: var(--hover); }
.coh-icon-btn svg { width: 1rem; height: 1rem; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.coh-badge { font-size: 0.75rem; font-weight: 600; padding: 0.25rem 0.625rem; border-radius: 62.4375rem; background: var(--chip); color: var(--text-2); border: 1px solid var(--border); }
.coh-badge.submitted { background: var(--green-soft); color: var(--green); border-color: var(--green); }

.coh-standing { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.625rem; margin-bottom: 1rem; }
.coh-standing-item { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 0.875rem 1rem; text-align: center; }
.coh-standing-value { font-size: 1.5rem; font-weight: 700; color: var(--text); }
.coh-standing-value small { font-size: 0.8125rem; font-weight: 500; color: var(--text-2); }
.coh-standing .coh-muted { font-size: 0.75rem; margin-top: 0.125rem; }

.coh-progress-card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 1rem 1.125rem; margin-bottom: 1rem; }
.coh-progress-top { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 0.625rem; }
.coh-progress-count { font-size: 1.375rem; font-weight: 700; color: var(--text); }
.coh-progress-pct { font-size: 1.375rem; font-weight: 700; color: var(--accent); }
.coh-bar { height: 0.5rem; border-radius: 62.4375rem; background: var(--chip); overflow: hidden; }
.coh-bar-fill { height: 100%; background: var(--accent); border-radius: 62.4375rem; transition: width .3s var(--ease, ease); }

.coh-toolbar { display: flex; gap: 0.625rem; margin-bottom: 0.875rem; flex-wrap: wrap; align-items: center; }
.coh-search { flex: 1; min-width: 11.25rem; display: flex; align-items: center; gap: 0.5rem; background: var(--surface); border: 1px solid var(--border); border-radius: 0.625rem; padding: 0 0.75rem; height: 2.375rem; }
.coh-search svg { width: 1rem; height: 1rem; flex-shrink: 0; fill: none; stroke: var(--muted); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.coh-search input { flex: 1; background: transparent; border: none; outline: none; color: var(--text); font-size: 0.8125rem; height: 100%; }
.coh-filters { display: flex; gap: 0.375rem; }
.coh-filter-btn { background: var(--surface); color: var(--text-2); border: 1px solid var(--border); border-radius: 62.4375rem; padding: 0.4375rem 0.875rem; font-size: 0.75rem; font-weight: 600; cursor: pointer; transition: all .18s ease; }
.coh-filter-btn.on { background: var(--accent); color: #fff; border-color: var(--accent); }
.coh-sort { background: var(--surface); color: var(--text-2); border: 1px solid var(--border); border-radius: 0.625rem; height: 2.375rem; padding: 0 0.625rem; font-size: 0.75rem; }

.coh-list { display: flex; flex-direction: column; gap: 0.5rem; margin-bottom: 1.25rem; }
.coh-colleague-card {
  display: flex; align-items: center; gap: 0.75rem; width: 100%; text-align: left;
  background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 0.75rem 0.875rem;
  cursor: pointer; transition: border-color .18s ease, background .18s ease, transform .1s ease; color: inherit;
}
.coh-colleague-card:hover { border-color: var(--accent); background: var(--hover); }
.coh-colleague-card:active { transform: scale(.995); }
.coh-avatar { width: 2.25rem; height: 2.25rem; border-radius: 50%; background: var(--chip); color: var(--accent); display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 0.8125rem; flex-shrink: 0; }
.coh-colleague-info { flex: 1; min-width: 0; }
.coh-colleague-name { font-weight: 600; font-size: 0.875rem; color: var(--text); }
.coh-status-row { display: flex; align-items: center; gap: 0.375rem; font-size: 0.75rem; margin-top: 0.125rem; }
.coh-status-dot { width: 0.4375rem; height: 0.4375rem; border-radius: 50%; background: var(--muted); flex-shrink: 0; }
.coh-status-dot.done { background: var(--green); }
.coh-status-dot.update { background: var(--amber); }
.coh-badge.update { background: var(--amber-soft); color: var(--amber); border-color: var(--amber); }
.coh-q-status.new { background: var(--amber-soft); color: var(--amber); }
.coh-chevron { width: 1.125rem; height: 1.125rem; flex-shrink: 0; color: var(--muted); fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }

.coh-received { border-top: 1px solid var(--border); padding-top: 0.875rem; }
.coh-received-title { font-size: 0.8125rem; font-weight: 600; color: var(--text-2); margin-bottom: 0.5rem; }
.coh-received-row { display: flex; justify-content: space-between; gap: 0.625rem; font-size: 0.8125rem; padding: 0.375rem 0; border-top: 1px solid var(--border); color: var(--text); }
.coh-received-row:first-of-type { border-top: none; }

.coh-legend { display: flex; gap: 0.875rem; flex-wrap: wrap; font-size: 0.75rem; color: var(--text-2); margin-bottom: 1rem; padding: 0.625rem 0.875rem; background: var(--surface); border: 1px solid var(--border); border-radius: 0.625rem; }
.coh-legend-item b { color: var(--accent); margin-right: 0.25rem; }
.coh-legend { align-items: center; }
.coh-all5 { margin-left: auto; display: inline-flex; align-items: center; gap: 0.5rem; }
.coh-all5-btn { display: inline-flex; align-items: center; gap: 0.375rem; height: 1.875rem; padding: 0 0.75rem; border: 1px solid var(--accent); border-radius: 62.4375rem;
  background: var(--surface); color: var(--accent); font: inherit; font-size: 0.75rem; font-weight: 600; cursor: pointer;
  transition: background .2s ease, color .2s ease, transform .1s ease; }
.coh-all5-btn:hover:not(:disabled) { background: var(--accent); color: #fff; }
.coh-all5-btn:active:not(:disabled) { transform: scale(.97); }
.coh-all5-btn.on { background: var(--accent); color: #fff; cursor: default; }
.coh-all5-btn span { font-size: 0.875rem; line-height: 1; }
.coh-all5-undo { border: 0; background: none; padding: 0; font: inherit; font-size: 0.75rem; font-weight: 600; color: var(--text-2); text-decoration: underline; cursor: pointer; }
@media (max-width: 600px) { .coh-all5 { margin-left: 0; width: 100%; } }

.coh-questions { display: flex; flex-direction: column; gap: 0.625rem; padding-bottom: 5.625rem; }
.coh-q-card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 0.875rem; transition: border-color .18s ease; }
.coh-q-head { display: flex; justify-content: space-between; align-items: baseline; gap: 0.625rem; margin-bottom: 0.25rem; }
.coh-q-title-row { font-weight: 600; font-size: 0.875rem; color: var(--text); }
.coh-q-status { font-size: 0.6875rem; font-weight: 600; padding: 0.125rem 0.5rem; border-radius: 62.4375rem; background: var(--chip); color: var(--muted); white-space: nowrap; }
.coh-q-status.answered { background: var(--green-soft); color: var(--green); }
.coh-q-desc { font-size: 0.7812rem; color: var(--text-2); margin: 0 0 0.625rem; }

.coh-sticky-bar {
  position: sticky; bottom: 0.75rem; display: flex; align-items: center; justify-content: space-between; gap: 0.75rem;
  background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 0.75rem 1rem;
  box-shadow: 0 10px 30px rgba(0, 0, 0, .18); flex-wrap: wrap;
}
.coh-sticky-counts { font-size: 0.8125rem; color: var(--text-2); }
.coh-sticky-actions { display: flex; gap: 0.5rem; flex-wrap: wrap; }
.coh-btn-ghost { background: transparent; color: var(--text); border: 1px solid var(--border); border-radius: 0.625rem; padding: 0.5rem 0.875rem; font-size: 0.8125rem; font-weight: 600; cursor: pointer; }
.coh-btn-ghost:disabled { opacity: .4; cursor: not-allowed; }
.coh-btn-ghost:hover:not(:disabled) { border-color: var(--accent); }
.coh-btn-primary { background: var(--accent); color: #fff; border: 1px solid var(--accent); border-radius: 0.625rem; padding: 0.5rem 1rem; font-size: 0.8125rem; font-weight: 700; cursor: pointer; transition: filter .15s ease; }
.coh-btn-primary:hover:not(:disabled) { filter: brightness(1.1); }
.coh-btn-primary:disabled { opacity: .45; cursor: not-allowed; }

.coh-overlay { position: fixed; inset: 0; background: rgba(0, 0, 0, .45); display: flex; align-items: center; justify-content: center; z-index: 90; padding: 1rem; }
.coh-dialog { background: var(--surface); border: 1px solid var(--border); border-radius: 1rem; padding: 1.375rem; max-width: 26.25rem; width: 100%; color: var(--text); }
.coh-dialog h3 { margin: 0 0 0.5rem; font-size: 1rem; }
.coh-dialog-actions { display: flex; justify-content: flex-end; gap: 0.5rem; margin-top: 1rem; }
.coh-success { text-align: center; }
.coh-success svg { width: 2.625rem; height: 2.625rem; color: var(--green); fill: none; stroke: currentColor; stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; margin-bottom: 0.5rem; }

@media (max-width: 640px) {
  .coh-standing { grid-template-columns: 1fr; }
  .coh-header { flex-direction: column; align-items: flex-start; }
  .coh-q-title { text-align: left; }
  .coh-toolbar { flex-direction: column; align-items: stretch; }
  .coh-sticky-bar { flex-direction: column; align-items: stretch; }
  .coh-sticky-actions { justify-content: space-between; }
  .coh-sticky-actions button { flex: 1; }
}
</style>