<template>
  <div class="field bdf">
    <label :class="{ req }" :for="id">{{ label }}</label>
    <!-- 8 Dec 2026: the box and calendar now live in DateInput.vue (shared with every other date box) -->
    <DateInput :id="id" :aria-label="label" :modelValue="modelValue" @update:modelValue="v => $emit('update:modelValue', v)"
      :booked="booked" :loading="loading" :has-unit="hasUnit" :plain="plain" :near="near" :min="min" :max="max" :disabled="disabled" />
  </div>
</template>

<script>
// 4 Dec 2026 (Khairul): a labelled date box whose calendar shades the nights already booked (Booking Form check-in and check-out).
//   <BookedDateField id="bIn" label="Check-in" req v-model="bk.arrival" :booked="ranges" :loading="busy" has-unit />
// booked: [{ from: 'YYYY-MM-DD', to: 'YYYY-MM-DD' (check-out, not a booked night), label }]. Booked dates can still be picked.
// 8 Dec 2026: plain = no booked-dates note or key (FormField type="date" uses it); min / max / disabled as on a date input.
import DateInput from './DateInput.vue';
export default {
  components: { DateInput },
  props: { modelValue: { type: String, default: '' }, label: { type: String, default: '' }, req: { type: Boolean, default: false }, id: { type: String, default: undefined },
    booked: { type: Array, default: () => [] }, loading: { type: Boolean, default: false }, hasUnit: { type: Boolean, default: true },
    near: { type: String, default: '' },   // the month to open on when the box is empty (e.g. check-out opens on the check-in month)
    plain: { type: Boolean, default: false },
    min: { type: String, default: '' }, max: { type: String, default: '' }, disabled: { type: Boolean, default: false } },
  emits: ['update:modelValue']
};
</script>
