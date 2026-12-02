// Prototype: one continuous 3D world. Scrolling flies the camera down through glowing mycelium,
// past each project, to the server it all grows from. Motion is eased and frame-rate independent.
import * as THREE from '/vendor/three/three.module.min.js';
import { EffectComposer } from '/vendor/three/postprocessing/EffectComposer.js';
import { RenderPass } from '/vendor/three/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '/vendor/three/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '/vendor/three/postprocessing/OutputPass.js';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FOX = new THREE.Color('#a6ffcb'), CHANT = new THREE.Color('#f2a03d'), BG = new THREE.Color('#0d0a07');
const glow = (c, k) => c.clone().multiplyScalar(k);
const smooth = (u) => u * u * u * (u * (u * 6 - 15) + 10); // smootherstep: rest at each stop, glide between

/* ---------- renderer, scene, bloom ---------- */
const canvas = document.getElementById('world');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
catch (error) { document.documentElement.classList.add('nogl'); throw error; } // no WebGL: the text shows as a plain page
renderer.setPixelRatio(Math.min(1.5, devicePixelRatio || 1));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.background = BG;
scene.fog = new THREE.FogExp2(BG, 0.011);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.85, 0.55, 0.12);
composer.addPass(bloom);
composer.addPass(new OutputPass());
scene.add(new THREE.HemisphereLight('#4b6b5a', '#120c08', 0.6));
const key = new THREE.PointLight('#f2a03d', 60, 80, 1.6); key.position.set(0, -50, 10); scene.add(key);

/* ---------- where things are: one stop per project ---------- */
const STOPS = [
  { cam: [0, 34, 78], look: [0, -6, 0] },      // surface
  { cam: [56, -4, 44], look: [32, -10, 10] },  // Estimation Arena
  { cam: [-38, -24, 30], look: [-16, -32, 4] },// Microduck
  { cam: [18, -48, 30], look: [0, -58, 0] },   // the machine
  { cam: [0, -14, 120], look: [0, -28, 0] },   // contact: pull back over the whole network
];
const camPath = new THREE.CatmullRomCurve3(STOPS.map((s) => new THREE.Vector3(...s.cam)), false, 'centripetal');
const lookPath = new THREE.CatmullRomCurve3(STOPS.map((s) => new THREE.Vector3(...s.look)), false, 'centripetal');

/* ---------- mycelium: 3D space colonisation from the server upward ---------- */
function mycelium() {
  const R = Math.random, food = [];
  const clump = (c, n, s) => { for (let i = 0; i < n; i++) food.push(new THREE.Vector3(c[0] + (R() - 0.5) * s, c[1] + (R() - 0.5) * s, c[2] + (R() - 0.5) * s)); };
  for (let i = 0; i < 900; i++) { // a twisting column from the machine up to the surface
    const y = -60 + R() * 80, a = R() * Math.PI * 2, r = Math.sqrt(R()) * (10 + (y + 60) * 0.35);
    food.push(new THREE.Vector3(Math.cos(a + y * 0.03) * r, y, Math.sin(a + y * 0.03) * r * 0.8));
  }
  clump([26, -10, 4], 90, 12); clump([-16, -32, 4], 160, 16);
  const tunnel = camPath.getSpacedPoints(80);
  for (let i = food.length - 1; i >= 0; i--) if (tunnel.some((c) => c.distanceToSquared(food[i]) < 15 * 15)) food.splice(i, 1);
  for (let i = food.length - 1; i >= 0; i--) { const f = food[i]; if (f.distanceToSquared(new THREE.Vector3(32, -10, 10)) < 7 * 7 || f.distanceToSquared(new THREE.Vector3(-16, -32, 4)) < 6 * 6) food.splice(i, 1); }
  // A guaranteed trunk straight up from the server, so growth always has somewhere to start.
  for (let y = -50; y < 16; y += 2.2) food.push(new THREE.Vector3(Math.sin(y * 0.11) * 3 + (R() - 0.5), y, Math.cos(y * 0.09) * 2 + (R() - 0.5)));
  const nodes = [{ p: new THREE.Vector3(0, -52, 0), parent: -1, depth: 0 }];
  const CELL = 10, grid = new Map(), keyOf = (v) => `${Math.floor(v.x / CELL)},${Math.floor(v.y / CELL)},${Math.floor(v.z / CELL)}`;
  const add = (n) => { nodes.push(n); const k = keyOf(n.p); (grid.get(k) || grid.set(k, []).get(k)).push(nodes.length - 1); };
  grid.set(keyOf(nodes[0].p), [0]);
  const reach = 12 * 12, eat = 2.2 * 2.2, step = 1.3;
  for (let iter = 0; iter < 400 && food.length; iter++) {
    const pull = new Map();
    for (let i = food.length - 1; i >= 0; i--) {
      const f = food[i]; let best = -1, bd = reach;
      const cx = Math.floor(f.x / CELL), cy = Math.floor(f.y / CELL), cz = Math.floor(f.z / CELL);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const cell = grid.get(`${cx + a},${cy + b},${cz + c}`); if (!cell) continue;
        for (const j of cell) { const q = nodes[j].p.distanceToSquared(f); if (q < bd) { bd = q; best = j; } }
      }
      if (best < 0) continue;
      if (bd < eat) { food.splice(i, 1); continue; }
      const v = pull.get(best) || new THREE.Vector3(); v.add(f.clone().sub(nodes[best].p).normalize()); pull.set(best, v);
    }
    if (!pull.size) break;
    pull.forEach((v, j) => {
      if (v.lengthSq() < 0.04) return;
      const n = nodes[j];
      add({ p: n.p.clone().add(v.normalize().multiplyScalar(step)).add(new THREE.Vector3((R() - 0.5) * 0.3, (R() - 0.5) * 0.3, (R() - 0.5) * 0.3)), parent: j, depth: n.depth + 1 });
    });
  }
  // Segments in growth order, coloured brighter near the tips, so drawRange can "grow" it.
  const pos = new Float32Array((nodes.length - 1) * 6), col = new Float32Array((nodes.length - 1) * 6);
  const maxDepth = nodes.reduce((m, n) => Math.max(m, n.depth), 1);
  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[nodes[i].parent].p, b = nodes[i].p, k = (i - 1) * 6;
    pos.set([a.x, a.y, a.z, b.x, b.y, b.z], k);
    const c = glow(FOX, 0.5 + 1.4 * (nodes[i].depth / maxDepth));
    col.set([c.r, c.g, c.b, c.r, c.g, c.b], k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(lines);
  return { nodes, lines, segments: nodes.length - 1 };
}
const net = mycelium();

/* ---------- pulses: amber light travelling from the machine out to the tips ---------- */
const PULSES = still ? 0 : 36;
const pulseGeo = new THREE.BufferGeometry();
pulseGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PULSES * 3), 3));
const pulseDot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,220,170,1)'); g.addColorStop(0.3, 'rgba(242,160,61,0.6)'); g.addColorStop(1, 'rgba(242,160,61,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
scene.add(new THREE.Points(pulseGeo, new THREE.PointsMaterial({ size: 2.4, map: pulseDot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: glow(CHANT, 2) })));
const pathTo = (i) => { const p = []; while (i >= 0 && net.nodes[i]) { p.push(i); i = net.nodes[i].parent; } return p.reverse(); };
const randomTip = (limit) => 1 + Math.floor(Math.random() * Math.max(1, Math.min(limit, net.segments)));
const pulses = net.segments > 0 ? Array.from({ length: PULSES }, () => ({ path: [0], k: 0, speed: 9 + Math.random() * 6 })) : [];

/* ---------- objects: dark solids with glowing edges ---------- */
function specimen(geometry, edgeColour, opts = {}) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: '#16110c', roughness: 0.7, metalness: 0.2, emissive: opts.emissive || '#000', emissiveIntensity: 1 })));
  g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, opts.angle ?? 25), new THREE.LineBasicMaterial({ color: edgeColour })));
  return g;
}
// Estimation Arena: a fan of five cards; the middle one is the winning bot.
const arena = new THREE.Group(); arena.position.set(32, -10, 10); scene.add(arena);
for (let i = 0; i < 5; i++) {
  const card = specimen(new THREE.BoxGeometry(5, 7.2, 0.12), i === 2 ? glow(CHANT, 2.2) : glow(FOX, 1.6));
  card.position.set((i - 2) * 2.2, Math.abs(i - 2) * -0.5, i * 0.2); card.rotation.z = (2 - i) * 0.16;
  arena.add(card);
}
// Microduck: rounded body, head, bill and two legs, kept simple and honest.
const duck = new THREE.Group(); duck.position.set(-16, -32, 4); scene.add(duck);
const body = specimen(new THREE.IcosahedronGeometry(4, 1).scale(1.35, 0.9, 1), glow(FOX, 1.4), { angle: 12 });
const head = specimen(new THREE.IcosahedronGeometry(2.1, 1), glow(FOX, 1.4), { angle: 12 }); head.position.set(4.4, 3.6, 0);
const bill = specimen(new THREE.ConeGeometry(0.9, 2.4, 10).rotateZ(-Math.PI / 2), glow(CHANT, 2.2)); bill.position.set(6.8, 3.4, 0);
const legs = [-1.2, 1.2].map((z) => { const l = specimen(new THREE.CylinderGeometry(0.28, 0.28, 4, 8), glow(FOX, 1.4)); l.position.set(0.5, -4.6, z); duck.add(l); return l; });
duck.add(body, head, bill);
// The machine: a server with forty breathing lights, where the network is rooted.
const machine = new THREE.Group(); machine.position.set(0, -58, 0); scene.add(machine);
machine.add(specimen(new THREE.BoxGeometry(12, 10, 8), glow(CHANT, 1.6)));
const leds = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 40);
const m4 = new THREE.Matrix4(), ledColour = new THREE.Color();
for (let i = 0; i < 40; i++) { m4.setPosition(-4.2 + (i % 10) * 0.93, 3 - Math.floor(i / 10) * 2, 4.05); leds.setMatrixAt(i, m4); }
machine.add(leds);

/* ---------- scroll → eased camera along the path ---------- */
const overlays = [...document.querySelectorAll('.stop')], dots = [...document.querySelectorAll('.progress i')], hint = document.getElementById('hint');
let target = 0, shown = 0, last = performance.now(), grownSegments = still ? net.segments : 0;
const readScroll = () => { const max = document.documentElement.scrollHeight - innerHeight; target = max > 0 ? scrollY / max : 0; };
addEventListener('scroll', readScroll, { passive: true });
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); composer.setSize(w, h);
  bloom.resolution.set(w / 2, h / 2);
  camera.aspect = w / h; camera.fov = w < h ? 62 : 50; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize(); readScroll();

const segCount = STOPS.length - 1, eased = (p) => { const s = Math.min(segCount - 1e-6, p * segCount), i = Math.floor(s); return (i + smooth(s - i)) / segCount; };
const camPos = new THREE.Vector3(), lookAt = new THREE.Vector3();

function frame(now) {
  try { draw(now); } catch (error) { console.error(error); } // never let one bad frame blank the page
  requestAnimationFrame(frame);
}
function draw(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; const t = now / 1000;
  shown += (target - shown) * (still ? 1 : 1 - Math.exp(-dt * 3.2)); // inertia: always glides, never jumps
  const u = eased(shown);
  camPath.getPoint(u, camPos); lookPath.getPoint(u, lookAt);
  const sway = still ? 0 : 1;
  camera.position.copy(camPos).add(new THREE.Vector3(Math.sin(t * 0.21) * 0.8 * sway, Math.sin(t * 0.17) * 0.6 * sway, 0));
  camera.lookAt(lookAt);

  if (grownSegments < net.segments) { grownSegments = Math.min(net.segments, grownSegments + net.segments * dt / 7); net.lines.geometry.setDrawRange(0, Math.floor(grownSegments) * 2); }
  const pp = pulseGeo.attributes.position;
  pulses.forEach((p, i) => {
    p.k += dt * p.speed;
    if (p.k >= p.path.length - 1) { p.path = pathTo(randomTip(grownSegments)); p.k = 0; }
    if (p.path.length < 2) { pp.setXYZ(i, 0, -52, 0); return; }
    const a = net.nodes[p.path[Math.floor(p.k)]].p, b = net.nodes[p.path[Math.min(p.path.length - 1, Math.floor(p.k) + 1)]].p, f = p.k % 1;
    pp.setXYZ(i, a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, a.z + (b.z - a.z) * f);
  });
  pp.needsUpdate = true;

  arena.rotation.y = Math.sin(t * 0.25) * 0.35; arena.position.y = -10 + Math.sin(t * 0.6) * 0.4;
  const step = t * 2.4; legs[0].rotation.z = Math.sin(step) * 0.35; legs[1].rotation.z = -Math.sin(step) * 0.35; duck.position.y = -32 + Math.abs(Math.sin(step)) * 0.35; duck.rotation.y = 0.5 + Math.sin(t * 0.2) * 0.4;
  for (let i = 0; i < 40; i++) { const b = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * (0.6 + (i % 7) * 0.08) + i)); ledColour.copy(i % 13 === 0 ? CHANT : FOX).multiplyScalar(b * 2.4); leds.setColorAt(i, ledColour); }
  leds.instanceColor.needsUpdate = true;
  key.intensity = 50 + Math.sin(t * 0.8) * 10;

  const at = shown * segCount; // overlays: each fades in as the camera settles at its stop
  overlays.forEach((el, i) => { const d = Math.abs(at - i), o = Math.max(0, 1 - d * 2.6); el.style.opacity = o.toFixed(3); el.style.transform = `translateY(${(d * 26).toFixed(1)}px)`; el.classList.toggle('on', o > 0.5); });
  dots.forEach((d, i) => d.classList.toggle('on', Math.round(at) === i));
  hint.style.opacity = shown < 0.02 ? 1 : 0;

  composer.render();
}
requestAnimationFrame(frame);
