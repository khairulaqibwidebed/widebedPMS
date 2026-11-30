// Named aircons (lib/aircon.js, 30 Nov 2026)
import { describe, it, expect, vi } from 'vitest';
vi.mock('@/lib/firebase.js', () => ({ CUSTOM_ROLES: {} }));
vi.mock('@/lib/access.js', () => ({ dirLike: () => false }));
import { airconsOf, unitAircons, airconListProblem, nextService } from '../aircon.js';

const rec = (serviceDate, airconIds) => ({ serviceDate, ...(airconIds ? { airconIds } : {}) });

describe('airconsOf', () => {
  it('nothing set: one placeholder', () => expect(airconsOf({}).map(a => a.name)).toEqual(['Aircon']));
  it('count only: Aircon 1..n with ids a1..an', () => expect(airconsOf({ aircons: 3 }).map(a => a.id)).toEqual(['a1', 'a2', 'a3']));
  it('named list wins', () => expect(airconsOf({ aircons: 2, airconList: [{ id: 'a1', name: 'Living' }, { id: 'a2', name: 'Master' }] })[1].name).toBe('Master'));
});

describe('unitAircons', () => {
  const today = '2026-11-30';
  it('2 of 5 serviced: the rest keep their own status', () => {
    const s = unitAircons({ aircons: 5 }, [rec('2026-11-30', ['a1', 'a2'])], today);
    expect(s.serviced).toBe(2);
    expect(s.status).toBe('never');
    expect(s.list[2].status).toBe('never');
  });
  it('an old record with no ticks covers every aircon except ones added by name later', () => {
    const u = { airconList: [{ id: 'a1', name: 'Living' }, { id: 'kx', name: 'New', added: '2026-11-30' }], aircons: 2 };
    const s = unitAircons(u, [rec('2026-10-01')], today);
    expect(s.list.map(a => a.status)).toEqual(['ok', 'never']);
  });
  it('newest record per aircon; unit next = earliest', () => {
    const s = unitAircons({ aircons: 2 }, [rec('2026-11-01', ['a2']), rec('2026-06-15')], today);
    expect(s.list.map(a => a.last.serviceDate)).toEqual(['2026-06-15', '2026-11-01']);
    expect(s.next).toBe(nextService('2026-06-15'));
    expect(s.status).toBe('soon');
  });
});

describe('airconListProblem', () => {
  it('needs names, no repeats', () => {
    expect(airconListProblem([{ name: ' ' }])).toMatch(/name/);
    expect(airconListProblem([{ name: 'A' }, { name: 'a' }])).toMatch(/twice/);
    expect(airconListProblem([{ name: 'A' }])).toBe('');
    expect(airconListProblem([])).toMatch(/at least one/);
  });
});
