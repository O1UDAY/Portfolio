/* The 3D world on the home page: a scale-model city on a table, one district for each project.
   Everything is built in code. Buildings have windows (drawn in the shader, so every wall of every building gets them),
   stepped towers, roofs, water tanks and aerials. Between them run painted roads with traffic, and trees.
   The camera flies between the districts as the page scrolls. */
import * as T from './vendor/three.min.js?v=2';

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
  const theme = THEME.dark;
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
  const flatCache = {};
  const flat = (hex) => flatCache[hex] || (flatCache[hex] = new T.MeshStandardMaterial({ color: hex, roughness: .9, metalness: 0 }));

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

  /* Districts. Each project is a landmark of its own, built the way the project works. */
  const districts = [];
  let screenMats = []; // the screens and signs of the district being built, so the ones you are not looking at can be dimmed
  const at = { dice: [-22, -12], grid: [8, -22], neuro: [34, 16], friday: [36, -8], quant: [6, 24], tools: [-24, 20], study: [-44, 2] };
  const add = (name, build) => { const g = new T.Group(); g.position.set(at[name][0], 0, at[name][1]); scene.add(g); screenMats = []; const u = build(g); districts.push({ g, name, screens: screenMats, update: u || (() => {}) }); };
  const plaza = (g, w, d, hex = 0x2B1A35) => plain(g, hex, 0, 0, 0, w, .5, d);
  const glowCache = {};
  const glowMat = (hex) => glowCache[hex] || (glowCache[hex] = new T.MeshBasicMaterial({ color: hex }));
  const lit = (parent, hex, x, y, z, w, h, d, own = false) => {
    const m = new T.Mesh(unit, own ? new T.MeshBasicMaterial({ color: hex }) : glowMat(hex));
    m.scale.set(w, h, d); m.position.set(x, y + h / 2, z); parent.add(m); return m;
  };
  const house = (parent, x, z, s, wallHex, roofHex, door) => {
    plain(parent, wallHex, x, .5, z, s, s * .8, s);
    const r = new T.Mesh(roofGeo, flat(roofHex)); r.scale.set(s + .25, s * .6, s + .25); r.position.set(x, .5 + s * .8 + s * .3, z); r.castShadow = true; parent.add(r);
    if (door) lit(parent, door, x, .5, z + s / 2 + .02, s * .28, s * .42, .06);
  };
  const wireBox = (parent, x, y, z, w, h, d, hex) => {
    const hx = w / 2, hz = d / 2, p = [[-hx, 0, -hz], [hx, 0, -hz], [hx, 0, hz], [-hx, 0, hz], [-hx, h, -hz], [hx, h, -hz], [hx, h, hz], [-hx, h, hz]];
    const e = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(e.flatMap(([a, b]) => [...p[a], ...p[b]]), 3));
    const l = new T.LineSegments(geo, new T.LineBasicMaterial({ color: hex, transparent: true, opacity: .75 })); l.position.set(x, y, z); parent.add(l); return l;
  };
  const screen = (parent, w, h, x, y, z, draw, size = [512, 400]) => {
    const cv = document.createElement('canvas'); cv.width = size[0]; cv.height = size[1];
    const ctx = cv.getContext('2d'), tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tex })); m.position.set(x, y, z); parent.add(m); screenMats.push(m.material);
    draw(ctx, size[0], size[1]); tex.needsUpdate = true;
    return { redraw: (...a) => { draw(ctx, size[0], size[1], ...a); tex.needsUpdate = true; } };
  };

  /* DICE-FER: an expression hall. A die-shaped building whose face shows one expression after another, while the building (the identity) never changes. */
  add('dice', (g) => {
    plaza(g, 16, 16);
    box(g, 'pink', 0, .5, -.5, 9, 9, 9);
    [[-3.2, -3.7], [3.2, -3.7], [0, -.5], [-3.2, 2.7], [3.2, 2.7]].forEach(([x, z]) => lit(g, 0xFFB800, x, 9.5, z, 1.1, .32, 1.1));
    const MOODS = [
      { brow: 0, eye: 1, mouth: 'smile' }, { brow: 0, eye: 1, mouth: 'flat' }, { brow: -14, eye: 1.45, mouth: 'open' }, { brow: 12, eye: .8, mouth: 'frown' },
    ];
    const draw = (c, W, H, mood = MOODS[0], blink = 1) => {
      c.fillStyle = '#17091D'; c.fillRect(0, 0, W, H);
      c.strokeStyle = '#FFB800'; c.fillStyle = '#FFB800'; c.lineCap = 'round'; c.lineWidth = 16;
      c.strokeRect(10, 10, W - 20, H - 20);
      [-1, 1].forEach((s) => {
        const ex = W / 2 + s * 112, ey = H * .42, r = 30 * mood.eye;
        c.fillRect(ex - r, ey - r * blink, r * 2, r * 2 * blink);
        c.beginPath(); c.moveTo(ex - 52, ey - 78 + mood.brow * s * -1 * .5); c.lineTo(ex + 52, ey - 78 + mood.brow * s * .5); c.stroke();
      });
      c.beginPath();
      if (mood.mouth === 'smile') c.arc(W / 2, H * .62, 84, .15 * Math.PI, .85 * Math.PI);
      else if (mood.mouth === 'frown') c.arc(W / 2, H * .86, 84, 1.15 * Math.PI, 1.85 * Math.PI);
      else if (mood.mouth === 'open') c.ellipse(W / 2, H * .76, 46, 56, 0, 0, Math.PI * 2);
      else { c.moveTo(W / 2 - 80, H * .76); c.lineTo(W / 2 + 80, H * .76); }
      c.stroke();
    };
    const face = screen(g, 7.6, 6.0, 0, 5.2, 4.02, draw);
    let key = '';
    return (t) => {
      const i = Math.floor(t / 2.6) % MOODS.length, blink = (t % 2.6) > 2.45 ? .12 : 1, k = i + ':' + blink;
      if (k !== key) { key = k; face.redraw(MOODS[i], blink); }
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

  /* Helpers for the three landmarks that carry a screen: words on a canvas, a name sign, and a few round shapes. */
  const FONT = '"Anek Latin", system-ui, sans-serif';
  const say = (c, s, x, y, size, col, al = 'center', wt = 800) => { c.font = wt + ' ' + size + 'px ' + FONT; c.fillStyle = col; c.textAlign = al; c.textBaseline = 'middle'; c.fillText(s, x, y); };
  const pill = (c, x, y, w, h, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
  const tri = (c, x, y, s, up, col) => { c.fillStyle = col; c.beginPath(); if (up) { c.moveTo(x, y - s); c.lineTo(x + s, y + s * .8); c.lineTo(x - s, y + s * .8); } else { c.moveTo(x, y + s); c.lineTo(x + s, y - s * .8); c.lineTo(x - s, y - s * .8); } c.closePath(); c.fill(); };
  const sign = (parent, w, h, x, y, z, text, fg, bg, size) => screen(parent, w, h, x, y, z, (c, W, H) => { c.fillStyle = bg; c.fillRect(0, 0, W, H); say(c, text, W / 2, H / 2 + 2, size, fg); }, [512, Math.round(512 * h / w)]);
  const sphereGeo = new T.SphereGeometry(1, 10, 8), brainGeo = new T.SphereGeometry(1, 28, 18), ringGeo = new T.TorusGeometry(1, .13, 10, 44);
  const prism = new T.CylinderGeometry(1, 1, 1, 3, 1); prism.rotateX(Math.PI / 2); prism.rotateZ(Math.PI); // a triangle seen from the front, point up
  const discGeo = new T.CylinderGeometry(1, 1, 1, 32, 1);

  /* NeuroPredict: a screening clinic with a brain on its roof. On the front wall, ten yes-or-no questions are answered one
     by one, then the verdict appears. The brain's cells light up in a wave, front to back. */
  add('neuro', (g) => {
    const R = rand(5), o = new T.Object3D(), col = new T.Color();
    plaza(g, 22, 16);
    box(g, 'white', 0, .5, -1.4, 13, 4.6, 6.4);
    plain(g, 0x8F849A, 0, 5.1, -1.4, 13.5, .3, 6.9);
    [-1, 1].forEach((s) => { lit(g, 0xFFB800, s * 5.65, 2.55, 1.83, 1.25, .38, .06); lit(g, 0xFFB800, s * 5.65, 2.12, 1.83, .38, 1.25, .06); });
    sign(g, 6.2, .6, 0, 4.75, 1.84, 'NeuroPredict', '#B4E3CC', '#17091D', 44);
    const answers = [1, 0, 1, 1, 0, 1, 0, 1, 1, 0];
    const board = screen(g, 9.6, 3.0, 0, 2.85, 1.84, (c, W, H, n = 0, done = false) => {
      c.fillStyle = '#17091D'; c.fillRect(0, 0, W, H); c.strokeStyle = '#B4E3CC'; c.lineWidth = 6; c.strokeRect(4, 4, W - 8, H - 8);
      say(c, '10 yes-or-no questions', 24, 30, 26, '#FFFFFF', 'left');
      for (let i = 0; i < 10; i++) {
        const x = 24 + (i % 5) * 72, y = 56 + Math.floor(i / 5) * 74;
        pill(c, x, y, 62, 62, 10);
        if (i < n) { c.fillStyle = answers[i] ? '#B4E3CC' : '#6F5E7C'; c.fill(); say(c, answers[i] ? 'Yes' : 'No', x + 31, y + 33, 26, '#17091D'); }
        else { c.strokeStyle = '#6F5E7C'; c.lineWidth = 4; c.stroke(); }
      }
      say(c, '82% right on 160 unseen people', 24, 216, 21, '#B9AEC2', 'left', 700);
      pill(c, 404, 22, 340, 196, 18); c.fillStyle = '#2A1832'; c.fill(); c.strokeStyle = done ? '#FFB800' : '#6F5E7C'; c.lineWidth = 5; c.stroke();
      if (!done) { say(c, 'Screening aid', 574, 78, 30, '#B9AEC2'); say(c, n + ' of 10', 574, 142, 56, '#FFFFFF'); }
      else { say(c, 'See a', 574, 66, 46, '#FFB800'); say(c, 'specialist?', 574, 116, 46, '#FFB800'); say(c, 'A screening aid,', 574, 164, 24, '#FFFFFF', 'center', 700); say(c, 'not a diagnosis.', 574, 192, 24, '#FFFFFF', 'center', 700); }
    }, [768, 240]);
    /* the brain, on a plinth */
    const plinth = new T.Mesh(tankGeo, flat(0xB4E3CC)); plinth.scale.set(3.8, .5, 3.8); plinth.position.set(0, 5.4 + .25, -1.4); plinth.castShadow = true; g.add(plinth);
    const brain = new T.Group(); brain.position.set(0, 7.5, -1.4); g.add(brain);
    const skin = flat(0xFFC9D4), shade = flat(0xE8899F);
    [-1, 1].forEach((s) => { const h = new T.Mesh(brainGeo, skin); h.scale.set(1.3, 1.5, 2.0); h.position.set(s * 1.2, 0, 0); h.castShadow = true; brain.add(h); });
    const cb = new T.Mesh(brainGeo, shade); cb.scale.set(1.6, .85, 1.0); cb.position.set(0, -1.1, -1.9); cb.castShadow = true; brain.add(cb);
    const stem = new T.Mesh(tankGeo, shade); stem.scale.set(.7, 1.5, .7); stem.position.set(0, -1.55, -.3); stem.rotation.x = .25; brain.add(stem);
    const dir = () => { const th = R() * Math.PI * 2, ph = Math.acos(R() * 2 - 1); return [Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)]; };
    const bumps = [];
    [-1, 1].forEach((s) => { for (let i = 0; i < 150; i++) { const [dx, dy, dz] = dir(); if (dx * s < -.15) continue; bumps.push({ p: [s * 1.2 + dx * 1.3 * .97, dy * 1.5 * .97, dz * 2.0 * .97], r: .2 + R() * .17, c: R() < .5 ? 0xF39DB4 : 0xFFDCE4 }); } });
    const bm = new T.InstancedMesh(sphereGeo, flat(0xffffff), bumps.length);
    bumps.forEach((b, i) => { o.position.set(...b.p); o.scale.setScalar(b.r); o.rotation.set(0, 0, 0); o.updateMatrix(); bm.setMatrixAt(i, o.matrix); bm.setColorAt(i, col.setHex(b.c)); });
    bm.castShadow = true; bm.frustumCulled = false; brain.add(bm);
    const cells = [];
    for (let i = 0; i < 34; i++) { const s = i % 2 ? 1 : -1, [dx, dy, dz] = dir(); cells.push({ p: [s * 1.2 + dx * 1.3 * 1.07, dy * 1.5 * 1.07, dz * 2.0 * 1.07], z: dz }); }
    const lines = [];
    cells.forEach((a, i) => { cells.map((b, j) => ({ j, d: Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]) })).filter((e) => e.j !== i).sort((x, y) => x.d - y.d).slice(0, 2).forEach((e) => lines.push(...a.p, ...cells[e.j].p)); });
    const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(lines, 3));
    brain.add(new T.LineSegments(lg, new T.LineBasicMaterial({ color: 0x3FA77C, transparent: true, opacity: .8 })));
    const nm = new T.InstancedMesh(sphereGeo, glowMat(0xB4E3CC), cells.length); nm.frustumCulled = false; brain.add(nm);
    let key = '';
    return (t) => {
      brain.rotation.y = Math.sin(t * .35) * .5;
      cells.forEach((n, i) => { const w = Math.max(0, Math.sin(t * 2.4 - n.z * 1.1)); o.position.set(...n.p); o.scale.setScalar(.09 + .2 * w); o.rotation.set(0, 0, 0); o.updateMatrix(); nm.setMatrixAt(i, o.matrix); });
      nm.instanceMatrix.needsUpdate = true;
      const c = t % 10, n = c >= 9.4 ? 0 : Math.min(10, Math.floor(c / .45)), done = c >= 5 && c < 9.4, k = n + ':' + done;
      if (k !== key) { key = k; board.redraw(n, done); }
    };
  });

  /* FRIDAY: an office tower with a wall-sized dashboard. Revenue falls, someone asks why, and the answer is split into volume,
     price and mix. When there is too little data, it says "I don't know". A magnifying glass keeps looking things over. */
  add('friday', (g) => {
    plaza(g, 22, 16);
    box(g, 'white', 0, .5, -2.2, 12.4, 12.4, 5.4);
    plain(g, 0x8F849A, 0, 12.9, -2.2, 12.8, .3, 5.8);
    plain(g, 0x5B4B66, 4, 13.2, -2.2, .15, 3, .15); lit(g, 0xFFB800, 4, 16.2, -2.2, .4, .4, .4);
    sign(g, 7, 1.15, 0, 11.9, .53, 'FRIDAY', '#B4E3CC', '#17091D', 64);
    lit(g, 0xFFB800, 0, .5, .53, 2.2, 2.4, .06); plain(g, 0x5B4B66, 0, 3.0, 1.1, 3.6, .2, 1.2);
    const SC = 3.2;
    const dash = screen(g, 10.4, 7.2, 0, 7.3, .54, (c, W, H, sc = 0, p = 1) => {
      c.fillStyle = '#17091D'; c.fillRect(0, 0, W, H); c.strokeStyle = '#B4E3CC'; c.lineWidth = 10; c.strokeRect(8, 8, W - 16, H - 16);
      if (sc === 0) {
        say(c, 'Revenue fell', W / 2, 84, 70, '#FFFFFF');
        const pts = [.52, .6, .5, .66, .72, .78, .64, .5, .42, .26, .16], x0 = 90, x1 = W - 90, y0 = 160, y1 = H - 80;
        c.strokeStyle = '#4B3858'; c.lineWidth = 4; c.beginPath(); c.moveTo(x0, y1); c.lineTo(x1, y1); c.stroke();
        const upto = p * (pts.length - 1), whole = Math.floor(upto), P = (i) => [x0 + (x1 - x0) * i / (pts.length - 1), y1 - pts[i] * (y1 - y0) / .8];
        c.strokeStyle = '#FFC9D4'; c.lineWidth = 12; c.lineJoin = 'round'; c.beginPath();
        let ex = x0, ey = y1;
        for (let i = 0; i <= whole; i++) { [ex, ey] = P(i); if (i) c.lineTo(ex, ey); else c.moveTo(ex, ey); }
        if (whole < pts.length - 1) { const [ax, ay] = P(whole), [bx, by] = P(whole + 1), f = upto - whole; ex = ax + (bx - ax) * f; ey = ay + (by - ay) * f; c.lineTo(ex, ey); }
        c.stroke(); c.fillStyle = '#FFC9D4'; c.beginPath(); c.arc(ex, ey, 14, 0, Math.PI * 2); c.fill();
      } else if (sc === 1) {
        c.globalAlpha = Math.min(1, p * 4); say(c, 'Why?', W / 2, H / 2 - 30, 230, '#FFB800'); c.globalAlpha = 1;
        say(c, 'Volume    Price    Mix', W / 2, H - 100, 50, '#FFFFFF', 'center', 700);
      } else if (sc === 2) {
        say(c, 'The three effects add up to the total', W / 2, 70, 40, '#FFFFFF', 'center', 700);
        const base = H - 120, bars = [[0, 273, 'out', 'Last month'], [195, 273, 'pink', 'Volume'], [195, 234, 'mint', 'Price'], [182, 234, 'pink', 'Mix'], [0, 182, 'white', 'This month']];
        bars.forEach(([lo, hi, kind, name], i) => {
          const x = 62 + i * 150, w = 96, k = Math.min(1, Math.max(0, p * 6 - i * .85));
          say(c, name, x + w / 2, base + 48, 30, '#B9AEC2', 'center', 700);
          if (k <= 0) return;
          const top = base - lo - (hi - lo) * k, h = (hi - lo) * k;
          if (kind === 'out') { c.strokeStyle = '#FFFFFF'; c.lineWidth = 6; c.strokeRect(x, top, w, h); } else { c.fillStyle = kind === 'pink' ? '#FFC9D4' : kind === 'mint' ? '#B4E3CC' : '#FFFFFF'; c.fillRect(x, top, w, h); }
        });
      } else {
        say(c, "I don't know", W / 2, H / 2 - 20, 118, '#FFB800');
        say(c, 'when there is too little data', W / 2, H - 140, 42, '#FFFFFF', 'center', 700);
        say(c, 'It says so instead of guessing.', W / 2, H - 80, 32, '#B9AEC2', 'center', 700);
      }
    }, [800, 554]);
    for (let s = 0; s < 2; s++) for (let i = 0; i < (s ? 4 : 6); i++) { const coin = new T.Mesh(tankGeo, flat(0xFFB800)); coin.scale.set(1.7, .24, 1.7); coin.position.set(-5.4 + s * 1.7, .5 + .12 + i * .26, 4.6); coin.castShadow = true; g.add(coin); }
    const mag = new T.Group(); mag.position.set(6.9, 3.6, 4.8); g.add(mag);
    const ring = new T.Mesh(ringGeo, flat(0xFFB800)); ring.scale.setScalar(1.5); ring.castShadow = true; mag.add(ring);
    const glass = new T.Mesh(discGeo, new T.MeshStandardMaterial({ color: 0xB4E3CC, transparent: true, opacity: .3, roughness: .2 })); glass.scale.set(1.5, .05, 1.5); glass.rotation.x = Math.PI / 2; mag.add(glass);
    const grip = new T.Mesh(unit, flat(0x5B4B66)); grip.scale.set(.42, 3.0, .42); grip.position.set(1.95, -1.95, 0); grip.rotation.z = Math.PI / 4; grip.castShadow = true; mag.add(grip);
    let key = '';
    return (t) => {
      mag.position.x = 6.9 + Math.sin(t * .8) * .9; mag.position.y = 3.6 + Math.sin(t * 1.3) * .25; mag.rotation.z = Math.sin(t * .8) * .15;
      const sc = Math.floor(t / SC) % 4, p = (t % SC) / SC, q = sc === 1 ? Math.floor(p * 4) : sc === 3 ? 0 : Math.floor(p * 12), k = sc + ':' + q;
      if (k !== key) { key = k; dash.redraw(sc, sc === 0 || sc === 2 ? q / 11 : p); }
    };
  });

  /* QuantWeb: a stock exchange. Columns and a pediment with the rupee sign, a ticker that says BUY and SELL, and on the front a
     candlestick chart that fills in day by day. Two moving averages cross, and the strategy buys or sells where they do. */
  add('quant', (g) => {
    const R = rand(23), N = 36, price = [];
    for (let i = 0; i <= N; i++) price.push(100 + 15 * Math.sin(i * .34) + 7 * Math.sin(i * .95 + 1) + (R() - .5) * 5 + i * .15);
    const candles = []; for (let i = 0; i < N; i++) { const a = price[i], b = price[i + 1]; candles.push({ o: a, c: b, hi: Math.max(a, b) + R() * 2.6, lo: Math.min(a, b) - R() * 2.6 }); }
    const avg = (len) => candles.map((_, i) => { const a = candles.slice(Math.max(0, i - len + 1), i + 1); return a.reduce((s, k) => s + k.c, 0) / a.length; });
    const fast = avg(4), slow = avg(9), calls = [];
    for (let i = 9; i < N; i++) { const a = fast[i - 1] - slow[i - 1], b = fast[i] - slow[i]; if (a <= 0 && b > 0) calls.push({ i, buy: true }); else if (a >= 0 && b < 0) calls.push({ i, buy: false }); }
    plaza(g, 22, 16);
    plain(g, 0xE9E4EC, 0, .5, 3.5, 17, .35, 5); plain(g, 0xF5EEF7, 0, .85, 2.8, 15.8, .35, 3.4);
    box(g, 'white', 0, 1.2, -1, 14.4, 6.8, 5);
    plain(g, 0x8F849A, 0, 8.0, -1, 14.8, .25, 5.4);
    [-6.6, -5.2, 5.2, 6.6].forEach((x) => { const cl = new T.Mesh(tankGeo, flat(0xF5EEF7)); cl.scale.set(1.1, 6, 1.1); cl.position.set(x, 1.2 + 3, 2.4); cl.castShadow = true; cl.receiveShadow = true; g.add(cl); });
    plain(g, 0xF5EEF7, 0, 7.2, 2.0, 15.6, .7, 1.8);
    const ped = new T.Mesh(prism, flat(0xE9E4EC)); ped.scale.set(15.6 / 1.732, 2.4 / 1.5, 1.8); ped.position.set(0, 7.9 + 2.4 / 3, 2.0); ped.castShadow = true; g.add(ped);
    screen(g, 2.0, 1.5, 0, 8.55, 2.93, (c, W, H) => { c.fillStyle = '#24102B'; c.fillRect(0, 0, W, H); say(c, '₹', W / 2, H / 2 + 8, 210, '#FFB800'); }, [256, 192]);
    sign(g, 6.5, .55, 0, 7.55, 2.93, 'QuantWeb', '#FFB800', '#24102B', 42);
    const chart = screen(g, 7.9, 4.6, 0, 4.45, 1.53, (c, W, H, shown = N) => {
      c.fillStyle = '#17091D'; c.fillRect(0, 0, W, H); c.strokeStyle = '#FFB800'; c.lineWidth = 8; c.strokeRect(6, 6, W - 12, H - 12);
      say(c, 'Starts with ₹10 lakh', 28, 40, 28, '#B9AEC2', 'left', 700); say(c, 'Fast average', W - 28, 36, 24, '#FFB800', 'right', 700); say(c, 'Slow average', W - 28, 68, 24, '#FFFFFF', 'right', 700);
      const lo = Math.min(...candles.map((k) => k.lo)), hi = Math.max(...candles.map((k) => k.hi)), x0 = 40, x1 = W - 40, y0 = 135, y1 = H - 75, step = (x1 - x0) / N;
      const Y = (v) => y1 - (v - lo) / (hi - lo) * (y1 - y0), X = (i) => x0 + step * (i + .5);
      candles.slice(0, shown).forEach((k, i) => { const cl = k.c >= k.o ? '#B4E3CC' : '#FFC9D4', a = Y(Math.max(k.o, k.c)), b = Y(Math.min(k.o, k.c)); c.strokeStyle = cl; c.lineWidth = 3; c.beginPath(); c.moveTo(X(i), Y(k.hi)); c.lineTo(X(i), Y(k.lo)); c.stroke(); c.fillStyle = cl; c.fillRect(X(i) - step * .3, a, step * .6, Math.max(4, b - a)); });
      const line = (vals, cl) => { c.strokeStyle = cl; c.lineWidth = 5; c.lineJoin = 'round'; c.beginPath(); vals.slice(0, shown).forEach((v, i) => (i ? c.lineTo(X(i), Y(v)) : c.moveTo(X(i), Y(v)))); c.stroke(); };
      line(slow, '#FFFFFF'); line(fast, '#FFB800');
      calls.filter((k) => k.i < shown).forEach((k) => { const cd = candles[k.i], x = X(k.i); if (k.buy) { const y = Math.min(Y(cd.lo) + 30, H - 52); tri(c, x, y, 14, true, '#B4E3CC'); say(c, 'BUY', x, y + 28, 24, '#B4E3CC'); } else { const y = Math.max(Y(cd.hi) - 30, 112); tri(c, x, y, 14, false, '#FFC9D4'); say(c, 'SELL', x, y - 28, 24, '#FFC9D4'); } });
    }, [800, 465]);
    /* the ticker under the chart: one strip of BUY and SELL, drawn once and slid along */
    const tk = document.createElement('canvas'); tk.width = 1024; tk.height = 78;
    const tc = tk.getContext('2d'); tc.fillStyle = '#17091D'; tc.fillRect(0, 0, 1024, 78);
    for (let k = 0; k < 4; k++) { const x = k * 256; say(tc, 'BUY', x + 24, 40, 40, '#B4E3CC', 'left'); tri(tc, x + 120, 38, 17, true, '#B4E3CC'); say(tc, 'SELL', x + 150, 40, 40, '#FFC9D4', 'left'); tri(tc, x + 242, 38, 17, false, '#FFC9D4'); }
    const tex = new T.CanvasTexture(tk); tex.colorSpace = T.SRGBColorSpace; tex.wrapS = T.RepeatWrapping; tex.repeat.set(.5, 1);
    const strip = new T.Mesh(new T.PlaneGeometry(7.9, .6), new T.MeshBasicMaterial({ map: tex })); strip.position.set(0, 1.65, 1.53); g.add(strip); screenMats.push(strip.material);
    [[-9.3, 5], [-10.3, 3], [9.3, 4], [10.3, 6]].forEach(([x, n]) => { for (let i = 0; i < n; i++) { const coin = new T.Mesh(tankGeo, flat(0xFFB800)); coin.scale.set(1.5, .22, 1.5); coin.position.set(x, .5 + .11 + i * .24, 5.6); coin.castShadow = true; g.add(coin); } });
    let key = -1;
    return (t) => {
      tex.offset.x = (t * .05) % 1;
      const c = t % 9, shown = c < 6.4 ? Math.floor(c / 6.4 * N) + 1 : N;
      if (shown !== key) { key = shown; chart.redraw(shown); }
    };
  });

  /* The tools: a workshop. Its wall screen shows one group at a time (languages, machine learning, data, software, courses) with the real names,
     and a kiosk for each group out front lifts and turns while its group is on show. */
  add('tools', (g) => {
    const GROUPS = [
      { name: 'Languages', key: 'marigold', css: '#FFB800', items: ['Python', 'C++', 'C', 'JavaScript'], size: 66 },
      { name: 'Machine learning', key: 'pink', css: '#FFC9D4', items: ['PyTorch', 'scikit-learn', 'XGBoost', 'LightGBM', 'CatBoost'], size: 66 },
      { name: 'Data', key: 'mint', css: '#B4E3CC', items: ['Pandas', 'NumPy', 'Matplotlib', 'Plotly'], size: 66 },
      { name: 'Software', key: 'white', css: '#F5EEF7', items: ['Django', 'HTML', 'CSS', 'Git'], size: 66 },
      { name: 'Courses', key: 'grey', css: '#CFC6D6', items: ['AI, machine learning and deep learning', 'Fundamentals of computing', 'Linear algebra', 'Real analysis', 'Differential equations'], size: 44, h: 64, gap: 12, y0: 112 },
    ];
    const HOLD = 3.8, STEP = .16;
    plaza(g, 20, 18);
    /* the workshop: a wide hall with a flat roof, a sign board on top and a door */
    box(g, 'white', 0, .5, -3, 13.4, 7.6, 6);
    plain(g, 0x8F849A, 0, 8.1, -3, 13.8, .3, 6.4);
    plain(g, 0x24102B, 0, 8.4, -2.9, 8.6, 1.7, .3);
    sign(g, 8.2, 1.4, 0, 9.25, -2.74, 'What I work with', '#FFB800', '#24102B', 62);
    [-4.6, 4.6].forEach((x) => plain(g, 0x5B4B66, x, 8.4, -4.5, .8, 1.1, .8));
    const wall = screen(g, 11.6, 5.3, 0, 4.9, .03, (c, W, H, gi = 0, shown = 99) => {
      const G = GROUPS[gi];
      c.fillStyle = '#17091D'; c.fillRect(0, 0, W, H);
      say(c, G.name, 44, 62, 84, '#F5EEF7', 'left');
      say(c, (gi + 1) + ' of ' + GROUPS.length, W - 44, 62, 40, G.css, 'right', 600);
      const h = G.h || 76, gap = G.gap || 16; let x = 44, y = G.y0 || 132;
      G.items.forEach((s, i) => {
        if (i >= shown) return;
        let size = G.size; c.font = '800 ' + size + 'px ' + FONT;
        while (c.measureText(s).width + 52 > W - 88 && size > 30) { size -= 2; c.font = '800 ' + size + 'px ' + FONT; }
        const w = c.measureText(s).width + 52;
        if (x + w > W - 44 && x > 44) { x = 44; y += h + gap; }
        c.fillStyle = G.css; pill(c, x, y, w, h, h / 2); c.fill();
        say(c, s, x + w / 2, y + h / 2 + 3, size, '#24102B', 'center', 800);
        x += w + gap;
      });
      const sw = (W - 88 - 4 * 12) / 5;
      GROUPS.forEach((o, i) => { c.globalAlpha = i === gi ? 1 : .28; c.fillStyle = o.css; c.fillRect(44 + i * (sw + 12), H - 46, sw, 14); });
      c.globalAlpha = 1;
    }, [1024, 466]);
    lit(g, 0xFFB800, 0, .5, 0.04, 1.9, 1.5, .08);
    /* one kiosk for each group, with a small shape above it that says what the group is */
    const kiosks = GROUPS.map((G, i) => {
      const x = (i - 2) * 3.75, grp = new T.Group(); grp.position.set(x, 0, 4.6); g.add(grp);
      plain(grp, COL[G.key], 0, .5, 0, 2.9, 1.5, 1.8);
      plain(grp, 0x8F849A, 0, 2.0, 0, 3.2, .22, 2.1);
      sign(grp, 2.7, .7, 0, 1.25, .92, G.name, '#24102B', G.css, i === 1 ? 54 : 66);
      const icon = new T.Group(); icon.position.y = 2.4; grp.add(icon);
      const c = COL[G.key], ball = (r, px, py, pz) => { const m = new T.Mesh(sphereGeo, flat(c)); m.scale.setScalar(r); m.position.set(px, py, pz); m.castShadow = true; icon.add(m); return m; };
      if (i === 0) { [[-.35, .95, 1], [-.35, .55, -1], [.35, .95, -1], [.35, .55, 1]].forEach(([px, py, sg]) => { const arm = plain(icon, c, 0, 0, 0, .62, .15, .2); arm.position.set(px, py, 0); arm.rotation.z = sg * Math.PI / 4; }); const sl = plain(icon, c, 0, 0, 0, .13, .95, .2); sl.position.set(0, .75, 0); sl.rotation.z = -.3; } // </>
      else if (i === 1) { ball(.5, -.42, .55, 0); ball(.5, .42, .55, 0); ball(.34, 0, .3, 0); }
      else if (i === 2) { plain(icon, c, -.6, 0, 0, .5, .6, .5); plain(icon, c, 0, 0, 0, .5, 1.2, .5); plain(icon, c, .6, 0, 0, .5, .9, .5); }
      else if (i === 3) { const ring = new T.Mesh(ringGeo, flat(c)); ring.scale.setScalar(.62); ring.position.y = .65; icon.add(ring); for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2, tooth = plain(icon, c, Math.cos(a) * .68, 0, 0, .26, .26, .3); tooth.position.set(Math.cos(a) * .68, .65 + Math.sin(a) * .68, 0); tooth.rotation.z = a; } }
      else { plain(icon, c, 0, 0, 0, 1.5, .28, 1.1); plain(icon, c, .06, .28, 0, 1.4, .28, 1.0); plain(icon, c, -.05, .56, 0, 1.45, .28, 1.05); }
      return { grp, icon };
    });
    [[-9.4, 6.4], [9.3, 6.6], [-9.2, -7.2], [9.2, -7.4]].forEach(([x, z], i) => { plain(g, 0x7A5C4A, x, .5, z, .2, .8, .2); const c = new T.Mesh(coneGeo, flat([0x5AA47F, 0x6BAE8F, 0x3F8F6B][i % 3])); c.scale.set(.9, 1.7, .9); c.position.set(x, 1.3 + .85, z); c.castShadow = true; g.add(c); });
    let key = '', last = 0;
    return (t) => {
      const gi = Math.floor(t / HOLD) % GROUPS.length, tin = t % HOLD, shown = Math.floor(tin / STEP) + 1, k = gi + ':' + Math.min(shown, GROUPS[gi].items.length);
      if (k !== key) { key = k; wall.redraw(gi, shown); }
      const dt = Math.min(.1, t - last); last = t;
      kiosks.forEach((o, i) => {
        const on = i === gi;
        o.icon.position.y += ((on ? 3.0 : 2.4) - o.icon.position.y) * Math.min(1, dt * 6);
        if (on) o.icon.rotation.y += dt * 1.8; else o.icon.rotation.y *= 1 - Math.min(1, dt * 5);
      });
    };
  });

  /* Studying: the IIT Kanpur campus. Two wings for school (93.4% and 93.2%) and a clock tower for the degree. */
  add('study', (g) => {
    const R = rand(7), clock = (c, W, H, t = 0) => {
      c.fillStyle = '#F5EEF7'; c.fillRect(0, 0, W, H); c.strokeStyle = '#24102B'; c.fillStyle = '#24102B'; c.lineCap = 'round';
      c.lineWidth = 8; c.beginPath(); c.arc(W / 2, H / 2, W / 2 - 14, 0, Math.PI * 2); c.stroke();
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; c.lineWidth = i % 3 ? 5 : 10; c.beginPath(); c.moveTo(W / 2 + Math.sin(a) * (W / 2 - 38), H / 2 - Math.cos(a) * (W / 2 - 38)); c.lineTo(W / 2 + Math.sin(a) * (W / 2 - 24), H / 2 - Math.cos(a) * (W / 2 - 24)); c.stroke(); }
      const hand = (a, len, w) => { c.lineWidth = w; c.beginPath(); c.moveTo(W / 2, H / 2); c.lineTo(W / 2 + Math.sin(a) * len, H / 2 - Math.cos(a) * len); c.stroke(); };
      hand(t / 43200 * Math.PI * 2, W * .26, 9); hand(t / 3600 * Math.PI * 2, W * .38, 6);
    };
    plaza(g, 22, 13);
    box(g, 'mint', 0, .5, -2.2, 3.6, 12.4, 3.6);
    plain(g, 0xFFB800, 0, 12.9, -2.2, 3.9, .5, 3.9);
    const roof = new T.Mesh(roofGeo, flat(0xC48600)); roof.scale.set(3.6, 2.2, 3.6); roof.position.set(0, 13.4 + 1.1, -2.2); roof.castShadow = true; g.add(roof);
    const face = screen(g, 2.5, 2.5, 0, 10.2, -.38, clock, [256, 256]);
    building(g, 'pink', -7.6, .5, -1.5, 4.6, 3.2, 4.2, R);
    building(g, 'marigold', 7.6, .5, -1.5, 4.6, 5.6, 4.2, R);
    plain(g, 0x2F5E4A, 0, .5, 3.4, 11, .12, 4.6);
    [[-4.2, 3.4], [4.2, 3.4], [-1.8, 4.6], [1.8, 4.2]].forEach(([x, z], i) => { plain(g, 0x7A5C4A, x, .5, z, .2, .8, .2); const c = new T.Mesh(coneGeo, flat([0x5AA47F, 0x6BAE8F, 0x3F8F6B][i % 3])); c.scale.set(.9, 1.7, .9); c.position.set(x, 1.3 + .85, z); c.castShadow = true; g.add(c); });
    let sec = -1;
    return (t) => { const s = Math.floor(t * 4); if (s !== sec) { sec = s; face.redraw(t * 30); } };
  });

  /* The city between the districts: towers that step back, mid-rise blocks with roof tanks, and houses with pitched roofs.
     Each kind is one instanced mesh, so hundreds of buildings cost a handful of draw calls. */
  const R = rand(3), walls = [], caps = [], roofs = [], tanks = [], aerials = [], plants = [], trunks = [], crowns = [];
  const wallCols = [0x4A3A57, 0x3D2E4A, 0x5B4B66, 0x6F5E7C, 0x46304F, 0x365A52, 0x5A3F4F, 0x6B5B3A, 0x52445E];
  const roofCols = [0x8A4A5E, 0x7A5A1E, 0x3F6E59, 0x5B4B66];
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
  /* [half the width to fit, camera elevation in degrees, sideways angle, height of the look-at point, half the height to fit] */
  const SPEC = { dice: [9, 22, .18, 5.5, 9], grid: [14.5, 40, -.28, 1.5, 12], neuro: [9.2, 30, .22, 4.6, 11], friday: [9.6, 30, -.2, 6.6, 13.5], quant: [11.8, 27, .18, 4.4, 11.5], tools: [11, 34, -.25, 3, 11], study: [12, 22, .24, 5.5, 11.5] };
  const defaultLayout = stops.map(() => ({ free: innerWidth * .45, dx: 0 }));
  let layout = defaultLayout, keys = [];
  const buildKeys = () => {
    const tanH = Math.tan(34 * Math.PI / 360), aspect = innerWidth / innerHeight;
    keys = stops.map((id, i) => {
      const sp = SPEC[id], L = layout[i] || defaultLayout[0];
      if (!sp) return { ...kf(6, 6, 118, 36, .3, 0), dx: L.dx };
      const [r, elev, az, ly, hv] = sp, free = Math.max(L.free, innerWidth * .3);
      const dist = Math.max(24, (2 * r * 1.12) / ((free / innerWidth) * 2 * tanH * aspect), (hv * 1.18) / tanH); // wide enough for the free area, and tall enough for the window
      return { ...kf(...at[id], dist, elev, az, ly), dx: L.dx };
    });
  };
  buildKeys();

  /* Size, theme, pointer */
  const size = () => { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); buildKeys(); };
  size(); addEventListener('resize', size);
  /* This world is dark only: a night city. */
  hemi.intensity = .72; sun.intensity = 1.3; night.value = 1;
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
    const lastStop = stops.length - 1, overview = Math.max(0, 1 - u, u - (lastStop - 1));
    districts.forEach(({ g, name, screens, update }, k) => {
      const s = Math.min(1, Math.max(0, (t - .25 - k * .11) / .9)); g.scale.y = Math.max(.001, back(s)); update(t);
      const w = Math.max(.3, 1 - Math.abs(u - stops.indexOf(name)), overview); // the screens of the district you are at shine; the rest are dimmed, so only the one you are looking at reads
      screens.forEach((m) => m.color.setScalar(w));
    });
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
    stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, u, stops: keys.length, districts: districts.length, buildings: walls.length, shine: Object.fromEntries(districts.map((d) => [d.name, +(d.screens[0] ? d.screens[0].color.r : 1).toFixed(2)])) }),
  };
}
