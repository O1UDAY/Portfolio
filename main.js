const $ = (id) => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const INK = 'var(--ink)', MOVE = 'var(--move)', WHITE = 'var(--white)', MARIGOLD = '#FFB800', PINK = '#FFC9D4', MINT = '#B4E3CC';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const narrow = matchMedia('(max-width: 860px)');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
try { sessionStorage.intro = 1; } catch {} // any page counts as the start of the visit, so the home page's name card only opens a session

function el(parent, tag, attrs = {}, text) {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (text != null) n.textContent = text;
  parent.appendChild(n);
  return n;
}
function seeded(s) { // small repeatable random generator
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function fit(canvas) {
  const r = canvas.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(r.width * d); canvas.height = Math.round(r.height * d);
  const c = canvas.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0);
  return { c, w: r.width, h: r.height };
}
// Drawing a chart in the first time it comes into view. Never replays when a slider redraws it.
const canDraw = !calm.matches && 'IntersectionObserver' in window;
function onFirstView(node, go, threshold = .5) {
  node.classList.add('waiting');
  // Half of the chart, or 40% of the screen when the chart is taller than that, has to be showing.
  const io = new IntersectionObserver((hits) => { if (hits.some((h) => h.isIntersecting && h.intersectionRect.height >= Math.min(h.boundingClientRect.height * threshold, innerHeight * .4))) { io.disconnect(); node.classList.remove('waiting'); go(); } }, { threshold: Array.from({ length: 11 }, (_, i) => i / 10) });
  io.observe(node);
}
function strokeIn(path, delay = 0, ms = 1200) { // a line drawing itself from its first point to its last
  const len = path.getTotalLength();
  path.animate([{ strokeDasharray: len, strokeDashoffset: len }, { strokeDasharray: len, strokeDashoffset: 0 }], { duration: ms, delay, easing: 'cubic-bezier(.5, 0, .2, 1)', fill: 'backwards' });
}
function wipeIn(shape, delay = 0, ms = 900) { // a dotted outline, which cannot be dashed in, is uncovered left to right
  shape.animate([{ clipPath: 'inset(-4px 100% -4px -4px)' }, { clipPath: 'inset(-4px -4px -4px -4px)' }], { duration: ms, delay, easing: 'cubic-bezier(.5, 0, .2, 1)', fill: 'backwards' });
}
function svgPoint(svg, e) {
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  return [p.x, p.y];
}
function handle(svg, label, onDrag, onKey) {
  const g = el(svg, 'g', { class: 'handle', tabindex: 0, role: 'slider', 'aria-label': label });
  el(g, 'circle', { r: 34, fill: 'transparent' });
  el(g, 'circle', { class: 'halo', r: 21, fill: WHITE });
  el(g, 'circle', { r: 16, fill: MOVE });
  g.addEventListener('pointerdown', (e) => { e.preventDefault(); g.focus({ focusVisible: false }); g.setPointerCapture(e.pointerId); });
  g.addEventListener('pointermove', (e) => { if (g.hasPointerCapture(e.pointerId)) onDrag(...svgPoint(svg, e)); });
  g.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (d) { e.preventDefault(); onKey(...d); }
  });
  return g;
}

/* DICE-FER: identity and expression as independent parameters */
// head width, jaw, eye gap, eye size, nose, brow weight, hair height, hair sides
const PEOPLE = [[118, .74, 46, 10, 44, 8, 34, 30], [138, .9, 56, 13, 34, 12, 62, 96], [108, .6, 40, 11, 58, 7, 22, 190], [150, 1, 62, 9, 40, 16, 12, 18], [126, .68, 52, 15, 30, 10, 80, 150]];
// brow lift, brow tilt, eye open, mouth curve, mouth open, mouth width
const MOODS = [[0, 0, 1, 2, 0, 42], [8, -3, .75, 34, 16, 62], [26, -5, 1.6, 0, 48, 26], [-10, 15, .7, -16, 3, 46], [6, -15, .75, -24, 0, 40]];
const blend = (set, v) => { const i = Math.min(3, Math.floor(v)), t = v - i; return set[i].map((a, j) => lerp(a, set[i + 1][j], t)); };
function drawFace(svg, who, mood) {
  const p = blend(PEOPLE, who), m = blend(MOODS, mood), [W, jaw, gap, eye, nose, brow, hair, sides] = p, [lift, tilt, open, curve, gape, mw] = m;
  const X = 200, top = 78, chin = 400, mid = 215, J = W * jaw, ey = 208, my = 326;
  svg.textContent = '';
  const s = { fill: 'none', stroke: INK, 'stroke-width': 8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  // hair behind, then head, then fringe
  el(svg, 'path', { fill: INK, d: `M${X - W - 14} ${mid + sides}C${X - W - 34} ${mid - 60} ${X - W - 12} ${top - hair} ${X} ${top - hair}C${X + W + 12} ${top - hair} ${X + W + 34} ${mid - 60} ${X + W + 14} ${mid + sides}Z` });
  for (const d of [-1, 1]) el(svg, 'ellipse', { cx: X + d * (W + 2), cy: 222, rx: 15, ry: 25, fill: WHITE, stroke: INK, 'stroke-width': 8 });
  el(svg, 'path', { ...s, fill: WHITE, d: `M${X - W} ${mid}C${X - W} ${top - 10} ${X + W} ${top - 10} ${X + W} ${mid}C${X + W} ${mid + 80} ${X + J * .72} ${chin} ${X} ${chin}C${X - J * .72} ${chin} ${X - W} ${mid + 80} ${X - W} ${mid}Z` });
  el(svg, 'path', { fill: INK, d: `M${X - W} ${mid - 22}C${X - W} ${top - 14} ${X + W} ${top - 14} ${X + W} ${mid - 22}C${X + W * .75} ${top + 48} ${X + W * .2} ${top + 46} ${X - W * .25} ${top + 34}C${X - W * .6} ${top + 60} ${X - W * .85} ${mid - 70} ${X - W} ${mid - 22}Z` });
  for (const d of [-1, 1]) {
    const cx = X + d * gap;
    el(svg, 'ellipse', { cx, cy: ey, rx: eye, ry: Math.max(2.5, eye * open), fill: INK });
    const by = ey - 34 - lift;
    el(svg, 'path', { ...s, 'stroke-width': brow, d: `M${cx - d * 24} ${by + tilt}Q${cx} ${by - 9} ${cx + d * 26} ${by - tilt * .4}` });
  }
  el(svg, 'path', { ...s, 'stroke-width': 7, d: `M${X + 3} ${ey + 14}Q${X + 22} ${ey + 14 + nose} ${X - 6} ${ey + 18 + nose}` });
  el(svg, 'path', { ...s, fill: gape > 2 ? INK : 'none', d: `M${X - mw} ${my - curve * .5}Q${X} ${my + curve * .9 - gape * .7} ${X + mw} ${my - curve * .5}Q${X} ${my + curve * .9 + gape * 1.3} ${X - mw} ${my - curve * .5}Z` });
  return [p, m];
}
if ($('face')) (() => {
  const names = ['neutral', 'happy', 'surprised', 'angry', 'sad'], who = $('who'), mood = $('mood');
  const bars = (id, k) => Array.from({ length: k }, () => $(id).appendChild(document.createElement('i')));
  const bw = bars('code-who', 8), bm = bars('code-mood', 6);
  const level = (set, row) => row.map((v, j) => { const c = set.map((r) => r[j]), lo = Math.min(...c), hi = Math.max(...c); return .08 + .92 * (v - lo) / (hi - lo); });
  function draw() {
    const [p, m] = drawFace($('face'), +who.value, +mood.value), name = names[Math.round(+mood.value)];
    level(PEOPLE, p).forEach((v, i) => bw[i].style.transform = `scaleY(${v})`);
    level(MOODS, m).forEach((v, i) => bm[i].style.transform = `scaleY(${v})`);
    $('mood-name').textContent = name; mood.setAttribute('aria-valuetext', name); who.setAttribute('aria-valuetext', `person ${Math.round(+who.value) + 1} of 5`);
  }
  who.addEventListener('input', draw); mood.addEventListener('input', draw); draw();
})();

/* GridLock: five forecasts combined by ridge regression, then blended with recent readings.
   The demand here is invented; the fitting and the score are computed live. */
if ($('stack')) (() => {
  const svg = $('stack'), share = $('recent'), boxes = [...document.querySelectorAll('[name=model]')], N = 96;
  function day(seed, drift) {
    const r = seeded(seed), g = () => r() + r() + r() + r() - 2, bump = (h, c, w) => Math.exp(-((h - c) ** 2) / w);
    const truth = [], wave = boxes.map(() => [r() * 6.3, r() * 6.3]); let a = 0;
    for (let i = 0; i < N; i++) { const h = i / 4; a = .8 * a + .022 * g(); truth.push(.14 + .5 * bump(h, 9, 5) + .62 * bump(h, 18.5, 8) + .2 * bump(h, 13.5, 9) + a); }
    // Each model is wrong in its own way; the last one, the LSTM, is the weakest.
    const off = [[.05, .045], [.06, .05], [.06, .055], [.075, .06], [.1, .08]];
    const models = off.map(([slow, fast], m) => truth.map((v, i) => v - drift + slow * Math.sin(i / (6 + m * 1.7) + wave[m][0]) + fast * g() * .8 + (m === 4 ? .04 * Math.sin(i / 3 + wave[m][1]) : 0)));
    return { truth, models };
  }
  const past = day(11, 0), today = day(23, .045);
  function ridge(X, y, alpha) { // solves (XᵀX + αI)w = Xᵀy
    const n = X.length, A = X.map((p, i) => [...X.map((q, j) => p.reduce((s, v, t) => s + v * q[t], 0) + (i === j ? alpha : 0)), p.reduce((s, v, t) => s + v * y[t], 0)]);
    for (let i = 0; i < n; i++) { const d = A[i][i]; for (let j = i; j <= n; j++) A[i][j] /= d; for (let k = 0; k < n; k++) if (k !== i) { const f = A[k][i]; for (let j = i; j <= n; j++) A[k][j] -= f * A[i][j]; } }
    return A.map((row) => row[n]);
  }
  const r2 = (y, p) => { const m = y.reduce((a, b) => a + b) / y.length; return 1 - y.reduce((s, v, i) => s + (v - p[i]) ** 2, 0) / y.reduce((s, v) => s + (v - m) ** 2, 0); };
  const recent = today.truth.map((v, i, a) => { const s = a.slice(Math.max(0, i - 4), i); return s.length ? s.reduce((p, q) => p + q) / s.length : null; });
  function draw() {
    const on = boxes.map((b, i) => (b.checked ? i : -1)).filter((i) => i >= 0), w = share.value / 100;
    const W = narrow.matches ? 420 : 1000, H = 380, X = (i) => i / (N - 1) * (W - 20) + 10, Y = (v) => H - 40 - v * 350;
    const path = (p) => p.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
    svg.textContent = ''; svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    el(svg, 'path', { d: `M0 ${H - 34}H${W}`, stroke: INK, 'stroke-width': 3 });
    for (let h = 0; h < 24; h += narrow.matches ? 6 : 3) el(svg, 'text', { x: X(h * 4), y: H - 8, fill: INK, 'font-size': 18, 'font-weight': 600, 'text-anchor': h ? 'middle' : 'start' }, `${h}:00`);
    on.forEach((m) => el(svg, 'path', { d: path(today.models[m]), fill: 'none', stroke: PINK, 'stroke-width': 3, class: 'trace' }));
    const k = on.length ? ridge(on.map((m) => past.models[m]), past.truth, .3) : [];
    const pred = today.truth.map((_, i) => { const p = on.reduce((s, m, j) => s + k[j] * today.models[m][i], 0); return recent[i] == null ? p : (1 - w) * p + w * recent[i]; });
    if (on.length) el(svg, 'path', { d: path(pred), fill: 'none', stroke: INK, 'stroke-width': 6, 'stroke-linejoin': 'round', class: 'trace' });
    today.truth.forEach((v, i) => { if (!narrow.matches || i % 2 === 0) el(svg, 'circle', { cx: X(i), cy: Y(v), r: 5, fill: MARIGOLD, stroke: INK, 'stroke-width': 1.5 }); });
    $('recent-v').textContent = `${share.value}%`;
    $('stack-score').textContent = on.length ? (100 * r2(today.truth, pred)).toFixed(1) : 'None';
  }
  boxes.forEach((b) => b.addEventListener('change', draw)); share.addEventListener('input', draw); narrow.addEventListener('change', draw); draw();
  if (canDraw) onFirstView(svg, () => svg.querySelectorAll('.trace').forEach((p, i, all) => strokeIn(p, p === all[all.length - 1] ? 450 : i * 90, 1300)));
})();

/* FRIDAY: price, volume and mix */
if ($('pvm')) (() => {
  const svg = $('pvm'), base = [[30, 24], [40, 12]], now = [[21, 22], [44, 12]], ux = 8, uy = 10.5;
  let ox, oy, g, grips;
  function build() {
  // Side by side on wide screens, stacked on phones so the corners stay easy to grab.
  const small = narrow.matches; ox = small ? [10, 10] : [10, 530]; oy = small ? [350, 690] : [350, 350];
  svg.textContent = ''; svg.setAttribute('viewBox', small ? '0 60 480 680' : '0 0 1000 400');
  g = [0, 1].map((i) => {
    el(svg, 'path', { d: `M${ox[i]} ${oy[i]}h450`, stroke: INK, 'stroke-width': 3 });
    el(svg, 'text', { x: ox[i], y: oy[i] + 34, fill: INK, 'font-size': 22, 'font-weight': 600 }, i ? 'Cheaper product' : 'Premium product');
    const r = el(svg, 'rect', { x: ox[i], fill: i ? PINK : MARIGOLD });
    el(svg, 'rect', { x: ox[i], y: oy[i] - base[i][1] * uy, width: base[i][0] * ux, height: base[i][1] * uy, fill: 'none', stroke: INK, 'stroke-width': 3, 'stroke-dasharray': '3 8', 'stroke-linecap': 'round', class: 'trace' });
    const t = el(svg, 'text', { x: ox[i] + 14, class: 'on-bar', fill: INK, stroke: i ? PINK : MARIGOLD, 'stroke-width': 0, 'font-size': 22, 'font-weight': 600 });
    return { r, t };
  });
  const set = (i, q, p) => { now[i] = [clamp(Math.round(q), 8, 52), clamp(Math.round(p), 5, 31)]; draw(); };
  grips = [0, 1].map((i) => handle(svg, i ? 'Cheaper product' : 'Premium product', (x, y) => set(i, (x - ox[i]) / ux, (oy[i] - y) / uy), (dx, dy) => set(i, now[i][0] + dx, now[i][1] + dy)));
  }
  const pct = (v) => `${Math.round(v * 1000) / 10 > 0 ? '+' : ''}${(v * 100 || 0).toFixed(1).replace('-', '−').replace('−0.0', '0.0')}%`;
  function draw() {
    const R0 = base.reduce((a, [q, p]) => a + q * p, 0), Q0 = base[0][0] + base[1][0], Q1 = now[0][0] + now[1][0];
    const vol = (Q1 - Q0) * R0 / Q0, price = now.reduce((a, [q, p], i) => a + q * (p - base[i][1]), 0), mix = now.reduce((a, [q], i) => a + q * base[i][1], 0) - Q1 * R0 / Q0;
    g.forEach(({ r, t }, i) => {
      const [q, p] = now[i]; r.setAttribute('y', oy[i] - p * uy); r.setAttribute('width', q * ux); r.setAttribute('height', p * uy);
      t.setAttribute('y', oy[i] - 16); t.textContent = q > 17 ? `${q} sold at ₹${p}` : `${q} at ₹${p}`;
      grips[i].setAttribute('transform', `translate(${ox[i] + q * ux} ${oy[i] - p * uy})`);
      grips[i].setAttribute('aria-valuenow', q); grips[i].setAttribute('aria-valuemin', 8); grips[i].setAttribute('aria-valuemax', 52); grips[i].setAttribute('aria-valuetext', `${q} sold at ${p} rupees`);
    });
    $('r-total').textContent = pct((vol + price + mix) / R0);
    [['vol', vol], ['price', price], ['mix', mix]].forEach(([k, v]) => { $('r-' + k).textContent = pct(v / R0); $('b-' + k).style.transform = `scaleX(${clamp(v / R0 * 2, -1, 1)})`; });
  }
  build(); draw();
  narrow.addEventListener('change', () => { build(); draw(); });
  if (canDraw) onFirstView(svg, () => svg.querySelectorAll('.trace').forEach((r, i) => wipeIn(r, i * 250)));
})();

/* QuantWeb: a moving average crossover, backtested live */
if ($('market')) (() => {
  const INK = '#24102B', MOVE = '#1D3BFF', WHITE = '#FFFFFF'; // a canvas needs plain colours
  const canvas = $('market'), N = 250; let view, price = [], seed = 11, prev = null, reveal = canDraw ? 0 : 1; // how much of the chart is showing, 0 to 1
  function fresh() { const r = seeded(seed++); let v = 100, drift = 0; price = []; for (let i = 0; i < N; i++) { if (i % 45 === 0) drift = (r() - .47) * 1.9; v = clamp(v + drift + (r() - .5) * 5, 45, 175); price.push(v); } run(); }
  const avg = (k) => { let s = 0; return price.map((v, i) => { s += v; if (i >= k) s -= price[i - k]; return i >= k - 1 ? s / k : null; }); };
  const Y = (v) => view.h * (.92 - (v - 35) / 150 * .84), X = (i) => i / (N - 1) * view.w;
  const pct = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v * 100).toFixed(0)}%`;
  function run() {
    const f = +$('fast').value, s = +$('slow').value, a = avg(f), b = avg(s); $('fast-v').value = f; $('slow-v').value = s;
    // Yesterday's averages decide today's position, so the strategy never sees the future.
    const side = price.map((_, i) => i && b[i - 1] != null ? Math.sign(a[i - 1] - b[i - 1]) : 0), ret = []; let eq = 1, peak = 1, dd = 0;
    for (let i = 1; i < N; i++) { const r = side[i] * (price[i] / price[i - 1] - 1); ret.push(r); eq *= 1 + r; peak = Math.max(peak, eq); dd = Math.min(dd, eq / peak - 1); }
    const mean = ret.reduce((x, y) => x + y, 0) / ret.length, sd = Math.sqrt(ret.reduce((x, y) => x + (y - mean) ** 2, 0) / (ret.length - 1));
    $('s-ret').textContent = pct(eq - 1); $('s-hold').textContent = pct(price[N - 1] / price[0] - 1); $('s-sharpe').textContent = (sd ? mean / sd * Math.sqrt(252) : 0).toFixed(2).replace('-', '−'); $('s-dd').textContent = pct(dd);
    const { c, w, h } = view; c.clearRect(0, 0, w, h); c.lineJoin = c.lineCap = 'round';
    c.save(); c.beginPath(); c.rect(0, 0, w * reveal + 1, h); c.clip();
    // Filled below the price while long, above it while short.
    for (let i = 1; i < N; i++) if (side[i]) { const from = i - 1, way = side[i], e = way > 0 ? h : 0; while (side[i + 1] === way) i++; c.fillStyle = way > 0 ? MINT : PINK; c.beginPath(); c.moveTo(X(from), e); for (let j = from; j <= i; j++) c.lineTo(X(j), Y(price[j])); c.lineTo(X(i), e); c.fill(); }
    const path = (d, col, wd) => { c.strokeStyle = col; c.lineWidth = wd; c.beginPath(); let on = false; d.forEach((v, i) => { if (v == null) return; on ? c.lineTo(X(i), Y(v)) : c.moveTo(X(i), Y(v)); on = true; }); c.stroke(); };
    path(price, WHITE, 11); path(price, MOVE, 6);
    const tag = (str, y, col) => { c.fillStyle = INK; c.font = '600 18px "Anek Latin", sans-serif'; const need = Math.ceil((c.measureText(str).width + 26) / w * N), i = side.findIndex((_, j) => j + need < N && side.slice(j, j + need).every((v) => v === col)); if (i < 0) return; c.fillText(str, X(i) + 12, y); };
    tag('Holding', h - 18, 1); tag('Short', 30, -1);
    c.restore();
  }
  function put(e) {
    reveal = 1;
    const i = clamp(Math.round(e.offsetX / view.w * (N - 1)), 0, N - 1), v = clamp(35 + (.92 - e.offsetY / view.h) / .84 * 150, 38, 185), [j, u] = prev || [i, v];
    const lo = Math.min(i, j), hi = Math.max(i, j); for (let k = lo; k <= hi; k++) price[k] = hi === lo ? v : lerp(i < j ? v : u, i < j ? u : v, (k - lo) / (hi - lo));
    prev = [i, v]; run();
  }
  canvas.addEventListener('pointerdown', (e) => { prev = null; canvas.setPointerCapture(e.pointerId); put(e); });
  canvas.addEventListener('pointermove', (e) => { if (canvas.hasPointerCapture(e.pointerId)) put(e); });
  $('fast').addEventListener('input', () => { reveal = 1; run(); }); $('slow').addEventListener('input', () => { reveal = 1; run(); }); $('new-price').addEventListener('click', () => { reveal = 1; fresh(); });
  view = fit(canvas); fresh();
  if (canDraw) onFirstView(canvas, () => {
    const t0 = performance.now(), ease = (t) => 1 - (1 - t) ** 3;
    const step = (now) => { if (reveal >= 1) return; reveal = Math.min(1, ease((now - t0) / 1800)); run(); if (reveal < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }, .4);
  new ResizeObserver(() => { view = fit(canvas); run(); }).observe(canvas);
  document.fonts.ready.then(run);
})();

/* NeuroPredict: SMOTE */
if ($('dots')) (() => {
  const svg = $('dots'), r = seeded(5), synth = $('synth');
  const blob = (n, x, y, sx, sy, gap) => { const o = []; let tries = 0; while (o.length < n && tries++ < 9000) { const a = r() * 6.283, d = Math.sqrt(-2 * Math.log(r() + 1e-9)), p = [x + Math.cos(a) * d * sx, y + Math.sin(a) * d * sy]; if (p[0] > 14 && p[0] < 506 && p[1] > 14 && p[1] < 466 && o.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > gap)) o.push(p); } return o; };
  const many = blob(64, 185, 280, 105, 115, 25), few = blob(16, 385, 150, 72, 78, 36);
  const extra = Array.from({ length: 48 }, (_, i) => { const a = few[i % 16], near = [...few].sort((p, q) => Math.hypot(p[0] - a[0], p[1] - a[1]) - Math.hypot(q[0] - a[0], q[1] - a[1])).slice(1, 4), b = near[Math.floor(r() * 3)], t = .2 + r() * .6; return { a, b, p: [lerp(a[0], b[0], t), lerp(a[1], b[1], t)] }; });
  many.forEach(([cx, cy]) => el(svg, 'circle', { cx, cy, r: 9, fill: MINT, stroke: INK, 'stroke-width': 2 }));
  const made = extra.map(({ a, b }) => el(svg, 'path', { d: `M${a}L${b}`, stroke: INK, 'stroke-width': 1.5, class: 'trace' }));
  const rings = extra.map(({ p }) => el(svg, 'circle', { cx: p[0], cy: p[1], r: 7, fill: WHITE, stroke: INK, 'stroke-width': 3 }));
  few.forEach(([cx, cy]) => el(svg, 'circle', { cx, cy, r: 10, fill: INK }));
  function draw() { const n = +synth.value; made.forEach((m, i) => m.style.display = i < n ? '' : 'none'); rings.forEach((m, i) => m.style.display = i < n ? '' : 'none'); $('synth-v').value = n === 48 ? '480, now balanced' : n * 10; }
  synth.addEventListener('input', draw); draw();
  if (canDraw) onFirstView(svg, () => made.forEach((m, i) => { if (m.style.display !== 'none') strokeIn(m, i * 40, 700); }), .45);
})();

/* DICE-FER: how often each expression was caught, from the project report */
if ($('recall')) (() => {
  const data = {
    raf: [['Happiness', .923], ['Neutral', .871], ['Surprise', .83], ['Sadness', .77], ['Anger', .723], ['Fear', .549], ['Disgust', .446]],
    aff: [['Fear', .876], ['Contempt', .77], ['Surprise', .758], ['Neutral', .731], ['Happiness', .718], ['Anger', .657], ['Sadness', .656], ['Disgust', .609]],
  };
  const show = (k, first) => {
    const box = $('recall');
    box.innerHTML = data[k].map(([n, v], i) => `<div><span>${n}</span><i><b data-v="${v}" style="--i:${i};transform:scaleX(${canDraw ? 0 : v})"></b></i><output>${Math.round(v * 100)}%</output></div>`).join('');
    if (!canDraw) return;
    const grow = () => box.querySelectorAll('b').forEach((b) => { b.style.transform = `scaleX(${b.dataset.v})`; });
    if (first) onFirstView(box, () => requestAnimationFrame(grow), .4); else requestAnimationFrame(() => requestAnimationFrame(grow));
  };
  document.querySelectorAll('[name=set]').forEach((r) => r.addEventListener('change', () => show(r.value))); show('raf', true);
})();

/* FRIDAY: reject any number that was never calculated */
if ($('claim')) (() => {
  const facts = [19.2, 72.8, 18.4, 8.9, 28], box = $('claim'), say = $('verdict');
  function check() {
    const found = box.value.match(/\d[\d,]*(?:\.\d+)?%?/g) || [], bad = found.filter((n) => !facts.some((f) => Math.abs(f - parseFloat(n.replace(/,/g, ''))) <= .051));
    say.className = bad.length ? 'bad' : 'good';
    say.textContent = bad.length ? `Rejected. Nothing in the data gives ${bad.join(' or ')}.` : found.length ? 'Accepted. Every number was calculated.' : 'Accepted. There are no numbers to check.';
  }
  box.addEventListener('input', check); check();
})();

/* Suggestions: nothing is sent from this page, it hands over to email or GitHub */
document.querySelectorAll('form[data-project]').forEach((form) => {
  const note = form.querySelector('[role=status]'), idea = form.elements.idea, name = form.dataset.project, to = 'muday23@iitk.ac.in';
  const text = () => idea.value.trim() + (form.elements.from.value.trim() ? `\n\nFrom ${form.elements.from.value.trim()}` : '');
  const ready = () => { idea.setCustomValidity(idea.value.trim() ? '' : 'Write your suggestion first.'); return form.reportValidity(); };
  idea.addEventListener('input', () => idea.setCustomValidity(''));
  form.addEventListener('submit', (e) => {
    e.preventDefault(); if (!ready()) return;
    location.href = `mailto:${to}?subject=${encodeURIComponent('Suggestion for ' + name)}&body=${encodeURIComponent(text())}`;
    note.textContent = `Your email app should open now. If it does not, copy the suggestion and send it to ${to}.`;
  });
  form.querySelector('button[type=submit]').addEventListener('click', ready);
  form.querySelector('[data-copy]').addEventListener('click', async () => {
    if (!ready()) return;
    try { await navigator.clipboard.writeText(text()); note.textContent = `Copied. Send it to ${to}.`; } catch { idea.select(); note.textContent = `Copying was blocked. The text is selected, so copy it and send it to ${to}.`; }
  });
  form.querySelector('[data-issue]')?.addEventListener('click', () => {
    if (!ready()) return;
    window.open(`https://github.com/${form.dataset.repo}/issues/new?title=${encodeURIComponent('Suggestion: ' + idea.value.trim().split('\n')[0].slice(0, 60))}&body=${encodeURIComponent(text())}`, '_blank', 'noopener');
    note.textContent = 'GitHub opened in a new tab. Posting there is public and needs a GitHub account.';
  });
});

/* Photo: until photo.jpg exists, a drawn figure holds its place */
document.querySelectorAll('.pic img').forEach((img) => {
  const standIn = () => {
    const box = img.parentNode; img.remove();
    const svg = el(box, 'svg', { viewBox: '-60 -40 520 640', preserveAspectRatio: 'xMidYMin slice', 'aria-hidden': 'true' });
    el(svg, 'path', { d: 'M-40 620C-40 490 60 470 150 455V380H250V455C340 470 440 490 440 620Z', fill: WHITE, stroke: INK, 'stroke-width': 8 });
    drawFace(el(svg, 'g'), 0, .6);
    if (/^(localhost|127|$)/.test(location.hostname)) { const note = document.createElement('p'); note.textContent = 'Your photo goes here'; box.append(note); }
  };
  if (img.complete && !img.naturalWidth) standIn(); else img.addEventListener('error', standIn);
});

/* Things that play once when first reached: the tool blocks, the Studying cards (animation 1) and the result figures (animation 3) */
if (!calm.matches) {
  const reach = (targets, margin = '0px 0px -18% 0px') => {
    const watch = new IntersectionObserver((seen) => seen.forEach((e) => { if (e.isIntersecting) { watch.unobserve(e.target); e.target.classList.replace('waiting', 'landed'); } }), { rootMargin: margin });
    targets.forEach((t) => { t.classList.add('waiting'); watch.observe(t); });
  };
  const groups = [...document.querySelectorAll('.toolkit dl > div')];
  groups.forEach((group, n) => group.querySelectorAll('dd').forEach((b, i) => { b.style.setProperty('--i', i + (narrow.matches ? 0 : n % 3 * 3)); b.style.setProperty('--lean', `${((n * 5 + i) * 37) % 17 - 8}deg`); }));
  reach(groups);
  const cards = [...document.querySelectorAll('.studying li')];
  cards.forEach((card, i) => card.style.setProperty('--i', narrow.matches ? 0 : i));
  reach(cards, '0px 0px -12% 0px');
  const figures = [...document.querySelectorAll('.headline-results strong, .score strong')];
  figures.forEach((figure, i) => figure.style.setProperty('--i', i % 3));
  reach(figures);
}

/* Animation 4: split section headings into words so each can fill in as you scroll (needs scroll-linked animation) */
if (!calm.matches && CSS.supports('animation-timeline', 'view()')) {
  document.querySelectorAll('.roles h2, .toolkit h2, .studying h2, .part > h2, .suggest h2').forEach((h) => {
    if (h.children.length) return;
    const words = h.textContent.trim().split(/\s+/);
    h.textContent = '';
    words.forEach((word, i) => { const w = document.createElement('span'); w.className = 'w'; w.style.setProperty('--w', i); w.textContent = word; h.append(w, ' '); });
    h.classList.add('fill');
  });
}

/* Projects page: show the work for one role. The tiles slide to their new places. */
const filter = document.querySelector('.filter');
if (filter) {
  const grid = document.querySelector('.tiles'), tiles = [...grid.querySelectorAll('.tile')], count = filter.querySelector('.filter-count');
  const apply = (role) => {
    const shown = tiles.filter((t) => { const on = role === 'all' || t.dataset.role === role; t.hidden = !on; return on; }).length;
    grid.classList.toggle('filtered', role !== 'all'); grid.classList.toggle('solo', shown === 1);
    filter.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.role === role));
    count.textContent = role === 'all' ? '' : `Showing ${shown} of ${tiles.length}`;
  };
  filter.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.getAttribute('aria-pressed') === 'true') return;
    if (!calm.matches && document.startViewTransition) document.startViewTransition(() => apply(b.dataset.role)); else apply(b.dataset.role);
  });
}

/* Depth: raised blocks tilt towards the pointer, and the big name leans away from it */
if (!calm.matches && matchMedia('(hover: hover)').matches) {
  document.querySelectorAll('.lift').forEach((b) => {
    b.addEventListener('pointermove', (e) => { b.classList.add('tilt'); const r = b.getBoundingClientRect(), k = Math.min(1, 420 / r.width); b.style.setProperty('--ry', `${clamp((e.clientX - r.left) / r.width - .5, -.5, .5) * 14 * k}deg`); b.style.setProperty('--rx', `${clamp(.5 - (e.clientY - r.top) / r.height, -.5, .5) * 10 * k}deg`); });
    b.addEventListener('pointerleave', () => { b.classList.remove('tilt'); b.style.removeProperty('--rx'); b.style.removeProperty('--ry'); });
  });
  const name = document.querySelector('.hero h1');
  if (name) document.querySelector('.hero').addEventListener('pointermove', (e) => { name.style.setProperty('--x', (1 - 2 * e.clientX / innerWidth).toFixed(2)); });
}

/* Animation 14: the Projects ring only turns while it is on screen */
(() => {
  const fan = document.querySelector('.fan');
  if (fan && 'IntersectionObserver' in window) new IntersectionObserver(([e]) => fan.classList.toggle('away', !e.isIntersecting)).observe(fan);
})();

/* Animations 15 to 17 are for a mouse or trackpad. Touch screens and visitors who turn animations off get none of them. */
if (!calm.matches && matchMedia('(hover: hover) and (pointer: fine)').matches) {
  /* Animation 15: the raised edges swing away from the pointer, as if it were a lamp. Without a pointer the edge sits at the lower right as before. */
  document.querySelectorAll('.lift, .toolkit dd').forEach((b) => {
    b.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = b.getBoundingClientRect(), dx = (r.left + r.width / 2 - e.clientX) / (r.width / 2), dy = (r.top + r.height / 2 - e.clientY) / (r.height / 2), len = Math.hypot(dx, dy);
      const ux = len < .15 ? .7071 : dx / len, uy = len < .15 ? .7071 : dy / len;
      b.style.setProperty('--ex', (ux * 1.4142).toFixed(2)); b.style.setProperty('--ey', (uy * 1.4142).toFixed(2));
    }, { passive: true });
    b.addEventListener('pointerleave', () => { b.style.removeProperty('--ex'); b.style.removeProperty('--ey'); });
  });

  /* Animation 16: the pill buttons (the two links under the name, the role filter) lean a little towards the pointer */
  (() => {
    const mags = [...document.querySelectorAll('.hero-links a, .filter button')];
    if (!mags.length) return;
    mags.forEach((m) => m.classList.add('magnet'));
    let px = 0, py = 0, frame = 0;
    const reset = () => mags.forEach((m) => { m.style.translate = ''; });
    const go = () => {
      frame = 0;
      for (const m of mags) {
        const r = m.getBoundingClientRect(), dx = px - (r.left + r.width / 2), dy = py - (r.top + r.height / 2);
        if (Math.hypot(dx, dy) < Math.max(r.width, r.height) / 2 + 70) m.style.translate = `${clamp(dx * .3, -12, 12).toFixed(1)}px ${clamp(dy * .3, -12, 12).toFixed(1)}px`;
        else if (m.style.translate) m.style.translate = '';
      }
    };
    document.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; px = e.clientX; py = e.clientY; if (!frame) frame = requestAnimationFrame(go); }, { passive: true });
    document.documentElement.addEventListener('pointerleave', reset);
  })();

  /* Animation 17: a menu link scrambles its letters for a moment when you point at it, then shows its real text again */
  document.querySelectorAll('.nav a').forEach((a) => {
    const text = a.textContent, steps = 12;
    let timer = 0;
    a.setAttribute('aria-label', text);
    const stop = () => { clearInterval(timer); timer = 0; a.textContent = text; a.style.removeProperty('width'); a.classList.remove('scramble'); };
    a.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || timer) return;
      a.style.width = `${a.getBoundingClientRect().width}px`; a.classList.add('scramble');
      let i = 0;
      timer = setInterval(() => {
        i++;
        const fixed = Math.floor(text.length * i / steps);
        a.textContent = [...text].map((ch, k) => { if (ch === ' ' || k < fixed) return ch; const l = 'abcdefghijklmnopqrstuvwxyz'[Math.random() * 26 | 0]; return ch === ch.toUpperCase() ? l.toUpperCase() : l; }).join('');
        if (i >= steps) stop();
      }, 40);
    });
    a.addEventListener('pointerleave', stop);
  });
}

/* Dark mode: follows the visitor's device until they press the switch */
(() => {
  const root = document.documentElement, button = document.querySelector('.theme'), bar = document.querySelector('meta[name=theme-color]'), light = bar.content, device = matchMedia('(prefers-color-scheme: dark)');
  const saved = () => { try { return localStorage.theme; } catch { return null; } };
  const show = (dark) => { if (dark) root.dataset.theme = 'dark'; else delete root.dataset.theme; button.setAttribute('aria-pressed', dark); bar.content = dark ? '#150819' : light; };
  show(root.dataset.theme === 'dark');
  button.addEventListener('click', () => { const dark = root.dataset.theme !== 'dark'; try { localStorage.theme = dark ? 'dark' : 'light'; } catch {} show(dark); });
  device.addEventListener('change', () => { if (!saved()) show(device.matches); });
  addEventListener('storage', (e) => { if (e.key === 'theme') show(e.newValue ? e.newValue === 'dark' : device.matches); });
  addEventListener('pageshow', (e) => { if (e.persisted) show(saved() ? saved() === 'dark' : device.matches); });
})();
