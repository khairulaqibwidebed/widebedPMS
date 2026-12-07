// Phones: swipe left / right to move to the next / previous tab (3 Dec 2026, Khairul). The content under the tab row
// follows the finger with a preview of the neighbouring tab beside it; letting go far enough (or with a quick flick)
// slides the preview into place, otherwise everything springs back. Switching simply taps the tab, so addresses and
// loading behave as a tap does. Works on the shared .tabs of a page or popup, and the complaint windows' Details | Chat.
//
// The preview: a tab that isn't open isn't built yet, so a picture (a copy of its content) is kept each time you leave a
// tab. A tab you have already seen shows that copy; one you haven't shows its name over grey placeholder bars. The copies
// live only in memory and are dropped when you leave the page.
//
// A swipe is ignored when it is mostly up or down, starts at the screen edge (the phone's back gesture), starts on
// something that moves sideways itself or takes typing, or after something was typed and no tab has been tapped since
// (so unsaved typing isn't swiped away). On the settings forms listed below, pressing any button counts too, as their
// switches don't send a typing event; just looking at them can still be swiped.
const PHONE = '(max-width: 600px)';
const EDGE = 24;           // px at each side left to the phone's back gesture
const LOCK = 8;            // px moved before deciding whether this is a sideways swipe or a scroll
const FAR = 0.28;          // share of the screen width that switches the tab however slowly
const FLICK = 0.4;         // px per ms: a quick flick switches after only FLICK_MIN px
const FLICK_MIN = 30;
const EASE = 'cubic-bezier(.22, .8, .24, 1)';
const KEEP = 12;           // most tab copies kept
const OWN_GESTURE = 'input, textarea, select, [contenteditable="true"], .tabs, .bm-tabs, .seg, canvas, .pv-back, .op-pop, .mp-pop, .signature-pad';
// Pages that are forms with their own Save button
const FORMS = [
  ['/HR/attendance', /[?&]tab=(settings|workdays)\b/],
  ['/Portfolio/fees-rates', /.*/],
  ['/Portfolio/properties', /[?&]ptab=(rates|ota)\b/],
  ['/Performance/coh', /[?&]tab=(settings|questions|housekeeping)\b/],
  ['/Operations/housekeeping/settings', /.*/]
];

const typed = new WeakSet();
const copies = new Map();   // "page | popup title | tab name" -> a copy of that tab's content
let copiesFor = '';
const shown = el => !!el && el.getClientRects().length > 0;
const areaOf = el => el.closest('.modal, .drawer') || document.querySelector('.main .content');
const onForm = () => FORMS.some(([path, q]) => location.pathname.startsWith(path) && q.test(location.pathname + location.search));

function movesSideways(el, stop) {
  for (; el && el !== stop && el !== document.body; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true;
  }
  return false;
}

const rowOf = area => [...area.querySelectorAll('.cp-seg, .tabs, .bm-tabs')].find(shown);
// .at-tab-link opens another page, so it is not one of this page's tabs
const tabsOf = row => [...row.querySelectorAll('button, a')].filter(t => shown(t) && !t.disabled && !t.classList.contains('at-tab-link'));
const chosen = tabs => tabs.findIndex(t => t.matches('.on, [aria-selected="true"]'));
const nameOf = tab => tab.dataset.name || (tab.firstChild?.textContent || tab.textContent || '').trim() || tab.textContent.trim();

// What slides: everything after the tab row, at each level up to the page or popup. The header, the tabs, popup footers
// and anything fixed to the screen stay still.
function movable(area) {
  const out = [], row = rowOf(area);
  // Tabs that share a bar with a picker or buttons (Notifications, Housekeeping): the whole bar stays still, and the
  // preview starts under its line, not beside the tabs
  let bar = row;
  while (bar && bar.parentElement !== area && bar.parentElement.offsetHeight < row.offsetHeight * 2.6) bar = bar.parentElement;
  for (let el = bar; el && el !== area; el = el.parentElement) {
    for (let n = el.nextElementSibling; n; n = n.nextElementSibling) {
      if (n.matches('.swipe-peek, .modal-back, .drawer-back, .drawer, .modal-foot, .drawer-foot, .bm-foot') || !shown(n) || getComputedStyle(n).position === 'fixed') continue;
      out.push(n);
    }
  }
  return out;
}

function keyFor(area, tab) {
  if (copiesFor !== location.pathname) { copies.clear(); copiesFor = location.pathname; }
  const title = area.matches('.modal, .drawer') ? area.querySelector('h2')?.textContent.trim() || '' : '';
  return `${title}|${nameOf(tab)}`;
}

// A harmless copy: nothing in it can be pressed, focused, or share a name or id with the real page
function copyOf(els) {
  const box = document.createElement('div');
  for (const el of els) {
    const c = el.cloneNode(true);
    c.style.translate = c.style.transition = c.style.willChange = '';
    for (const n of [c, ...c.querySelectorAll('*')]) { n.removeAttribute('id'); n.removeAttribute('name'); n.removeAttribute('for'); n.removeAttribute('autofocus'); }
    c.querySelectorAll('iframe, video, audio, script').forEach(n => n.remove());
    box.appendChild(c);
  }
  return box;
}

function remember(area) {
  const row = rowOf(area);
  if (!row) return;
  const tabs = tabsOf(row), tab = tabs[chosen(tabs)];
  const els = tab && movable(area);
  if (!els?.length) return;
  const key = keyFor(area, tab);
  copies.delete(key);
  copies.set(key, copyOf(els));
  if (copies.size > KEEP) copies.delete(copies.keys().next().value);
}

// The colour behind the sliding content when it sits inside a card or panel; '' when it sits straight on the page
function groundOf(el, area) {
  for (el = el?.parentElement; el && el !== area; el = el.parentElement) {
    const c = getComputedStyle(el).backgroundColor;
    if (c !== 'transparent' && !/,\s*0\)$/.test(c)) return c;
  }
  return '';
}

// The neighbouring tab's preview, placed over the content area just off screen
function peek(area, tab, box, ground) {
  const p = document.createElement('div');
  p.className = 'swipe-peek' + (area.matches('.modal, .drawer') ? ' in-popup' : '');
  p.setAttribute('aria-hidden', 'true');
  p.inert = true;
  if (ground) { p.style.background = ground; p.classList.add('on-card'); }
  const copy = copies.get(keyFor(area, tab));
  if (copy) p.append(...copy.cloneNode(true).childNodes);
  else {
    const h = document.createElement('div');
    h.className = 'swipe-new';
    h.append(Object.assign(document.createElement('b'), { textContent: nameOf(tab) }));
    for (let i = 0; i < 4; i++) h.append(document.createElement('i'));
    p.append(h);
  }
  Object.assign(p.style, { top: box.top + 'px', left: box.left + 'px', width: box.width + 'px', height: box.height + 'px' });
  area.appendChild(p);
  // Some pages hold "fixed" things relative to themselves rather than the screen: measure, and move it where it was meant
  const at = p.getBoundingClientRect();
  p.style.top = box.top * 2 - at.top + 'px';
  p.style.left = box.left * 2 - at.left + 'px';
  return p;
}

// Where the sliding content sits on screen, and the room under it for a preview
function frame(area, els) {
  const a = area.getBoundingClientRect(), pad = parseFloat(getComputedStyle(area).paddingLeft) || 0;
  const first = els[0].getBoundingClientRect();
  const foot = [...area.querySelectorAll('.modal-foot, .drawer-foot, .bm-foot')].find(shown);
  const bar = document.querySelector('.tabbar, .bottom-nav, nav[aria-label="Quick links"]');
  const top = Math.max(first.top, 62);
  const bottom = foot ? foot.getBoundingClientRect().top : area.matches('.modal, .drawer') ? a.bottom : (bar && shown(bar) ? bar.getBoundingClientRect().top : window.innerHeight);
  return { top, left: a.left + pad, width: Math.max(0, a.width - 2 * pad), height: Math.max(0, bottom - top) };
}

function slide(el, x, ms) {
  el.style.transition = ms ? `translate ${ms}ms ${EASE}` : 'none';
  el.style.translate = `${x}px 0`;
}
function clear(els) { for (const el of els) el.style.transition = el.style.translate = el.style.willChange = ''; }

export function startTabSwipe() {
  const phone = window.matchMedia(PHONE);
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let from = null, busy = false;

  document.addEventListener('input', e => {
    if (e.target.type === 'search') return;
    const area = areaOf(e.target);
    if (area) typed.add(area);
  }, true);
  document.addEventListener('click', e => {
    if (!e.target.closest) return;
    const area = areaOf(e.target);
    if (!area) return;
    const onTabs = e.target.closest('.tabs, .cp-seg, .bm-tabs');
    // about to leave this tab (tapped, or swiped): keep a copy of it for the preview
    if (onTabs && phone.matches) remember(area);
    // A tap on a tab is a deliberate move: typing before it no longer holds swiping back
    if (!e.isTrusted) return;
    if (onTabs) typed.delete(area);
    else if (e.target.closest('button') && onForm()) typed.add(area);
  }, true);

  // The page can't be scrolled sideways while its content is off to one side
  const hold = (area, on) => { area.style.overflowX = on ? 'clip' : ''; };

  // Paint at most once a frame, with the latest finger position
  function paint(s) {
    s.raf = 0;
    const dx = s.dx, side = dx < 0 ? 1 : -1;
    const open = s.sides[side];
    const x = open ? dx : dx * 0.22;   // first or last tab: it gives a little, then springs back
    for (const el of s.els) slide(el, x, 0);
    for (const k of [1, -1]) {
      const n = s.sides[k];
      if (!n) continue;
      if (k !== side) { n.peek.style.visibility = 'hidden'; continue; }
      n.peek.style.visibility = 'visible';
      slide(n.peek, x + k * window.innerWidth, 0);
    }
  }

  function done(s) {
    clear(s.els);
    for (const n of Object.values(s.sides)) n?.peek.remove();
    hold(s.area, false);
    busy = false;
  }

  function settle(s) {
    if (!s.els.length) return;
    busy = true;
    if (s.raf) { cancelAnimationFrame(s.raf); s.raf = 0; }
    const side = s.dx < 0 ? 1 : -1;
    for (const el of s.els) slide(el, 0, 240);
    const n = s.sides[side];
    if (n) slide(n.peek, side * window.innerWidth, 240);
    setTimeout(() => done(s), 260);
  }

  function go(s, side, speed) {
    const n = s.sides[side];
    if (!s.els.length) { n.tab.click(); return; }   // reduced motion: just switch
    busy = true;
    if (s.raf) { cancelAnimationFrame(s.raf); s.raf = 0; }
    const w = window.innerWidth, left = Math.max(0, w - Math.abs(s.dx));
    const ms = Math.round(Math.min(300, Math.max(160, left / Math.max(0.9, Math.abs(speed)))));   // a fast flick finishes faster
    n.peek.style.visibility = 'visible';
    for (const el of s.els) slide(el, -side * w, ms);
    slide(n.peek, 0, ms);
    setTimeout(() => {
      // The preview now covers the area: switch underneath it, so building the new tab isn't seen as a stutter
      const cover = n.peek;
      n.tab.click();
      clear(s.els);
      setTimeout(() => {
        if (!cover.isConnected) document.querySelector('.main .content')?.appendChild(cover);   // the page was rebuilt
        setTimeout(() => {
          cover.style.transition = 'opacity 150ms linear';
          cover.style.opacity = '0';
          setTimeout(() => { cover.remove(); done(s); }, 170);
        }, 80);
      }, 0);
    }, ms + 10);
  }

  function lock(s) {
    s.locked = true;
    if (still.matches) { s.els = []; }
    else s.els = movable(s.area);
    const row = rowOf(s.area), tabs = tabsOf(row), at = chosen(tabs);
    if (at < 0) return false;
    remember(s.area);
    const box = s.els.length ? frame(s.area, s.els) : null;
    const ground = box ? groundOf(s.els[0], s.area) : '';
    for (const k of [1, -1]) if (tabs[at + k]) s.sides[k] = { tab: tabs[at + k], peek: box ? peek(s.area, tabs[at + k], box, ground) : document.createElement('div') };
    for (const el of s.els) el.style.willChange = 'translate';
    for (const n of Object.values(s.sides)) { n.peek.style.visibility = 'hidden'; n.peek.style.willChange = 'translate'; }
    if (s.els.length) hold(s.area, true);
    return true;
  }

  function move(e) {
    const s = from;
    if (!s) return;
    if (e.touches.length !== 1) { cancel(); return; }
    const t = e.touches[0];
    let dx = t.clientX - s.x;
    if (!s.locked) {
      const dy = t.clientY - s.y;
      if (Math.abs(dx) < LOCK && Math.abs(dy) < LOCK) return;
      // up or down (or a selection, or unsaved typing): leave it to the page
      if (Math.abs(dx) < 1.4 * Math.abs(dy) || typed.has(s.area) || window.getSelection()?.toString()) { cancel(); return; }
      if (!lock(s)) { from = null; stopListening(); return; }
      s.slack = Math.sign(dx) * LOCK;   // the content starts moving from rest instead of jumping the first few pixels
    }
    if (e.cancelable) e.preventDefault();   // a sideways swipe doesn't scroll the page too
    s.trail.push({ x: t.clientX, at: e.timeStamp });
    while (s.trail.length > 2 && e.timeStamp - s.trail[0].at > 100) s.trail.shift();
    s.dx = Math.abs(dx) > LOCK ? dx - s.slack : 0;
    if (!s.raf) s.raf = requestAnimationFrame(() => paint(s));
  }

  function stopListening() {
    document.removeEventListener('touchmove', move);
    document.removeEventListener('touchend', end);
    document.removeEventListener('touchcancel', cancel);
  }
  function cancel() {
    const s = from; from = null; stopListening();
    if (s?.locked) settle(s);
  }
  function end(e) {
    const s = from; from = null; stopListening();
    if (!s?.locked) return;
    if (e.cancelable) e.preventDefault();   // the swipe must not also count as a tap on whatever was under the finger
    const t = e.changedTouches[0], dx = t.clientX - s.x, first = s.trail[0];
    s.dx = dx - (s.slack || 0);
    const speed = first && e.timeStamp - first.at < 160 ? (t.clientX - first.x) / Math.max(8, e.timeStamp - first.at) : 0;   // 0 when the finger rested first
    const dir = dx < 0 ? -1 : 1, side = -dir;
    const enough = Math.abs(dx) > window.innerWidth * FAR || (Math.abs(dx) > FLICK_MIN && speed * dir > FLICK);
    if (enough && s.sides[side] && speed * dir > -0.2) go(s, side, speed); else settle(s);   // flicking back cancels
  }

  document.addEventListener('touchstart', e => {
    if (from) { cancel(); return; }   // a second finger
    if (busy || !phone.matches || e.touches.length !== 1) return;
    const t = e.touches[0], el = e.target;
    if (!el.closest || t.clientX < EDGE || t.clientX > window.innerWidth - EDGE || el.closest(OWN_GESTURE)) return;
    const area = areaOf(el);
    if (!area || !area.contains(el) || !rowOf(area) || movesSideways(el, area)) return;
    from = { x: t.clientX, y: t.clientY, area, locked: false, els: [], sides: {}, trail: [], dx: 0, slack: 0, raf: 0 };
    // listened to only while a swipe is possible, so ordinary scrolling elsewhere is not held up
    document.addEventListener('touchmove', move, { passive: false });
    document.addEventListener('touchend', end, { passive: false });
    document.addEventListener('touchcancel', cancel, { passive: true });
  }, { passive: true });
}
