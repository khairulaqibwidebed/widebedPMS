import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { readPlaces, around, findPlaces, nearestStation, walkMinutes, CATS, LINES } from '../map-places.js';
import { inMalaysia } from '../geo.js';
import { driveText, googleTrip } from '../map-routes.js';

const raw = JSON.parse(readFileSync('public/map/places.json', 'utf8')), places = readPlaces(raw);
const pavilion = { lat: 3.14912, lng: 101.71352 };

describe('stations and facilities file', () => {
  it('has every kind, all inside Malaysia, and every station has a known line', () => {
    for (const c of CATS) { expect(places[c.key].length).toBeGreaterThan(50); expect(places[c.key].filter(p => !inMalaysia(p))).toEqual([]); }
    expect(raw.rail.filter(s => !s[3].length || s[3].some(l => !LINES[l[0]]))).toEqual([]);
  });
  it('an interchange is one pin with all its lines', () => {
    const lines = name => places.rail.filter(s => s.name === name).map(s => s.lines.map(l => l.key).sort().join());
    expect(lines('Masjid Jamek')).toEqual(['AG,KJ,SP']); expect(lines('Titiwangsa')).toEqual(['AG,MR,PY,SP']); expect(lines('KL Sentral')).toEqual(['ERL,KJ,KTM,MR']);
  });
  it('around: inside the circle, nearest first; stations fall back to the closest 3', () => {
    const near = around(places.rail, pavilion, 1, 3); expect(near.none).toBe(false);
    expect(near.rows.map(s => s.name)).toContain('Bukit Bintang'); expect(near.rows.every((s, i, a) => s.km <= 1 && (!i || s.km >= a[i - 1].km))).toBe(true);
    const far = around(places.rail, { lat: 4.47, lng: 101.38 }, 1, 3); expect([far.none, far.rows.length]).toEqual([true, 3]);
    expect(around(places.mall, { lat: 4.9, lng: 102.4 }, 1).rows).toEqual([]);
  });
  it('search finds a station with or without the word MRT', () => { expect(findPlaces(places, 'MRT Pasar Seni')[0].name).toBe('Pasar Seni'); expect(findPlaces(places, 'klcc')[0].name).toBe('KLCC'); expect(findPlaces(null, 'klcc')).toEqual([]); });
  it('nearest station and walking time', () => { expect(nearestStation(places.rail, { lat: 3.15925, lng: 101.71337 }).name).toBe('KLCC'); expect(nearestStation([], pavilion)).toBe(null); expect(walkMinutes(0.8)).toBe(13); });
});

describe('driving distance', () => {
  let calls, answer, routes;
  beforeEach(async () => {
    vi.useFakeTimers(); vi.resetModules(); routes = await import('../map-routes.js'); calls = [];
    vi.stubGlobal('fetch', async url => { calls.push([url, Date.now()]); return { ok: true, json: async () => answer }; });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  const a = { name: 'SECRET NAME', lat: 3.1, lng: 101.7 }, b = { lat: 3.2, lng: 101.6 }, c = { lat: 3.3, lng: 101.5 };
  const trip = { code: 'Ok', routes: [{ distance: 15200, duration: 1500, legs: [{ distance: 5200, duration: 540 }, { distance: 10000, duration: 960 }], geometry: { coordinates: [[101.7, 3.1], [101.5, 3.3]] } }] };

  it('one request for the whole trip, longitude first, without names; asked again it is free', async () => {
    answer = trip; const p = routes.tripOf([a, b, c]); await vi.runAllTimersAsync(); const t = await p;
    expect([t.km, t.min, t.legs[0].min, t.path[0]]).toEqual([15.2, 25, 9, { lat: 3.1, lng: 101.7 }]);
    expect(calls[0][0]).toContain('/driving/101.70000,3.10000;101.60000,3.20000;101.50000,3.30000'); expect(calls[0][0]).not.toMatch(/SECRET/);
    await routes.tripOf([a, b, c]); expect(calls.length).toBe(1);
  });
  it('waits a second between requests and drops one nobody needs', async () => {
    answer = trip; const all = [routes.tripOf([a, b]), routes.tripOf([b, c], () => false), routes.tripOf([a, c])];
    await vi.runAllTimersAsync(); expect((await Promise.all(all))[1]).toBe(null);
    expect(calls.length).toBe(2); expect(calls[1][1] - calls[0][1]).toBeGreaterThanOrEqual(1100);
  });
  it('the trip goes before the lists, and a slow answer holds nothing back', async () => {
    answer = trip; let release; const slow = new Promise(r => { release = r; });
    vi.stubGlobal('fetch', async url => { calls.push([url, Date.now()]); if (calls.length === 1) await slow; return { ok: true, json: async () => ({ ...trip, distances: [[0, 1]], durations: [[0, 1]] }) }; });
    const one = routes.drivesFrom(a, [b]); await vi.advanceTimersByTimeAsync(0); const two = routes.drivesFrom(a, [c]), t = routes.tripOf([a, b, c]);
    await vi.advanceTimersByTimeAsync(3000); expect(calls.map(x => x[0].includes('/route/'))).toEqual([false, true, false]); expect((await t).km).toBe(15.2); await two; release(); await one;
  });
  it('from one stop to many; no road = null', async () => {
    answer = { code: 'Ok', distances: [[0, 2600, null]], durations: [[0, 250, null]] };
    const p = routes.drivesFrom(a, [b, c]); await vi.runAllTimersAsync(); expect(await p).toEqual([{ km: 2.6, min: 4 }, null]);
  });
  it('a refusal is an error, and the next request still goes', async () => {
    answer = { code: 'NoRoute' }; const p = expect(routes.tripOf([a, b])).rejects.toThrow(/no road/); await vi.runAllTimersAsync(); await p;
    answer = trip; const q = routes.tripOf([a, c]); await vi.runAllTimersAsync(); expect((await q).km).toBe(15.2);
  });
  it('text and the Google Maps link', () => {
    expect(driveText({ km: 2.64, min: 5 })).toBe('2.6 km, 5 min'); expect(driveText({ km: 331.4, min: 245 })).toBe('331 km, 4 h 5 min');
    const u = new URL(googleTrip([a, b, c])); expect([u.searchParams.get('origin'), u.searchParams.get('waypoints'), u.searchParams.get('destination')]).toEqual(['3.1,101.7', '3.2,101.6', '3.3,101.5']);
  });
});
