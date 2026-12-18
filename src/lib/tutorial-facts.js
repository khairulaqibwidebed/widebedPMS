// Tutorial Guide (18 Dec 2026): what is switched off right now, so a tutorial says so instead of walking through a form
// that isn't there. A read that fails counts as "on", and the tutorial shows its usual steps.
import { loadConfig } from '../pages/HR/attendance.js';
import { listQuarters } from './performance/quarters.js';
import { normalizeStatus } from './performance/quarterStatus.js';

export async function loadTutorialFacts() {
  const [cfg, quarters] = await Promise.allSettled([loadConfig(), listQuarters()]);
  return {
    leaveOff: cfg.status === 'fulfilled' && cfg.value.leaveEnabled === false,
    cohClosed: quarters.status === 'fulfilled' && !quarters.value.some(q => normalizeStatus(q.status) === 'active')
  };
}
