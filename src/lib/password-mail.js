// Staff password emails and the set-password page (23 Dec 2026): talks to api/password.js
async function post(body) {
  const r = await fetch('/api/password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j) throw Object.assign(new Error(j?.error || 'Could not reach the server. Please try again.'), { status: r.status });
  return j;
}
// Succeeds whether or not the address has an account
export const sendPasswordMail = email => post({ action: 'send', email });
export const saveNewPassword = (code, password) => post({ action: 'set', code, password });
