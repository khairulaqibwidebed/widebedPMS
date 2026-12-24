<template>
  <div class="ms">
    <div class="ms-head"><b>{{ stops.length === 1 ? '1 stop' : `${stops.length} stops` }}</b>
      <span class="ms-acts"><a class="link" :href="googleTrip(stops)" target="_blank" rel="noopener">Open in Google Maps</a><button type="button" class="link" @click="$emit('clear')">Clear</button></span></div>
    <TransitionGroup tag="ol" name="ms" class="ms-list">
      <li v-for="(s, i) in stops" :key="s.id" :class="{ on: s.id === activeId }">
        <div class="ms-leg" v-if="i"><span v-if="trip">{{ driveText(trip.legs[i - 1]) }}</span><span v-else-if="state === 'loading'" class="ms-wait">Finding the drive</span><span v-else>{{ `${kmText(distanceKm(stops[i - 1], s))} straight line` }}</span></div>
        <div class="ms-stop">
          <button type="button" class="ms-main" :aria-pressed="s.id === activeId" @click="$emit('select', s.id)">
            <span class="ms-badge">{{ letter(i) }}</span>
            <span class="ms-text"><b>{{ s.name }}</b><small v-if="near[s.id]"><i v-for="l in near[s.id].lines" :key="l.key" :style="{ background: l.color }"></i>{{ near[s.id].km < .15 ? `At ${near[s.id].name} station` : `${near[s.id].name} station, ${kmText(near[s.id].km)}` }}</small><small v-else-if="s.address">{{ s.address }}</small></span>
          </button>
          <span class="ms-tools">
            <button type="button" v-if="stops.length > 1" :disabled="!i" @click="$emit('move', i, -1)" :aria-label="`Move ${s.name} up`" title="Move up"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg></button>
            <button type="button" v-if="stops.length > 1" :disabled="i === stops.length - 1" @click="$emit('move', i, 1)" :aria-label="`Move ${s.name} down`" title="Move down"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>
            <button type="button" @click="$emit('remove', s.id)" :aria-label="`Remove ${s.name}`" title="Remove"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg></button>
          </span>
        </div>
      </li>
    </TransitionGroup>
    <Transition name="ms-fade" mode="out-in">
      <p class="ms-total" v-if="trip" key="t"><b>{{ `Total ${driveText(trip)}` }}</b> by car, without traffic <button type="button" class="link" @click="$emit('whole')">Show whole trip</button></p>
      <p class="ms-total warn" v-else-if="state === 'failed'" key="f">{{ `${message} ` }}<button type="button" class="link" @click="$emit('retry')">Try again</button></p>
    </Transition>
  </div>
</template>

<script>
// Property Map: the stops as a list, in travel order, with the drive between them and the nearest station to each.
import { distanceKm, kmText } from '@/lib/geo.js';
import { nearestStation } from '@/lib/map-places.js';
import { driveText, googleTrip } from '@/lib/map-routes.js';

export default {
  props: { stops: { type: Array, required: true }, activeId: { type: String, default: '' }, trip: { type: Object, default: null }, state: { type: String, default: '' }, message: { type: String, default: '' }, rail: { type: Array, default: () => [] } },
  emits: ['select', 'move', 'remove', 'clear', 'retry', 'whole'],
  computed: { near() { return Object.fromEntries(this.stops.map(s => [s.id, nearestStation(this.rail, s)])); } },
  methods: { distanceKm, kmText, driveText, googleTrip, letter: i => String.fromCharCode(65 + i) }
};
</script>

<style scoped>
.ms { padding: .875rem 1rem; border-bottom: 1px solid var(--border); }
.ms-head { display: flex; justify-content: space-between; align-items: center; gap: .75rem; margin-bottom: .5rem; } .ms-acts { display: flex; gap: .875rem; }
.ms .link { border: 0; background: none; padding: 0; color: var(--accent); font-size: .8125rem; font-weight: 500; }
.ms-list { position: relative; list-style: none; margin: 0 -.5rem; padding: 0; }
.ms-stop { display: flex; align-items: center; border-radius: .625rem; transition: background var(--med) var(--ease); }
.ms-list li.on .ms-stop { background: var(--blue-soft); }
.ms-main { flex: 1; min-width: 0; display: flex; align-items: center; gap: .75rem; padding: .5rem; border: 0; background: none; color: var(--text); text-align: left; border-radius: inherit; }
.ms-badge { flex: none; width: 1.625rem; height: 1.625rem; border-radius: 50%; display: grid; place-items: center; background: #1B2330; color: #fff; font-size: .8125rem; font-weight: 700; transition: background var(--med) var(--ease), scale var(--med) var(--ease); }
:root[data-mode='dark'] .ms-badge { background: #4A5363; }
.ms-list li.on .ms-badge { background: #2563A8; scale: 1.08; }
.ms-text { min-width: 0; } .ms-text b, .ms-text small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .ms-text b { font-weight: 600; } .ms-text small { color: var(--text-2); font-size: .8125rem; }
.ms-text i { display: inline-block; width: .5rem; height: .5rem; border-radius: 50%; margin-right: .25rem; }
.ms-leg { position: relative; margin-left: 1.25rem; padding: .3125rem 0 .3125rem 1.5rem; color: var(--muted); font-size: .8125rem; font-variant-numeric: tabular-nums; }
.ms-leg::before { content: ''; position: absolute; left: 0; top: -.25rem; bottom: -.25rem; border-left: 2px dashed var(--border); }
.ms-wait { animation: ms-pulse 1.2s ease-in-out infinite alternate; } @keyframes ms-pulse { to { opacity: .4; } }
.ms-tools { display: flex; padding-right: .25rem; } .ms-tools button { width: 1.75rem; height: 2rem; padding: 0; border: 0; border-radius: .4375rem; background: none; color: var(--muted); display: grid; place-items: center; transition: background var(--fast), color var(--fast); }
.ms-tools button:disabled { opacity: .3; cursor: default; } .ms-tools svg { width: 1rem; height: 1rem; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
@media (hover: hover) { .ms-tools button:hover:not(:disabled) { background: var(--chip); color: var(--text); } .ms-list li:not(.on) .ms-stop:hover { background: var(--hover); } .ms .link:hover { text-decoration: underline; } }
@media (pointer: coarse) { .ms-tools button { width: 2.25rem; height: 2.75rem; } .ms .link { min-height: 2.5rem; display: inline-flex; align-items: center; } }
.ms-total { display: flex; flex-wrap: wrap; gap: .125rem .375rem; align-items: center; margin: .5rem 0 0; font-size: .8125rem; color: var(--text-2); } .ms-total .link { margin-left: auto; } .ms-total b { color: var(--text); font-weight: 600; } .ms-total.warn { color: var(--amber); }
.ms-enter-active, .ms-leave-active, .ms-move { transition: opacity var(--slow) var(--ease), transform var(--slow) var(--ease); }
.ms-enter-from { opacity: 0; transform: translateY(-.5rem); } .ms-leave-to { opacity: 0; transform: translateX(-1rem); } .ms-leave-active { position: absolute; width: 100%; }
.ms-fade-enter-active, .ms-fade-leave-active { transition: opacity var(--med); } .ms-fade-enter-from, .ms-fade-leave-to { opacity: 0; }
</style>
