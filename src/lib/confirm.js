// Themed replacement for window.confirm: `await askConfirm({ title, message, confirmText, danger })` -> true / false.
import { reactive } from 'vue';

// lines (9 Dec 2026): optional list shown under the message, one item per line (e.g. the changes about to be saved)
export const confirmState = reactive({ open: false, title: '', message: '', lines: [], confirmText: 'OK', danger: false, alertOnly: false, resolve: null });

export function askConfirm({ title = 'Are you sure?', message = '', lines = [], confirmText = 'Confirm', danger = false, alertOnly = false } = {}) {
  return new Promise(resolve => Object.assign(confirmState, { open: true, title, message, lines: (lines || []).filter(Boolean), confirmText, danger, alertOnly, resolve }));
}

// A message with a single OK button (something could not be done).
export const showNotice = (title, message, icon = 'blocked') => askConfirm({ title, message, confirmText: 'OK', alertOnly: true, danger: icon === 'blocked' });

export function answerConfirm(yes) {
  const r = confirmState.resolve;
  confirmState.open = false; confirmState.resolve = null;
  if (r) r(yes);
}
