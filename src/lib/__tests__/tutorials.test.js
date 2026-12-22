// Tutorial Guide (14 Dec 2026): progress, status, search, tooltip placement, and the tutorial data itself.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { statusOf, resumeStep, advance, mergeProgress, matchesQuery, placeTooltip, unionRect, forPerson } from '../tutorials.js';
import { TUTORIALS, DEPARTMENTS, LEVELS } from '../../data/tutorials.js';

const t5 = { id: 'x', version: 1, steps: [1, 2, 3, 4, 5].map(i => ({ title: 'S' + i })) };

describe('statusOf', () => {
  it('no entry: not started', () => expect(statusOf(undefined, t5)).toEqual({ status: 'new', step: 0, total: 5, pct: 0 }));
  it('part way: in progress with percent', () => expect(statusOf({ step: 2, version: 1 }, t5)).toEqual({ status: 'progress', step: 2, total: 5, pct: 40 }));
  it('done: 100%', () => expect(statusOf({ step: 5, done: true, version: 1 }, t5).pct).toBe(100));
  it('older version: unfinished starts again', () => expect(statusOf({ step: 3, version: 0.5 }, { ...t5, version: 2 }).status).toBe('new'));
  it('older version: finished stays finished', () => expect(statusOf({ step: 5, done: true, version: 1 }, { ...t5, version: 2 }).status).toBe('done'));
  it('a bad step number never goes past the last step', () => expect(statusOf({ step: 99, version: 1 }, t5).step).toBe(4));
});

describe('resumeStep', () => {
  it('continues after the last step reached', () => expect(resumeStep({ step: 3, version: 1 }, t5)).toBe(3));
  it('a finished tutorial repeats from the start', () => expect(resumeStep({ step: 5, done: true, version: 1 }, t5)).toBe(0));
  it('not started: from the start', () => expect(resumeStep(null, t5)).toBe(0));
});

describe('advance', () => {
  it('moving past step 0 saves step 1', () => expect(advance(undefined, t5, 0, 10)).toEqual({ step: 1, done: false, version: 1, updatedAt: 10 }));
  it('never goes backwards (Back, then Next again)', () => expect(advance({ step: 3, version: 1 }, t5, 1, 10).step).toBe(3));
  it('the last step finishes it', () => {
    const e = advance({ step: 4, version: 1 }, t5, 4, 20);
    expect(e).toMatchObject({ step: 5, done: true, completedAt: 20 });
  });
  it('repeating a finished one keeps it finished and keeps the first finish date', () => {
    const e = advance({ step: 5, done: true, version: 1, completedAt: 7 }, t5, 1, 30);
    expect(e.done).toBe(true);
    expect(e.completedAt).toBe(7);
  });
});

describe('mergeProgress (this browser + Firestore)', () => {
  it('furthest step and finished win', () => {
    const m = mergeProgress({ a: { step: 2, version: 1, updatedAt: 5 }, b: { step: 1, version: 1 } }, { a: { step: 1, version: 1, updatedAt: 9 }, b: { step: 4, done: true, version: 1 } });
    expect(m.a.step).toBe(2);
    expect(m.a.updatedAt).toBe(9);
    expect(m.b.done).toBe(true);
  });
  it('tutorials only on one side are kept', () => expect(Object.keys(mergeProgress({ a: { step: 1 } }, { b: { step: 1 } })).sort()).toEqual(['a', 'b']));
  it('ignores junk entries', () => expect(mergeProgress({}, { a: null, b: 'x' })).toEqual({}));
  it('different versions: the newer save wins', () => expect(mergeProgress({ a: { step: 3, version: 1, updatedAt: 1 } }, { a: { step: 1, version: 2, updatedAt: 2 } }).a.version).toBe(2));
});

describe('matchesQuery', () => {
  const t = { title: 'Submit a claim', description: 'Claim back money', route: '/Claims' };
  it('empty search matches', () => expect(matchesQuery(t, 'Self Service', '  ')).toBe(true));
  it('matches the department name, any case', () => expect(matchesQuery(t, 'Self Service', 'SELF')).toBe(true));
  it('no match', () => expect(matchesQuery(t, 'Self Service', 'payout')).toBe(false));
});

describe('placeTooltip', () => {
  const vp = { w: 1200, h: 800 }, size = { w: 340, h: 200 };
  it('no element: centred', () => expect(placeTooltip(null, size, vp)).toMatchObject({ side: 'center', top: 300, left: 430 }));
  it('room below: below, centred under the element', () => {
    const p = placeTooltip({ x: 500, y: 100, w: 100, h: 40 }, size, vp, 'bottom');
    expect(p).toMatchObject({ side: 'bottom', top: 154, left: 380 });
    expect(p.arrow).toBe(170);
  });
  it('no room below: flips above', () => expect(placeTooltip({ x: 500, y: 700, w: 100, h: 40 }, size, vp, 'bottom').side).toBe('top'));
  it('sidebar item: to the right', () => expect(placeTooltip({ x: 10, y: 300, w: 240, h: 40 }, size, vp, 'right').side).toBe('right'));
  it('kept inside the screen near the left edge', () => expect(placeTooltip({ x: 0, y: 100, w: 40, h: 40 }, size, vp, 'bottom').left).toBe(12));
  it('nowhere fits: the side with most room, inside the screen', () => {
    const p = placeTooltip({ x: 0, y: 0, w: 1200, h: 700 }, size, vp, 'right');
    expect(p.side).toBe('bottom');
    expect(p.top).toBeLessThanOrEqual(800 - 200 - 12);
  });
});

describe('placeTooltip beside a popup form', () => {
  const vp = { w: 1600, h: 900 }, size = { w: 340, h: 200 };
  const modal = { x: 520, y: 100, w: 560, h: 620 }, field = { x: 550, y: 200, w: 250, h: 70 };
  it('goes outside the popup, never over it', () => {
    const p = placeTooltip(field, size, vp, 'right', 14, 12, modal);
    expect(p.side).toBe('right');
    expect(p.left).toBeGreaterThanOrEqual(modal.x + modal.w);
  });
  it('the arrow still points at the field', () => {
    const p = placeTooltip(field, size, vp, 'right', 14, 12, modal);
    expect(p.top + p.arrow).toBe(field.y + field.h / 2);
  });
  it('no room on the right: the left of the popup', () => {
    const p = placeTooltip(field, size, vp, 'right', 14, 12, { ...modal, x: 1000 });
    expect(p.side).toBe('left');
    expect(p.left + size.w).toBeLessThanOrEqual(1000);
  });
});

describe('unionRect', () => {
  it('one box around two fields', () => expect(unionRect([{ x: 10, y: 10, w: 100, h: 40 }, { x: 0, y: 60, w: 300, h: 40 }])).toEqual({ x: 0, y: 10, w: 300, h: 90 }));
  it('nothing: null', () => expect(unionRect([])).toBeNull());
});

describe('tutorial data', () => {
  // Every page('…') / ticked('…') path in router.js, plus the path constants it uses (HK_PATH and friends);
  // "/a/:id?/:stage(x|y)?" becomes a pattern, so "/a" and "/a/NL-1" both count.
  const src = p => readFileSync(new URL(p, import.meta.url), 'utf8');
  const consts = Object.fromEntries(['../cleaning-access.js', '../aircon.js'].flatMap(p => [...src(p).matchAll(/export const (\w+_PATH) = '([^']+)'/g)].map(m => [m[1], m[2]])));
  const paths = [...src('../../router.js').matchAll(/(?:page|ticked)\((?:'([^']+)'|(\w+_PATH))/g)].map(m => m[1] || consts[m[2]]).filter(Boolean);
  const patterns = paths.map(p => new RegExp('^' + p.split('/').filter(Boolean).map(seg => {
    const m = /^:\w+(?:\(([^)]*)\))?(\?)?$/.exec(seg);
    if (!m) return '/' + seg.replace(/[.*+^$()|[\]\\]/g, '\\$&');
    return '(?:/' + (m[1] ? '(?:' + m[1] + ')' : '[^/]+') + ')' + (m[2] ? '?' : '');
  }).join('') + '/?$'));
  const routes = { has: r => patterns.some(re => re.test(r.split('?')[0])) };
  const depts = new Set(DEPARTMENTS.map(d => d.id));
  it('ids are unique', () => expect(new Set(TUTORIALS.map(t => t.id)).size).toBe(TUTORIALS.length));
  for (const t of TUTORIALS) {
    describe(t.id, () => {
      it('has a known department and level', () => { expect(depts.has(t.dept)).toBe(true); expect(LEVELS[t.level]).toBeTruthy(); });
      it('its page is a real route', () => expect(routes.has(t.route)).toBe(true));
      it('step routes are real routes too', () => t.steps.filter(s => s.route).forEach(s => expect(routes.has(s.route)).toBe(true)));
      it('has steps with a title and text', () => { expect(t.steps.length).toBeGreaterThan(1); t.steps.forEach(s => { expect(s.title).toBeTruthy(); expect(s.body).toBeTruthy(); }); });
      it('the last step never clicks for the person', () => expect(t.steps.at(-1).clickOnNext).toBeFalsy());
      it('targets are a selector, a list of selectors, or null', () => t.steps.forEach(s => {
        const list = s.target == null ? [] : [].concat(s.target);
        list.forEach(x => expect(typeof x === 'string' && x.length > 0).toBe(true));
        if (Array.isArray(s.target)) expect(s.target.some(x => x.startsWith('nav:'))).toBe(false);
      }));
      it('placements are valid', () => t.steps.forEach(s => expect([undefined, 'top', 'bottom', 'left', 'right']).toContain(s.placement)));
    });
  }
});

// 14 Dec 2026: Learn more / See an example / What happens next, on every step that has them
describe('tutorial extras', () => {
  const SYSTEMS = ['pms', 'tms', 'drive', 'notify', 'sheet', 'pdf', 'whatsapp'];
  for (const t of TUTORIALS) {
    const steps = t.steps.filter(s => s.more || s.example || s.next);
    if (!steps.length) continue;
    it(`${t.id}: extras are well formed and point at real files`, () => {
      for (const s of steps) {
        if (s.more) { expect(Array.isArray(s.more)).toBe(true); s.more.forEach(m => expect(typeof m).toBe('string')); }
        for (const n of s.next || []) { expect(SYSTEMS).toContain(n.sys); expect(n.text).toBeTruthy(); }
        if (s.example) {
          expect(s.example.title).toBeTruthy();
          const files = [...(s.example.files || []).map(f => f.href), s.example.image].filter(Boolean);
          for (const href of files) expect(existsSync(new URL('../../../public/' + href, import.meta.url)), href).toBe(true);
          const tb = s.example.table;
          if (tb) for (const r of tb.rows) expect(r.length, t.id + ' table row').toBe(tb.columns.length);
        }
      }
    });
  }
});

describe('resumeStep inside a popup', () => {
  const t = { id: 'p', version: 1, steps: [{}, { clickOnNext: true }, { closeOnBack: true }, {}, {}, {}] };
  it('stopped inside the popup: resumes at the step that opens it', () => {
    expect(resumeStep({ step: 2, version: 1 }, t)).toBe(1);
    expect(resumeStep({ step: 4, version: 1 }, t)).toBe(1);
  });
  it('stopped before the popup: resumes where it was', () => expect(resumeStep({ step: 1, version: 1 }, t)).toBe(1));
  it('a click that opens no popup (a tab) does not rewind', () => {
    const tab = { id: 'q', version: 1, steps: [{}, { clickOnNext: true }, {}, {}] };
    expect(resumeStep({ step: 3, version: 1 }, tab)).toBe(3);
  });
});

describe('resumeStep on a stay page', () => {
  it('goes back to the step whose Next opened the page', () => {
    const t = { id: 's', version: 1, steps: [{}, { clickOnNext: true }, { stay: true }, { stay: true }, {}] };
    expect(resumeStep({ step: 3, version: 1 }, t)).toBe(1);
  });
});

// 18 Dec 2026: only what the person can do
describe('forPerson', () => {
  const t = { id: 'x', steps: [{ title: 'a' }, { title: 'b', need: me => me.role === 'hr' }, { title: 'c', need: (me, f) => !f.off }] };
  it('nothing to leave out: the same object', () => expect(forPerson(t, { role: 'hr' }, {})).toBe(t));
  it('leaves out steps, and counts only the rest', () => {
    const got = forPerson(t, { role: 'it' }, { off: true });
    expect(got.steps.map(s => s.title)).toEqual(['a']);
    expect(t.steps.length).toBe(3);
  });
  it('a tutorial the person cannot do is not offered', () => expect(forPerson({ ...t, need: () => false }, { role: 'it' })).toBeNull());
  const people = ['director', 'branchDirector', 'finance', 'operations', 'it', 'hr', 'procurement', 'marketing', 'housekeeping'].map(role => ({ role, perms: null, intern: false }));
  it('every role: no step is left inside a popup or page whose opening step was taken out', () => {
    for (const me of people) for (const facts of [{}, { leaveOff: true, cohClosed: true }]) for (const full of TUTORIALS) {
      const got = forPerson(full, me, facts);
      if (!got) continue;
      expect(got.steps.length, `${full.id} ${me.role}`).toBeGreaterThan(1);
      got.steps.forEach((s, i) => { if (s.closeOnBack || s.stay) expect(got.steps.slice(0, i).some(x => x.clickOnNext), `${full.id} ${me.role}`).toBe(true); });
    }
  });
  it('the Director still gets every tutorial', () => TUTORIALS.forEach(t2 => expect(forPerson(t2, people[0], {}), t2.id).toBeTruthy()));
});
