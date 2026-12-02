<template>
  <main class="content">
    <div class="loading-bar" v-show="loading"></div>
    <div class="ag-crumb"><RouterLink to="/Agreements/setup">Agreement Setup</RouterLink><span>›</span><span>Form</span></div>

    <template v-if="form">
      <div class="ag-bar fb-top">
        <button class="btn btn-sm" @click="leave">← Back</button>
        <input class="input fb-name" v-model="name" aria-label="Form name" maxlength="120">
        <span class="ag-save" :class="{ error: autosave.status.value === 'error' }">{{ autosave.label.value }}</span>
        <span class="grow"></span>
        <button class="btn btn-sm" :disabled="!undo.canUndo.value" title="Undo (Ctrl+Z)" @click="undo.undo()">↶ Undo</button>
        <button class="btn btn-sm" :disabled="!undo.canRedo.value" title="Redo (Ctrl+Shift+Z)" @click="undo.redo()">↷ Redo</button>
        <div class="seg fb-seg" role="tablist">
          <button role="tab" :class="{ on: tab === 'fields' }" :aria-selected="String(tab === 'fields')" @click="tab = 'fields'">Fields</button>
          <button role="tab" :class="{ on: tab === 'preview' }" :aria-selected="String(tab === 'preview')" @click="tab = 'preview'">Try the form</button>
        </div>
        <button class="btn btn-sm btn-primary" :disabled="autosave.status.value === 'saving'" @click="saveNow">Save</button>
        <AgreementGuide page="form" admin small />
      </div>

      <div class="ag-three">
        <!-- Field types -->
        <aside class="card ag-side">
          <h3>Add a field</h3>
          <p class="help fb-tip">Click to add under the selected field, or drag into the list.</p>
          <div class="ag-list">
            <button v-for="t in FIELD_TYPES" :key="t.type" type="button" class="ag-chipbtn" draggable="true" :title="t.hint || ''"
              @click="addField(t.type)" @dragstart="startDrag($event, { type: t.type })" @dragend="endDrag">{{ t.label }}</button>
          </div>
        </aside>

        <!-- The fields, in order -->
        <section class="card fb-mid">
          <template v-if="tab === 'fields'">
            <!-- Drag and drop (12 Nov 2026): the line shows where the field will land (top or bottom half of the row you are over),
                 rows slide into place, and the page scrolls up as well as down while dragging (drag-scroll.js). -->
            <TransitionGroup tag="ol" name="fb-slide" class="fb-list" :class="{ dragging: !!drag }" @dragover.prevent="overList" @drop.prevent="dropOn()">
              <li v-for="(f, i) in fields" :key="f.id" class="fb-item"
                :class="{ on: f.id === selectedId, section: f.type === 'section', before: showLine && dropAt === i, after: showLine && dropAt === fields.length && i === fields.length - 1, ghost: drag && drag.id === f.id }"
                draggable="true" @dragstart="startDrag($event, { id: f.id })" @dragend="endDrag"
                @dragover.prevent.stop="overItem($event, i)" @drop.prevent.stop="dropOn()" @click="selectedId = f.id">
                <span class="fb-grip" aria-hidden="true">⠿</span>
                <div class="fb-main">
                  <b>{{ f.label }}</b>
                  <small>
                    {{ TYPE_LABEL[f.type] }}<template v-if="f.type === 'note'"> · {{ f.display === 'link' ? 'opens from a link' : 'shown in full' }}</template><template v-if="hasOptions(f)"> · {{ cleanOptions(f.options).length }} choices</template><template v-if="f.required"> · required</template><template v-if="f.onForm === false"> · table only</template>
                    <template v-if="f.internalOnly"> · staff only</template>
                  <template v-if="f.showIf && f.showIf.fieldId"> · shown only when {{ labelOf(f.showIf.fieldId) }} {{ COND[f.showIf.op || 'equals'] }} {{ f.showIf.op === 'filled' ? '' : condText(f.showIf) }}</template>
                  </small>
                  <span v-if="f.type === 'note' && f.content" class="fb-snip">{{ f.content }}</span>
                  <span v-if="f.type === 'checkbox' && f.checkText" class="fb-snip">☐ {{ f.checkText }}</span>
                  <code v-if="f.type === 'formula'" class="fb-fx" :class="{ bad: plan.errors.has(f.id) || !!sampleOut[f.id]?.error }">= {{ toDisplay(f.expr, fields) || '(empty)' }}</code>
                </div>
                <span class="fb-acts">
                  <button type="button" class="icon-btn" title="Move up" aria-label="Move up" :disabled="i === 0" @click.stop="move(i, -1)">↑</button>
                  <button type="button" class="icon-btn" title="Move down" aria-label="Move down" :disabled="i === fields.length - 1" @click.stop="move(i, 1)">↓</button>
                  <button type="button" class="icon-btn" title="Duplicate" aria-label="Duplicate" @click.stop="duplicate(f)">⧉</button>
                  <button type="button" class="icon-btn" title="Delete" aria-label="Delete" @click.stop="askDelete(f)"><Icon name="trash" /></button>
                </span>
              </li>
              <li v-if="!fields.length" key="_empty" class="fb-empty">No fields yet. Pick a field type on the left, or drag one here.</li>
            </TransitionGroup>
          </template>
          <template v-else>
            <p class="help">Fill this in to test the form. These answers are sample data: they show formula results here and are not saved as a record.</p>
            <div class="ag-form">
              <FieldInput v-for="f in previewFields" :key="f.id" :field="f" :model-value="f.type === 'formula' ? sampleOut[f.id] : sample[f.id]"
                @update:model-value="v => (sample = { ...sample, [f.id]: v })" />
            </div>
          </template>
        </section>

        <!-- Settings of the selected field -->
        <aside class="card ag-side ag-right" v-if="sel">
          <h3>{{ TYPE_LABEL[sel.type] }} settings</h3>
          <div class="ag-props">
            <div class="field">
              <label for="pLabel">{{ sel.type === 'section' ? 'Heading' : sel.type === 'note' ? 'Title' : 'Field name' }}</label>
              <input id="pLabel" class="input" :value="sel.label" @input="sel.label = $event.target.value.replace(/[[\]]/g, '')">
              <span class="ag-error" v-if="labelErr">{{ labelErr }}</span>
              <span class="help" v-else-if="sel.type === 'note'">Shown above the text, or as the link: "Read {{ sel.label }}".</span>
              <span class="help" v-else-if="sel.type !== 'section'">Formulas use this name, e.g. [{{ sel.label }}]. Renaming is safe.</span>
            </div>
            <div class="field" v-if="!['section', 'note'].includes(sel.type)">
              <label for="pType">Type</label>
              <select id="pType" class="input select" :value="sel.type" @change="changeType($event.target.value)">
                <option v-for="t in FIELD_TYPES.filter(t => !['section', 'note'].includes(t.type))" :key="t.type" :value="t.type">{{ t.label }}</option>
              </select>
              <span class="help">Field ID: <code>{{ sel.id }}</code> (never changes)</span>
            </div>

            <!-- Text block: the words to read, and how they show -->
            <template v-if="sel.type === 'note'">
              <div class="field">
                <label for="pContent">Text</label>
                <textarea id="pContent" class="input fb-content" rows="8" v-model="sel.content" placeholder="No parties or events. Quiet hours 10pm to 8am. No smoking inside the unit."></textarea>
                <span class="help">Read only. The tenant or landlord can't type here. Line breaks are kept.</span>
              </div>
              <div class="field">
                <label for="pShow">Show as</label>
                <select id="pShow" class="input select" :value="sel.display || 'inline'" @change="sel.display = $event.target.value">
                  <option value="inline">The full text on the form</option>
                  <option value="link">A link to click and read</option>
                </select>
              </div>
            </template>

            <!-- Tick box: the sentence next to the box -->
            <div class="field" v-if="sel.type === 'checkbox'">
              <label for="pCheck">Tick box wording</label>
              <textarea id="pCheck" class="input" rows="3" :value="sel.checkText || ''" :placeholder="sel.label" @input="sel.checkText = $event.target.value"></textarea>
              <span class="help">What the person ticks, e.g. "I have read and agree to the house rules". Empty = the field name.</span>
            </div>

            <!-- Formula -->
            <template v-if="sel.type === 'formula'">
              <div class="field">
                <label>Formula</label>
                <FormulaEditor :key="sel.id" v-model="sel.expr" :fields="fields" :field="sel" :sample="sample" />
              </div>
              <div class="field">
                <label for="pResult">The answer is</label>
                <select id="pResult" class="input select" v-model="sel.resultType"><option v-for="r in RESULT_TYPES" :key="r.value" :value="r.value">{{ r.label }}</option></select>
              </div>
            </template>

            <!-- Choices -->
            <div class="field" v-if="hasOptions(sel)">
              <label>Choices <small class="help">· {{ cleanOptions(sel.options).length }}</small></label>
              <ChoicesEditor :key="sel.id" v-model="sel.options" @rename="r => renameChoice(fields, sel, r.from, r.to)" @remove="askRemoveChoice" />
              <label class="ag-check-row"><input type="checkbox" v-model="sel.allowOther"> Allow "Other" with a typed answer</label>
            </div>

            <template v-if="!['section', 'note', 'formula'].includes(sel.type)">
              <div class="field" v-if="['text', 'textarea', 'email', 'phone', 'number', 'currency'].includes(sel.type)">
                <label for="pPh">Placeholder</label>
                <input id="pPh" class="input" v-model="sel.placeholder">
              </div>
              <div class="field" v-if="!['signature', 'image', 'file', 'list'].includes(sel.type)">
                <label for="pDef">Default value</label>
                <select v-if="hasOptions(sel)" id="pDef" class="input select" v-model="sel.default"><option value="">None</option><option v-for="o in cleanOptions(sel.options)" :key="o" :value="o">{{ o }}</option></select>
                <select v-else-if="sel.type === 'checkbox'" id="pDef" class="input select" v-model="sel.default"><option value="">Not ticked</option><option value="true">Ticked</option></select>
                <input v-else id="pDef" class="input" v-model="sel.default" :placeholder="sel.type === 'date' ? 'YYYY-MM-DD or TODAY' : ''">
              </div>
              <label class="ag-check-row"><input type="checkbox" v-model="sel.required"> Required to complete</label>
            </template>
            <label class="ag-check-row" v-if="sel.type !== 'note'"><input type="checkbox" :checked="sel.onForm !== false" @change="sel.onForm = $event.target.checked"><span>Show on the form<br><small class="help">Off = a table column only</small></span></label>
            <label class="ag-check-row" v-if="canList(sel)"><input type="checkbox" :checked="isListField(sel)" @change="sel.autoList = $event.target.checked"><span>Add to Special Conditions<br><small class="help">Prints by itself as the next numbered point in the agreement (e.g. 6.), no need to place it. Left out when empty.</small></span></label>
            <label class="ag-check-row" v-if="sel.onForm !== false"><input type="checkbox" v-model="sel.internalOnly"><span>Staff only<br><small class="help">Hidden on fill-in links for tenants and landlords</small></span></label>

            <!-- Show only when -->
            <div class="field" v-if="sel.onForm !== false">
              <label for="pIf">Show only when</label>
              <select id="pIf" class="input select" :value="sel.showIf?.fieldId || ''" @change="setCond($event.target.value)">
                <option value="">Always show</option>
                <option v-for="f in condFields" :key="f.id" :value="f.id">{{ f.label }}</option>
              </select>
              <div class="ag-row2" v-if="sel.showIf && sel.showIf.fieldId" style="margin-top: 6px">
                <select class="input select" v-model="sel.showIf.op" aria-label="Condition"><option v-for="(l, k) in COND" :key="k" :value="k">{{ l }}</option></select>
                <template v-if="sel.showIf.op !== 'filled'">
                  <select v-if="condOptions.length" class="input select" v-model="sel.showIf.value" aria-label="Value"><option v-for="o in condOptions" :key="o.value" :value="o.value">{{ o.label }}</option></select>
                  <input v-else class="input" v-model="sel.showIf.value" aria-label="Value">
                </template>
              </div>
            </div>

            <!-- How it prints -->
            <template v-if="['text', 'textarea', 'dropdown', 'radio'].includes(valueTypeOf(sel))">
              <div class="field">
                <label for="pCase">Letters</label>
                <select id="pCase" class="input select" :value="sel.format?.case || ''" @change="fmt('case', $event.target.value)">
                  <option value="">As typed</option><option value="upper">CAPITALS</option><option value="title">Title Case</option><option value="lower">lower case</option>
                </select>
              </div>
            </template>
            <template v-if="valueTypeOf(sel) === 'currency'">
              <div class="ag-row2">
                <div class="field"><label for="pPre">Shown with</label><input id="pPre" class="input" :value="sel.format?.prefix ?? 'RM '" @input="fmt('prefix', $event.target.value)"></div>
                <div class="field"><label for="pDec">Decimals</label><input id="pDec" class="input" type="number" min="0" max="4" :value="sel.format?.decimals ?? 2" @input="fmt('decimals', $event.target.value === '' ? 2 : Number($event.target.value))"></div>
              </div>
            </template>
            <template v-if="valueTypeOf(sel) === 'number'">
              <div class="ag-row2">
                <div class="field"><label for="pNdec">Decimals</label><input id="pNdec" class="input" type="number" min="0" max="6" placeholder="Any" :value="sel.format?.decimals ?? ''" @input="fmt('decimals', $event.target.value === '' ? '' : Number($event.target.value))"></div>
                <div class="field"><label for="pSuf">After the number</label><input id="pSuf" class="input" placeholder="e.g.  months" :value="sel.format?.suffix || ''" @input="fmt('suffix', $event.target.value)"></div>
              </div>
              <label class="ag-check-row"><input type="checkbox" :checked="!!sel.format?.thousands" @change="fmt('thousands', $event.target.checked)"> 1,000 separators</label>
            </template>
            <div class="field" v-if="valueTypeOf(sel) === 'date'">
              <label for="pDate">Date looks like</label>
              <select id="pDate" class="input select" :value="sel.format?.date || 'DD/MM/YYYY'" @change="fmt('date', $event.target.value)">
                <option v-for="d in DATE_FORMATS" :key="d.value" :value="d.value">{{ d.example }}</option>
              </select>
            </div>
            <div class="ag-row2" v-if="['checkbox', 'boolean'].includes(valueTypeOf(sel))">
              <div class="field"><label for="pYes">Ticked prints</label><input id="pYes" class="input" :value="sel.format?.yes ?? 'Yes'" @input="fmt('yes', $event.target.value)"></div>
              <div class="field"><label for="pNo">Not ticked prints</label><input id="pNo" class="input" :value="sel.format?.no ?? 'No'" @input="fmt('no', $event.target.value)"></div>
            </div>
            <div class="field" v-if="sel.type !== 'section'">
              <label for="pHelp">Help text under the field</label>
              <input id="pHelp" class="input" v-model="sel.help">
            </div>
          </div>
        </aside>
        <aside class="card ag-side ag-right" v-else>
          <h3>Field settings</h3>
          <p class="help">Select a field in the list to change its name, type, choices, formula or when it shows.</p>
        </aside>
      </div>
    </template>

    <ConfirmDialog v-if="ask" :title="ask.title" :text="ask.text" :items="ask.items" :confirm="ask.confirm || 'Delete field'" danger @close="ask = null" @ok="ask.run(); ask = null" />
  </main>
</template>

<script setup>
// Form builder: fields, their order, choices, formulas and "show only when" rules. Saves itself; undo/redo.
import AgreementGuide from '@/components/agreements/AgreementGuide.vue';
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import FieldInput from '@/components/agreements/FieldInput.vue';
import FormulaEditor from '@/components/agreements/FormulaEditor.vue';
import ConfirmDialog from '@/components/agreements/ConfirmDialog.vue';
import ChoicesEditor from '@/components/agreements/ChoicesEditor.vue';
import { startDragScroll } from '@/lib/agreements/drag-scroll.js';
import { getForm, saveForm, listTemplates } from '@/lib/agreements/data.js';
import { canList, isListField } from '@/lib/agreements/auto-list.js';
import { FIELD_TYPES, TYPE_LABEL, RESULT_TYPES, newField, newId, hasOptions, hasValue, labelProblem, sampleValues, isShown,
  cleanOptions, choiceUsers, renameChoice, dropIndex, moveTo } from '@/lib/agreements/fields.js';
import { computeValues, formulaPlan, toDisplay, refsIn } from '@/lib/agreements/formula.js';
import { DATE_FORMATS, valueType } from '@/lib/agreements/format.js';
import { useUndo, useAutosave } from '@/lib/agreements/history.js';
import './agreements.css';

const COND = { equals: 'is', notEquals: 'is not', filled: 'is filled in' };
const route = useRoute(), router = useRouter();
const loading = ref(true), error = ref(''), form = ref(null), name = ref(''), fields = ref([]);
const selectedId = ref(''), tab = ref('fields'), drag = ref(null), dropAt = ref(-1), ask = ref(null), templates = ref([]);
const sample = ref({});

const sel = computed(() => fields.value.find(f => f.id === selectedId.value) || null);
const labelErr = computed(() => (sel.value ? labelProblem(sel.value.label, fields.value, sel.value.id) : ''));
const labelOf = id => fields.value.find(f => f.id === id)?.label || 'a deleted field';
const valueTypeOf = f => valueType(f);
const plan = computed(() => formulaPlan(fields.value));
const sampleOut = computed(() => computeValues(fields.value, sample.value));
// Choices are kept as typed while editing (an empty new row, spaces); saving and "Try the form" use the tidy list.
const tidy = list => list.map(f => (hasOptions(f) ? { ...f, options: cleanOptions(f.options) } : f));
const previewFields = computed(() => tidy(fields.value.filter(f => f.type === 'section' || isShown(f, sample.value))));

// ---- Load, auto-save, undo ----
const undo = useUndo(() => ({ name: name.value, fields: fields.value }), s => { name.value = s.name; fields.value = s.fields; });
const autosave = useAutosave(() => saveForm(form.value.id, { name: name.value.trim() || 'Untitled form', fields: tidy(fields.value) }));
onMounted(async () => {
  try {
    form.value = await getForm(route.params.id);
    if (!form.value) throw new Error('This form no longer exists.');
    name.value = form.value.name;
    fields.value = form.value.fields || [];
    sample.value = sampleValues(fields.value);
    selectedId.value = fields.value.find(hasValue)?.id || '';
    undo.reset();
    templates.value = await listTemplates(form.value.id);
  } catch (e) { error.value = e.message; }
  loading.value = false;
});
let commitTimer = null;
watch([name, fields], () => {
  if (loading.value) return;
  autosave.touch();
  clearTimeout(commitTimer); commitTimer = setTimeout(undo.commit, 350);
}, { deep: true });

// Save now (changes also save by themselves) and Back to Agreement Setup.
async function saveNow() { await autosave.flush(); }
async function leave() { await autosave.flush(); router.push('/Agreements/setup'); }

function onKey(e) {
  if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' && e.key.toLowerCase() !== 'y') return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;   // let text boxes undo typing
  e.preventDefault();
  undo.commit();
  if (e.key.toLowerCase() === 'y' || e.shiftKey) undo.redo(); else undo.undo();
}
onMounted(() => window.addEventListener('keydown', onKey));
onBeforeUnmount(() => window.removeEventListener('keydown', onKey));

// ---- Adding, moving, deleting ----
function addField(type, at) {
  const f = newField(type, fields.value);
  const list = [...fields.value];
  const i = at ?? (sel.value ? list.indexOf(sel.value) + 1 : list.length);
  list.splice(i, 0, f);
  fields.value = list;
  selectedId.value = f.id;
  if (hasValue(f) && f.type !== 'formula') sample.value = { ...sample.value, ...sampleValues([f]) };
}
// ---- Drag and drop ----
let stopScroll = null;
function startDrag(e, what) {
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', what.id || what.type);   // Firefox only starts a drag that carries data
  stopScroll = startDragScroll(e.currentTarget);
  // Mark it a moment later: changing the page inside dragstart can make Chrome cancel the drag.
  setTimeout(() => { if (stopScroll) drag.value = what; });
}
function endDrag() { stopScroll?.(); stopScroll = null; drag.value = null; dropAt.value = -1; }
function overItem(e, i) {
  const r = e.currentTarget.getBoundingClientRect();
  dropAt.value = dropIndex(i, e.clientY, r.top, r.height);
}
// Over the list but not on a row (the gaps, or below the last field): keep the line; below everything = the end.
function overList(e) {
  const last = e.currentTarget.querySelector('.fb-item:last-of-type');
  if (!last || e.clientY > last.getBoundingClientRect().bottom) dropAt.value = fields.value.length;
}
// No line when dropping would leave the field where it already is.
const showLine = computed(() => {
  if (!drag.value || dropAt.value < 0) return false;
  if (!drag.value.id) return true;
  const from = fields.value.findIndex(f => f.id === drag.value.id);
  return dropAt.value !== from && dropAt.value !== from + 1;
});
function dropOn() {
  const d = drag.value, at = dropAt.value < 0 ? fields.value.length : dropAt.value;
  endDrag();
  if (!d) return;
  if (d.type) { addField(d.type, at); return; }
  fields.value = moveTo(fields.value, fields.value.findIndex(f => f.id === d.id), at);
}
function move(i, step) {
  const list = [...fields.value];
  [list[i], list[i + step]] = [list[i + step], list[i]];
  fields.value = list;
}
function duplicate(f) {
  const copy = { ...JSON.parse(JSON.stringify(f)), id: newId(), label: newField(f.type, fields.value, f.label + ' copy').label };
  const list = [...fields.value];
  list.splice(list.indexOf(f) + 1, 0, copy);
  fields.value = list;
  selectedId.value = copy.id;
}
function askDelete(f) {
  const items = [
    ...fields.value.filter(x => x.type === 'formula' && refsIn(x.expr).includes(f.id)).map(x => `Formula "${x.label}" uses it`),
    ...fields.value.filter(x => x.showIf?.fieldId === f.id).map(x => `"${x.label}" shows only when it is answered`),
    ...templates.value.filter(t => (t.mappings || []).some(m => m.fieldId === f.id)).map(t => `It is placed on the template "${t.name}"`)
  ];
  ask.value = {
    title: `Delete "${f.label}"?`, items,
    text: items.length ? 'It is still used here. Those formulas will show #REF! and placed copies will be skipped until you fix them:' : 'Values already saved in records stay but are no longer shown. Undo brings the field back.',
    run: () => { fields.value = fields.value.filter(x => x.id !== f.id); if (selectedId.value === f.id) selectedId.value = ''; }
  };
}

// ---- Choices ----
function askRemoveChoice(i) {
  const f = sel.value, choice = f.options[i];
  const run = () => { if (f.default === String(choice).trim()) f.default = ''; f.options = f.options.filter((_, k) => k !== i); };
  const lastCopy = cleanOptions(f.options.filter((_, k) => k !== i)).some(o => o.toLowerCase() === String(choice).trim().toLowerCase());
  const items = lastCopy ? [] : choiceUsers(fields.value, f, choice);
  if (!items.length) { run(); return; }
  ask.value = { title: `Remove the choice "${String(choice).trim()}"?`, items, confirm: 'Remove choice', run,
    text: 'It is still used here. Those fields will stay hidden until you change their "Show only when" rule:' };
}

// ---- Settings helpers ----
function changeType(type) {
  const f = sel.value;
  f.type = type;
  if (type === 'checkbox' && f.checkText === undefined) f.checkText = '';
  if (hasOptions(f) && !f.options?.length) f.options = ['Option 1', 'Option 2'];
  if (type === 'formula' && !f.resultType) f.resultType = 'number';
}
function fmt(key, value) { sel.value.format = { ...(sel.value.format || {}), [key]: value }; }
const condFields = computed(() => fields.value.filter(f => f.id !== selectedId.value && hasValue(f) && !['signature', 'image', 'file'].includes(f.type)));
function setCond(fieldId) { sel.value.showIf = fieldId ? { fieldId, op: 'equals', value: '' } : null; }
const condOptions = computed(() => {
  const target = fields.value.find(f => f.id === sel.value?.showIf?.fieldId);
  if (!target) return [];
  if (hasOptions(target)) return cleanOptions(target.options).map(o => ({ value: o, label: o }));
  if (target.type === 'checkbox') return [{ value: 'true', label: 'Ticked' }, { value: 'false', label: 'Not ticked' }];
  return [];
});
const condText = c => (c.value === 'true' ? 'ticked' : c.value === 'false' ? 'not ticked' : `"${c.value}"`);
</script>

<style scoped>
.fb-top { margin-bottom: 14px; }
.fb-name { max-width: 420px; font-size: 18px; font-weight: 700; height: 42px; }
.fb-seg { margin: 0; min-width: 220px; }
.fb-tip { margin: 0 0 10px; }
.fb-mid { min-height: 420px; }
.fb-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.fb-item { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); cursor: pointer;
  transition: border-color var(--fast, .15s), background var(--fast, .15s), box-shadow var(--fast, .15s); }
.fb-item:hover { border-color: color-mix(in srgb, var(--accent) 50%, var(--border)); }
.fb-item.on { border-color: var(--accent); background: var(--accent-soft); box-shadow: inset 4px 0 0 var(--accent); }
.fb-list { padding-bottom: 28px; }   /* room to drop after the last field */
.fb-item.before { box-shadow: 0 -4px 0 -1px var(--accent); }
.fb-item.after { box-shadow: 0 4px 0 -1px var(--accent); }
.fb-item.ghost { opacity: .35; }
.fb-list.dragging .fb-item { transition: none; }
.fb-list.dragging .fb-item > * { pointer-events: none; }   /* the row itself is the drop target: no flicker over its text and buttons */
.fb-slide-move { transition: transform .18s ease; }
.fb-slide-enter-active { transition: opacity .18s ease, transform .18s ease; }
.fb-slide-enter-from { opacity: 0; transform: translateY(-6px); }
.fb-slide-leave-active { display: none; }
@media (prefers-reduced-motion: reduce) { .fb-slide-move, .fb-slide-enter-active { transition: none; } }
.fb-item.section { background: var(--hover); }
.fb-item.section b { text-transform: uppercase; letter-spacing: .04em; font-size: 12px; color: var(--accent); }
.fb-grip { color: var(--muted); cursor: grab; font-size: 16px; }
.fb-main { flex: 1; min-width: 0; display: grid; gap: 2px; }
.fb-main b { font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fb-main small { color: var(--muted); font-size: 12px; }
.fb-fx { font-size: 12px; color: var(--accent); background: var(--surface); border: 1px solid var(--line); border-radius: 6px; padding: 2px 6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fb-fx.bad { color: var(--red); }
.fb-snip { font-size: 12px; color: var(--text-2, var(--muted)); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fb-content { height: auto; min-height: 160px; line-height: 1.5; }
.fb-acts { display: flex; gap: 2px; opacity: .35; transition: opacity var(--fast, .15s); }
.fb-item:hover .fb-acts, .fb-item.on .fb-acts, .fb-acts:focus-within { opacity: 1; }
.fb-acts .icon-btn { width: 28px; height: 28px; font-size: 14px; }
.fb-empty { padding: 32px; text-align: center; color: var(--muted); border: 1.5px dashed var(--border); border-radius: 10px; }
code { font-size: 11px; background: var(--chip); padding: 1px 5px; border-radius: 4px; }
</style>