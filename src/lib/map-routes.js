// Driving distance and time for the Property Map, from the free OpenStreetMap routing service (FOSSGIS).
// Its rules: one request a second at most, light use, credit shown. So requests wait their turn, answers are kept, and a
// question nobody needs any more is dropped before it is sent. Only coordinates are sent, never a name.
// Times are without traffic. To move to a paid service later, only this file changes.
const BASE = 'https://routing.openstreetmap.de/routed-car', GAP = 1100;
const kept = new Map(), going = new Map(), queue = [];
let last = 0, timer = 0;

// Requests START at least GAP apart; a slow answer does not hold back the next one. The trip (first = true) goes before the lists.
function next() {
  if (timer || !queue.length) return;
  timer = setTimeout(() => {
    timer = 0;
    let job = queue.shift();
    while (job && !job.wanted()) { job.done(null); job = queue.shift(); }
    if (job) { last = Date.now(); job.done(send(job.path)); }
    next();
  }, Math.max(0, last + GAP - Date.now()));
}
function send(path) {
  if (kept.has(path)) return kept.get(path);
  if (!going.has(path)) going.set(path, (async () => {
    try {
      const r = await fetch(BASE + path, { signal: AbortSignal.timeout(20000) }), j = await r.json().catch(() => null);
      if (!r.ok || j?.code !== 'Ok') throw new Error(j?.code === 'NoRoute' ? 'There is no road between these stops.' : 'Driving distance is not available now.');
      if (kept.size > 200) kept.delete(kept.keys().next().value);
      kept.set(path, j); return j;
    } finally { going.delete(path); }
  })());
  return going.get(path);
}
function ask(path, wanted = () => true, first = false) {
  if (kept.has(path) || going.has(path)) return Promise.resolve(send(path));
  return new Promise(done => { queue[first ? 'unshift' : 'push']({ path, wanted, done }); next(); });
}
const spots = list => list.map(p => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
const leg = x => ({ km: x.distance / 1000, min: Math.max(1, Math.round(x.duration / 60)) });

// The whole trip in one request: { km, min, legs: [{ km, min }], path: [{ lat, lng }] }. null = no longer wanted.
export async function tripOf(stops, wanted) {
  const j = await ask(`/route/v1/driving/${spots(stops)}?overview=full&geometries=geojson`, wanted, true);
  if (!j) return null;
  const r = j.routes[0];
  return { ...leg(r), legs: r.legs.map(leg), path: r.geometry.coordinates.map(([lng, lat]) => ({ lat, lng })) };
}
// From one stop to many places in one request: [{ km, min } | null, ...]
export async function drivesFrom(from, places, wanted) {
  const j = await ask(`/table/v1/driving/${spots([from, ...places])}?sources=0&annotations=distance,duration`, wanted);
  if (!j) return null;
  return places.map((_, i) => { const distance = j.distances[0][i + 1], duration = j.durations[0][i + 1]; return distance == null || duration == null ? null : leg({ distance, duration }); });
}
export const driveText = d => `${d.km < 10 ? d.km.toFixed(1) : Math.round(d.km)} km, ${d.min < 60 ? `${d.min} min` : `${Math.floor(d.min / 60)} h ${d.min % 60} min`}`;

// The same stops in Google Maps, for live traffic or to send to a customer
export function googleTrip(stops) {
  const p = s => `${s.lat},${s.lng}`, q = new URLSearchParams({ api: '1', travelmode: 'driving' });
  if (stops.length === 1) return `https://www.google.com/maps?q=${p(stops[0])}`;
  q.set('origin', p(stops[0])); q.set('destination', p(stops.at(-1)));
  if (stops.length > 2) q.set('waypoints', stops.slice(1, -1).map(p).join('|'));
  return `https://www.google.com/maps/dir/?${q}`;
}
