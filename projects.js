/* Projects page: pick a role and only its projects stay. The rows slide to their new places, and the buttons lean towards the pointer. */
(() => {
  const rows = [...document.querySelectorAll('.row')], count = document.querySelector('.filter-count');
  const buttons = [...document.querySelectorAll('.filter button')];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const set = (r) => {
    let n = 0;
    rows.forEach((t) => { const on = r === 'all' || t.dataset.role === r; t.hidden = !on; if (on) n++; });
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.role === r)));
    count.textContent = r === 'all' ? '' : `Showing ${n} of ${rows.length}`;
  };
  /* Each row gets a name while the change plays, so the browser can slide it from where it was to where it lands */
  let gen = 0; // a newer pick keeps the names until its own change has finished
  const go = (r) => {
    if (calm || !document.startViewTransition) return set(r);
    const id = ++gen;
    rows.forEach((t) => { t.style.viewTransitionName = 'row-' + t.dataset.tile; });
    document.startViewTransition(() => set(r)).finished.finally(() => { if (id === gen) rows.forEach((t) => { t.style.viewTransitionName = ''; }); });
  };
  buttons.forEach((b) => b.addEventListener('click', () => { if (b.getAttribute('aria-pressed') !== 'true') go(b.dataset.role); }));

  /* The buttons lean a little towards the pointer when it comes close */
  if (!calm && matchMedia('(hover: hover)').matches) {
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    buttons.forEach((b) => b.classList.add('magnet'));
    let px = 0, py = 0, frame = 0;
    const lean = () => {
      frame = 0;
      for (const b of buttons) {
        const r = b.getBoundingClientRect(), dx = px - (r.left + r.width / 2), dy = py - (r.top + r.height / 2);
        if (Math.hypot(dx, dy) < Math.max(r.width, r.height) / 2 + 70) b.style.translate = `${clamp(dx * .3, -12, 12).toFixed(1)}px ${clamp(dy * .3, -12, 12).toFixed(1)}px`;
        else if (b.style.translate) b.style.translate = '';
      }
    };
    document.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; px = e.clientX; py = e.clientY; if (!frame) frame = requestAnimationFrame(lean); }, { passive: true });
    document.addEventListener('pointerleave', () => buttons.forEach((b) => { b.style.translate = ''; }));
  }
})();
