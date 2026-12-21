import { describe, it, expect, vi } from 'vitest';
vi.mock('@/lib/firebase.js', () => ({ auth: { currentUser: null } }));
const { toMappings, applyPlacements } = await import('../ai-map.js');

const A4 = { w: 595, h: 842 };
const back = new Map([['F1', 'f_date'], ['F2', 'f_name']]);
const sug = (fieldId, confidence, extra = {}) => ({ id: 'n_' + fieldId + confidence, fieldId, page: 1, x: 0.5, y: 0.5, w: 0.3, h: 0.02,
  font: 'Helvetica', size: 10, color: '#000000', mark: '', ai: { confidence, reason: '' }, ...extra });

describe('toMappings', () => {
  it('maps short codes back to field ids and counts the ones that do not match', () => {
    const r = toMappings([{ answered: 3, placements: [
      { fieldId: 'f1 ', page: 1, x: 297.5, y: 421, w: 200, h: 14, mark: '', confidence: 0.9 },
      { fieldId: 'F9', page: 1, x: 10, y: 10, w: 10, h: 10, confidence: 0.9 },
      { fieldId: 'F2', page: 5, x: 10, y: 10, w: 10, h: 10, confidence: 0.9 }
    ] }], back, [A4]);
    expect(r.answered).toBe(3);
    expect(r.unmatched).toBe(2);
    expect(r.list).toHaveLength(1);
    expect(r.list[0].fieldId).toBe('f_date');
    expect(r.list[0].x).toBeCloseTo(0.5, 5);
  });
});

describe('applyPlacements', () => {
  it('replaces the old boxes of placed fields, keeps the others, keeps the old font', () => {
    const old = [
      { id: 'o1', fieldId: 'f_date', font: 'Times', size: 12, color: '#333333', mark: '' },
      { id: 'o2', fieldId: 'f_name', font: 'Helvetica', size: 10, color: '#000000', mark: '' }
    ];
    const r = applyPlacements(old, [sug('f_date', 0.9), sug('f_name', 0.2)]);
    expect(r.placedFields).toBe(1);
    expect(r.mappings.map(m => m.id).sort()).toEqual(['o1', 'o2']);   // the old id is kept, so the box slides
    const d = r.mappings.find(m => m.fieldId === 'f_date');
    expect(d.font).toBe('Times'); expect(d.size).toBe(12); expect(d.ai).toBeUndefined();
    expect(r.moved).toBe(1); expect(r.added).toBe(0); expect(r.kept).toBe(1);
    expect(r.tags).toEqual({ f_date: 'move', f_name: 'kept' });
  });

  it('counts new boxes and boxes that did not move', () => {
    const old = [{ id: 'o1', fieldId: 'f_date', page: 1, x: 0.5, y: 0.5, mark: '' }];
    const r = applyPlacements(old, [sug('f_date', 0.9), sug('f_name', 0.9)]);
    expect(r.moved).toBe(0); expect(r.added).toBe(1);
    expect(r.tags).toEqual({ f_date: 'kept', f_name: 'new' });
  });
});
