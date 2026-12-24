// Website owner leads (1 Dec 2026): owners who asked for a call back in the website chat show on Owner Leads as New.
import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/firebase.js', () => ({ db: {} }));
vi.mock('@/stores/session.js', () => ({ useSession: () => ({ role: 'director', name: 'Test', user: { uid: 'u1' } }) }));
vi.mock('@/services/notificationService.js', () => ({ notifyRole: () => {} }));
vi.mock('@/lib/finance-data.js', () => ({ audit: () => {}, friendlyError: e => e.message }));
vi.mock('@/lib/tms.js', () => ({}));
vi.mock('@/lib/shared-rates.js', () => ({ loadSharedVersions: async () => [], sharedList: () => [] }));
vi.mock('@/lib/portfolio-data.js', () => ({}));
vi.mock('@/lib/branches.js', () => ({ loadBranches: async () => [] }));
vi.mock('@/lib/engine.js', () => ({ unitIdOf: () => '' }));

const L = await import('../owner-leads.js');

const raw = { id: 'web-123', ownerName: 'Aina Rahman', property: 'Skyline Embassy', state: 'KL', unitType: '2 Bedroom', rentType: 'Short-term',
  bestTime: 'Weekday evenings', note: 'Wants Widebed to manage it.', source: 'Website chat', status: 'new', createdAt: '2026-11-30T17:00:00.000Z' };

describe('website owner leads', () => {
  it('reads the state and unit type the owner typed into the PMS lists', () => {
    const w = L.webLeadOf(raw);
    expect(w).toMatchObject({ web: true, state: 'W.P. Kuala Lumpur', stateTyped: 'KL', unitType: '2 bedroom' });
    expect(L.webLeadOf({ ...raw, state: 'Somewhere', unitType: 'Penthouse' })).toMatchObject({ state: '', stateTyped: 'Somewhere', unitType: 'Penthouse' });
  });

  it('starts its remarks with what the owner told Willow', () => {
    expect(L.webLeadRemarks(raw)).toBe('Prefers Short-term. Best time to call: Weekday evenings. Wants Widebed to manage it.');
    expect(L.webLeadRemarks({ note: '' })).toBe('');
  });

  it('shows as New (source Website chat) until a listing is started from it', () => {
    const w = L.webLeadOf(raw), now = Date.parse('2026-12-03T04:00:00Z');
    const [row] = L.leadRows([], [], now, [w]);
    expect(row).toMatchObject({ key: 'web:web-123', listingId: null, webId: 'web-123', subject: 'Website lead: Skyline Embassy', property: 'Skyline Embassy',
      ownerName: 'Aina Rahman', source: 'Website chat', status: 'new', date: '2026-12-01', aging: { days: 2, text: '2 d' }, lead: w });
    expect(L.leadRows([{ id: 'NL-0009', websiteLeadId: 'web-123', status: 'progress' }], [], now, [w]).filter(r => r.webId)).toEqual([]);
    expect(L.SOURCES).toContain('Website chat');
  });
});
