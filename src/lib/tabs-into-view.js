// Narrow screens: when a page opens on a later tab (?tab=settings), slide the tab row sideways so the chosen tab shows.
// Only moves when the chosen tab (or the row's width) changes, so it never fights a swipe. Never scrolls the page.
const seen = new WeakMap();
const GAP = 16;   // leave a bit of the neighbouring tab visible

function run() {
  queued = false;
  for (const row of document.querySelectorAll('.tabs, .bm-tabs')) {
    const on = row.querySelector('.on, [aria-selected="true"]');
    if (!on || !row.clientWidth) continue;
    const was = seen.get(row);
    if (was && was.on === on && was.width === row.scrollWidth && was.box === row.clientWidth) continue;
    seen.set(row, { on, width: row.scrollWidth, box: row.clientWidth });
    if (row.scrollWidth <= row.clientWidth + 1) continue;
    const r = row.getBoundingClientRect(), a = on.getBoundingClientRect();
    if (a.left < r.left) row.scrollLeft -= r.left - a.left + GAP;
    else if (a.right > r.right) row.scrollLeft += a.right - r.right + GAP;
  }
}

let queued = false;
function queue() { if (!queued) { queued = true; setTimeout(run, 60); } }   // a timer, so it also runs in a background tab

export function startTabsIntoView() {
  const start = () => {
    new MutationObserver(queue).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'aria-selected', 'style'] });
    window.addEventListener('resize', queue);
    queue();
  };
  if (document.body) start(); else window.addEventListener('DOMContentLoaded', start);
}
