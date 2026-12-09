<template>
  <h3 v-if="field.type === 'section'" class="ag-section">{{ field.label }}</h3>

  <!-- Text block: read only, no answer. Shown in full, or as a link that opens the text. -->
  <div v-else-if="field.type === 'note'" class="ag-note wide" :class="{ link: field.display === 'link' }">
    <template v-if="field.display === 'link'">
      <button type="button" class="ag-note-link" :aria-expanded="String(noteOpen)" :aria-controls="id" @click="noteOpen = !noteOpen">
        <Icon name="file" /> {{ noteOpen ? 'Hide' : 'Read' }} {{ field.label }}
      </button>
      <div v-if="noteOpen" :id="id" class="ag-note-body">
        <div class="ag-note-text">{{ field.content || '(No text yet)' }}</div>
        <button type="button" class="btn btn-sm" @click="noteOpen = false">Close</button>
      </div>
    </template>
    <template v-else>
      <div class="ag-note-title">{{ field.label }}</div>
      <div class="ag-note-text" :id="id">{{ field.content || '(No text yet)' }}</div>
    </template>
    <span class="help" v-if="field.help">{{ field.help }}</span>
  </div>

  <div v-else class="field ag-field" :class="{ 'has-error': error, wide: wide }">
    <label v-if="field.type !== 'checkbox'" :for="id">{{ field.label }}<span class="req" v-if="field.required" aria-hidden="true"> *</span></label>

    <input v-if="['text', 'email', 'phone'].includes(field.type)" class="input" :id="id" :type="field.type === 'email' ? 'email' : field.type === 'phone' ? 'tel' : 'text'"
      :value="modelValue ?? ''" :placeholder="field.placeholder" :disabled="disabled" :autocomplete="field.type === 'email' ? 'email' : 'off'"
      @input="set($event.target.value)">

    <textarea v-else-if="field.type === 'textarea'" class="input" :id="id" rows="3" :value="modelValue ?? ''" :placeholder="field.placeholder" :disabled="disabled"
      @input="set($event.target.value)"></textarea>

    <!-- List: one box per item, "+ Add" makes another. Empty boxes are left out of the agreement. -->
    <div v-else-if="field.type === 'list'" class="ag-listin" :id="id" ref="listBox">
      <div v-for="(item, i) in items" :key="i" class="ag-listin-row">
        <textarea class="input" rows="2" :value="item" :placeholder="field.placeholder" :disabled="disabled"
          :aria-label="`${field.label} ${i + 1}`" @input="setItem(i, $event.target.value)"></textarea>
        <button type="button" class="btn btn-sm ag-listin-del" :disabled="disabled" :aria-label="`Remove ${field.label} ${i + 1}`" title="Remove" @click="removeItem(i)">✕</button>
      </div>
      <button type="button" class="btn btn-sm ag-listin-add" :disabled="disabled" @click="addItem">+ {{ addText }}</button>
    </div>

    <div v-else-if="field.type === 'number' || field.type === 'currency'" class="ag-num">
      <span v-if="field.type === 'currency'" class="ag-prefix">{{ (field.format?.prefix ?? 'RM ').trim() || 'RM' }}</span>
      <input class="input" :id="id" type="number" step="any" inputmode="decimal" :value="modelValue ?? ''" :placeholder="field.placeholder" :disabled="disabled"
        @input="set($event.target.value === '' ? '' : Number($event.target.value))">
    </div>

    <DateInput v-else-if="field.type === 'date'" :id="id" :modelValue="modelValue || ''" :disabled="disabled" @update:modelValue="set($event)" />

    <ComboInput v-else-if="field.type === 'property'" :id="id" :model-value="modelValue ?? ''" :options="propertyOptions"
      :placeholder="field.placeholder || 'Choose a property'" @update:model-value="set" />
    <ComboInput v-else-if="field.type === 'unit'" :id="id" :model-value="modelValue ?? ''" :options="unitOptions"
      :placeholder="field.placeholder || 'Choose a unit'" @update:model-value="set" />

    <template v-else-if="field.type === 'dropdown'">
      <select class="input select" :id="id" :value="otherMode ? '__other' : (modelValue ?? '')" :disabled="disabled" @change="pick($event.target.value)">
        <option value="">— Choose —</option>
        <option v-for="o in field.options" :key="o" :value="o">{{ o }}</option>
        <option v-if="field.allowOther" value="__other">Other…</option>
      </select>
      <input v-if="otherMode" class="input ag-other" :value="modelValue ?? ''" placeholder="Type the other value" :disabled="disabled" @input="set($event.target.value)">
    </template>

    <div v-else-if="field.type === 'radio'" class="ag-radios" role="radiogroup" :aria-label="field.label">
      <label v-for="o in field.options" :key="o" class="ag-radio"><input type="radio" :name="id" :checked="!otherMode && modelValue === o" :disabled="disabled" @change="pick(o)"> {{ o }}</label>
      <label v-if="field.allowOther" class="ag-radio"><input type="radio" :name="id" :checked="otherMode" :disabled="disabled" @change="pick('__other')"> Other</label>
      <input v-if="otherMode" class="input ag-other" :value="modelValue ?? ''" placeholder="Type the other value" :disabled="disabled" @input="set($event.target.value)">
    </div>

    <label v-else-if="field.type === 'checkbox'" class="ag-check">
      <input type="checkbox" :id="id" :checked="modelValue === true || modelValue === 'true'" :disabled="disabled" @change="set($event.target.checked)">
      <span>{{ field.checkText || field.label }}<span class="req" v-if="field.required" aria-hidden="true"> *</span></span>
    </label>

    <SignaturePad v-else-if="field.type === 'signature'" :model-value="modelValue || ''" :label="field.label" :disabled="disabled" @update:model-value="set" />

    <!-- Attachments: several files (e.g. IC front and back). Each one can be opened or removed. -->
    <div v-else-if="field.type === 'file'" class="ag-upload ag-files" :id="id">
      <div v-for="(f, i) in files" :key="f.id" class="ag-files-row">
        <button v-if="!uploader" type="button" class="link" @click="download(f)">{{ f.name }}</button>
        <span v-else class="ag-file"><Icon name="clip" /> {{ f.name }}</span>
        <button type="button" class="btn btn-sm" :disabled="disabled || busy" :aria-label="`Remove ${f.name}`" @click="removeFile(i)">Remove</button>
      </div>
      <label v-if="files.length < MAX_FILES" class="filedrop" :class="{ off: disabled || busy }">
        <input type="file" hidden multiple accept="application/pdf,image/*" :disabled="disabled || busy" @change="uploadMany">
        <b>{{ busy ? `Uploading ${progress}…` : files.length ? '+ Add another file' : 'Choose PDFs or photos' }}</b>
        <span>You can pick several at once · up to 15 MB each · {{ MAX_FILES }} files max</span>
      </label>
    </div>

    <div v-else-if="field.type === 'image'" class="ag-upload">
      <template v-if="modelValue && modelValue.id">
        <button v-if="!uploader" type="button" class="link" @click="download()">{{ modelValue.name }}</button>
        <span v-else class="ag-file"><Icon name="clip" /> {{ modelValue.name }}</span>
        <button type="button" class="btn btn-sm" :disabled="disabled" @click="set('')">Remove</button>
      </template>
      <label v-else class="filedrop" :class="{ off: disabled || busy }">
        <input type="file" hidden accept="image/*" :disabled="disabled || busy" @change="upload">
        <b>{{ busy ? 'Uploading…' : 'Choose a photo' }}</b>
        <span>Up to 15 MB</span>
      </label>
    </div>

    <div v-else-if="field.type === 'formula'" class="ag-formula" :class="{ err: modelValue && modelValue.error }" :id="id" role="status">
      {{ shown || '—' }}<small v-if="modelValue && modelValue.error"> {{ modelValue.message }}</small>
    </div>

    <span class="help" v-if="field.help">{{ field.help }}</span>
    <span class="ag-error" v-if="error || upErr">{{ error || upErr }}</span>
  </div>
</template>

<script setup>
// One form field of any type. Uploads go straight to Drive; the value becomes { id, name, mime }.
import { ref, computed, watch, onMounted, nextTick } from 'vue';
import SignaturePad from './SignaturePad.vue';
import ComboInput from '../ComboInput.vue';
import { formatValue } from '@/lib/agreements/format.js';
import { listValue, fileList, MAX_FILES } from '@/lib/agreements/fields.js';
import { normaliseImage, sniff, safeFileName, downloadBytes } from '@/lib/agreements/bytes.js';
import { uploadBytes, loadFile } from '@/lib/agreements/drive.js';
import { loadPropertyOptions, loadUnitOptions } from '@/lib/agreements/portfolio-options.js';
import DateInput from '@/components/DateInput.vue';

const props = defineProps({
  field: { type: Object, required: true },
  modelValue: { default: '' },
  error: { type: String, default: '' },
  disabled: Boolean,
  // The public fill-in page uploads through its link instead of a staff sign-in: (bytes, name, mime) => { id, name, mime }.
  uploader: { type: Function, default: null }
});
const emit = defineEmits(['update:modelValue']);
const id = computed(() => 'fld-' + props.field.id);
const wide = computed(() => ['textarea', 'signature', 'radio', 'list'].includes(props.field.type));
const shown = computed(() => formatValue(props.field, props.modelValue));
const set = v => emit('update:modelValue', v);
const noteOpen = ref(false);   // text block shown as a link: opened or not

// List: always at least one box to type in.
const listBox = ref(null);
const items = computed(() => { const l = listValue(props.modelValue); return l.length ? l : ['']; });
const addText = computed(() => (/condition/i.test(props.field.label) ? 'Add condition' : 'Add another'));
function setItem(i, v) { const l = [...items.value]; l[i] = v; set(l); }
function removeItem(i) { const l = items.value.filter((_, k) => k !== i); set(l.length ? l : ['']); }
async function addItem() {
  set([...items.value, '']);
  await nextTick();
  const boxes = listBox.value?.querySelectorAll('textarea');
  boxes?.[boxes.length - 1]?.focus();   // ready to type in the new box
}

// Property/unit pickers: the real Portfolio list, loaded once per page (cached in portfolio-options.js).
const propertyOptions = ref([]), unitOptions = ref([]);
onMounted(() => {
  if (props.field.type === 'property') loadPropertyOptions().then(l => { propertyOptions.value = l; }).catch(() => {});
  if (props.field.type === 'unit') loadUnitOptions().then(l => { unitOptions.value = l; }).catch(() => {});
});

// "Other…": shown when the value isn't one of the options.
const otherMode = ref(false);
watch(() => [props.modelValue, props.field.options], () => {
  const v = props.modelValue;
  if (v !== '' && v !== null && v !== undefined && !(props.field.options || []).includes(v)) otherMode.value = !!props.field.allowOther;
}, { immediate: true });
function pick(v) {
  if (v === '__other') { otherMode.value = true; set(''); return; }
  otherMode.value = false; set(v);
}

const busy = ref(false), upErr = ref(''), progress = ref('');
async function upload(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  upErr.value = ''; busy.value = true;
  try { set(await uploadOne(file)); } catch (err) { upErr.value = err.message; }
  busy.value = false;
}
// Attachments: each picked file is added to the list; one that fails doesn't stop the others.
const files = computed(() => fileList(props.modelValue));
async function uploadMany(e) {
  const picked = [...e.target.files];
  e.target.value = '';
  if (!picked.length) return;
  upErr.value = ''; busy.value = true;
  let list = [...files.value];
  const room = MAX_FILES - list.length, failed = [];
  for (const [i, file] of picked.slice(0, room).entries()) {
    progress.value = `${i + 1} of ${Math.min(picked.length, room)}`;
    try { list = [...list, await uploadOne(file)]; set(list); } catch (err) { failed.push(`${file.name}: ${err.message}`); }
  }
  if (picked.length > room) failed.push(`Only ${MAX_FILES} files can be kept, so ${picked.length - room} were left out.`);
  upErr.value = failed.join(' ');
  busy.value = false; progress.value = '';
}
function removeFile(i) { const l = files.value.filter((_, k) => k !== i); set(l.length ? l : ''); }
async function uploadOne(file) {
  let bytes, mime;
  if (file.type.startsWith('image/')) ({ bytes, mime } = await normaliseImage(file));
  else {
    bytes = new Uint8Array(await file.arrayBuffer()); mime = sniff(bytes);
    if (mime !== 'application/pdf') throw new Error('Choose a PDF or a photo.');
  }
  const name = safeFileName(file.name.replace(/\.[^.]+$/, '') + (mime === 'application/pdf' ? '.pdf' : mime === 'image/png' ? '.png' : '.jpg'));
  return props.uploader ? props.uploader(bytes, name, mime) : uploadBytes('attachments', bytes, name, mime);
}
async function download(file = props.modelValue) {
  try { const f = await loadFile(file.id); downloadBytes(f.bytes, file.name, f.mime); }
  catch (err) { upErr.value = err.message; }
}
</script>

<style scoped>
.ag-listin { display: grid; gap: 8px; }
.ag-listin-row { display: flex; gap: 8px; align-items: flex-start; }
.ag-listin-row textarea { flex: 1; resize: vertical; }
.ag-listin-del { flex: none; margin-top: 4px; }
.ag-listin-add { justify-self: start; }
.ag-files { display: grid; gap: 8px; }
.ag-files-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 6px 10px; border: 1px solid var(--border, #e5e5e5); border-radius: 8px; }
</style>
