// 28 Dec 2026: asks api/issue-webhook.js to tell the automation app about an On-site ticket ('new' or 'done').
import { auth } from '@/lib/firebase.js';

export async function callIssueWebhook(body) {
  const r = await fetch('/api/issue-webhook', { method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await auth.currentUser.getIdToken()}` }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'The webhook was not called.');
  return j;
}
