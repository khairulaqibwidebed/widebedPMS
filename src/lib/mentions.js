// @mentions in Issues comments (24 Dec 2026, Khairul): who may be tagged, and finding the names in a comment.
const low = s => String(s || '').toLowerCase();

// Who may be tagged: only people who can open the ticket, so nobody is told about one they can't see.
// staff = [{ uid, name, role, tag, properties, active }] (tag = the word saved on tickets for their role).
export function canBeTagged(staff, t, myUid) {
  return staff.filter(p => {
    if (p.uid === myUid || p.active === false || !p.role || p.role === 'ai') return false;
    if (p.uid === t.raisedByUid || (t.assigneeUids || []).includes(p.uid) || p.role === 'director') return true;
    const has = (p.properties || []).includes(t.propertyId);
    if (p.role === 'branchDirector') return !!t.propertyId && has;
    return (t.tags || []).includes(p.tag) && (!t.propertyId || has);
  }).sort((a, b) => a.name.localeCompare(b.name));
}

// The text cut into [{ text, person }] (person is null for plain text). Longest name first, so "@Neo Test" is not read as "@Neo".
export function splitMentions(text, people) {
  const s = String(text || ''), l = low(s), named = people.filter(p => p.name).sort((a, b) => b.name.length - a.name.length);
  const out = [];
  let from = 0;
  for (let i = l.indexOf('@'); i >= 0; i = l.indexOf('@', i + 1)) {
    if (i < from || (i > 0 && /[\p{L}\p{N}]/u.test(s[i - 1]))) continue;   // not inside an email address
    const hit = named.find(p => l.startsWith(low(p.name), i + 1) && !/[\p{L}\p{N}]/u.test(s[i + 1 + p.name.length] || ''));
    if (!hit) continue;
    if (i > from) out.push({ text: s.slice(from, i), person: null });
    from = i + 1 + hit.name.length;
    out.push({ text: s.slice(i, from), person: hit });
  }
  if (from < s.length) out.push({ text: s.slice(from), person: null });
  return out;
}

// Everyone named in the comment (two people with the same name are both told)
export function mentionedUids(text, people) {
  const names = new Set(splitMentions(text, people).filter(x => x.person).map(x => low(x.person.name)));
  return people.filter(p => names.has(low(p.name))).map(p => p.uid);
}

// The "@..." being typed just before the cursor: { start, query }, or null
export function mentionAt(text, caret) {
  const m = /(^|\s)@([^@\n]{0,40})$/.exec(String(text || '').slice(0, caret));
  return m ? { start: m.index + m[1].length, query: m[2] } : null;
}

// Names that fit what was typed: the start of the name or of any word in it
export const mentionMatches = (people, query) => people.filter(p => (' ' + low(p.name)).includes(' ' + low(query))).slice(0, 8);
