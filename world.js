/* The 3D world on the home page: a scale-model city on a table, one district for each project.
   Everything is built in code. Buildings have windows (drawn in the shader, so every wall of every building gets them),
   stepped towers, roofs, water tanks and aerials. Between them run painted roads with traffic, and trees.
   The camera flies between the districts as the page scrolls. */
import * as T from './vendor/three.min.js';

const COL = { marigold: 0xFFB800, pink: 0xFFC9D4, mint: 0xB4E3CC, white: 0xFFFFFF, grey: 0xE9E4EC, mid: 0xB9AEC2 };
const THEME = {
  light: { board: 0xEFE9F2, slab: 0xE6E0EA, ink: 0x24102B, line: 0x24102B, ground: '#E4DEE8', walk: '#F4F0F6', road: '#6B5C76', dash: '#F4F0F6' },
  dark: { board: 0x1C0F24, slab: 0x2A1832, ink: 0x0E0412, line: 0xF5EEF7, ground: '#2A1832', walk: '#3A2447', road: '#150A1A', dash: '#9C86A8' },
};
const rand = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ease = (t) => t * t * (3 - 2 * t);
const out = (t) => 1 - Math.pow(1 - t, 3);
const back = (t) => { const c = 1.5; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const mix = (a, b, t) => a + (b - a) * t;
const TW = 112, TD = 86, PITCH = 6; // the table, and the spacing of city blocks

export function start(canvas, { stops }) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(34, 1, 1, 500);
  let theme = THEME.light;
  scene.background = new T.Color(theme.board);
  scene.fog = new T.Fog(theme.board, 130, 280);

  const hemi = new T.HemisphereLight(0xffffff, 0xcdbfd6, 1.0);
  scene.add(hemi);
  const sun = new T.DirectionalLight(0xffffff, 1.95);
  sun.position.set(-34, 60, 34);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -72, right: 72, top: 62, bottom: -62, near: 10, far: 190 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
  scene.add(sun);

  /* Buildings: one material whose shader paints windows on any wall, by world position. At night some windows glow. */
  const night = { value: 0 };
  const cityMat = (hex) => {
    const m = new T.MeshStandardMaterial({ color: hex, roughness: .86, metalness: 0 });
    m.onBeforeCompile = (s) => {
      s.uniforms.uNight = night;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying float vWall;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec4 wp4 = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wp4 = instanceMatrix * wp4;
          #endif
          vWP = (modelMatrix * wp4).xyz;
          vWall = 1.0 - step(.5, abs(normal.y));`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform float uNight; varying vec3 vWP; varying float vWall;
          float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float winLit = 0.0;
          if (vWall > .5 && vWP.y > 1.15) {
            vec2 g = vec2((vWP.x + vWP.z) * .62, vWP.y * .52);
            vec2 id = floor(g); vec2 f = fract(g);
            float w = step(.2, f.x) * step(f.x, .8) * step(.2, f.y) * step(f.y, .74);
            vec3 glass = mix(vec3(.30, .42, .56), vec3(.58, .72, .84), f.y);
            diffuseColor.rgb = mix(diffuseColor.rgb, glass, w * .92);
            float band = step(.9, f.y) * .12;
            diffuseColor.rgb -= band;
            winLit = w * step(.7, h21(id));
          }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += vec3(1., .78, .42) * winLit * uNight * 1.1;`);
    };
    m.customProgramCacheKey = () => 'cityWindows';
    return m;
  };
  const flat = (hex) => new T.MeshStandardMaterial({ color: hex, roughness: .9, metalness: 0 });

  const mats = {};
  const mat = (k) => mats[k] || (mats[k] = k === 'ink' ? flat(theme.ink) : cityMat(COL[k]));
  const unit = new T.BoxGeometry(1, 1, 1);
  const roofGeo = new T.CylinderGeometry(0, Math.SQRT1_2, 1, 4, 1); roofGeo.rotateY(Math.PI / 4);
  const tankGeo = new T.CylinderGeometry(.5, .5, 1, 10, 1);
  const coneGeo = new T.CylinderGeometry(0, 1, 1, 7, 1);

  const box = (parent, k, x, y, z, w, h, d, shadow = true) => {
    const m = new T.Mesh(unit, mat(k));
    m.scale.set(w, h, d); m.position.set(x, y + h / 2, z); m.castShadow = shadow; m.receiveShadow = true;
    parent.add(m); return m;
  };
  const plain = (parent, hex, x, y, z, w, h, d) => {
    const m = new T.Mesh(unit, flat(hex));
    m.scale.set(w, h, d); m.position.set(x, y + h / 2, z); m.castShadow = true; m.receiveShadow = true;
    parent.add(m); return m;
  };
  /* A whole building for the hand-built districts: tiers, a roof edge, and sometimes a tank and an aerial. */
  const building = (parent, k, x, y, z, w, h, d, R) => {
    box(parent, k, x, y, z, w, h, d);
    let top = y + h, tw = w, td = d;
    if (h > 3 && R() < .65) { tw = w * .66; td = d * .66; const h2 = Math.max(.9, h * .32); box(parent, k, x, top, z, tw, h2, td); top += h2; }
    plain(parent, 0x8F849A, x, top, z, tw + .22, .22, td + .22);
    if (R() < .4) { const t = new T.Mesh(tankGeo, flat(0xAFA3B7)); t.scale.set(.9, .9, .9); t.position.set(x + tw * .18, top + .22 + .45, z - td * .15); t.castShadow = true; parent.add(t); }
    if (h > 5 && R() < .5) plain(parent, 0x5B4B66, x - tw * .2, top, z + td * .1, .12, 2.2, .12);
  };

  /* The table: a slab with the road map painted on top */
  const mapCanvas = document.createElement('canvas'); mapCanvas.width = 2048; mapCanvas.height = Math.round(2048 * TD / TW);
  const px = (x) => (x + TW / 2) / TW * mapCanvas.width, pz = (z) => (z + TD / 2) / TD * mapCanvas.height;
  const roadXs = [], roadZs = [];
  for (let x = -48; x < TW / 2; x += PITCH) roadXs.push(x);
  for (let z = -36; z < TD / 2; z += PITCH) roadZs.push(z);
  const drawMap = () => {
    const g = mapCanvas.getContext('2d'), W = mapCanvas.width, H = mapCanvas.height, k = W / TW;
    g.fillStyle = theme.ground; g.fillRect(0, 0, W, H);
    const line = (a, b, c, d, w, col, dash) => { g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash || []); g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); };
    roadXs.forEach((x) => line(px(x), 0, px(x), H, 2.9 * k, theme.walk));
    roadZs.forEach((z) => line(0, pz(z), W, pz(z), 2.9 * k, theme.walk));
    roadXs.forEach((x) => line(px(x), 0, px(x), H, 2.0 * k, theme.road));
    roadZs.forEach((z) => line(0, pz(z), W, pz(z), 2.0 * k, theme.road));
    roadXs.forEach((x) => line(px(x), 0, px(x), H, .08 * k, theme.dash, [.9 * k, .8 * k]));
    roadZs.forEach((z) => line(0, pz(z), W, pz(z), .08 * k, theme.dash, [.9 * k, .8 * k]));
    g.setLineDash([]); g.strokeStyle = theme.road; g.lineWidth = .5 * k; g.strokeRect(0, 0, W, H);
  };
  drawMap();
  const mapTex = new T.CanvasTexture(mapCanvas); mapTex.colorSpace = T.SRGBColorSpace; mapTex.anisotropy = 8;
  const slab = new T.Mesh(unit, new T.MeshStandardMaterial({ color: theme.slab, roughness: .95 }));
  slab.scale.set(TW, 1.4, TD); slab.position.set(0, -.72, 0); slab.receiveShadow = true; slab.castShadow = true; scene.add(slab);
  const top = new T.Mesh(new T.PlaneGeometry(TW, TD), new T.MeshStandardMaterial({ map: mapTex, roughness: .95 }));
  top.rotation.x = -Math.PI / 2; top.position.y = 0.002; top.receiveShadow = true; scene.add(top);
  const floor = new T.Mesh(new T.PlaneGeometry(900, 900), new T.MeshStandardMaterial({ color: theme.board, roughness: 1 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -1.42; floor.receiveShadow = true; scene.add(floor);

  /* Districts */
  const at = { dice: [-22, -12], grid: [8, -22], neuro: [36, -8], friday: [34, 16], quant: [6, 24], tools: [-24, 20], study: [-44, 2] };
  const districts = [];
  const add = (name, build) => { const g = new T.Group(); g.position.set(at[name][0], 0, at[name][1]); scene.add(g); const u = build(g); districts.push({ g, name, update: u || (() => {}) }); };

  /* DICE-FER: a face on a plinth. The expression changes while the identity (the plate) stays the same. */
  add('dice', (g) => {
    box(g, 'white', 0, 0, 0, 13, .6, 13);
    box(g, 'pink', 0, .6, 0, 11, 1, 11);
    const eyeL = plain(g, theme.ink, -2.6, 1.6, -1.8, 1.3, 1, 1.3), eyeR = plain(g, theme.ink, 2.6, 1.6, -1.8, 1.3, 1, 1.3);
    const browL = plain(g, theme.ink, -2.6, 1.6, -3.7, 2.6, .8, .5), browR = plain(g, theme.ink, 2.6, 1.6, -3.7, 2.6, .8, .5);
    plain(g, theme.ink, 0, 1.6, .2, 1, .7, 1.5);
    const parts = [eyeL, eyeR, browL, browR]; g.userData.ink = parts;
    const cells = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 7; c++) { const m = plain(g, theme.ink, (c - 3) * 1.15, 1.6, 2.4 + r * 1.15, 1, 1, 1); parts.push(m); cells.push({ m, r, c, h: .01 }); }
    const looks = [
      { p: ['X.....X', '.X...X.', '..XXX..'], brow: 0, eye: 1 },
      { p: ['.......', 'XXXXXXX', '.......'], brow: 0, eye: 1 },
      { p: ['..XXX..', '..X.X..', '..XXX..'], brow: -.7, eye: 1.5 },
      { p: ['..XXX..', '.X...X.', 'X.....X'], brow: .3, eye: .8 },
    ];
    let bz = 0, ey = 1;
    return (t) => {
      const L = looks[Math.floor(t / 2.4) % looks.length];
      cells.forEach((k) => { const want = L.p[k.r][k.c] === 'X' ? .75 : .01; k.h += (want - k.h) * .12; k.m.scale.y = k.h; k.m.position.y = 1.6 + k.h / 2; });
      bz += (L.brow - bz) * .1; ey += (L.eye - ey) * .1;
      const blink = (t % 3.6) > 3.45 ? .12 : 1;
      [eyeL, eyeR].forEach((m) => { m.scale.set(1.3 * ey, 1, 1.3 * ey * blink); });
      browL.position.z = browR.position.z = -3.7 + bz;
    };
  });

  /* GridLock: real city blocks seen from above, with cars taking turns at the crossings. Demand pulses in the taller blocks. */
  add('grid', (g) => {
    const R = rand(11), pitch = 4.6, n = 5, span = pitch * n;
    box(g, 'white', 0, 0, 0, span + 3, .5, span + 3);
    const cityKeys = ['grey', 'white', 'grey', 'pink', 'mint', 'marigold'], bs = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const k = cityKeys[Math.floor(R() * cityKeys.length)], h = 1.2 + R() * (k === 'marigold' ? 4.6 : 3.2), x = (c - 2) * pitch, z = (r - 2) * pitch;
      const grp = new T.Group(); grp.position.set(x, .5, z); g.add(grp);
      building(grp, k, 0, 0, 0, 3.2, h, 3.2, R);
      bs.push({ grp, ph: R() * 6, a: k === 'marigold' ? .16 : .05 });
    }
    const cars = [], keys = ['marigold', 'pink', 'white', 'mint'];
    for (let i = 0; i < 16; i++) {
      const alongX = i % 2 === 0;
      const m = plain(g, COL[keys[i % 4]], 0, .5, 0, alongX ? 1.5 : .8, .7, alongX ? .8 : 1.5);
      cars.push({ m, alongX, lane: (Math.floor(i / 4) % 4 - 1.5) * pitch + (i % 2 ? .55 : -.55), sp: (4 + R() * 3) * (i % 3 === 0 ? -1 : 1), ph: R() * span });
    }
    return (t) => {
      bs.forEach((b) => { b.grp.scale.y = 1 + b.a * Math.sin(t * 1.3 + b.ph); });
      cars.forEach((c) => { const p = (((c.ph + c.sp * t) % (span + 6)) + (span + 6)) % (span + 6) - (span + 6) / 2; if (c.alongX) c.m.position.set(p, .85, c.lane); else c.m.position.set(c.lane, .85, p); });
    };
  });

  /* NeuroPredict: people as points. Synthetic neighbours (SMOTE) slide between rare points so the rare group is not drowned out. */
  add('neuro', (g) => {
    const R = rand(5);
    box(g, 'white', 0, 0, 0, 15, .5, 15);
    const pts = [];
    for (let i = 0; i < 21; i++) { const rare = i < 6, x = (R() - .5) * 12, z = (R() - .5) * 12, y = 1.2 + R() * 4.2; pts.push({ x, y, z, rare }); box(g, 'grey', x, .5, z, .14, y - .5, .14); rare ? box(g, 'pink', x - .4, y - .4, z - .4, .8, .8, .8) : plain(g, theme.ink, x - .4, y - .4, z - .4, .8, .8, .8); }
    const rare = pts.filter((p) => p.rare), pairs = rare.map((p) => { let b = null, d = 1e9; rare.forEach((q) => { if (q !== p) { const e = (p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2; if (e < d) { d = e; b = q; } } }); return [p, b]; });
    const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(pairs.flatMap(([a, b]) => [a.x, a.y, a.z, b.x, b.y, b.z]), 3));
    const lines = new T.LineSegments(lg, new T.LineBasicMaterial({ color: theme.line, transparent: true, opacity: .55 })); g.add(lines); g.userData.lines = lines;
    const syn = pairs.map(([a, b], i) => ({ a, b, i, m: box(g, 'mint', 0, 0, 0, .7, .7, .7) }));
    return (t) => syn.forEach((s) => { const k = ease(((t * .3 + s.i * .19) % 1)); s.m.position.set(mix(s.a.x, s.b.x, k), mix(s.a.y, s.b.y, k), mix(s.a.z, s.b.z, k)); const sc = .35 + .65 * Math.sin(k * Math.PI); s.m.scale.setScalar(.2 + .6 * sc); });
  });

  /* FRIDAY: revenue by month, then a check mark that appears only when a number was really calculated. */
  add('friday', (g) => {
    box(g, 'white', 0, 0, 0, 20, .5, 10);
    const hs = [4, 4.7, 5.3, 5.8, 3.7, 2.9, 2.4], bars = hs.map((h, i) => ({ h, m: box(g, i < 4 ? 'mint' : 'pink', (i - 3) * 2.5, .5, -.6, 1.9, h, 3.2) }));
    const proof = [0, 1, 2].map((i) => plain(g, theme.ink, (i - 1) * 2.3, .5, 3.4, 1.3, .5, 1)); g.userData.ink = proof;
    return (t) => { bars.forEach((b, i) => { b.m.scale.y = b.h * (i > 3 ? .9 + .1 * Math.sin(t * 1.6 + i) : 1); b.m.position.y = .5 + b.m.scale.y / 2; }); proof.forEach((p, i) => { const on = ((t * .8) % 3.6) > i + .4; p.scale.y = on ? 1.6 : .5; p.position.y = .5 + p.scale.y / 2; }); };
  });

  /* QuantWeb: candlesticks, two moving averages, and a playhead that sweeps across as the backtest runs. */
  add('quant', (g) => {
    const R = rand(23), n = 21, step = 1.05, x0 = -(n - 1) * step / 2, base = 1;
    box(g, 'white', 0, 0, 0, n * step + 3, .6, 5);
    let p = 7; const prices = [p]; for (let i = 1; i <= n; i++) { p = Math.max(3, p + (R() - .46) * 2.2); prices.push(p); }
    const close = [];
    for (let i = 0; i < n; i++) {
      const o = prices[i], c = prices[i + 1], lo = Math.min(o, c), hi = Math.max(o, c); close.push(c);
      box(g, c >= o ? 'mint' : 'pink', x0 + i * step, base + lo * .6, 0, .85, Math.max(.4, (hi - lo) * .6), .85);
      plain(g, theme.ink, x0 + i * step - .06, base + (lo - .6 * R()) * .6, -.06, .12, (hi - lo + 1.2) * .6, .12);
    }
    const ma = (len) => close.map((_, i) => { const a = close.slice(Math.max(0, i - len + 1), i + 1); return a.reduce((s, v) => s + v, 0) / a.length; });
    const ribbon = (vals, k, w) => { for (let i = 0; i < n - 1; i++) { const ax = x0 + i * step, ay = base + vals[i] * .6 + .45, bx = x0 + (i + 1) * step, by = base + vals[i + 1] * .6 + .45; const m = k === 'ink' ? plain(g, theme.ink, 0, 0, 1.0, Math.hypot(bx - ax, by - ay) + .1, w, w) : box(g, k, 0, 0, 1.0, Math.hypot(bx - ax, by - ay) + .1, w, w); m.position.set((ax + bx) / 2, (ay + by) / 2, 1.0); m.rotation.z = Math.atan2(by - ay, bx - ax); } };
    ribbon(ma(4), 'marigold', .22); ribbon(ma(9), 'ink', .22);
    const head = box(g, 'white', 0, .6, 1.8, .18, 14, .18);
    return (t) => { head.position.x = x0 + (((t * .12) % 1) * (n - 1)) * step; };
  });

  /* The tools: one row of blocks for each group of tools and courses. */
  add('tools', (g) => {
    const R = rand(31), rows = [['marigold', 4], ['pink', 5], ['mint', 4], ['white', 4], ['grey', 5]], bl = [];
    box(g, 'white', 0, 0, 0, 16, .5, 17);
    rows.forEach(([k, cnt], r) => { for (let i = 0; i < cnt; i++) { const h = .9 + R() * 1.6; bl.push({ m: box(g, k, (i - (cnt - 1) / 2) * 2.6, .5, (r - 2) * 3.1, 2.1, h, 2.1), h, ph: R() * 6 }); } });
    return (t) => bl.forEach((b) => { const s = 1 + .16 * Math.sin(t * 1.1 + b.ph); b.m.scale.y = b.h * s; b.m.position.y = .5 + b.h * s / 2; });
  });

  /* Studying: three steps, each taller than the last. */
  add('study', (g) => {
    box(g, 'white', 0, 0, 0, 17, .5, 8);
    box(g, 'pink', -5, .5, 0, 4.6, 2.2, 4.6); box(g, 'marigold', 0, .5, 0, 4.6, 4.4, 4.6); box(g, 'mint', 5, .5, 0, 4.6, 6.8, 4.6);
    return null;
  });

  /* The city between the districts: towers that step back, mid-rise blocks with roof tanks, and houses with pitched roofs.
     Each kind is one instanced mesh, so hundreds of buildings cost a handful of draw calls. */
  const R = rand(3), walls = [], caps = [], roofs = [], tanks = [], aerials = [], plants = [], trunks = [], crowns = [];
  const wallCols = [COL.grey, COL.grey, COL.white, COL.white, COL.pink, COL.mint, 0xCDBFD6, COL.marigold, 0x6F5E7C];
  const roofCols = [0xDE8A9F, 0xC48600, 0x6BAE8F, 0xAFA3B7];
  const nearDistrict = (x, z, pad) => Object.values(at).some(([ax, az]) => Math.hypot(x - ax, z - az) < pad);
  const wall = (x, y, z, w, h, d, c) => walls.push({ p: [x, y + h / 2, z], s: [w, h, d], c });
  for (let x = -51; x <= 51; x += PITCH) for (let z = -39; z <= 39; z += PITCH) {
    const cx = x + (R() - .5) * .5, cz = z + (R() - .5) * .5;
    if (nearDistrict(x, z, 15.5)) continue;
    const kind = R();
    if (kind < .09 && !nearDistrict(x, z, 21)) { /* a small park */
      plants.push({ p: [cx, .06, cz], s: [4.6, .12, 4.6], c: 0xB4E3CC });
      for (let i = 0; i < 4; i++) { const tx = cx + (R() - .5) * 3.4, tz = cz + (R() - .5) * 3.4, th = .9 + R() * .6; trunks.push({ p: [tx, th / 2, tz], s: [.22, th, .22], c: 0x7A5C4A }); crowns.push({ p: [tx, th + .9, tz], s: [.95, 1.9, .95], c: [0x5AA47F, 0x6BAE8F, 0x3F8F6B][i % 3] }); }
      continue;
    }
    const w = 2.6 + R() * 1.0, d = 2.6 + R() * 1.0, dist = Math.hypot(cx / 56, cz / 43);
    const hBase = mix(12, 1.3, ease(Math.min(1, dist / 1.05))), h = Math.max(1.1, hBase * (.45 + R() * .75)), c = wallCols[Math.floor(R() * wallCols.length)];
    if (h < 2.6) { /* a house with a pitched roof */
      wall(cx, 0, cz, w, h, d, c);
      roofs.push({ p: [cx, h + .5, cz], s: [w + .3, 1.0, d + .3], c: roofCols[Math.floor(R() * roofCols.length)], ry: 0 });
    } else {
      wall(cx, 0, cz, w, h, d, c);
      let topY = h, tw = w, td = d;
      if (h > 4.5 && R() < .75) { tw = w * .68; td = d * .68; const h2 = Math.max(1, h * .34); wall(cx, h, cz, tw, h2, td, c); topY = h + h2; }
      if (h > 8.5 && R() < .55) { const h3 = Math.max(.8, h * .18); wall(cx, topY, cz, tw * .6, h3, td * .6, c); topY += h3; tw *= .6; td *= .6; }
      caps.push({ p: [cx, topY + .11, cz], s: [tw + .22, .22, td + .22], c: 0x8F849A });
      if (R() < .4) tanks.push({ p: [cx + tw * .2, topY + .22 + .45, cz - td * .15], s: [.9, .9, .9], c: 0xAFA3B7 });
      if (h > 5.5 && R() < .55) aerials.push({ p: [cx - tw * .22, topY + 1.2, cz + td * .12], s: [.12, 2.4, .12], c: 0x5B4B66 });
    }
    /* trees on the pavement at the corner of the block */
    if (R() < .5) { const tx = cx + (R() < .5 ? -1 : 1) * (w / 2 + .45), tz = cz + (R() - .5) * 2, th = .7 + R() * .4; trunks.push({ p: [tx, th / 2, tz], s: [.18, th, .18], c: 0x7A5C4A }); crowns.push({ p: [tx, th + .75, tz], s: [.75, 1.5, .75], c: [0x5AA47F, 0x6BAE8F, 0x3F8F6B][Math.floor(R() * 3)] }); }
  }
  const fillerGroup = new T.Group(); scene.add(fillerGroup);
  const inst = (geom, material, items, shadow = true) => {
    if (!items.length) return;
    const m = new T.InstancedMesh(geom, material, items.length), o = new T.Object3D(), col = new T.Color();
    items.forEach((it, i) => { o.position.set(...it.p); o.scale.set(...it.s); o.rotation.set(0, it.ry || 0, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, col.setHex(it.c)); });
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; fillerGroup.add(m); return m;
  };
  inst(unit, cityMat(0xffffff), walls);
  inst(unit, flat(0xffffff), caps);
  inst(roofGeo, flat(0xffffff), roofs);
  inst(tankGeo, flat(0xffffff), tanks);
  inst(unit, flat(0xffffff), aerials);
  inst(unit, flat(0xffffff), plants, false);
  inst(unit, flat(0xffffff), trunks);
  inst(coneGeo, flat(0xffffff), crowns);

  /* Traffic along the painted roads */
  const cars = [], carCols = [0xFFB800, 0xFFC9D4, 0xB4E3CC, 0xFFFFFF, 0x24102B, 0xDE8A9F];
  for (let i = 0; i < 26; i++) {
    const alongX = i % 2 === 0, line = alongX ? roadZs[Math.floor(R() * roadZs.length)] : roadXs[Math.floor(R() * roadXs.length)];
    cars.push({ alongX, line: line + (R() < .5 ? -.5 : .5), sp: (3 + R() * 4) * (R() < .5 ? 1 : -1), ph: R() * 120, c: carCols[i % carCols.length] });
  }
  const carMesh = new T.InstancedMesh(unit, flat(0xffffff), cars.length), car = new T.Object3D(), carCol = new T.Color();
  cars.forEach((c, i) => carMesh.setColorAt(i, carCol.setHex(c.c)));
  carMesh.castShadow = true; carMesh.frustumCulled = false; scene.add(carMesh);
  const drive = (t) => {
    cars.forEach((c, i) => {
      const L = (c.alongX ? TW : TD) + 4, p = (((c.ph + c.sp * t) % L) + L) % L - L / 2;
      car.position.set(c.alongX ? p : c.line, .3, c.alongX ? c.line : p);
      car.scale.set(c.alongX ? 1.1 : .6, .5, c.alongX ? .6 : 1.1); car.rotation.set(0, 0, 0); car.updateMatrix(); carMesh.setMatrixAt(i, car.matrix);
    });
    carMesh.instanceMatrix.needsUpdate = true;
  };

  /* The camera path: one keyframe for each stop. Each district is framed to fit the free half of the screen, beside its text card.
     home.js reports, for every stop, how wide the free area is and how far its centre is from the middle of the screen. */
  const kf = (cx, cz, dist, elev, az, ly = 1.5) => {
    const e = elev * Math.PI / 180;
    return { pos: new T.Vector3(cx + Math.sin(az) * dist * Math.cos(e), dist * Math.sin(e), cz + Math.cos(az) * dist * Math.cos(e)), look: new T.Vector3(cx, ly, cz) };
  };
  const SPEC = { dice: [8, 30, .2, 7], grid: [14.5, 40, -.28, 1.5], neuro: [8.5, 30, .25, 5], friday: [11, 31, -.22, 1.5], quant: [12.5, 34, .2, 5], tools: [9.5, 31, -.25, 1.5], study: [9.5, 27, .28, 3] };
  const defaultLayout = stops.map(() => ({ free: innerWidth * .45, dx: 0 }));
  let layout = defaultLayout, keys = [];
  const buildKeys = () => {
    const tanH = Math.tan(34 * Math.PI / 360), aspect = innerWidth / innerHeight;
    keys = stops.map((id, i) => {
      const sp = SPEC[id], L = layout[i] || defaultLayout[0];
      if (!sp) return { ...kf(6, 6, 118, 36, .3, 0), dx: L.dx };
      const [r, elev, az, ly] = sp, free = Math.max(L.free, innerWidth * .3);
      const dist = Math.max(24, (2 * r * 1.12) / ((free / innerWidth) * 2 * tanH * aspect));
      return { ...kf(...at[id], dist, elev, az, ly), dx: L.dx };
    });
  };
  buildKeys();

  /* Size, theme, pointer */
  const size = () => { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); buildKeys(); };
  size(); addEventListener('resize', size);
  const setTheme = (dark) => {
    theme = dark ? THEME.dark : THEME.light;
    scene.background.setHex(theme.board); scene.fog.color.setHex(theme.board);
    hemi.intensity = dark ? .55 : 1.0; sun.intensity = dark ? 1.15 : 1.95; night.value = dark ? 1 : 0;
    mats.ink && mats.ink.color.setHex(theme.ink);
    districts.forEach(({ g }) => { (g.userData.ink || []).forEach((m) => m.material.color.setHex(theme.ink)); g.userData.lines && g.userData.lines.material.color.setHex(theme.line); });
    slab.material.color.setHex(theme.slab); floor.material.color.setHex(theme.board);
    drawMap(); mapTex.needsUpdate = true;
  };
  const isDark = () => document.documentElement.dataset.theme === 'dark';
  setTheme(isDark());
  new MutationObserver(() => setTheme(isDark())).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  let mx = 0, my = 0; addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; }, { passive: true });

  /* The loop. u is the (fractional) stop the page has scrolled to. */
  let target = 0, u = 0, last = performance.now(), run = true, t0 = last;
  const pos = new T.Vector3(), look = new T.Vector3(), cur = { pos: keys[0].pos.clone(), look: keys[0].look.clone(), dx: keys[0].dx };
  const frame = (now) => {
    if (!run) return;
    requestAnimationFrame(frame);
    const dt = Math.max(0, Math.min(.1, (now - last) / 1000)); last = now; const t = Math.max(0, (now - t0) / 1000);
    u += (target - u) * (1 - Math.exp(-dt * 4.5));
    const i = Math.min(keys.length - 2, Math.max(0, Math.floor(u))), f = ease(Math.min(1, Math.max(0, (u - i - .12) / .76)));
    const A = keys[i], B = keys[Math.min(keys.length - 1, i + 1)];
    pos.lerpVectors(A.pos, B.pos, u >= keys.length - 1 ? 1 : f); look.lerpVectors(A.look, B.look, u >= keys.length - 1 ? 1 : f);
    const k = u >= keys.length - 1 ? 1 : f, dxT = mix(A.dx, B.dx, k);
    cur.pos.lerp(pos, 1 - Math.exp(-dt * 8)); cur.look.lerp(look, 1 - Math.exp(-dt * 8)); cur.dx += (dxT - cur.dx) * (1 - Math.exp(-dt * 8));
    camera.setViewOffset(innerWidth, innerHeight, -cur.dx, 0, innerWidth, innerHeight);
    camera.position.copy(cur.pos); camera.position.x += mx * 1.6; camera.position.y -= my * .9; camera.lookAt(cur.look);
    districts.forEach(({ g, update }, k) => { const s = Math.min(1, Math.max(0, (t - .25 - k * .11) / .9)); g.scale.y = Math.max(.001, back(s)); update(t); });
    const fs = Math.min(1, Math.max(0, (t - .05) / 1.1)); fillerGroup.scale.y = Math.max(.001, back(fs));
    drive(t);
    renderer.render(scene, camera);
  };
  requestAnimationFrame(frame);
  const stop = () => { run = false; }, go = () => { if (!run) { run = true; last = performance.now(); requestAnimationFrame(frame); } };
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : go()));

  return {
    setLayout(l) { layout = l; buildKeys(); },
    setProgress(v) { target = Math.min(keys.length - 1, Math.max(0, v)); },
    screenOf(name) { const d = districts.find((x) => x.name === name); if (!d) return null; const v = new T.Vector3(d.g.position.x, 2, d.g.position.z).project(camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; },
    stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, u, stops: keys.length, districts: districts.length, buildings: walls.length }),
  };
}
