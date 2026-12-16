/* The home page: a ruler down the side, the scroll position that steers the 3D camera, and the choice between 3D and the flat layout.
   The flat layout is a finished page by itself, so phones, reduced motion and browsers without WebGL lose nothing but the camera. */
(() => {
  const stops = [...document.querySelectorAll('.stop')];
  const ids = stops.map((s) => s.id);
  const ruler = document.querySelector('.ruler');

  stops.forEach((s) => {
    const li = document.createElement('li'), a = document.createElement('a');
    a.href = '#' + s.id; a.textContent = s.dataset.label; li.appendChild(a); ruler.appendChild(li);
  });
  const dots = [...ruler.querySelectorAll('a')];

  let tops = [], vh = innerHeight;
  const measure = () => { vh = innerHeight; tops = stops.map((s) => s.offsetTop + s.offsetHeight / 2); };
  const position = () => {
    const y = scrollY + vh / 2;
    let i = 0; while (i < tops.length - 1 && y >= tops[i + 1]) i++;
    const u = i >= tops.length - 1 ? tops.length - 1 : i + Math.min(1, Math.max(0, (y - tops[i]) / (tops[i + 1] - tops[i])));
    return u;
  };
  let lit = -1;
  const mark = (u) => { const n = Math.round(u); if (n !== lit) { lit = n; dots.forEach((d, k) => d.toggleAttribute('aria-current', k === n)); } };

  /* Tell the 3D camera how much of the screen is free beside each card, so every district sits in the clear. */
  const layout = () => stops.map((s) => {
    const c = s.querySelector('.card'), r = c ? c.getBoundingClientRect() : null, W = innerWidth, edge = W - 118;
    if (!r) return { free: W * .45, dx: 0 };
    const right = s.classList.contains('r'), a = right ? 0 : Math.min(r.right + 24, edge), b = right ? Math.max(r.left - 24, 0) : edge;
    return { free: Math.max(1, b - a), dx: (a + b) / 2 - W / 2 };
  });
  let world = null;
  const tick = () => { const u = position(); mark(u); if (world) world.setProgress(u); };
  measure(); tick();
  addEventListener('resize', () => { measure(); if (world) world.setLayout(layout()); tick(); });
  addEventListener('scroll', tick, { passive: true });
  addEventListener('load', () => { measure(); tick(); });

  const wide = matchMedia('(min-width: 861px) and (pointer: fine)');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const gl = () => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } };
  if (/[?&]flat\b/.test(location.search) || !wide.matches || calm.matches || !gl()) return;

  /* three.js is large, so it loads after the page has drawn. If it fails, the flat page simply stays. */
  const go = () => import('./world.js?v=7').then((m) => {
    document.body.classList.add('three');
    world = m.start(document.getElementById('world'), { stops: ids });
    window.__world = world;
    measure(); world.setLayout(layout()); tick();
  }).catch(() => document.body.classList.remove('three'));
  (window.requestIdleCallback || ((f) => setTimeout(f, 200)))(go);
})();
