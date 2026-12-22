import { describe, it, expect } from 'vitest';
import { takeAnchors, followAnchors } from '../anchors.js';

// A fake PDF.js document: pages of { w, h, items: [{ str, x, y (baseline from the bottom), w, size }] }.
const fakeDoc = pages => ({
  numPages: pages.length,
  getPage: async n => ({
    getViewport: () => ({ width: pages[n - 1].w, height: pages[n - 1].h }),
    getTextContent: async () => ({ items: pages[n - 1].items.map(i => ({ str: i.str, width: i.w, transform: [i.size, 0, 0, i.size, i.x, i.y] })) })
  })
});
const A4 = { w: 595, h: 842 };
const page = items => ({ ...A4, items });
const box = (id, page, xPt, yPt) => ({ id, page, x: xPt / A4.w, y: yPt / A4.h, w: 200 / A4.w, h: 14 / A4.h });

describe('anchors', () => {
  it('moves a box with its label when the text shifts down', async () => {
    const oldDoc = fakeDoc([page([{ str: 'Date of this Agreement', x: 120, y: 600, w: 110, size: 10 }])]);
    const newDoc = fakeDoc([page([{ str: 'Date of this Agreement', x: 120, y: 570, w: 110, size: 10 }])]);   // 30pt lower
    const m = box('m1', 1, 260, 232);   // same row, right of the label
    const anchors = await takeAnchors(oldDoc, [m], [A4]);
    const { moved, lost } = await followAnchors(newDoc, [m], anchors, [A4]);
    expect(moved).toBe(1); expect(lost).toEqual([]);
    expect(m.x * A4.w).toBeCloseTo(260, 3);
    expect(m.y * A4.h).toBeCloseTo(262, 3);
  });

  it('follows the label onto the next page', async () => {
    const label = { str: 'Name of Owner', x: 120, y: 300, w: 80, size: 10 };
    const oldDoc = fakeDoc([page([label]), page([])]);
    const newDoc = fakeDoc([page([]), page([{ ...label, y: 700 }])]);
    const m = box('m1', 1, 300, A4.h - 300 - 9.5);
    const anchors = await takeAnchors(oldDoc, [m], [A4, A4]);
    await followAnchors(newDoc, [m], anchors, [A4, A4]);
    expect(m.page).toBe(2);
    expect(m.y * A4.h).toBeCloseTo(A4.h - 700 - 9.5, 3);
  });

  it('reports boxes whose words are gone', async () => {
    const oldDoc = fakeDoc([page([{ str: 'Old wording', x: 100, y: 500, w: 60, size: 10 }])]);
    const newDoc = fakeDoc([page([{ str: 'Totally different', x: 100, y: 500, w: 80, size: 10 }])]);
    const m = box('m1', 1, 200, A4.h - 500 - 9.5);
    const anchors = await takeAnchors(oldDoc, [m], [A4]);
    const { lost } = await followAnchors(newDoc, [m], anchors, [A4]);
    expect(lost).toEqual(['m1']);
  });
});
