import { describe, it, expect } from 'vitest';
import { snapTargets, nearest } from '../receipt-snap.js';

describe('receipt snapping', () => {
  it('snaps the closest edge within reach', () => {
    const t = snapTargets([{ x: 100, w: 50, base: 200 }], 600);
    expect(nearest([148, 188], t.xs, 4)).toEqual({ d: 2, at: 150 });
    expect(nearest([197], t.ys, 4)).toEqual({ d: 3, at: 200 });
  });
  it('leaves a far field alone', () => {
    expect(nearest([10], snapTargets([], 600).xs, 4)).toBe(null);
  });
});
