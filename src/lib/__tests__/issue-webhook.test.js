import { describe, it, expect } from 'vitest';
import { maintenanceTo, sign } from '../../../api/issue-webhook.js';

const users = [
  { email: 'a@x.co', role: 'm', properties: ['p1'] },
  { email: 'off@x.co', role: 'm', properties: ['p1'], active: false },
  { email: 'other@x.co', role: 'm', properties: ['p2'] },
  { email: 'ops@x.co', role: 'operations', properties: ['p1'] }
];

describe('issue webhook', () => {
  it('takes only active Maintenance on the property', () => {
    expect(maintenanceTo({ propertyId: 'p1' }, users, 'm', 'all')).toEqual(['a@x.co']);
  });
  it('skips assigned tickets when set to unassigned only', () => {
    expect(maintenanceTo({ propertyId: 'p1', assigneeUids: ['u'] }, users, 'm', 'unassigned')).toEqual([]);
    expect(maintenanceTo({ propertyId: 'p1', assigneeUids: [] }, users, 'm', 'unassigned')).toEqual(['a@x.co']);
  });
  it('signs the body as sha256=<hex>', () => {
    expect(sign('The quick brown fox jumps over the lazy dog', 'key')).toBe('sha256=f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8');
  });
});
