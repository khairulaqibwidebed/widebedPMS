// lib/tenant-portal.js (2 Dec 2026, Khairul): the PMS side of the tenant portal (PMS-Assist, the Owner Portal site).
// Tenant passwords are made, kept (as a hash) and checked by the OWNER PORTAL server (OwnerPortal/api/tenant.js), never here
// and never in the PMS Firestore. The PMS only asks it, with the signed-in staff member's login:
//   status { bookingId }   has this booking a password, when and by whom, the days the tenant can sign in, and whether the
//                          tenant portal login email has been sent for the booking's current arrival date
//   reset  { bookingId }   a new password (shown once). Directors, Branch Directors and Operations (their own properties).
//   sendLoginEmail { bookingId, password }   emails the login already shown once this session via the automation. Same roles.
//   settings / saveSettings { daysAfter, daysBefore }   Booking settings > Tenant portal
// VITE_TENANT_PORTAL_URL = the Owner Portal's address, e.g. https://<portal>.vercel.app (in .env.local and the PMS Vercel
// project). The portal must allow this site's address (TENANT_STAFF_ORIGINS on the portal, see OwnerPortal/SETUP.md).
import { auth } from '@/lib/firebase.js';

export const PORTAL_URL = (import.meta.env.VITE_TENANT_PORTAL_URL || '').replace(/\/$/, '');

export async function portalCall(action, body = {}) {
  if (!PORTAL_URL) throw new Error('The tenant portal address is not set (VITE_TENANT_PORTAL_URL).');
  const u = auth.currentUser;
  if (!u) throw new Error('Sign in again.');
  const token = await u.getIdToken();
  let r;
  try {
    r = await fetch(`${PORTAL_URL}/api/tenant`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ action, ...body }) });
  } catch { throw new Error('Could not reach the tenant portal. Check the internet, or that the portal allows this site (TENANT_STAFF_ORIGINS).'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `The tenant portal refused (${r.status}).`);
  return j;
}

// The message staff copy or send on WhatsApp right after a reset (the password is never shown again)
export function loginMessage({ name, bookingNo, password, link, loginFrom, loginUntil }, dmy) {
  return [
    `Hi${name ? ' ' + String(name).trim().split(/\s+/)[0] : ''}, here is your Widebed tenant portal login.`,
    `Link: ${link}`,
    `Booking no.: ${bookingNo}`,
    `Password: ${password}`,
    loginFrom ? `You can sign in from ${dmy(loginFrom)}${loginUntil ? ` until ${dmy(loginUntil)}` : ''}.` : '',
    'Please keep your password private.'
  ].filter(Boolean).join('\n');
}
// wa.me needs the number in international form, digits only: 012-345 6789 -> 60123456789 (Malaysia when it starts with 0)
export function waNumber(phone) {
  let d = String(phone || '').replace(/[^0-9+]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  else if (d.startsWith('0')) d = '6' + d;
  d = d.replace(/\D/g, '');
  return d.length >= 8 ? d : '';
}
