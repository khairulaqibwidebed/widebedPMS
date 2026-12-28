import { describe, it, expect, vi } from 'vitest';
vi.mock('firebase/firestore', () => ({}));
vi.mock('@/lib/firebase.js', () => ({ db: {} }));
vi.mock('@/lib/finance-data.js', () => ({ audit: () => {} }));
const { takenUnits, rangeOf } = await import('../unit-swap.js');

const stay = (unitId, arrival, departure, extra = {}) => ({ id: unitId + arrival, no: 'T-1', unitId, arrival, departure, ...extra });

describe('swap unit: which units are taken', () => {
  it('takes overlapping stays, not ones that only touch or are cancelled', () => {
    const taken = takenUnits([
      stay('a', '2027-04-10', '2027-04-12'), stay('b', '2027-03-01', '2027-04-01'), stay('c', '2027-04-30', '2027-05-02'),
      stay('d', '2027-04-01', '2027-04-30', { status: 'cancelled' }), stay('e', '2027-04-01', '2027-04-30', { status: 'pending' })
    ], '2027-04-01', '2027-04-30');
    expect(Object.keys(taken).sort()).toEqual(['a', 'e']);
  });
  it('ignores the booking itself and its own eZee reservation', () => {
    const own = [stay('a', '2027-04-01', '2027-04-30', { id: 'me' }), stay('b', '2027-04-01', '2027-04-30', { reservationNo: '99' })];
    expect(takenUnits(own, '2027-04-01', '2027-04-30', { id: 'me', ezeeNo: '99' })).toEqual({});
  });
  it('checks only from today once the stay has started', () => {
    const b = { arrival: '2027-04-01', departure: '2027-04-30' };
    expect(rangeOf(b, '2027-04-15')).toEqual({ from: '2027-04-15', to: '2027-04-30' });
    expect(rangeOf(b, '2027-03-15')).toEqual({ from: '2027-04-01', to: '2027-04-30' });
  });
});
