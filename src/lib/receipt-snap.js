// Snapping for the receipt template editor (24 Dec 2026). All figures are PDF points from the page's top left.
// A field or a printed word is { x, w, base }: base is its baseline, so different text sizes still sit on one line.
export function snapTargets(boxes, pageW) {
  const xs = [pageW / 2], ys = [];
  for (const b of boxes) { xs.push(b.x, b.x + b.w / 2, b.x + b.w); ys.push(b.base); }
  return { xs, ys };
}

// How far to shift so one of `points` lands on the nearest line within `reach`: { d, at } or null
export function nearest(points, lines, reach) {
  let best = null;
  for (const p of points) for (const at of lines) {
    const d = at - p;
    if (Math.abs(d) <= reach && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, at };
  }
  return best;
}
