/* Site-wide behaviour: the counter, the hero globe, notes that drift with the pointer, a statement that wakes as you read it,
   and the footer rings. Each part starts only if its element is on the page, and all of it stands still for reduced motion. */
(() => {
  try { sessionStorage.seen = 1; } catch {}
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.documentElement;

  /* The counter runs once per visit and always ends by itself */
  const loader = document.getElementById('loader');
  if (loader) {
    const n = loader.querySelector('b'), t0 = performance.now(), D = 700;
    const step = (now) => {
      const p = Math.min(1, Math.max(0, (now - t0) / D)), v = Math.round((1 - Math.pow(1 - p, 3)) * 100);
      n.textContent = String(v).padStart(3, '0'); loader.style.setProperty('--p', v + '%');
      if (p < 1) requestAnimationFrame(step); else { loader.classList.add('done'); setTimeout(() => root.classList.remove('loading'), 700); }
    };
    requestAnimationFrame(step);
  }

  /* The dark mode button turns over each time it is pressed */
  const themeButton = document.querySelector('.theme');
  if (themeButton && !calm) themeButton.addEventListener('click', () => themeButton.classList.toggle('flip'));

  /* The hero globe: a ball of dots that turns slowly and leans toward the pointer */
  const cv = document.querySelector('.orb canvas');
  if (cv) {
    const g = cv.getContext('2d'), N = 380, pts = [];
    for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - y * y), a = i * 2.399963; pts.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
    let w = 0, h = 0, spin = 0, lean = 0, leanTo = 0, seen = true;
    const size = () => { const dpr = Math.min(devicePixelRatio || 1, 2), b = cv.getBoundingClientRect(); w = b.width; h = b.height; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0); };
    const ink = () => getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#24102B';
    const draw = () => {
      g.clearRect(0, 0, w, h);
      const R = Math.min(w, h) / 2 - 6, cx = w / 2, cy = h / 2, tilt = .42 + lean * .35, ct = Math.cos(tilt), st = Math.sin(tilt), cs = Math.cos(spin), ss = Math.sin(spin), c = ink();
      g.lineWidth = 1.5; g.strokeStyle = c; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke();
      const out = pts.map(([x, y, z]) => { const x1 = x * cs + z * ss, z1 = -x * ss + z * cs, y2 = y * ct - z1 * st, z2 = y * st + z1 * ct; return [x1, y2, z2]; }).sort((a, b) => a[2] - b[2]);
      for (const [x, y, z] of out) {
        const px = cx + x * R, py = cy + y * R;
        if (z < 0) { g.globalAlpha = .3; g.fillStyle = c; g.beginPath(); g.arc(px, py, 1.6, 0, 7); g.fill(); }
        else { g.globalAlpha = 1; g.fillStyle = '#FFB800'; g.strokeStyle = c; g.lineWidth = 1.2; g.beginPath(); g.arc(px, py, 2 + z * 2.2, 0, 7); g.fill(); g.stroke(); }
      }
      g.globalAlpha = 1;
    };
    size(); draw();
    addEventListener('resize', () => { size(); draw(); });
    new MutationObserver(draw).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    if (!calm) {
      new IntersectionObserver((e) => { seen = e[0].isIntersecting; }).observe(cv);
      addEventListener('pointermove', (e) => { leanTo = e.clientY / innerHeight - .5; }, { passive: true });
      const loop = () => { requestAnimationFrame(loop); if (!seen || document.hidden) return; spin += .0045; lean += (leanTo - lean) * .06; draw(); };
      loop();
    }
  }

  /* The three notes drift a little as the pointer moves, each by its own amount */
  const notes = [...document.querySelectorAll('.note')];
  if (notes.length && !calm && matchMedia('(hover: hover) and (min-width: 861px)').matches) {
    const depth = [22, 34, -30, 38]; let mx = 0, my = 0, ax = 0, ay = 0;
    addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; }, { passive: true });
    const loop = () => { requestAnimationFrame(loop); ax += (mx - ax) * .07; ay += (my - ay) * .07; notes.forEach((n, i) => { n.style.setProperty('--tx', (ax * depth[i]).toFixed(1) + 'px'); n.style.setProperty('--ty', (ay * depth[i]).toFixed(1) + 'px'); }); };
    loop();
  }

  /* The statement: words go from faint to full as the band scrolls through the screen */
  const statement = document.querySelector('.statement p');
  if (statement && !calm) {
    const words = statement.textContent.trim().split(/\s+/);
    statement.textContent = '';
    const spans = words.map((t) => { const s = document.createElement('span'); s.className = 'w'; s.textContent = t; statement.append(s, ' '); return s; });
    const update = () => {
      const r = statement.getBoundingClientRect(), p = Math.min(1, Math.max(0, (innerHeight * .85 - r.top) / (r.height + innerHeight * .3)));
      const k = Math.round(p * spans.length * 1.15); spans.forEach((s, i) => s.classList.toggle('on', i < k));
    };
    update(); addEventListener('scroll', update, { passive: true }); addEventListener('resize', update);
  }

  /* The footer rings open once, when they come into view */
  const rings = document.querySelector('.rings');
  if (rings) {
    if (calm || !('IntersectionObserver' in window)) rings.classList.add('in');
    else { const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) { rings.classList.add('in'); io.disconnect(); } }, { threshold: .25 }); io.observe(rings); }
  }
})();
