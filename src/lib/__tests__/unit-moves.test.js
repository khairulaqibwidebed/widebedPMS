import { describe, it, expect } from 'vitest';
import { occupancy, soonestOf, groupOf, dayShort, dayName, weekText, leftText, agoText, daysTo, nightsOf, availability } from '../unit-moves.js';

const T = '2026-12-22';
const b = (id, arrival, departure, more = {}) => ({ id, unitId: 'u', arrival, departure, ...more });
const occ = (...list) => { const o = occupancy(list, T).u || {}; return [o.now?.id, o.next?.id, o.last?.id]; };

describe('occupancy', () => {
  it('current stay, next stay and last stay', () =>
    expect(occ(b('old', '2026-12-01', '2026-12-09'), b('now', '2026-12-17', '2026-12-24'), b('later', '2027-02-01', '2027-03-01'), b('next', '2026-12-27', '2026-12-29'))).toEqual(['now', 'next', 'old']));
  it('a stay ending today still shows, with the one arriving today as the next move-in', () =>
    expect(occ(b('out', '2026-12-19', T), b('in', T, '2026-12-25'), b('later', '2027-01-01', '2027-01-05'))).toEqual(['out', 'in', undefined]));
  it('leaves today, nobody after', () => expect(occ(b('out', '2026-12-19', T))).toEqual(['out', undefined, undefined]));
  it('arrives today into an empty unit: tenanted, and its move-in shows', () => expect(occ(b('in', T, '2026-12-25'))).toEqual(['in', 'in', undefined]));
  it('leaves out cancelled, removed and undated bookings', () =>
    expect(occupancy([b('a', '2026-12-17', '2026-12-24', { status: 'cancelled' }), b('b', '2026-12-17', '2026-12-24', { removedByHand: true }), { unitId: 'u', arrival: T }], T)).toEqual({}));
  it('an unpaid booking holds the unit but is never a stay that ended', () => {
    expect(occ(b('p', '2026-12-25', '2026-12-28', { status: 'pending' }))).toEqual([undefined, 'p', undefined]);
    expect(occ(b('p', '2026-12-10', '2026-12-15', { status: 'pending' }), b('q', '2026-12-10', T, { status: 'pending' }))).toEqual([undefined, undefined, undefined]);
  });
  it('overlapping stays: the later check-out', () => expect(occ(b('a', '2026-12-10', '2026-12-24'), b('c', '2026-12-12', '2026-12-30'))[0]).toBe('c'));
});

describe('groups and wording', () => {
  it('groups by the soonest move', () => {
    const g = (out, inn) => groupOf(soonestOf({ now: out && { departure: out }, next: inn && { arrival: inn } }, T));
    expect([g(T, '2026-12-30'), g(null, '2026-12-23'), g('2026-12-28', null), g('2026-12-29', null), g(null, null)])
      .toEqual(['Today', 'Next 7 days', 'Next 7 days', 'Later', 'No move booked']);
    expect(soonestOf(undefined, T)).toBe(null);
  });
  it('dates', () => {
    expect(dayShort('2026-12-28', T)).toBe('Mon 28 Dec');
    expect(dayShort('2027-01-02', T)).toBe('Sat 2 Jan 2027');
    expect(dayName('2027-01-02')).toBe('2 Jan 2027');
    expect([weekText(T), weekText('2026-12-29')]).toEqual(['22 to 28 Dec', '29 Dec to 4 Jan']);
    expect([0, 1, 6].map(leftText)).toEqual(['Today', 'Tomorrow', 'in 6 days']);
    expect([agoText('2026-12-21', T), agoText('2026-12-09', T)]).toEqual(['yesterday', '13 days ago']);
    expect([daysTo('2027-01-16', T), nightsOf(b('x', '2026-11-28', '2026-12-28'))]).toEqual([25, 30]);
  });
});

describe('availability', () => {
  const b = (unitId, arrival, departure, more = {}) => ({ unitId, arrival, departure, ...more });
  const run = list => availability(list, '2027-01-05', '2027-01-12');
  it('a stay leaving on the check-in day or arriving on the check-out day does not block', () => {
    expect(run([b('u', '2026-12-28', '2027-01-05'), b('u', '2027-01-12', '2027-01-20')]).u)
      .toMatchObject({ free: true, freeFrom: '2027-01-05', nextIn: '2027-01-12' });
  });
  it('one booked night takes the unit, and back-to-back stays are joined', () => {
    expect(run([b('u', '2027-01-11', '2027-01-13', { status: 'pending' }), b('u', '2027-01-13', '2027-01-16')]).u)
      .toMatchObject({ free: false, start: '2027-01-11', end: '2027-01-16' });
  });
  it('counts booked nights inside the range once, even when stays overlap', () => {
    expect(run([b('u', '2027-01-01', '2027-01-07'), b('u', '2027-01-06', '2027-01-08'), b('u', '2027-01-10', '2027-01-20')]).u.booked).toBe(5);
  });
  it('cancelled and removed bookings are left out', () => {
    expect(run([b('u', '2027-01-06', '2027-01-08', { status: 'cancelled' }), b('u', '2027-01-06', '2027-01-08', { removedByHand: true })]).u).toBeUndefined();
  });
});
