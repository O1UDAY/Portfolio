/* Artwork for the projects page. Each tile plays when you point at it, focus it, or scroll to it on a phone. */
(() => {
  let host; // the block being drawn
  const svgIn = (k, box, fit = 'xMidYMid meet') => el(host.querySelector('.tile-art'), 'svg', { viewBox: box, preserveAspectRatio: fit });
  const ease = (t) => 1 - Math.pow(1 - t, 3);

  // Each scene is a function of time: draw(0) is the resting picture, and t runs in seconds while playing.
  const scenes = {
    dice() {
      const g = svgIn('dice', '40 -10 320 420');
      const stops = [[1, 1], [2.1, 2], [3, 3], [4, 1], [0, 4], [1, 1]];
      return (t) => { const n = stops.length - 1, p = (t / 1.1) % n, i = Math.floor(p), k = ease(Math.min(1, (p - i) * 2)); drawFace(g, lerp(stops[i][0], stops[i + 1][0], k), lerp(stops[i][1], stops[i + 1][1], k)); };
    },
    grid() {
      // A few city blocks from above. Cars take turns at the crossings, and a block turns yellow as its demand rises.
      const g = el(svgIn('grid', '0 0 400 400'), 'svg', { x: 5, y: 5, width: 390, height: 390, viewBox: '42 42 316 316' }), at = [68, 200, 332], roads = [134, 266];
      el(g, 'rect', { x: 5, y: 5, width: 390, height: 390, fill: INK });
      const blocks = at.flatMap((y, r) => at.map((x, c) => ({ f: el(g, 'rect', { x: x - 38, y: y - 38, width: 76, height: 76 }), k: r * 1.9 + c * 1.3 })));
      roads.forEach((p) => el(g, 'path', { d: `M5 ${p}H395M${p} 5V395`, stroke: WHITE, 'stroke-width': 3, 'stroke-dasharray': '9 11' }));
      roads.forEach((x) => roads.forEach((y) => el(g, 'rect', { x: x - 28, y: y - 28, width: 56, height: 56, fill: INK })));
      // [road, travels along x, direction, waiting places in use, colour]; traffic keeps to the left, as in India
      const lanes = [[0, 1, 1, [0, 1, 3], PINK], [0, 1, -1, [1, 2], MINT], [1, 1, 1, [2, 3], WHITE], [1, 1, -1, [0, 2, 3], PINK], [0, 0, 1, [1, 2], WHITE], [0, 0, -1, [0, 2], PINK], [1, 0, 1, [0, 3], MINT], [1, 0, -1, [1, 2, 3], WHITE]];
      const cars = lanes.flatMap(([road, across, way, slots, fill]) => slots.map((s) => {
        const n = el(g, 'g'); el(n, 'rect', { x: -22, y: -11, width: 44, height: 22, rx: 6, fill }); el(n, 'path', { d: 'M5 -7.5h7v15h-7zM-15 -7.5h5v15h-5z', fill: INK });
        return { n, across, way, s, side: roads[road] + (across ? -way : way) * 14 };
      }));
      const go = (t, wait) => { const p = t / 2.4 + wait, u = clamp((p - Math.floor(p)) * 2, 0, 1); return Math.floor(p) + u * u * (3 - 2 * u); };
      return (t) => {
        blocks.forEach(({ f, k }) => { const v = (.5 + .5 * Math.sin(k + t * .9)) ** 1.4; f.setAttribute('fill', `rgb(255 ${Math.round(lerp(250, 184, v))} ${Math.round(lerp(236, 0, v))})`); });
        cars.forEach(({ n, across, way, s, side }) => { const d = (s + go(t, across ? 0 : .5)) % 4 * 132 - 64, p = way > 0 ? d : 400 - d; n.setAttribute('transform', across ? `translate(${p} ${side})${way < 0 ? 'rotate(180)' : ''}` : `translate(${side} ${p})rotate(${way * 90})`); });
      };
    },
    friday() {
      const g = svgIn('friday', '0 0 480 300', 'xMidYMax meet'), base = [[130, 260], [200, 120]], ox = [10, 230];
      const r = ox.map((x, i) => el(g, 'rect', { x, fill: i ? PINK : MARIGOLD }));
      ox.forEach((x, i) => el(g, 'rect', { x, y: 290 - base[i][1], width: base[i][0], height: base[i][1], fill: 'none', stroke: INK, 'stroke-width': 3, 'stroke-dasharray': '3 8', 'stroke-linecap': 'round' }));
      el(g, 'path', { d: 'M0 290H480', stroke: INK, 'stroke-width': 4 });
      const dots = ox.map(() => el(g, 'circle', { r: 15, fill: MOVE, stroke: WHITE, 'stroke-width': 5 }));
      return (t) => { const s = .5 - .5 * Math.cos(t * 1.5), now = [[lerp(88, 124, s), lerp(215, 100, s)], [lerp(222, 150, s), lerp(120, 175, s)]]; now.forEach(([w, h], i) => { r[i].setAttribute('width', w); r[i].setAttribute('height', h); r[i].setAttribute('y', 290 - h); dots[i].setAttribute('cx', ox[i] + w); dots[i].setAttribute('cy', 290 - h); }); };
    },
    quant() {
      const g = svgIn('quant', '0 0 800 300', 'none'), N = 81, shade = el(g, 'g');
      const back = el(g, 'path', { fill: 'none', stroke: WHITE, 'stroke-width': 13, 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' }), line = el(g, 'path', { fill: 'none', stroke: MOVE, 'stroke-width': 7, 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' });
      const bands = Array.from({ length: 9 }, () => el(shade, 'path'));
      return (t) => {
        const y = Array.from({ length: N }, (_, i) => { const u = i + t * 9; return 150 - 62 * Math.sin(u / 9.5) - 22 * Math.sin(u / 4.1 + 1) - 7 * Math.sin(u * 1.7) - 5 * Math.sin(u * 2.9); }), X = (i) => i * 10;
        const up = y.map((_, i) => Math.cos((i + t * 9) / 9.5 - .25) > 0); let n = 0;
        bands.forEach((b) => b.setAttribute('d', ''));
        for (let i = 0; i < N - 1; i++) { const from = i, way = up[i]; while (i < N - 2 && up[i + 1] === way) i++; const b = bands[n++], to = i + 1; if (!b) break; let d = `M${X(from)} ${way ? 300 : 0}`; for (let j = from; j <= to; j++) d += `L${X(j)} ${y[j]}`; b.setAttribute('d', `${d}L${X(to)} ${way ? 300 : 0}Z`); b.setAttribute('fill', way ? MINT : PINK); }
        const d = y.map((v, i) => `${i ? 'L' : 'M'}${X(i)} ${v}`).join(''); back.setAttribute('d', d); line.setAttribute('d', d);
      };
    },
    neuro() {
      const g = svgIn('neuro', '0 0 700 340'), q = 10, row = 34;
      // Ten questions, answered yes or no, over and over.
      const cells = Array.from({ length: 5 * q }, (_, i) => { const x = 40 + (i % q) * 69, y = 36 + Math.floor(i / q) * 67; return [el(g, 'circle', { cx: x, cy: y, r: 25, fill: 'none', stroke: INK, 'stroke-width': 6 }), el(g, 'circle', { cx: x, cy: y, r: 25, fill: INK })]; });
      return (t) => cells.forEach(([, f], i) => { const r = seeded(i * 97 + Math.floor(t * 1.4 + (i % q) * .1) * 13 + 4)(); f.setAttribute('r', r > .55 ? 25 : 0); });
    },
  };

  const touch = matchMedia('(hover: none)').matches;
  for (host of document.querySelectorAll('[data-tile]')) {
    const tile = host, draw = scenes[tile.dataset.tile](); let t = 0, last = 0, on = false;
    draw(0);
    const tick = (now) => { if (!on) return; t += clamp(now - last, 0, 50) / 1000; last = now; draw(t); requestAnimationFrame(tick); };
    const play = () => { if (on || calm.matches) return; on = true; last = performance.now(); requestAnimationFrame(tick); }, stop = () => { on = false; };
    tile.addEventListener('focus', play); tile.addEventListener('blur', stop);
    if (touch) new IntersectionObserver(([e]) => (e.isIntersecting ? play() : stop()), { rootMargin: '-35% 0px -35% 0px' }).observe(tile);
    else { tile.addEventListener('pointerenter', play); tile.addEventListener('pointerleave', stop); }
  }
})();
