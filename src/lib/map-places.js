// Stations and facilities for the Property Map, read from public/map/places.json (made by scripts/build-map-places.mjs).
import { distanceKm } from '@/lib/geo.js';

const I = {
  rail: '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 10h14M9 21l1.5-4M15 21l-1.5-4M9 13.5h.01M15 13.5h.01"/>',
  mall: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0"/>',
  hospital: '<path d="M12 4v16M4 12h16"/>',
  study: '<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/>',
  market: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2 3h3l2.6 12h11.8L22 7H6"/>',
  sight: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3l-5.5 2.9 1-6.200L3 9.600l6.200-.9z"/>'
};
export const CATS = [
  { key: 'rail', label: 'MRT, LRT, trains', one: 'Station', color: '#2563A8' },
  { key: 'mall', label: 'Malls', one: 'Mall', color: '#7C3AED' },
  { key: 'market', label: 'Supermarkets', one: 'Supermarket', color: '#0E7490' },
  { key: 'hospital', label: 'Hospitals', one: 'Hospital', color: '#BE123C' },
  { key: 'study', label: 'Colleges, schools', one: 'College or school', color: '#A24B06' },
  { key: 'sight', label: 'Attractions', one: 'Attraction', color: '#A21CAF' }
].map(c => ({ ...c, icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[c.key]}</svg>` }));
export const catOf = key => CATS.find(c => c.key === key);

// ink = the text colour that can be read on the line's own colour
export const LINES = {
  KJ: { name: 'LRT Kelana Jaya', color: '#D50032' }, AG: { name: 'LRT Ampang', color: '#B45700' }, SP: { name: 'LRT Sri Petaling', color: '#76232F' }, SA: { name: 'LRT Shah Alam', color: '#0B7285' },
  KG: { name: 'MRT Kajang', color: '#047940' }, PY: { name: 'MRT Putrajaya', color: '#FFCD00', ink: '#1B2330' }, MR: { name: 'KL Monorail', color: '#84BD00', ink: '#1B2330' },
  KTM: { name: 'KTM', color: '#1F4E9E' }, ERL: { name: 'ERL (KLIA)', color: '#6D28D9' }, ECRL: { name: 'ECRL', color: '#334155' }
};

let loading = null;
export function loadPlaces() {
  loading ||= fetch('/map/places.json').then(r => { if (!r.ok) throw new Error('Could not load the stations and facilities.'); return r.json(); }).then(readPlaces).catch(e => { loading = null; throw e; });
  return loading;
}
export function readPlaces(d) {
  return Object.fromEntries(CATS.map(c => [c.key, (d[c.key] || []).map(([name, lat, lng, lines], i) => ({ id: `${c.key}-${i}`, cat: c.key, name, lat, lng,
    ...(lines ? { lines: lines.filter(l => LINES[l[0]]).map(([key, code]) => ({ ...LINES[key], key, code })) } : {}) }))]));
}

const byDistance = (list, at) => list.map(p => ({ ...p, km: distanceKm(at, p) })).sort((a, b) => a.km - b.km);
// One kind of place around a spot, nearest first. Stations: always at least the closest 3 (none = nothing inside the circle).
export function around(list, at, radiusKm, min = 0) {
  const box = radiusKm / 111 + 0.01, inBox = min ? list : list.filter(p => Math.abs(p.lat - at.lat) < box && Math.abs(p.lng - at.lng) < box);
  const all = byDistance(inBox, at), inside = all.filter(p => p.km <= radiusKm);
  return inside.length || !min ? { rows: inside, none: !inside.length } : { rows: all.slice(0, min), none: true };
}
export const nearestStation = (rail, at) => (rail?.length ? byDistance(rail, at)[0] : null);
// Streets are longer than a straight line (about 1.3 times), at 80 metres a minute. Always shown as "about".
export const walkMinutes = km => Math.max(1, Math.round(km * 1.3 / 0.08));
export const lineText = s => (s.lines || []).map(l => l.name + (l.code ? ` ${l.code}` : '')).join(', ');

export function findPlaces(places, text, max = 4) {
  const s = text.trim().toLowerCase(); if (s.length < 2 || !places) return [];
  const words = s.replace(/\b(mrt|lrt|ktm|station|stesen)\b/g, '').trim() || s;
  const score = p => { const n = p.name.toLowerCase(); return n === words ? 0 : n.startsWith(words) ? 1 : n.includes(' ' + words) ? 2 : n.includes(words) ? 3 : 9; };
  return ['rail', 'mall', 'hospital', 'study', 'sight'].flatMap(k => places[k]).map(p => ({ p, n: score(p) })).filter(x => x.n < 9).sort((a, b) => a.n - b.n).slice(0, max).map(x => x.p);
}
