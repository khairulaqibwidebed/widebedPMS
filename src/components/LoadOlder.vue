<template>
  <div class="older">
    <span>{{ text }}</span>
    <span class="older-btns"><button type="button" class="btn btn-sm" v-for="b in buttons" :key="b.key" :disabled="busy" @click="$emit('pick', b.key)">{{ busy ? 'Loading…' : b.label }}</button></span>
  </div>
</template>

<script>
// The strip under a list that holds only the newest records (22 Dec 2026). buttons: [{ key, label }]; emits pick(key).
export default { props: { text: { type: String, required: true }, buttons: { type: Array, required: true }, busy: { type: Boolean, default: false } }, emits: ['pick'] };
</script>

<style scoped>
.older { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap; margin: 0.5rem 0; padding: 0.5rem 0.75rem; border-radius: 0.625rem; background: var(--accent-soft); font-size: 0.8125rem; }
.older-btns { display: flex; gap: 0.5rem; flex-wrap: wrap; }
.older .btn { border-color: var(--accent); color: var(--accent); }
</style>
