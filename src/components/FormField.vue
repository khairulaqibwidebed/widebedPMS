<template>
  <!-- 8 Dec 2026 (Khairul): type="date" uses the app's own calendar (BookedDateField, plain: dd/mm/yyyy box, month and year
       jump, min / max / disabled kept), not the browser's date box. Every other type is the plain input as before. -->
  <BookedDateField v-if="$attrs.type === 'date'" plain :id="id" :label="label" :req="req" :modelValue="modelValue || ''"
    :min="$attrs.min || ''" :max="$attrs.max || ''" :disabled="isOff" @update:modelValue="onDate" />
  <div class="field" v-else>
    <label :class="{ req }" :for="id">{{ label }}</label>
    <!-- 16 Nov 2026: an empty date shows its dd/mm/yyyy in grey, like a placeholder -->
    <input class="input" :class="{ 'date-empty': isDate && !modelValue }" :id="id" v-bind="inputAttrs()" :value="modelValue" @input="onInput">
  </div>
</template>

<script>
// One labelled text/number/date input with the red star. Extra attributes (type, placeholder, min, step, inputmode, @change) go to the input.
//   <FormField id="bName" label="Name" req v-model="bk.name" />
import BookedDateField from './BookedDateField.vue';
export default {
  components: { BookedDateField },
  inheritAttrs: false,
  props: { modelValue: { default: '' }, label: { type: String, default: '' }, req: { type: Boolean, default: false }, id: { type: String, default: undefined } },
  emits: ['update:modelValue'],
  computed: {
    isDate() { return ['date', 'month', 'time', 'datetime-local'].includes(this.$attrs.type); },
    // disabled, disabled="" and :disabled="true" all count; :disabled="false" does not
    isOff() { const d = this.$attrs.disabled; return d !== undefined && d !== false && d !== null; }
  },
  methods: {
    // Everything but @input goes straight to the input; the parent's @input runs after the new value is saved
    // (otherwise it would see the previous value, e.g. Owner share worked out from the last digit typed)
    inputAttrs() { const { onInput, ...rest } = this.$attrs; return rest; },
    onInput(e) {
      const v = e.target.value;
      if (this.$attrs.type === 'number') { const n = parseFloat(v); this.$emit('update:modelValue', Number.isNaN(n) ? v : n); }
      else this.$emit('update:modelValue', v);
      this.runInput(e);
    },
    // Calendar pick: save the value, then the parent's @input / @change (they get { target: { value } })
    onDate(v) {
      this.$emit('update:modelValue', v);
      const e = { target: { value: v } };
      this.runInput(e);
      const c = this.$attrs.onChange; (Array.isArray(c) ? c : c ? [c] : []).forEach(f => f(e));
    },
    runInput(e) { const h = this.$attrs.onInput; (Array.isArray(h) ? h : h ? [h] : []).forEach(f => f(e)); }
  }
};
</script>
