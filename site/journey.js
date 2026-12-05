// egouda.xyz: one continuous 3D world. Scrolling flies the camera down a spiral around glowing
// mycelium, stopping at each project, to the server everything grows from. Native scroll snap
// settles each swipe on a stop; the camera follows with eased, frame-rate independent inertia.
// Phones come first: the world draws only while something moves (see "frames" below), the
// heavy building waits until the title has painted, and the robot arrives pre-packed.
import * as THREE from '/vendor/three/three.module.min.js';
import { EffectComposer } from '/vendor/three/postprocessing/EffectComposer.js';
import { RenderPass } from '/vendor/three/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '/vendor/three/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '/vendor/three/postprocessing/OutputPass.js';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const BIRCH = new THREE.Color('#e9e4d8'), FOX = new THREE.Color('#a6ffcb'), CHANT = new THREE.Color('#f2a03d'), VIOLET = new THREE.Color('#b9a6ff'), BG = new THREE.Color('#0d0a07');
const glow = (c, k) => c.clone().multiplyScalar(k);
const smooth = (u) => u * u * u * (u * (u * 6 - 15) + 10);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const R = Math.random;
const nextPaint = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0))); // let the browser show the page first

await nextPaint(); // the title and text are plain HTML; paint them before any 3D work

/* ---------- renderer, scene, bloom ---------- */
const canvas = document.getElementById('world');
let renderer;
// No antialias: the scene renders into the bloom composer's own target, so canvas MSAA never
// touched it, it only cost memory. Default power preference keeps laptops on the efficient GPU.
try { renderer = new THREE.WebGLRenderer({ canvas }); }
catch (error) { document.documentElement.classList.add('nogl'); throw error; } // no WebGL: plain text page
// At most 1.5 device pixels per CSS pixel, and at most ~3.2 million pixels on big screens.
const pixelRatio = (w, h) => Math.max(1, Math.min(1.5, devicePixelRatio || 1, Math.sqrt(3.2e6 / (w * h))));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.background = BG;
scene.fog = new THREE.FogExp2(BG, 0.0105);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.85, 0.55, 0.12);
composer.addPass(bloom);
composer.addPass(new OutputPass());
scene.add(new THREE.HemisphereLight('#4b6b5a', '#120c08', 0.7));
const key = new THREE.PointLight('#f2a03d', 70, 90, 1.6); key.position.set(0, -74, 12); scene.add(key);

/* ---------- the route: projects sit on a spiral around the network ---------- */
const PROJECTS = 8, RADIUS = 28;
const spot = (k) => { const a = 0.9 + k * 1.25, y = 6 - k * 10; return { a, y, obj: V3(Math.cos(a) * RADIUS, y, Math.sin(a) * RADIUS) }; };
const STOPS = [{ cam: V3(0, 42, 98), look: V3(0, -20, 0) }];
for (let k = 0; k < PROJECTS; k++) {
  const { a, y, obj } = spot(k);
  STOPS.push({ cam: V3(Math.cos(a) * (RADIUS + 23), y + 4, Math.sin(a) * (RADIUS + 23)), look: obj.clone().add(V3(0, k === 3 ? 0 : -3, 0)), obj });
}
const aBottom = 0.9 + PROJECTS * 1.25;
STOPS.push({ cam: V3(Math.cos(aBottom) * 30, -70, Math.sin(aBottom) * 30), look: V3(0, -84, 0), obj: V3(0, -82, 0) }); // the machine
STOPS.push({ cam: V3(0, -24, 178), look: V3(0, -30, 0) }); // contact: pull back over everything
const camPath = new THREE.CatmullRomCurve3(STOPS.map((s) => s.cam), false, 'centripetal');
const lookPath = new THREE.CatmullRomCurve3(STOPS.map((s) => s.look), false, 'centripetal');

/* ---------- mycelium: 3D space colonisation from the server upward ---------- */
function mycelium() {
  const food = [];
  for (let i = 0; i < 1400; i++) { // a twisting column from the machine to the surface, widening as it rises
    const y = -78 + R() * 92, a = R() * Math.PI * 2, r = Math.sqrt(R()) * (8 + (y + 78) * 0.24);
    food.push(V3(Math.cos(a + y * 0.03) * r, y, Math.sin(a + y * 0.03) * r));
  }
  for (let k = 0; k < PROJECTS; k++) { // tendrils reaching out toward each project
    const o = spot(k).obj;
    for (let i = 0; i < 70; i++) { const t = 0.35 + R() * 0.45; food.push(V3(o.x * t + (R() - 0.5) * 6, o.y + (R() - 0.5) * 6, o.z * t + (R() - 0.5) * 6)); }
  }
  // Keep clear the camera's route and its line of sight to each object, so threads are backdrop, not clutter.
  const tunnel = camPath.getSpacedPoints(160), sight = STOPS.filter((s) => s.obj).map((s) => new THREE.Line3(s.cam, s.obj)), near = V3(0, 0, 0);
  for (let i = food.length - 1; i >= 0; i--) {
    const f = food[i];
    if (tunnel.some((c) => c.distanceToSquared(f) < 13 * 13) || sight.some((l) => l.closestPointToPoint(f, true, near).distanceToSquared(f) < 9 * 9)) food.splice(i, 1);
  }
  for (let y = -72; y < 14; y += 2.2) food.push(V3(Math.sin(y * 0.11) * 3 + (R() - 0.5), y, Math.cos(y * 0.09) * 2 + (R() - 0.5))); // a trunk, so growth always starts
  const nodes = [{ p: V3(0, -74, 0), parent: -1, depth: 0 }];
  // Spatial hash with number keys (string keys made this loop the slowest part of the page load).
  const CELL = 10, grid = new Map(), cellKey = (x, y, z) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
  const keyOf = (v) => cellKey(Math.floor(v.x / CELL), Math.floor(v.y / CELL), Math.floor(v.z / CELL));
  grid.set(keyOf(nodes[0].p), [0]);
  const add = (n) => { nodes.push(n); const k = keyOf(n.p); (grid.get(k) || grid.set(k, []).get(k)).push(nodes.length - 1); };
  const reach = 12 * 12, eat = 2.2 * 2.2, step = 1.3;
  for (let iter = 0; iter < 500 && food.length; iter++) {
    const pull = new Map();
    for (let i = food.length - 1; i >= 0; i--) {
      const f = food[i]; let best = -1, bd = reach;
      const cx = Math.floor(f.x / CELL), cy = Math.floor(f.y / CELL), cz = Math.floor(f.z / CELL);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const cell = grid.get(cellKey(cx + a, cy + b, cz + c)); if (!cell) continue;
        for (const j of cell) { const q = nodes[j].p.distanceToSquared(f); if (q < bd) { bd = q; best = j; } }
      }
      if (best < 0) continue;
      if (bd < eat) { food.splice(i, 1); continue; }
      const v = pull.get(best) || V3(0, 0, 0); v.add(f.clone().sub(nodes[best].p).normalize()); pull.set(best, v);
    }
    if (!pull.size) break;
    pull.forEach((v, j) => {
      if (v.lengthSq() < 0.04) return;
      const n = nodes[j];
      add({ p: n.p.clone().add(v.normalize().multiplyScalar(step)).add(V3((R() - 0.5) * 0.3, (R() - 0.5) * 0.3, (R() - 0.5) * 0.3)), parent: j, depth: n.depth + 1 });
    });
  }
  const pos = new Float32Array((nodes.length - 1) * 6), col = new Float32Array((nodes.length - 1) * 6);
  const maxDepth = nodes.reduce((m, n) => Math.max(m, n.depth), 1);
  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[nodes[i].parent].p, b = nodes[i].p, k = (i - 1) * 6, c = new THREE.Color('#4a9d75').multiplyScalar(0.4 + 0.85 * (nodes[i].depth / maxDepth));
    pos.set([a.x, a.y, a.z, b.x, b.y, b.z], k); col.set([c.r, c.g, c.b, c.r, c.g, c.b], k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(lines);
  return { nodes, lines, segments: nodes.length - 1 };
}
await nextPaint(); // split the start-up work into short pieces so the page stays responsive
const net = mycelium();
await nextPaint();

/* ---------- pulses: amber light travelling from the machine out to the tips ---------- */
const PULSES = still ? 0 : 44;
const pulseGeo = new THREE.BufferGeometry();
pulseGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Math.max(1, PULSES) * 3), 3));
const sprite = (inner, outer) => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, inner); g.addColorStop(0.3, outer); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); };
scene.add(new THREE.Points(pulseGeo, new THREE.PointsMaterial({ size: 2.4, map: sprite('rgba(255,220,170,1)', 'rgba(242,160,61,0.6)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: glow(CHANT, 2) })));
const pathTo = (i) => { const p = []; while (i >= 0 && net.nodes[i]) { p.push(i); i = net.nodes[i].parent; } return p.reverse(); };
const randomTip = (limit) => 1 + Math.floor(R() * Math.max(1, Math.min(limit, net.segments)));
const pulses = net.segments > 0 ? Array.from({ length: PULSES }, () => ({ path: [0], k: 0, speed: 9 + R() * 6 })) : [];

/* ---------- object language: dark solids with glowing edges ---------- */
const dark = () => new THREE.MeshStandardMaterial({ color: '#16110c', roughness: 0.7, metalness: 0.2 });
const edgeMat = (c, k = 1.6) => new THREE.LineBasicMaterial({ color: glow(c, k), transparent: true });
function solid(geometry, colour = BIRCH, k = 1.5, angle = 25) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geometry, dark()));
  g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, angle), edgeMat(colour, k)));
  return g;
}
function wire(geometry, colour = BIRCH, k = 1.5, angle = 25) { return new THREE.LineSegments(new THREE.EdgesGeometry(geometry, angle), edgeMat(colour, k)); }
function label(text, colour) { // a canvas sprite for small live readouts
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const tex = new THREE.CanvasTexture(c), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(8, 2, 1);
  s.userData.set = (t) => { const x = c.getContext('2d'); x.clearRect(0, 0, 256, 64); x.fillStyle = colour; x.font = '500 44px Handjet, monospace'; x.textAlign = 'center'; x.fillText(t, 128, 46); tex.needsUpdate = true; };
  s.userData.set(text); return s;
}
const place = (group, k) => { group.position.copy(STOPS[k].obj); group.lookAt(STOPS[k].cam.x, STOPS[k].obj.y, STOPS[k].cam.z); scene.add(group); return group; };
// Each object's motion runs only while the object is in view.
const animate = [], every = (k, fn) => animate.push({ k, fn });

// 1. Estimation Arena: a fan of cards; the middle one is my bot.
{
  const g = place(new THREE.Group(), 1);
  for (let i = 0; i < 5; i++) {
    const card = solid(new THREE.BoxGeometry(5, 7.2, 0.12), i === 2 ? CHANT : BIRCH, i === 2 ? 2.2 : 1.4);
    card.position.set((i - 2) * 2.2, Math.abs(i - 2) * -0.5, i * 0.2); card.rotation.z = (2 - i) * 0.16; g.add(card);
  }
  const crown = label('#1', '#f2a03d'); crown.position.set(0, 5.6, 0.6); g.add(crown);
  every(1, (t, dt) => { g.rotation.y += Math.sin(t * 0.25) * 0.09 * dt; g.children.forEach((c, i) => { if (i < 5) c.position.y = Math.abs(i - 2) * -0.5 + Math.sin(t * 0.6 + i) * 0.15; }); });
}
// 2. Home Twin: an invented cutaway house (never the real layout), a lamp, a drifting phone.
{
  const g = place(new THREE.Group(), 2);
  g.add(wire(new THREE.BoxGeometry(14, 6, 9), BIRCH, 1.3));
  const roof = wire(new THREE.CylinderGeometry(5.6, 5.6, 14, 3, 1, true).rotateZ(Math.PI / 2).rotateX(Math.PI / 6), BIRCH, 1.3); roof.position.y = 5.8; g.add(roof);
  const divider = wire(new THREE.BoxGeometry(0.1, 6, 9), BIRCH, 0.9); divider.position.x = 1; g.add(divider);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), new THREE.MeshBasicMaterial({ color: CHANT })); bulb.position.set(-3.5, 1.2, 0); g.add(bulb);
  const spill = new THREE.Mesh(new THREE.ConeGeometry(3.2, 4, 24, 1, true), new THREE.MeshBasicMaterial({ color: CHANT, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); spill.position.set(-3.5, -1, 0); g.add(spill);
  const phone = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8), new THREE.MeshBasicMaterial({ color: glow(BIRCH, 2.5) })); g.add(phone);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.05, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: glow(BIRCH, 1.8), transparent: true, side: THREE.DoubleSide, depthWrite: false })); g.add(ring);
  every(2, (t) => {
    const on = 0.5 - 0.5 * Math.cos(t * 0.5);
    bulb.material.color.copy(glow(CHANT, 0.3 + 2.4 * on)); spill.material.opacity = 0.03 + 0.16 * on;
    const k = 0.5 - 0.5 * Math.cos(t * 0.22); phone.position.set(-4 + 9 * k, -2.6, Math.sin(t * 0.3) * 2);
    ring.position.copy(phone.position); const r = (t * 0.6) % 1; ring.scale.setScalar(1 + r * 3); ring.material.opacity = 1 - r;
  });
}
// 3. ggCAD: a caliper measuring a machined hex part, with a live readout.
{
  const g = place(new THREE.Group(), 3);
  g.add(solid(new THREE.BoxGeometry(17, 1.2, 0.5)));
  const fixed = solid(new THREE.BoxGeometry(0.9, 4.6, 0.5)); fixed.position.set(-6.5, -2.9, 0); g.add(fixed);
  const jaw = solid(new THREE.BoxGeometry(0.9, 4.6, 0.5), CHANT, 2); g.add(jaw);
  const read = label('0.00 mm', '#f2a03d'); read.position.set(4.5, 2.2, 0.4); g.add(read);
  const hex = new THREE.Shape(); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; i ? hex.lineTo(Math.cos(a) * 2.6, Math.sin(a) * 2.6) : hex.moveTo(Math.cos(a) * 2.6, Math.sin(a) * 2.6); }
  const hole = new THREE.Path(); hole.absarc(0, 0, 1.1, 0, Math.PI * 2, true); hex.holes.push(hole);
  const nut = solid(new THREE.ExtrudeGeometry(hex, { depth: 1.6, bevelEnabled: false, curveSegments: 24 }).center(), BIRCH, 1.6, 30); nut.position.set(-3.6, -3.6, 0); g.add(nut);
  let last = 0;
  every(3, (t) => {
    const mm = 4.6 + 0.45 * (0.5 + 0.5 * Math.sin(t * 0.35)) ** 2; // closes on the part, then opens a little
    jaw.position.set(-6.5 + mm * 1.06, -2.9, 0); nut.rotation.y = t * 0.3;
    if (t - last > 0.15) { last = t; read.userData.set(`${(mm * 4.93).toFixed(2)} mm`); }
  });
}
// 4. Microduck: the real robot's geometry (Pollen Robotics, CC BY-NC-SA), loaded after the first frame.
// tools/pack_microduck.mjs packs it (gzip, delta-coded, outline edges precomputed; format in that file).
const microduck = place(new THREE.Group(), 4);
async function loadMicroduck() {
  const res = await fetch('/models/microduck.pack');
  if (!res.ok || !('DecompressionStream' in window)) return;
  const buf = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const [nv, ni, ne] = new Uint32Array(buf, 0, 3), bytes = new Uint8Array(buf, 12);
  let at = 0;
  const block = (n) => { const lo = bytes.subarray(at, at + n), hi = bytes.subarray(at + n, at + 2 * n); at += 2 * n; return (i) => { const u = lo[i] | (hi[i] << 8); return (u >>> 1) ^ -(u & 1); }; };
  const pv = block(nv * 3), pos = new Int16Array(nv * 3);
  for (let c = 0; c < 3; c++) for (let i = 0, v = 0; i < nv; i++) { v += pv(c * nv + i); pos[i * 3 + c] = v; }
  const tv = block(ni), tri = new Uint16Array(ni);
  for (let i = 0, high = 0; i < ni; i++) { const v = high - tv(i); if (v === high) high++; tri[i] = v; }
  const ev = block(ne), edges = new Uint16Array(ne);
  for (let i = 0, a = 0; i < ne; i += 2) { a += ev(i); edges[i] = a; edges[i + 1] = a + ev(i + 1); }
  const position = new THREE.BufferAttribute(pos, 3, true), body = new THREE.BufferGeometry(), outline = new THREE.BufferGeometry();
  body.setAttribute('position', position); body.setIndex(new THREE.BufferAttribute(tri, 1));
  body.computeVertexNormals(); // without normals the lighting is NaN, and bloom smears NaN into black blocks
  outline.setAttribute('position', position); outline.setIndex(new THREE.BufferAttribute(edges, 1));
  const duck = new THREE.Group(); duck.add(new THREE.Mesh(body, dark()), new THREE.LineSegments(outline, edgeMat(BIRCH, 1.2)));
  duck.scale.setScalar(12); duck.rotation.y = -Math.PI / 2; microduck.add(duck);
  redraw();
}
every(4, (t, dt) => { microduck.position.y = STOPS[4].obj.y + Math.abs(Math.sin(t * 1.6)) * 0.3; microduck.rotation.y += 0.15 * dt; });
// 5. Inside a Model: an attention map as a field of glowing columns.
{
  const g = place(new THREE.Group(), 5), n = 9, cells = [];
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) cells.push([i, j]);
  const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 1, 0.9).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: '#ffffff' }), cells.length);
  bars.rotation.x = -0.9; bars.position.set(-4, -3, 0); g.add(bars);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  every(5, (t) => {
    for (let i = 0; i < n; i++) {
      const focus = i - 1 - 1.6 * (0.5 + 0.5 * Math.sin(t * 0.3 + i * 0.7)); let sum = 0; const row = [];
      for (let j = 0; j <= i; j++) { const v = Math.exp(-((j - focus) ** 2) / 1.4) + (j === 0 ? 0.35 : 0); row.push(v); sum += v; }
      row.forEach((v, j) => {
        const a = v / sum, idx = (i * (i + 1)) / 2 + j;
        m4.compose(V3(j * 1.05, 0, i * 1.05), q, V3(1, 0.2 + a * 6, 1)); bars.setMatrixAt(idx, m4);
        bars.setColorAt(idx, c.copy(a > 0.35 ? CHANT : BIRCH).multiplyScalar(0.06 + a * 1.1));
      });
    }
    bars.instanceMatrix.needsUpdate = true; bars.instanceColor.needsUpdate = true;
  });
  animate.at(-1).fn(0, 0); bars.computeBoundingSphere(); // pose it once, so view culling sees its real size
}
// 6. GG Research: a population of branching trees evolving toward a light. Weak ones fade and are replaced.
{
  const g = place(new THREE.Group(), 6), light = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), new THREE.MeshBasicMaterial({ color: glow(CHANT, 3) }));
  g.add(light);
  const genome = () => ({ sp: 0.25 + R() * 0.5, dc: 0.68 + R() * 0.12, ln: 2 + R() * 1.4, le: (R() - 0.5) * 0.5 });
  const mutate = (a, b) => { const pick = (k) => (R() < 0.5 ? a[k] : b[k]); return { sp: THREE.MathUtils.clamp(pick('sp') + (R() - 0.5) * 0.12, 0.15, 0.85), dc: THREE.MathUtils.clamp(pick('dc') + (R() - 0.5) * 0.05, 0.6, 0.85), ln: THREE.MathUtils.clamp(pick('ln') + (R() - 0.5) * 0.4, 1.4, 3.8), le: THREE.MathUtils.clamp(pick('le') + (R() - 0.5) * 0.1, -0.4, 0.4) }; };
  const build = (gen, x) => { // breadth-first, so drawRange grows it from the root out
    const pts = [], tips = [], queue = [{ p: V3(x, -5, 0), d: V3(0, 1, 0), l: gen.ln, depth: 0 }];
    while (queue.length) {
      const b = queue.shift(), e = b.p.clone().addScaledVector(b.d, b.l); pts.push(b.p.x, b.p.y, b.p.z, e.x, e.y, e.z);
      if (b.depth >= 5) { tips.push(e); continue; }
      for (const s of [-1, 1]) { const d = b.d.clone().applyAxisAngle(V3(0, 0, 1), s * gen.sp + gen.le).applyAxisAngle(V3(0, 1, 0), s * 0.9); queue.push({ p: e, d, l: b.l * gen.dc, depth: b.depth + 1 }); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); return { geo, tips, count: pts.length / 3 };
  };
  const trees = [-4.5, -1.5, 1.5, 4.5].map((x) => { const gen = genome(), b = build(gen, x), line = new THREE.LineSegments(b.geo, edgeMat(BIRCH, 1.5)); g.add(line); return { x, gen, ...b, line, grow: 0, fade: 1 }; });
  let clock = 0, phase = 'grow';
  every(6, (t, dt) => {
    light.position.set(Math.sin(t * 0.15) * 5, 7 + Math.sin(t * 0.23), 0);
    clock += dt;
    trees.forEach((tr) => { tr.grow = Math.min(tr.count, tr.grow + dt * tr.count / 4); tr.line.geometry.setDrawRange(0, Math.floor(tr.grow / 2) * 2); tr.line.material.opacity = tr.fade; });
    if (phase === 'grow' && clock > 6) {
      trees.forEach((tr) => (tr.fit = tr.tips.reduce((s, p) => s + 1 / (1 + p.distanceTo(light.position)), 0)));
      const order = [...trees].sort((a, b) => b.fit - a.fit); order.slice(2).forEach((tr) => (tr.dying = true)); phase = 'fade'; clock = 0;
    }
    if (phase === 'fade') {
      trees.forEach((tr) => { if (tr.dying) tr.fade = Math.max(0.05, tr.fade - dt * 0.6); });
      if (clock > 2) {
        const best = trees.filter((tr) => !tr.dying);
        trees.forEach((tr) => { if (!tr.dying) return; tr.gen = mutate(best[0].gen, best[1].gen); const b = build(tr.gen, tr.x); tr.line.geometry.dispose(); tr.line.geometry = b.geo; Object.assign(tr, { tips: b.tips, count: b.count, grow: 0, fade: 1, dying: false }); });
        phase = 'grow'; clock = 0;
      }
    }
  });
}
// 7. Mizan: a balance that never quite settles.
{
  const g = place(new THREE.Group(), 7);
  g.add(solid(new THREE.CylinderGeometry(0.3, 0.3, 10, 12), BIRCH, 1.5, 40));
  const base = solid(new THREE.CylinderGeometry(2.6, 3, 0.6, 6), BIRCH, 1.5); base.position.y = -5; g.add(base);
  const beam = new THREE.Group(); beam.position.y = 4.6; g.add(beam);
  beam.add(solid(new THREE.BoxGeometry(12, 0.35, 0.35)));
  const pans = [-6, 6].map((x, i) => { const p = new THREE.Group(); p.position.x = x; beam.add(p); const chain = wire(new THREE.ConeGeometry(1.8, 4, 3, 1, true), BIRCH, 1.2); chain.position.y = -2; p.add(chain); const dish = solid(new THREE.CylinderGeometry(2, 1.6, 0.4, 24), i ? CHANT : BIRCH, 2, 40); dish.position.y = -4.1; p.add(dish); return p; });
  every(7, (t) => { beam.rotation.z = 0.12 * Math.sin(t * 0.3); pans.forEach((p) => (p.rotation.z = -beam.rotation.z)); });
}
// 8. Recharj: a power bank filling cell by cell.
{
  const g = place(new THREE.Group(), 8);
  g.add(wire(new THREE.BoxGeometry(5, 10, 2.2), BIRCH, 1.6));
  const cells = new THREE.InstancedMesh(new THREE.BoxGeometry(3.8, 1.4, 1.4), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 5), m4 = new THREE.Matrix4(), c = new THREE.Color();
  for (let i = 0; i < 5; i++) { cells.setMatrixAt(i, m4.makeTranslation(0, -3.8 + i * 1.9, 0)); cells.setColorAt(i, c.setRGB(0, 0, 0)); }
  g.add(cells); // one draw call for all five cells
  const bolt = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V3(4.4, 3, 0), V3(3.4, 0.2, 0), V3(4.8, 0.2, 0), V3(3.8, -3, 0)]), edgeMat(CHANT, 2.4)); g.add(bolt);
  every(8, (t) => { const level = ((t * 0.12) % 1.3) * 5; for (let i = 0; i < 5; i++) cells.setColorAt(i, c.copy(BIRCH).multiplyScalar(0.04 + 1.5 * THREE.MathUtils.clamp(level - i, 0, 1))); cells.instanceColor.needsUpdate = true; });
}
// 9. The machine: a server with forty breathing lights, where the network is rooted.
{
  const g = new THREE.Group(); g.position.copy(STOPS[9].obj); scene.add(g);
  g.add(solid(new THREE.BoxGeometry(12, 10, 8), CHANT, 1.6));
  const leds = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 40), m4 = new THREE.Matrix4(), c = new THREE.Color();
  for (let i = 0; i < 40; i++) { m4.setPosition(-4.2 + (i % 10) * 0.93, 3 - Math.floor(i / 10) * 2, 4.05); leds.setMatrixAt(i, m4); }
  g.add(leds); g.lookAt(STOPS[9].cam.x, g.position.y, STOPS[9].cam.z);
  every(9, (t) => { for (let i = 0; i < 40; i++) { const b = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * (0.6 + (i % 7) * 0.08) + i)); leds.setColorAt(i, c.copy(i % 13 === 0 ? CHANT : FOX).multiplyScalar(b * 2.4)); } leds.instanceColor.needsUpdate = true; key.intensity = 60 + Math.sin(t * 0.8) * 12; });
}

/* ---------- scroll → eased camera along the route ---------- */
const overlays = [...document.querySelectorAll('.stop')], dots = [...document.querySelectorAll('.progress i')], hint = document.getElementById('hint');
let target = 0, shown = 0, grown = still ? net.segments : 0;
const readScroll = () => { const max = document.documentElement.scrollHeight - innerHeight; target = max > 0 ? scrollY / max : 0; };
let drawnW = 0, drawnH = 0;
function resize() { // size to the canvas box (100lvh), so a phone's sliding address bar doesn't rebuild the bloom buffers
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  if (w === drawnW && h === drawnH) return;
  drawnW = w; drawnH = h;
  const ratio = pixelRatio(w, h);
  renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); composer.setPixelRatio(ratio); composer.setSize(w, h);
  camera.aspect = w / h; camera.fov = w < h ? 64 : 50; camera.updateProjectionMatrix();
  redraw();
}
dots.forEach((d, i) => d.addEventListener('click', () => scrollTo({ top: (document.documentElement.scrollHeight - innerHeight) * (i / (STOPS.length - 1)), behavior: still ? 'auto' : 'smooth' })));

const segs = STOPS.length - 1, eased = (p) => { const s = Math.min(segs - 1e-6, p * segs), i = Math.floor(s); return (i + smooth(s - i)) / segs; };
const camPos = V3(0, 0, 0), lookAt = V3(0, 0, 0), sway = V3(0, 0, 0);
const frustum = new THREE.Frustum(), viewProjection = new THREE.Matrix4(), reach = new THREE.Sphere();
const shownOpacity = overlays.map(() => -1);
let worldTime = 0, firstFrame = true;

function draw(dt) {
  worldTime += dt; const t = worldTime;
  shown += (target - shown) * (still ? 1 : 1 - Math.exp(-dt * 2.6));
  if (Math.abs(target - shown) < 2e-5) shown = target; // settle exactly, so the loop can rest
  const u = eased(shown);
  camPath.getPoint(u, camPos); lookPath.getPoint(u, lookAt);
  if (!still) sway.set(Math.sin(t * 0.21) * 0.8, Math.sin(t * 0.17) * 0.6, 0);
  camera.position.copy(camPos).add(sway); camera.lookAt(lookAt);
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));

  if (grown < net.segments) { grown = Math.min(net.segments, grown + net.segments * dt / 7); net.lines.geometry.setDrawRange(0, Math.floor(grown) * 2); }
  if (pulses.length) {
    const pp = pulseGeo.attributes.position;
    pulses.forEach((p, i) => {
      p.k += dt * p.speed;
      if (p.k >= p.path.length - 1) { p.path = pathTo(randomTip(grown)); p.k = 0; }
      if (p.path.length < 2) { pp.setXYZ(i, 0, -74, 0); return; }
      const a = net.nodes[p.path[Math.floor(p.k)]].p, b = net.nodes[p.path[Math.min(p.path.length - 1, Math.floor(p.k) + 1)]].p, f = p.k % 1;
      pp.setXYZ(i, a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, a.z + (b.z - a.z) * f);
    });
    pp.needsUpdate = true;
  }
  if (still) { if (firstFrame) animate.forEach((a) => a.fn(8, 0)); } // reduced motion: everything posed once, then still
  else animate.forEach((a) => { if (frustum.intersectsSphere(reach.set(STOPS[a.k].obj, 14))) a.fn(t, dt); });

  const at = shown * segs, travel = Math.min(1, Math.abs(at - Math.round(at)) * 2.5);
  net.lines.material.opacity = 0.38 + 0.37 * travel;
  overlays.forEach((el, i) => {
    const d = Math.abs(at - i), o = Math.max(0, 1 - d * 2.6);
    if (o === 0 && shownOpacity[i] === 0) return; // already hidden: leave the DOM alone
    shownOpacity[i] = o; el.style.opacity = o.toFixed(3); el.style.transform = `translateY(${(d * 26).toFixed(1)}px)`; el.classList.toggle('on', o > 0.5);
  });
  dots.forEach((d, i) => d.classList.toggle('on', Math.round(at) === i));
  hint.style.opacity = shown < 0.02 ? 1 : 0;
  composer.render();
  firstFrame = false;
}

/* ---------- frames: draw only while something on screen changes ---------- */
// Flying between stops and the opening growth draw every display frame. Once settled, the slow
// ambient motion draws 30 frames a second, and after 20 s with no scroll, touch, mouse or key
// the world holds still and nothing runs until the visitor does something. A hidden tab draws
// nothing. Reduced motion draws only when the view changes.
const AMBIENT_FPS = 30, REST_AFTER_MS = 20000;
let raf = 0, timer = 0, lastDrawn = 0, lastInput = performance.now(), dirty = true;
function schedule(delay = 0) {
  if (raf || timer || document.hidden) return;
  if (delay > 0) timer = setTimeout(() => { timer = 0; schedule(); }, delay);
  else raf = requestAnimationFrame(frame);
}
function wake() { lastInput = performance.now(); if (timer) { clearTimeout(timer); timer = 0; } schedule(); }
function redraw() { dirty = true; schedule(); }
function frame(now) {
  raf = 0;
  const moving = shown !== target || grown < net.segments;
  const ambient = !still && now - lastInput < REST_AFTER_MS;
  if (!moving && !dirty && !ambient) { lastDrawn = 0; return; } // rest
  const wait = 1000 / AMBIENT_FPS - (now - lastDrawn);
  if (!moving && !dirty && wait > 2) { schedule(wait); return; }
  const dt = lastDrawn ? Math.min(0.05, (now - lastDrawn) / 1000) : 1 / 60;
  lastDrawn = now; dirty = false;
  try { draw(dt); } catch (error) { console.error(error); }
  schedule(shown === target && grown >= net.segments ? 1000 / AMBIENT_FPS - 8 : 0); // settled: sleep until the next ambient frame
}
addEventListener('scroll', () => { readScroll(); wake(); }, { passive: true });
for (const type of ['pointermove', 'pointerdown', 'wheel', 'keydown', 'focus']) addEventListener(type, wake, { passive: true });
addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { cancelAnimationFrame(raf); clearTimeout(timer); raf = timer = 0; lastDrawn = 0; } else wake();
});
resize(); readScroll(); schedule();
loadMicroduck().catch(() => {});
if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { THREE, scene, camera, renderer });
