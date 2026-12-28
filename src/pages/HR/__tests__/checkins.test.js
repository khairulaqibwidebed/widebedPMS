import { describe, it, expect, vi } from 'vitest';
vi.mock('@/lib/firebase.js', () => ({ db: {} }));
vi.mock('@/lib/finance-data.js', () => ({ audit: () => {} }));
vi.mock('firebase/firestore', () => ({
  Timestamp: { fromMillis: ms => ({ toMillis: () => ms }) }, serverTimestamp: () => 'S', deleteField: () => 'D',
  collection: () => ({}), doc: () => ({}), getDoc: async () => ({}), getDocs: async () => ({ docs: [] }), query: () => ({}),
  where: () => ({}), orderBy: () => ({}), limit: () => ({}), writeBatch: () => ({ set() {}, commit: async () => {} }), deleteDoc: async () => {},
  documentId: () => ({}), getCountFromServer: async () => ({}), updateDoc: async () => {}, arrayUnion: () => ({})
}));
const A = await import('../attendance.js');
const ts = (key, time) => ({ toMillis: () => A.atMy(key, time) });
const D = '2026-12-10';
const rec = extra => ({ id: `a_${D}`, uid: 'a', date: D, name: 'Aina', role: 'operations', clockIn: ts(D, '09:00'), clockOut: ts(D, '18:20'),
  clockInInArea: true, clockInPlace: 'WIDEBED', clockOutInArea: true, clockOutPlace: 'WIDEBED', workedMinutes: 560, ...extra });
const ck = { c1: { at: ts(D, '12:00'), place: 'NOVO', inArea: true }, c2: { at: ts(D, '15:20'), place: 'WIDEBED', inArea: true } };

describe('hours by place', () => {
  it('splits the day by where each piece started and adds up to the worked minutes', () => {
    const r = rec({ checkins: ck, checkinCount: 2 });
    const stops = A.sessionStops(r);
    expect(stops.map(s => [s.label, s.minutes])).toEqual([['WIDEBED', 180], ['NOVO', 200], ['WIDEBED', 180]]);
    expect(A.placeHours(r)).toEqual([{ label: 'WIDEBED', minutes: 360 }, { label: 'NOVO', minutes: 200 }]);
    expect(A.placeHoursText(A.placeHours(r))).toBe('WIDEBED - 6 HOURS\nNOVO - 3 HOURS 20 MINS');
    expect(A.hoursWords(61)).toBe('1 HOUR 1 MIN');
  });
  it('no check-ins: nothing extra', () => { expect(A.placeHours(rec())).toEqual([]); });
  it('off-site check-in: blue, with a map link', () => {
    const r = rec({ checkins: { c1: { at: ts(D, '16:50'), place: 'Jalan Ampang', inArea: false, lat: 3.1, lng: 101.7 } } });
    const s = A.sessionStops(r);
    expect(s[1]).toMatchObject({ label: 'Off-site', detail: 'Jalan Ampang', minutes: 90 });
    expect(s[1].map).toContain('3.1,101.7');
  });
  it('report rows carry places, off-site flag and the person totals', () => {
    const staff = [{ uid: 'a', name: 'Aina', role: 'operations' }];
    const records = [rec({ checkins: ck, checkinCount: 2 }),
      { ...rec(), id: 'a_2026-12-09', date: '2026-12-09', clockIn: ts('2026-12-09', '09:00'), clockOut: ts('2026-12-09', '18:00'), workedMinutes: 540 }];
    const rep = A.dailyReport({ records, staff, holidays: [], cfg: A.DEFAULT_CFG, from: '2026-12-09', to: D, today: '2026-12-11', firstDay: '2026-11-01', deptLabel: () => 'Ops' });
    const p = rep.groups[0].people[0];
    const day = p.rows.find(r => r.key === D);
    expect(day.pairs[0].places.length).toBe(2);
    expect(day.checkins).toBe(2);
    expect(p.totals.places).toEqual([{ label: 'WIDEBED', minutes: 900 }, { label: 'NOVO', minutes: 200 }]);
    expect(p.totals.places.reduce((t, x) => t + x.minutes, 0)).toBe(p.totals.work);
  });
});
describe('Excel', () => {
  it('Clock In1 Location lists the hours per place; plain days unchanged', async () => {
    const XLSX = (await import('xlsx-js-style')).default;
    const staff = [{ uid: 'a', name: 'Aina', role: 'operations' }];
    const records = [rec({ checkins: { ...ck, c3: { at: ts(D, '17:00'), place: 'Jalan X', inArea: false } } }),
      { ...rec(), id: 'a_2026-12-09', date: '2026-12-09', clockIn: ts('2026-12-09', '09:00'), clockOut: ts('2026-12-09', '18:00'), workedMinutes: 540 }];
    const rep = A.dailyReport({ records, staff, holidays: [], cfg: A.DEFAULT_CFG, from: '2026-12-09', to: D, today: '2026-12-11', firstDay: '2026-11-01', deptLabel: () => 'Ops' });
    const ws = A.reportSheet(rep, XLSX, 'now');
    const cells = Object.entries(ws).filter(([k]) => !k.startsWith('!'));
    const multi = cells.find(([, c]) => String(c.v).includes('HOURS'));
    expect(multi[1].v).toBe('WIDEBED - 4 HOURS 40 MINS\nNOVO - 3 HOURS 20 MINS\nOFF-SITE: JALAN X - 1 HOUR 20 MINS');
    expect(multi[1].s.fill.fgColor.rgb).toBe('CCFFFF');
    const col = multi[0].replace(/\d+/g, '');
    const plain = cells.filter(([k]) => k.replace(/\d+/g, '') === col).map(([, c]) => c.v);
    expect(plain).toContain('WIDEBED');
  });
});
describe('Excel: off-site places by name', () => {
  const D6 = '2026-12-26';
  const day = extra => ({ id: `a_${D6}`, uid: 'a', date: D6, name: 'Neo', role: 'operations', clockIn: ts(D6, '11:14'), clockOut: ts(D6, '12:11'),
    clockInInArea: false, clockInPlace: 'United Point Mall, Jalan 1/38C, Taman Cuepacs, Segambut, Kepong, Kuala Lumpur, 51200, Malaysia',
    clockOutInArea: false, clockOutPlace: 'Saikong Kitchen, G-23A, United Point Mall', workedMinutes: 57,
    checkins: { c1: { at: ts(D6, '11:32'), place: 'Saikong Kitchen, G-23A, United Point Mall, Segambut', inArea: false },
      c2: { at: ts(D6, '12:09'), place: 'United Point Mall', inArea: false } }, checkinCount: 2, ...extra });
  const report = records => A.dailyReport({ records, staff: [{ uid: 'a', name: 'Neo', role: 'operations' }], holidays: [], cfg: A.DEFAULT_CFG, from: D6, to: D6, today: '2026-12-27', firstDay: '2026-11-01', deptLabel: () => 'Ops' });
  it('one line per spot, the same spot added up, still blue; the page keeps one Off-site total', async () => {
    const XLSX = (await import('xlsx-js-style')).default;
    const rep = report([day()]);
    const cell = Object.values(A.reportSheet(rep, XLSX, 'now')).find(c => String(c.v).startsWith('OFF-SITE:'));
    expect(cell.v).toBe('OFF-SITE: SAIKONG KITCHEN - 37 MINS\nOFF-SITE: UNITED POINT MALL - 20 MINS');
    expect(cell.s.fill.fgColor.rgb).toBe('CCFFFF');
    expect(rep.groups[0].people[0].totals.places).toEqual([{ label: 'Off-site', minutes: 57 }]);
  });
  it('short names: unit numbers keep the next part; no address falls back to the coordinates', () => {
    expect(A.placeShort('12, Jalan Ampang, 50450 Kuala Lumpur')).toBe('12, Jalan Ampang');
    const r = day({ clockInPlace: '', clockInLat: 3.2, clockInLng: 101.6 });
    expect(A.placeHours(r, Date.now(), 'sheet').map(p => p.label)).toContain('Off-site: 3.20000, 101.60000');
  });
});
describe('Excel: one Clock In / Clock Out', () => {
  it('folds an old day with 2 clock-ins into one pair, hours per place, no Clock In2 column', async () => {
    const XLSX = (await import('xlsx-js-style')).default;
    const staff = [{ uid: 'a', name: 'Aina', role: 'operations' }];
    const D5 = '2026-12-05';
    const s1 = { id: `a_${D5}`, uid: 'a', date: D5, name: 'Aina', role: 'operations', clockIn: ts(D5, '09:00'), clockOut: ts(D5, '12:30'),
      clockInInArea: true, clockInPlace: 'WIDEBED', clockOutInArea: true, clockOutPlace: 'NOVO', workedMinutes: 210 };
    const s2 = { id: `a_${D5}_s2`, uid: 'a', date: D5, session: 2, name: 'Aina', role: 'operations', clockIn: ts(D5, '14:00'), clockOut: ts(D5, '18:00'),
      clockInInArea: true, clockInPlace: 'NOVO', clockOutInArea: true, clockOutPlace: 'NOVO', workedMinutes: 240 };
    const rep = A.dailyReport({ records: [s1, s2], staff, holidays: [], cfg: A.DEFAULT_CFG, from: D5, to: D5, today: '2026-12-11', firstDay: '2026-11-01', deptLabel: () => 'Ops' });
    const ws = A.reportSheet(rep, XLSX, 'now');
    const vals = Object.entries(ws).filter(([k]) => !k.startsWith('!')).map(([, c]) => c.v);
    expect(vals).not.toContain('Clock In2');
    expect(vals).toContain('NOVO - 4 HOURS\nWIDEBED - 3 HOURS 30 MINS');
    expect(vals).toContain('09:00'); expect(vals).toContain('18:00'); expect(vals).not.toContain('12:30');
    expect(vals).toContain(450);
    expect(ws['!cols'].length).toBe(15);
  });
});
