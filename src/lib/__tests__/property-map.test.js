// Property Map (24 Dec 2026): the occupied rule, map maths, and what api/property-map.js sends (and must never send).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { generateKeyPairSync } from 'node:crypto';
import { coversDay } from '../occupied.js';
import { distanceKm, kmText, nearest, groupPins, validSpot, inMalaysia } from '../geo.js';
import handler, { mapRows } from '../../../api/property-map.js';

const T = '2026-12-24';
describe('coversDay', () => {
  const b = (arrival, departure, more = {}) => ({ unitId: 'u', arrival, departure, ...more });
  it.each([
    ['staying', b('2026-12-20', '2026-12-28'), true], ['arrives today', b(T, '2026-12-25'), true], ['arrives tomorrow', b('2026-12-25', '2026-12-28'), false],
    ['left yesterday', b('2026-12-01', '2026-12-23'), false], ['leaves today', b('2026-12-01', T), true], ['leaves today, never paid', b('2026-12-01', T, { status: 'pending' }), false],
    ['cancelled', b('2026-12-20', '2026-12-28', { status: 'cancelled' }), false], ['removed by hand', b('2026-12-20', '2026-12-28', { removedByHand: true }), false],
    ['no unit', b('2026-12-20', '2026-12-28', { unitId: '' }), false]
  ])('%s', (_, x, want) => expect(coversDay(x, T)).toBe(want));
});

describe('geo', () => {
  const at = (id, lat, lng) => ({ id, location: { lat, lng } }), here = { lat: 3.149, lng: 101.7133 };
  it('distance: KL to Johor Bahru is about 290 km', () => expect(distanceKm({ lat: 3.139, lng: 101.6869 }, { lat: 1.4927, lng: 103.7414 })).toBeCloseTo(292, -1));
  it('text', () => expect([kmText(0.001), kmText(0.234), kmText(0.999), kmText(2.34)]).toEqual(['10 m', '230 m', '1.0 km', '2.3 km']));
  const list = [at('far', 1.55, 103.78), at('b', 3.16, 101.72), at('a', 3.15, 101.714), { id: 'none', location: null }];
  it('nearest first, inside the circle only', () => expect(nearest(list, here, 2).rows.map(p => p.id)).toEqual(['a', 'b']));
  it('nothing inside: the closest, and says so', () => { const r = nearest(list, { lat: 4.6, lng: 101.08 }, 2); expect(r.none).toBe(true); expect(r.rows).toHaveLength(3); });
  it('leaves out the property itself', () => expect(nearest(list, { ...here, ownId: 'a' }, 2).rows.map(p => p.id)).toEqual(['b']));
  it('pins join when zoomed out and part when zoomed in', () => { const two = list.slice(1, 3); expect(groupPins(two, 8)).toHaveLength(1); expect(groupPins(two, 18)).toHaveLength(2); });
  it('spots', () => expect([validSpot({ lat: 0, lng: 0 }), validSpot({ lat: '3', lng: 101 }), inMalaysia({ lat: 101.7, lng: 3.1 }), inMalaysia({ lat: 3.1, lng: 101.7 })]).toEqual([false, false, false, true]));
});

// ---- the server function against a pretend Firestore ----
const enc = v => (v === null ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v })
  : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'object' ? { mapValue: { fields: encAll(v) } } : { stringValue: v });
const encAll = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)]));
let store, users, roles, cache, reads, fail;
const reply = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
async function fakeFetch(url, opt = {}) {
  if (url.includes('oauth2')) return reply({ access_token: 't', expires_in: 3600 });
  if (url.includes('accounts:lookup')) return reply({ users: [{ localId: JSON.parse(opt.body).idToken }] });
  if (url.includes('/users/')) { const u = users[url.split('/').pop()]; return u ? reply({ fields: encAll(u) }) : reply({}, 404); }
  if (url.includes('/roles/')) { const r = roles[url.split('/').pop()]; return r ? reply({ fields: encAll(r) }) : reply({}, 404); }
  if (url.includes('serverCache')) { if (opt.method === 'PATCH') { cache = JSON.parse(opt.body); return reply({}); } return cache ? reply(cache) : reply({}, 404); }
  const q = JSON.parse(opt.body).structuredQuery, coll = q.from[0].collectionId; reads.push(coll);
  if (fail === coll) return reply({}, 429);
  let rows = Object.entries(store[coll]).map(([id, d]) => ({ id, d }));
  const w = q.where?.fieldFilter; if (w) rows = rows.filter(r => r.d[w.field.fieldPath] >= w.value.stringValue);
  const key = r => (w ? r.d[w.field.fieldPath] : '') + '|' + r.id;
  rows.sort((a, b) => (key(a) < key(b) ? -1 : 1));
  if (q.startAt) { const v = q.startAt.values, last = (w ? v[0].stringValue : '') + '|' + v.at(-1).referenceValue.split('/').pop(); rows = rows.filter(r => key(r) > last); }
  return reply(rows.slice(0, q.limit).map(r => ({ document: { name: `x/${coll}/${r.id}`, fields: encAll(r.d) } })));
}
async function call(uid, body = {}, method = 'POST') {
  const res = { status(c) { this.code = c; return this; }, json(j) { this.body = j; return this; } };
  await handler({ method, headers: uid ? { authorization: `Bearer ${uid}` } : {}, body }, res);
  return res;
}
describe('api/property-map', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-23T17:00:00Z') });   // 1 am on 24 Dec in Malaysia, still the 23rd in UTC
    vi.stubGlobal('fetch', fakeFetch);
    const private_key = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
    process.env.FIREBASE_ADMIN_JSON = JSON.stringify({ client_email: 'a@b', private_key, project_id: 'p' }); process.env.FIREBASE_API_KEY = 'k';
    reads = []; cache = null; fail = '';
    roles = { maintenance: { perms: ['portfolio.view', 'split.v2'] }, marketing: { perms: ['owners.view', 'split.v2'] } };
    users = { ops: { role: 'operations', active: true }, dir: { role: 'director' }, bd: { role: 'branchDirector' }, custom: { role: 'maintenance' }, ticked: { role: 'housekeeping', perms: ['portfolio.view'] },
      hk: { role: 'housekeeping', active: true }, unticked: { role: 'operations', perms: ['bookings.view', 'split.v2'] }, roleOff: { role: 'marketing' }, ai: { role: 'ai' }, off: { role: 'director', active: false }, norole: { active: true } };
    store = {
      properties: { p1: { name: 'Alpha', code: 'A', state: 'Kuala Lumpur', active: true, info: { city: 'KL', ezeeAccount: 'SECRET' }, location: { lat: 3.15, lng: 101.7, setBy: 'SECRET' } }, p2: { name: 'Beta', active: false }, p3: { name: 'Gamma' } },
      units: { u1: { propertyId: 'p1', ownerId: 'SECRET' }, u2: { propertyId: 'p1' }, u3: { propertyId: 'p1', active: false } },
      bookings: {}, offlineBookings: { o1: { unitId: 'u2', arrival: '2026-12-24', departure: '2027-06-01', guestName: 'SECRET', rent: 99999 } }
    };
    // More than two pages of later bookings on another unit, with the one that matters last
    for (let i = 0; i < 2300; i++) store.bookings['b' + String(i).padStart(4, '0')] = { unitId: 'other', arrival: '2027-01-01', departure: '2027-01-05' };
    store.bookings.z = { unitId: 'u1', arrival: '2026-12-01', departure: '2027-02-01' };
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('staff who can open Properties get the counts, with nothing else in the reply', async () => {
    const r = await call('ops');
    expect(r.code).toBe(200);
    expect(r.body.properties).toEqual([{ id: 'p1', name: 'Alpha', code: 'A', area: 'KL · Kuala Lumpur', location: { lat: 3.15, lng: 101.7, approx: false }, units: 2, vacant: 0 },
      { id: 'p3', name: 'Gamma', code: '', area: '', location: null, units: 0, vacant: 0 }]);
    expect(JSON.stringify(r.body)).not.toMatch(/SECRET|99999/);
    expect(reads.filter(c => c === 'bookings')).toHaveLength(3);   // read past 500 and past 1,000
    for (const u of ['dir', 'bd', 'custom', 'ticked']) expect((await call(u)).code).toBe(200);
  });
  it('refuses staff who cannot open Properties: by role, by their own ticks, by the Roles page', async () => {
    for (const u of ['hk', 'unticked', 'roleOff']) expect((await call(u)).code).toBe(403);
    expect(reads).toEqual([]);
  });
  it('refuses the AI Agent, switched-off accounts, no role, unknown and signed out', async () => {
    for (const u of ['ai', 'off', 'norole', 'nobody']) expect((await call(u)).code).toBe(403);
    expect((await call('')).code).toBe(401); expect((await call('ops', {}, 'GET')).code).toBe(405); expect(reads).toEqual([]);
  });
  it('keeps the answer 30 minutes; Refresh works after 1; a new day counts again', async () => {
    await call('ops'); const n = reads.length;
    await call('ops'); await call('ops', { fresh: true }); expect(reads.length).toBe(n);
    vi.advanceTimersByTime(61000); await call('ops'); expect(reads.length).toBe(n);
    await call('ops', { fresh: true }); expect(reads.length).toBe(2 * n);
    vi.advanceTimersByTime(24 * 3600e3); await call('ops'); expect(reads.length).toBe(3 * n);
  });
  it('a failed read is an error, never a wrong count', async () => {
    fail = 'offlineBookings'; const r = await call('ops');
    expect(r.code).toBe(502); expect(r.body.properties).toBeUndefined(); expect(cache).toBe(null);
  });
  it('mapRows counts vacant units', () => expect(mapRows([{ id: 'p', name: 'P' }], [{ id: 'a', propertyId: 'p' }, { id: 'b', propertyId: 'p' }], [{ unitId: 'a', arrival: T, departure: '2026-12-30' }], T)[0]).toMatchObject({ units: 2, vacant: 1 }));
});
