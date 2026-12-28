// 28 Dec 2026: Housekeeping, Aircon Service, Roles and Brand Logos by tick.
import { describe, it, expect, vi } from 'vitest';
vi.mock('@/lib/firebase.js', () => ({ CUSTOM_ROLES: { mt: { name: 'Maintenance' } } }));
import { can, canOpen } from '@/lib/access.js';
import { canAircon, canEditAircon, canDeleteAircon } from '@/lib/aircon.js';
import { canHousekeeping } from '@/lib/cleaning-access.js';
import { navFor } from '@/nav.js';

const person = (role, perms) => ({ role, ...(perms ? { perms: [...perms, 'split.v2', 'split.v3', 'split.v4'] } : {}) });
const pages = me => navFor(me).flatMap(g => g.items.map(i => i.to));
const NEW = ['/Operations/housekeeping', '/Operations/aircon-service', '/Settings/roles', '/Settings/brand-logos'];

describe('pages given by tick', () => {
  it('gives nothing new without a tick', () => {
    const me = person('finance');
    expect(pages(me).filter(p => NEW.includes(p))).toEqual([]);
    expect([canHousekeeping(me), canAircon(me)]).toEqual([false, false]);
    expect(canOpen({ perm: 'roles' }, me)).toBe(false);
  });
  it('shows ticked pages in the sidebar', () => {
    const me = person('finance', ['housekeeping.view', 'aircon.view', 'roles.view', 'brandLogos.view']);
    expect(pages(me).filter(p => NEW.includes(p)).sort()).toEqual([...NEW].sort());
    expect([canAircon(me), canEditAircon(me), canDeleteAircon(me), can(me, 'roles.edit')]).toEqual([true, false, false, false]);
    expect(canEditAircon(person('finance', ['aircon.view', 'aircon.edit']))).toBe(true);
  });
  it('keeps access by role', () => {
    expect(pages(person('operations')).filter(p => NEW.includes(p)).sort()).toEqual(['/Operations/aircon-service', '/Operations/housekeeping']);
    expect([canHousekeeping(person('operations', [])), canEditAircon(person('operations', [])), canEditAircon(person('mt', []))]).toEqual([true, true, true]);
  });
  it('keeps Roles and Brand Logos from Branch Directors', () => {
    const me = person('branchDirector');
    expect([can(me, 'roles.view'), can(me, 'brandLogos.view')]).toEqual([false, false]);
    expect(pages(me).filter(p => p.startsWith('/Settings/roles') || p.startsWith('/Settings/brand'))).toEqual([]);
  });
});

describe('rows split and action ticks (28 Dec 2026)', () => {
  const old = (role, list) => ({ role, perms: [...list, 'split.v2', 'split.v3', 'split.v4'] });
  it('keeps what an older list had', () => {
    const me = old('finance', ['performance.view', 'performance.edit', 'portfolio.view', 'portfolio.edit', 'bookingForms.view', 'playbook.edit', 'driveFolders.view']);
    for (const p of ['finalApproval.edit', 'feesRates.edit', 'newBooking.view', 'businessModel.edit', 'stateFolders.view']) expect(can(me, p)).toBe(true);
    expect([can(me, 'stateFolders.edit'), can(me, 'payUndo.view'), can(me, 'staffAccounts.view')]).toEqual([false, false, false]);
  });
  it('does not copy again once saved with the new rows', () => {
    const me = person('finance', ['portfolio.view', 'portfolio.edit', 'split.v5']);
    expect([can(me, 'portfolio.edit'), can(me, 'feesRates.edit')]).toEqual([true, false]);
  });
  it('keeps Staff Accounts and Audit Log for HR, and adds them by tick', () => {
    const both = ['/Settings/staff', '/Settings/audit-log'];
    expect(pages(person('hr')).filter(p => both.includes(p))).toEqual(both);
    expect(pages(person('finance')).filter(p => both.includes(p))).toEqual([]);
    expect(pages(person('finance', ['staffAccounts.view', 'auditLog.view'])).filter(p => both.includes(p)).sort()).toEqual([...both].sort());
  });
});
