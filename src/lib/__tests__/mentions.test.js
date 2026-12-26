import { describe, it, expect } from 'vitest';
import { canBeTagged, splitMentions, mentionedUids, mentionAt, mentionMatches } from '../mentions.js';

const P = (uid, name, role, tag, properties = []) => ({ uid, name, role, tag, properties });
const staff = [
  P('d', 'Neo Test', 'director', 'Director'), P('n', 'Neo', 'operations', 'Operations', ['p1']),
  P('o', 'Nicholas', 'operations', 'Operations', ['p2']), P('b', 'Bea', 'branchDirector', 'Branch Director', ['p1']),
  P('h', 'Hana', 'hr', 'HR', ['p1']), { ...P('x', 'Gone', 'director', 'Director'), active: false },
];
const uids = l => l.map(p => p.uid).sort();

describe('who can be tagged', () => {
  it('Directors, Branch Directors and tagged roles with the property', () => {
    expect(uids(canBeTagged(staff, { tags: ['Operations'], propertyId: 'p1' }, 'me'))).toEqual(['b', 'd', 'n']);
  });
  it('the raiser and the people on the ticket too', () => {
    expect(uids(canBeTagged(staff, { tags: [], propertyId: 'p1', raisedByUid: 'h', assigneeUids: ['o'] }, 'me'))).toEqual(['b', 'd', 'h', 'o']);
  });
  it('a ticket with no property: the whole tagged role; never yourself', () => {
    expect(uids(canBeTagged(staff, { tags: ['Operations'] }, 'd'))).toEqual(['n', 'o']);
  });
});

describe('names in a comment', () => {
  it('takes the longest name', () => {
    expect(mentionedUids('@neo test can you check?', staff)).toEqual(['d']);
    expect(mentionedUids('@Neo, and @Nicholas', staff)).toEqual(['n', 'o']);
  });
  it('ignores emails and part words', () => {
    expect(mentionedUids('mail a@neo.com or @Neon', staff)).toEqual([]);
  });
  it('cuts the text for highlighting', () => {
    expect(splitMentions('hi @Neo ok', staff).map(x => [x.text, x.person?.uid || null])).toEqual([['hi ', null], ['@Neo', 'n'], [' ok', null]]);
  });
  it('finds what is being typed', () => {
    expect(mentionAt('hi @ne', 6)).toEqual({ start: 3, query: 'ne' });
    expect(mentionAt('a@ne', 4)).toBe(null);
    expect(uids(mentionMatches(staff, 'te'))).toEqual(['d']);
    expect(mentionMatches(staff, 'Neo Test ')).toEqual([]);
  });
});
