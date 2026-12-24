// Makes public/map/places.json: Malaysia's rail stations and facilities for the Property Map, from OpenStreetMap.
// The app reads this one file, so looking around a stop costs nothing and asks no outside service.
// Run again every few months, or when a new line opens:  node scripts/build-map-places.mjs
// Data © OpenStreetMap contributors (ODbL): the credit on the map must stay.
import { writeFileSync, readFileSync, existsSync } from 'node:fs';

const AREA = '[out:json][timeout:170];area["ISO3166-1"="MY"][admin_level=2]->.m;';
const QUERIES = {
  q: `${AREA}(nwr["railway"="station"](area.m);nwr["shop"="mall"]["name"](area.m);nwr["amenity"="hospital"]["name"](area.m);nwr["amenity"~"^(university|college)$"]["name"](area.m);nwr["amenity"="school"]["name"~"[Ii]nternational"](area.m);nwr["shop"="supermarket"]["name"](area.m););out center tags;`,
  a: `${AREA}nwr["tourism"~"^(attraction|theme_park|zoo|museum|aquarium)$"]["name"](area.m);out center tags;`
};
const saved = process.argv[2];   // a folder with q.json and a.json already downloaded
async function get(name) {
  if (saved && existsSync(`${saved}/${name}.json`)) return JSON.parse(readFileSync(`${saved}/${name}.json`, 'utf8')).elements;
  const res = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'User-Agent': 'places-builder/1.0' }, body: new URLSearchParams({ data: QUERIES[name] }) });
  if (!res.ok) throw new Error(`OpenStreetMap answered ${res.status}. Try again in a few minutes.`);
  return (await res.json()).elements;
}

const at = e => [e.lat ?? e.center?.lat, e.lon ?? e.center?.lon].map(n => Math.round(n * 1e5) / 1e5);
const km = (a, b) => Math.hypot((a[1] - b[1]) * 111.2, (a[2] - b[2]) * 111.2 * Math.cos(a[1] * Math.PI / 180));
const nameOf = t => (t['name:en'] || t.name || '').trim();
const key = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');

// Station codes give the line (KJ10 = Kelana Jaya). KTM's long-distance stations have none.
const CODES = { KJ: 'KJ', AG: 'AG', SP: 'SP', SA: 'SA', KG: 'KG', PY: 'PY', MR: 'MR', KA: 'KTM', KB: 'KTM', KC: 'KTM', KD: 'KTM', KE: 'ERL', KT: 'ERL', ERL: 'ERL' };
function linesOf(t) {
  const net = `${t.network || ''} ${t.operator || ''}`, out = new Map();
  for (const code of (t.ref || (/^((?:[A-Z]{2}\d+[A-Z]?\s+)+)/.exec(t.name || '') || [''])[0]).split(/[;,/\s]+/)) { const l = CODES[code.replace(/\d.*/, '')]; if (l) out.set(l, /\d/.test(code) ? code : ''); }
  if (!out.size) {
    const by = [['Kelana Jaya', 'KJ'], ['Ampang Line', 'AG'], ['Sri Petaling', 'SP'], ['Shah Alam Line', 'SA'], ['Kajang', 'KG'], ['Putrajaya Line', 'PY'], ['Monorail', 'MR'], ['ECRL', 'ECRL'], ['Express Rail', 'ERL'], ['ERL', 'ERL'], ['KTM', 'KTM'], ['Keretapi Tanah Melayu', 'KTM']];
    for (const [word, l] of by) if (net.includes(word) && !(l === 'ERL' && out.has('ECRL'))) out.set(l, '');
  }
  return [...out];
}
function stations(list) {
  const out = [];
  for (const e of list) {
    const t = e.tags, lines = linesOf(t), [lat, lng] = at(e);
    const name = nameOf(t).replace(/^((?:[A-Z]{2}\d+[A-Z]?|ERL)[;,/\s]+)+/, '').replace(/^(Stesen|Stesyen)\s+/i, '').replace(/\s*\((LRT|MRT|KTM|Slow)\)\s*/i, ' ').trim();
    if (!name || !lines.length || t.station === 'freight' || t.network === 'KTM Freight' || /funicular|Aerotrain/i.test(JSON.stringify(t))) continue;
    // An interchange is one pin with every line on it
    const same = out.find(s => key(s[0]) === key(name) && km(s, [0, lat, lng]) < 0.6);
    if (same) { for (const [l, c] of lines) { const had = same[3].find(x => x[0] === l); if (!had) same[3].push([l, c]); else had[1] ||= c; } continue; }
    out.push([name, lat, lng, lines]);
  }
  return out;
}
function facilities(list, test) {
  const out = [];
  for (const e of list.filter(e => test(e.tags))) {
    const [lat, lng] = at(e), name = nameOf(e.tags);
    if (name.length < 3 || e.tags.disused || e.tags.abandoned || out.some(p => key(p[0]) === key(name) && km(p, [0, lat, lng]) < 0.5)) continue;
    out.push([name, lat, lng]);
  }
  return out;
}

const [q, a] = [await get('q'), await get('a')];
const data = {
  made: new Date().toISOString().slice(0, 10),
  rail: stations(q.filter(e => e.tags?.railway === 'station')),
  mall: facilities(q, t => t.shop === 'mall'),
  hospital: facilities(q, t => t.amenity === 'hospital'),
  study: facilities(q, t => ['university', 'college', 'school'].includes(t.amenity)),
  market: facilities(q, t => t.shop === 'supermarket'),
  sight: facilities(a, () => true)
};
for (const k of ['rail', 'mall', 'hospital', 'study', 'market', 'sight']) {
  if (data[k].length < 50) throw new Error(`Only ${data[k].length} for "${k}": the download looks incomplete, so the old file was kept.`);
  console.log(k, data[k].length);
}
writeFileSync('public/map/places.json', JSON.stringify(data));
