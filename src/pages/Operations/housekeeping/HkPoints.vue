<template>
  <section>
    <!-- Points: each done cleaning gives the housekeeper it was assigned to the points of its cleaning type (Settings).
         Counted by the cleaning day. What points lead to is not decided yet (Khairul 30 Nov 2026). -->
    <div class="hk-bar">
      <FormField id="hkPtMonth" label="Month" type="month" v-model="month" />
    </div>
    <div class="table-wrap">
      <table class="table">
        <thead><tr><th>Housekeeper</th><th class="num">Cleanings done</th><th class="num">Points</th></tr></thead>
        <tbody>
          <template v-for="p in rows" :key="p.uid">
            <tr class="hk-row" @click="open = open === p.uid ? '' : p.uid">
              <td><button type="button" class="hk-link" :aria-expanded="String(open === p.uid)">{{ p.name }}</button></td>
              <td class="num">{{ p.jobs }}</td><td class="num strong">{{ p.points }}</td>
            </tr>
            <tr v-if="open === p.uid && p.jobs"><td colspan="3" class="hk-jobs">
              <div v-for="r in jobsOf(p.uid)" :key="r.id" class="small">{{ dayLabel(r.date) + ' · ' + r.unitCode + ' · ' + r.typeLabel + ' · ' + (r.points || 0) + ' pts' }}</div>
            </td></tr>
          </template>
          <tr v-if="rows.length"><td class="strong">Total</td><td class="num strong">{{ total.jobs }}</td><td class="num strong">{{ total.points }}</td></tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<script>
import { pointsByPerson, dayLabel, myDay } from '@/lib/cleaning.js';
import FormField from '@/components/FormField.vue';

export default {
  components: { FormField },
  props: { requests: { type: Array, required: true }, housekeepers: { type: Array, required: true } },
  data() { return { month: myDay().slice(0, 7), open: '' }; },
  computed: {
    // Every housekeeper (0 when none done), plus anyone else who earned points that month
    rows() {
      const got = pointsByPerson(this.requests, this.month || '');
      const list = this.housekeepers.map(p => got[p.uid] ? { ...got[p.uid], name: p.name } : { uid: p.uid, name: p.name, jobs: 0, points: 0 });
      for (const uid in got) if (!list.some(p => p.uid === uid)) list.push(got[uid]);
      return list.sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
    },
    total() { return this.rows.reduce((t, p) => ({ jobs: t.jobs + p.jobs, points: t.points + p.points }), { jobs: 0, points: 0 }); }
  },
  methods: {
    dayLabel,
    jobsOf(uid) { return this.requests.filter(r => r.status === 'done' && r.assignedUid === uid && (r.date || '').startsWith(this.month)).sort((a, b) => a.date.localeCompare(b.date)); }
  }
};
</script>

<style scoped>
.hk-bar { max-width: 220px; }
.num { text-align: right; }
.hk-row { cursor: pointer; }
.hk-link { border: 0; background: none; padding: 0; font: inherit; color: var(--text); font-weight: 600; cursor: pointer; text-align: left; }
.hk-jobs { background: var(--chip); color: var(--text-2); }
</style>
