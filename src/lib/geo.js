// Map maths for the Property Map: no Firebase and no Google, so it can be tested on its own.
const rad = d => d * Math.PI / 180;

// A usable spot: real numbers, on the globe, and not the 0,0 an empty form gives
export const validSpot = s => !!s && typeof s.lat === 'number' && typeof s.lng === 'number' && Number.isFinite(s.lat) && Number.isFinite(s.lng)
  && Math.abs(s.lat) <= 90 && Math.abs(s.lng) <= 180 && !(s.lat === 0 && s.lng === 0);
// Roughly Malaysia. Outside it, latitude and longitude were probably swapped or mistyped.
export const inMalaysia = s => validSpot(s) && s.lat >= 0.8 && s.lat <= 7.5 && s.lng >= 99.5 && s.lng <= 119.5;

// Straight-line distance in km
export function distanceKm(a, b) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}
export const kmText = km => (km < 0.995 ? `${Math.max(10, Math.round(km * 100) * 10)} m` : `${km.toFixed(1)} km`);

// Nearest first. Nothing inside the circle: the closest 3 instead (none = true).
export function nearest(list, target, radiusKm) {
  const all = list.filter(p => validSpot(p.location) && p.id !== target.ownId)
    .map(p => ({ ...p, km: distanceKm(target, p.location) })).sort((a, b) => a.km - b.km);
  const inside = all.filter(p => p.km <= radiusKm);
  return { rows: inside.length ? inside : all.slice(0, 3), none: !inside.length };
}

// Pins closer than `px` pixels at this zoom become one numbered circle: [{ lat, lng, items }]
export function groupPins(list, zoom, px = 38) {
  const scale = 256 * 2 ** zoom, groups = [];
  for (const p of list) {
    const x = (p.location.lng + 180) / 360 * scale;
    const y = (0.5 - Math.log(Math.tan(Math.PI / 4 + rad(p.location.lat) / 2)) / (2 * Math.PI)) * scale;
    const g = groups.find(q => Math.hypot(q.x - x, q.y - y) < px);
    if (g) g.items.push(p); else groups.push({ x, y, items: [p] });
  }
  return groups.map(g => ({ items: g.items, lat: g.items.reduce((n, p) => n + p.location.lat, 0) / g.items.length, lng: g.items.reduce((n, p) => n + p.location.lng, 0) / g.items.length }));
}
