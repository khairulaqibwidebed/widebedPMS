// Several live queries shown as one list (22 Dec 2026, Firestore reads): e.g. the newest N records plus everything still
// open, however old. targets: [[query or list of queries, listen() options]]. onRows(rows, parts) once each has answered;
// a record in two of them appears once. Returns stop().
// refOf(id) = that record's document. A record that drops out of every query while on screen (an old one just paid or
// checked) is then followed by itself, so it stays in the list and up to date; it goes only when deleted.
import { listen } from '@/lib/use-live.js';

export function watchMerged(targets, onRows, onError, refOf) {
  const parts = targets.map(() => null), followed = new Map();   // id -> { row, stop }
  let shown = new Map();
  const emit = () => {
    if (parts.includes(null)) return;
    const next = new Map(parts.flat().map(r => [r.id, r]));
    if (refOf) for (const [id, row] of shown) if (!next.has(id) && !followed.has(id)) follow(id, row);
    for (const [id, f] of followed) if (f.row && !next.has(id)) next.set(id, f.row);
    shown = next;
    onRows([...next.values()], parts);
  };
  const follow = (id, row) => {
    const f = { row, stop: null };
    followed.set(id, f);
    const gone = () => { f.row = null; shown.delete(id); emit(); };
    f.stop = listen(refOf(id), r => { if (!r) return gone(); f.row = r; emit(); }, { onError: gone });
  };
  const stops = targets.map(([target, opts = {}], i) => listen(target, rows => { parts[i] = rows; emit(); }, { ...opts, onError }));
  return () => { stops.forEach(stop => stop()); followed.forEach(f => f.stop?.()); };
}
