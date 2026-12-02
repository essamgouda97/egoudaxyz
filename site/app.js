// egouda.xyz: the mycelium hero, the scroll thread and one living specimen per project.
// Everything is drawn on canvas in the same glowing-line language, slowly, and only while visible.

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const C = { humus: '#15100b', fox: '#a6ffcb', chant: '#f2a03d', copper: '#b8683a', birch: '#e9e4d8', lichen: '#8fa58a', ash: '#5d6066' };
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (t) => 1 - Math.pow(1 - clamp(t), 3);
const TAU = Math.PI * 2;

function fit(canvas, cap = 1.5) {
  const r = canvas.getBoundingClientRect();
  const d = Math.min(cap, devicePixelRatio || 1);
  canvas.width = Math.max(1, Math.round(r.width * d));
  canvas.height = Math.max(1, Math.round(r.height * d));
  const x = canvas.getContext('2d');
  x.setTransform(d, 0, 0, d, 0, 0);
  return { x, W: r.width, H: r.height, d };
}
function ink(x, colour, blur = 8, width = 1.4) {
  x.strokeStyle = colour; x.fillStyle = colour; x.shadowBlur = 0; x.lineWidth = width;  // blur is far too expensive per frame
  x.lineCap = 'round'; x.lineJoin = 'round';
}
function poly(x, pts, close = false) {
  x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b)));
  if (close) x.closePath(); x.stroke();
}
function label(x, text, px, py, colour, size = 13, align = 'center', family = 'Handjet') {
  x.shadowBlur = 0; x.fillStyle = colour; x.font = `${size}px ${family}, system-ui`; x.textAlign = align; x.fillText(text, px, py);
}

/* ---------- Hero: space-colonisation growth from the server ---------- */
function hero() {
  const canvas = document.getElementById('grow');
  let s, off, o, nodes, grid, food, pulses, frame = 0, running = true, lastFeed = 0, width = 0, done = false;
  const CELL = 150;
  const key = (x, y) => Math.floor(x / CELL) + ',' + Math.floor(y / CELL);
  function add(n) { nodes.push(n); const k = key(n.x, n.y); (grid.get(k) || grid.set(k, []).get(k)).push(nodes.length - 1); }

  function reset() {
    s = fit(canvas); width = s.W;
    off = document.createElement('canvas'); off.width = canvas.width; off.height = canvas.height;
    o = off.getContext('2d'); o.setTransform(s.d, 0, 0, s.d, 0, 0);
    const { W, H } = s;
    nodes = []; grid = new Map(); add({ x: W / 2, y: H - 14, p: -1 });
    food = []; pulses = [];
    // A trunk of food straight up from the server, so growth always has somewhere to start.
    for (let y = H - 40; y > H * 0.08; y -= 34) food.push({ x: W / 2 + Math.sin(y / 70) * W * 0.08 + (Math.random() - 0.5) * 20, y });
    // Food comes in clumps, like fungus finding pockets of wood, so the growth stays organic.
    const n = clamp(Math.round((W * H) / 4200), 120, 340);
    const clumps = Array.from({ length: 9 }, () => ({ x: W * (0.06 + 0.88 * Math.random()), y: H * (0.06 + 0.8 * Math.random()), s: Math.min(W, H) * (0.05 + 0.08 * Math.random()) }));
    while (food.length < n) {
      let fx, fy;
      if (Math.random() < 0.75) {
        const c = clumps[Math.floor(Math.random() * clumps.length)], a = Math.random() * TAU, d = Math.abs((Math.random() + Math.random() - 1) * c.s * 1.6);
        fx = c.x + Math.cos(a) * d; fy = c.y + Math.sin(a) * d;
      } else { fx = W * (0.03 + 0.94 * Math.random()); fy = H * (0.04 + 0.9 * Math.random()); }
      if (fx < 0 || fx > W || fy < 0 || fy > H - 20) continue;
      const behindText = fx < W * 0.62 && fy > H * 0.18 && fy < H * 0.72;
      if (behindText && Math.random() < 0.7) continue;
      food.push({ x: fx, y: fy });
    }
  }
  function segment(a, b) {
    o.shadowBlur = 0; o.lineCap = 'round';
    o.beginPath(); o.moveTo(a.x, a.y); o.lineTo(b.x, b.y);
    o.strokeStyle = 'rgba(166,255,203,0.07)'; o.lineWidth = 5; o.stroke();
    o.strokeStyle = 'rgba(166,255,203,0.62)'; o.lineWidth = 1; o.stroke();
  }
  function grow() {
    if (!food.length) return false;
    const reach = 150 * 150, eat = 9 * 9, pull = new Map();
    for (let i = food.length - 1; i >= 0; i--) {
      const f = food[i]; let best = -1, bd = reach;
      const cx = Math.floor(f.x / CELL), cy = Math.floor(f.y / CELL);
      for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) {
        const cell = grid.get(gx + ',' + gy); if (!cell) continue;
        for (const j of cell) { const dx = f.x - nodes[j].x, dy = f.y - nodes[j].y, q = dx * dx + dy * dy; if (q < bd) { bd = q; best = j; } }
      }
      if (best < 0) continue;
      if (bd < eat) { food.splice(i, 1); continue; }
      const l = Math.sqrt(bd), v = pull.get(best) || [0, 0];
      v[0] += (f.x - nodes[best].x) / l; v[1] += (f.y - nodes[best].y) / l; pull.set(best, v);
    }
    let grew = false;
    pull.forEach((v, j) => {
      const l = Math.hypot(v[0], v[1]); if (l < 0.2) return;
      const a = nodes[j];
      const b = { x: a.x + (v[0] / l) * 3.2 + (Math.random() - 0.5) * 0.5, y: a.y + (v[1] / l) * 3.2 + (Math.random() - 0.5) * 0.5, p: j };
      add(b); segment(a, b); grew = true;
    });
    return grew;
  }
  function pathTo(i) { const p = []; while (i >= 0) { p.push(i); i = nodes[i].p; } return p.reverse(); }
  function draw() {
    const { x, W, H } = s;
    x.clearRect(0, 0, W, H);
    x.shadowBlur = 0; x.drawImage(off, 0, 0, W, H);
    if (!still && nodes.length > 60 && pulses.length < 4 && Math.random() < 0.02) {
      pulses.push({ path: pathTo(nodes.length - 1 - Math.floor(Math.random() * Math.min(400, nodes.length - 1))), k: 0 });
    }
    pulses = pulses.filter((p) => {
      p.k += 0.7; const n = nodes[p.path[Math.floor(p.k)]]; if (!n) return false;
      x.shadowBlur = 0; x.fillStyle = 'rgba(242,160,61,0.22)'; x.beginPath(); x.arc(n.x, n.y, 6, 0, TAU); x.fill();
      x.fillStyle = C.chant; x.beginPath(); x.arc(n.x, n.y, 2, 0, TAU); x.fill(); return true;
    });
    x.shadowBlur = 0; x.fillStyle = C.copper; x.beginPath(); x.roundRect(W / 2 - 60, H - 16, 120, 10, 5); x.fill();
  }
  function loop() {
    frame++;
    if (running) {
      if (!still && !done) done = !grow() && food.length === 0;
      draw();
    }
    requestAnimationFrame(loop);
  }
  canvas.parentElement.addEventListener('pointermove', (e) => {
    const t = performance.now(); if (t - lastFeed < 80 || food.length > 600) return; lastFeed = t;
    const r = canvas.getBoundingClientRect();
    for (let i = 0; i < 3; i++) food.push({ x: e.clientX - r.left + (Math.random() - 0.5) * 50, y: e.clientY - r.top + (Math.random() - 0.5) * 50 });
    done = false;
  });
  new IntersectionObserver(([e]) => { running = e.isIntersecting; }).observe(canvas);
  addEventListener('resize', () => { if (Math.abs(canvas.getBoundingClientRect().width - width) > 40) { reset(); if (still) while (grow()); } });
  reset();
  if (still) { for (let i = 0; i < 600 && grow(); i++); draw(); running = false; }
  requestAnimationFrame(loop);
}

/* ---------- The thread down the page ---------- */
function spine() {
  const journey = document.querySelector('.journey'), bar = journey.querySelector('.spine i');
  let top = 0, height = 1, shown = still ? 1 : 0, target = shown, ticking = false;
  const measure = () => { const r = journey.getBoundingClientRect(); top = r.top + scrollY; height = r.height; update(); };
  const update = () => { target = clamp((scrollY + innerHeight * 0.75 - top) / height); if (!ticking) { ticking = true; requestAnimationFrame(step); } };
  const step = () => {
    shown += (target - shown) * (still ? 1 : 0.12);
    if (Math.abs(target - shown) < 0.0005) shown = target;
    bar.style.transform = `scaleY(${shown.toFixed(4)})`;
    ticking = shown !== target; if (ticking) requestAnimationFrame(step);
  };
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', measure);
  addEventListener('load', measure);
  measure();
  const seen = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('seen'); seen.unobserve(e.target); } }), { threshold: 0.25 });
  document.querySelectorAll('.spec').forEach((el) => seen.observe(el));
}

/* ---------- Specimens: f(ctx, W, H, t seconds, r reveal 0..1) ---------- */
const specimens = {
  arena(x, W, H, t, r) {
    const cw = H * 0.24, ch = H * 0.34, px = W * 0.34, py = H * 0.86;
    const suits = ['♠', '♥', '♦', '♣', '♠'];
    for (let i = 0; i < 5; i++) {
      const a = (i - 2) * 0.22 * ease(r) + Math.sin(t * 0.45 + i) * 0.012;
      x.save(); x.translate(px, py); x.rotate(a);
      ink(x, i === 2 ? C.chant : C.fox, 10, 1.4);
      x.beginPath(); x.roundRect(-cw / 2, -ch - H * 0.18, cw, ch, 8); x.stroke();
      label(x, suits[i], 0, -H * 0.18 - ch / 2 + 8, i === 2 ? C.chant : C.fox, Math.round(ch * 0.32), 'center', 'Geologica');
      x.restore();
    }
    const bars = [1, 0.84, 0.72, 0.63, 0.55], bx = W * 0.64, bw = W * 0.28;
    bars.forEach((v, i) => {
      const y = H * 0.24 + i * H * 0.12, len = bw * v * ease(r - i * 0.08) * (1 + Math.sin(t * 0.3 + i) * 0.015);
      ink(x, i === 0 ? C.fox : C.lichen, i === 0 ? 12 : 0, i === 0 ? 3 : 2);
      poly(x, [[bx, y], [bx + len, y]]);
      label(x, i === 0 ? '#1  mine' : `#${i + 1}`, bx, y - 8, i === 0 ? C.fox : C.lichen, 14, 'left');
    });
  },

  twin(x, W, H, t, r) {
    const s = Math.min(W, H) * 0.3, cx = W * 0.5, cy = H * 0.42;
    const P = (a, b, z = 0) => [cx + (a - b) * s * 0.87, cy + (a + b) * s * 0.5 - z * s];
    x.globalAlpha = ease(r);
    ink(x, 'rgba(166,255,203,0.55)', 6, 1.2);
    poly(x, [P(0, 0), P(2, 0), P(2, 1.4), P(0, 1.4)], true);
    poly(x, [P(0, 1.4), P(0, 0), P(2, 0)]);
    poly(x, [P(0, 1.4, 0.8), P(0, 0, 0.8), P(2, 0, 0.8)]);
    poly(x, [P(0, 0), P(0, 0, 0.8)]); poly(x, [P(2, 0), P(2, 0, 0.8)]); poly(x, [P(0, 1.4), P(0, 1.4, 0.8)]);
    poly(x, [P(1.1, 0), P(1.1, 0.9)]); poly(x, [P(1.1, 0, 0.8), P(1.1, 0)]);
    const on = 0.5 - 0.5 * Math.cos(t * 0.55);
    const lamp = P(0.5, 0.45), top = P(0.5, 0.45, 0.55);
    const g = x.createRadialGradient(lamp[0], lamp[1], 0, lamp[0], lamp[1], s * 0.9);
    g.addColorStop(0, `rgba(242,160,61,${0.42 * on})`); g.addColorStop(1, 'rgba(242,160,61,0)');
    x.shadowBlur = 0; x.fillStyle = g; x.fillRect(0, 0, W, H);
    ink(x, C.chant, 4 + 16 * on, 1.4); poly(x, [lamp, top]);
    x.beginPath(); x.arc(top[0], top[1] - 4, 7, 0, TAU); x.globalAlpha = ease(r) * (0.35 + 0.65 * on); x.fill(); x.globalAlpha = ease(r);
    const k = 0.5 - 0.5 * Math.cos(t * 0.25), dev = P(0.6 + 0.9 * k, 1.0 - 0.45 * k);
    ink(x, C.fox, 12); x.beginPath(); x.arc(dev[0], dev[1], 3.5, 0, TAU); x.fill();
    for (let i = 0; i < 3; i++) {
      const rr = ((t * 14 + i * 14) % 42); x.globalAlpha = ease(r) * (1 - rr / 42) * 0.8;
      x.shadowBlur = 0; x.lineWidth = 1; x.beginPath(); x.ellipse(dev[0], dev[1], rr, rr * 0.55, 0, 0, TAU); x.stroke();
    }
    x.globalAlpha = 1;
    label(x, k < 0.5 ? 'phone: living room' : 'phone: study', W * 0.5, H * 0.92, C.lichen, 15);
  },

  cad(x, W, H, t, r) {
    const mm = 24 + 6 * Math.sin(t * 0.35), scale = W * 0.011;
    const y = H * 0.26, x0 = W * 0.2, x1 = x0 + mm * scale * ease(r);
    x.globalAlpha = ease(r);
    ink(x, C.fox, 8, 1.4);
    x.beginPath(); x.roundRect(W * 0.08, y - 10, W * 0.84, 20, 4); x.stroke();
    for (let i = 0; i < 40; i++) poly(x, [[W * 0.1 + i * W * 0.02, y + 10], [W * 0.1 + i * W * 0.02, y + (i % 5 ? 5 : 1)]]);
    poly(x, [[x0, y + 10], [x0, y + H * 0.2], [x0 + 8, y + H * 0.2]]);
    poly(x, [[x1, y - 10], [x1 - 6, y - 10], [x1 - 6, y + H * 0.2], [x1 - 14, y + H * 0.2], [x1 - 14, y + 10]]);
    ink(x, C.chant, 10, 1.4); x.beginPath(); x.roundRect(W * 0.58, H * 0.07, W * 0.3, H * 0.11, 6); x.stroke();
    label(x, `${mm.toFixed(2)} mm`, W * 0.73, H * 0.07 + H * 0.085, C.chant, Math.round(H * 0.075));
    const cx = W * 0.5, cy = H * 0.7, R = H * 0.2, h = H * 0.11, rot = t * 0.25;
    const ring = (dz) => Array.from({ length: 6 }, (_, i) => { const a = rot + (i * TAU) / 6; return [cx + Math.cos(a) * R, cy + Math.sin(a) * R * 0.38 - dz]; });
    const top = ring(h), bot = ring(0);
    ink(x, 'rgba(166,255,203,0.85)', 8, 1.2); poly(x, top, true);
    bot.forEach((p, i) => { if (Math.sin(rot + (i * TAU) / 6) > -0.2) poly(x, [p, top[i]]); });
    poly(x, bot.filter((_, i) => Math.sin(rot + (i * TAU) / 6) > -0.6));
    x.beginPath(); x.ellipse(cx, cy - h, R * 0.42, R * 0.16, 0, 0, TAU); x.stroke();
    x.globalAlpha = 1;
  },

  duck(x, W, H, t, r) {
    const phase = t * 2.2, bob = Math.sin(phase * 2) * H * 0.008, ground = H * 0.8;
    x.globalAlpha = ease(r);
    ink(x, 'rgba(143,165,138,0.6)', 0, 1.2);
    for (let i = -1; i < 9; i++) { const gx = ((i * W * 0.12 - t * 22) % (W * 1.08)) + W * 0.04; poly(x, [[gx, ground], [gx + W * 0.05, ground]]); }
    const hip = [W * 0.47, H * 0.6 + bob];
    [0, Math.PI].forEach((off, k) => {
      const s = Math.sin(phase + off), lift = Math.max(0, Math.cos(phase + off)) * H * 0.05;
      const foot = [hip[0] + (k ? 8 : -4) + s * W * 0.05, ground - lift], knee = [(hip[0] + foot[0]) / 2 - W * 0.025, (hip[1] + foot[1]) / 2];
      ink(x, k ? C.fox : 'rgba(166,255,203,0.5)', 8, 2); poly(x, [[hip[0] + (k ? 8 : -4), hip[1]], knee, foot]);
      ink(x, C.chant, 8, 2); poly(x, [foot, [foot[0] + W * 0.035, foot[1]]]);
    });
    ink(x, C.fox, 12, 1.6);
    x.beginPath(); x.ellipse(W * 0.47, H * 0.5 + bob, W * 0.15, H * 0.12, -0.08, 0, TAU); x.stroke();
    poly(x, [[W * 0.58, H * 0.44 + bob], [W * 0.6, H * 0.34 + bob]]);
    x.beginPath(); x.arc(W * 0.62, H * 0.29 + bob, H * 0.07, 0, TAU); x.stroke();
    ink(x, C.chant, 10, 1.6); poly(x, [[W * 0.66, H * 0.28 + bob], [W * 0.73, H * 0.3 + bob], [W * 0.66, H * 0.32 + bob]], true);
    ink(x, C.birch, 6); x.beginPath(); x.arc(W * 0.635, H * 0.27 + bob, 2, 0, TAU); x.fill();
    ink(x, 'rgba(166,255,203,0.4)', 0, 1); poly(x, [[W * 0.36, H * 0.5 + bob], [W * 0.5, H * 0.5 + bob]]);
    x.globalAlpha = 1;
  },

  interp(x, W, H, t, r) {
    const words = ['The', 'duck', 'walks', 'to', 'the', 'warm', 'light', 'and', 'rests'];
    const n = words.length, ox = W * 0.2, oy = H * 0.08, cell = Math.min((W * 0.74) / n, (H * 0.74) / n);
    for (let i = 0; i < n; i++) {
      if (i / n > ease(r) + 0.05) break;
      const row = []; let sum = 0;
      for (let j = 0; j <= i; j++) {
        const focus = i - 1 - 1.6 * (0.5 + 0.5 * Math.sin(t * 0.3 + i * 0.7));
        const v = Math.exp(-((j - focus) ** 2) / 1.4) + (j === 0 ? 0.35 : 0); row.push(v); sum += v;
      }
      row.forEach((v, j) => {
        const a = v / sum; x.shadowBlur = 0;
        x.fillStyle = `rgba(166,255,203,${0.08 + a * 0.85})`;
        x.beginPath(); x.roundRect(ox + j * cell + 1, oy + i * cell + 1, cell - 2, cell - 2, 3); x.fill();
      });
      label(x, words[i], ox - 8, oy + i * cell + cell * 0.68, C.lichen, 13, 'right', 'Geologica');
    }
    words.forEach((w, j) => {
      x.save(); x.translate(ox + j * cell + cell * 0.6, oy + n * cell + 8); x.rotate(-0.9);
      label(x, w, 0, 0, C.lichen, 12, 'right', 'Geologica'); x.restore();
    });
  },

  evolve(x, W, H, t, r, st) {
    const R = Math.random, n = 5;
    if (!st.pop) {
      const g = () => ({ sp: 0.2 + R() * 0.6, dc: 0.64 + R() * 0.18, ln: H * (0.16 + R() * 0.08), le: (R() - 0.5) * 0.5 });
      st.pop = Array.from({ length: n }, () => ({ g: g(), grow: 0, ash: 0 })); st.gen = 1; st.clock = 0; st.phase = 'grow';
    }
    const light = [W * (0.5 + 0.36 * Math.sin(t * 0.12)), H * 0.12];
    const halo = x.createRadialGradient(light[0], light[1], 0, light[0], light[1], H * 0.45);
    halo.addColorStop(0, 'rgba(242,160,61,0.28)'); halo.addColorStop(1, 'rgba(242,160,61,0)');
    x.shadowBlur = 0; x.fillStyle = halo; x.fillRect(0, 0, W, H);
    ink(x, C.chant, 18); x.beginPath(); x.arc(light[0], light[1], 4, 0, TAU); x.fill();
    st.clock += 1 / 60;
    st.pop.forEach((tree, i) => {
      if (st.phase === 'grow') tree.grow = Math.min(6, tree.grow + 0.012);
      const tips = [], base = [(i + 0.5) * (W / n), H * 0.94];
      const branch = (px, py, a, l, d) => {
        const k = clamp(tree.grow - d); if (k <= 0) return;
        const qx = px + Math.cos(a) * l * k, qy = py + Math.sin(a) * l * k;
        x.shadowBlur = 0; x.lineWidth = Math.max(0.6, (6 - d) * 0.5);
        x.strokeStyle = tree.ash ? `rgba(93,96,102,${1 - tree.ash * 0.85})` : 'rgba(233,228,216,0.75)';
        x.beginPath(); x.moveTo(px, py); x.lineTo(qx, qy); x.stroke();
        if (k < 1) return; if (d >= 5) { tips.push([qx, qy]); return; }
        branch(qx, qy, a - tree.g.sp + tree.g.le, l * tree.g.dc, d + 1); branch(qx, qy, a + tree.g.sp + tree.g.le, l * tree.g.dc, d + 1);
      };
      branch(base[0], base[1], -Math.PI / 2, tree.g.ln, 0);
      tree.fit = tips.reduce((s, p) => s + Math.max(0, 1 - Math.hypot(p[0] - light[0], p[1] - light[1]) / (H * 0.8)), 0);
      if (!tree.ash) tips.forEach((p) => { const k = Math.max(0, 1 - Math.hypot(p[0] - light[0], p[1] - light[1]) / (H * 0.6)); if (k > 0.2) { ink(x, C.fox, 8); x.globalAlpha = k; x.beginPath(); x.arc(p[0], p[1], 1.6, 0, TAU); x.fill(); x.globalAlpha = 1; } });
    });
    if (st.phase === 'grow' && st.pop.every((p) => p.grow >= 6)) { st.phase = 'judge'; st.clock = 0; }
    if (st.phase === 'judge' && st.clock > 1.6) {
      const order = [...st.pop.keys()].sort((a, b) => st.pop[b].fit - st.pop[a].fit);
      order.slice(3).forEach((i) => (st.pop[i].dying = true)); st.phase = 'burn'; st.clock = 0;
    }
    if (st.phase === 'burn') {
      st.pop.forEach((p) => { if (p.dying) p.ash = Math.min(1, p.ash + 0.008); });
      if (st.clock > 2.4) {
        const win = st.pop.filter((p) => !p.dying), pick = () => win[Math.floor(R() * win.length)].g;
        const mut = (v, s, a, b) => clamp(v + (R() - 0.5) * s, a, b);
        st.pop = st.pop.map((p) => {
          if (!p.dying) return p;
          const a = pick(), b = pick();
          return { g: { sp: mut(R() < 0.5 ? a.sp : b.sp, 0.14, 0.12, 0.9), dc: mut(R() < 0.5 ? a.dc : b.dc, 0.05, 0.56, 0.86), ln: mut(R() < 0.5 ? a.ln : b.ln, H * 0.03, H * 0.12, H * 0.26), le: mut(R() < 0.5 ? a.le : b.le, 0.1, -0.4, 0.4) }, grow: 0, ash: 0 };
        });
        st.gen++; st.phase = 'grow'; st.clock = 0;
      }
    }
    label(x, `generation ${st.gen}`, 14, 22, C.lichen, 15, 'left');
  },

  lab(x, W, H, t, r) {
    const rw = W * 0.5, rx = W * 0.25, ry = H * 0.14, uh = H * 0.16;
    ink(x, C.copper, 6, 1.4);
    for (let u = 0; u < 4; u++) {
      if (u / 4 > ease(r) + 0.1) break;
      const y = ry + u * (uh + H * 0.03);
      x.beginPath(); x.roundRect(rx, y, rw, uh, 5); x.stroke();
      for (let i = 0; i < 10; i++) {
        const k = u * 10 + i, seed = Math.sin(k * 91.7) * 0.5 + 0.5;
        const breathe = 0.3 + 0.35 * (0.5 + 0.5 * Math.sin(t * (0.5 + seed * 0.4) + k));
        const busy = Math.max(0, Math.sin(t * 0.21 + seed * 40)) ** 30;
        const colour = busy > 0.3 ? C.chant : C.fox;
        ink(x, colour, 10); x.globalAlpha = Math.min(1, breathe + busy);
        x.beginPath(); x.arc(rx + rw * 0.09 + i * rw * 0.064, y + uh / 2, 3, 0, TAU); x.fill(); x.globalAlpha = 1;
      }
      ink(x, C.copper, 0, 1); poly(x, [[rx + rw * 0.78, y + uh * 0.35], [rx + rw * 0.92, y + uh * 0.35]]); poly(x, [[rx + rw * 0.78, y + uh * 0.62], [rx + rw * 0.92, y + uh * 0.62]]);
      ink(x, C.copper, 6, 1.4);
    }
    const bottom = ry + 4 * (uh + H * 0.03);
    ink(x, C.fox, 10, 1.6); x.globalAlpha = ease(r);
    x.beginPath(); x.moveTo(W / 2, bottom - H * 0.03);
    x.bezierCurveTo(W / 2, bottom + H * 0.08, W * 0.3, H * 0.9, W * 0.22, H);
    x.stroke(); x.globalAlpha = 1;
    label(x, '40 apps', rx + rw + 14, ry + 16, C.lichen, 18, 'left');
  },

  mizan(x, W, H, t, r) {
    const cx = W * 0.5, top = H * 0.16, tilt = 0.07 * Math.sin(t * 0.32) * ease(r), arm = W * 0.24;
    x.globalAlpha = ease(r);
    ink(x, C.fox, 10, 1.6);
    poly(x, [[cx, top - H * 0.02], [cx, H * 0.56]]); poly(x, [[cx - W * 0.07, H * 0.56], [cx + W * 0.07, H * 0.56]]);
    const L = [cx - Math.cos(tilt) * arm, top + Math.sin(-tilt) * arm * -1], R = [cx + Math.cos(tilt) * arm, top - Math.sin(-tilt) * arm * -1];
    L[1] = top - Math.sin(tilt) * arm; R[1] = top + Math.sin(tilt) * arm;
    poly(x, [L, R]);
    [L, R].forEach((p, k) => {
      ink(x, 'rgba(166,255,203,0.55)', 0, 1); poly(x, [p, [p[0] - W * 0.06, p[1] + H * 0.18]]); poly(x, [p, [p[0] + W * 0.06, p[1] + H * 0.18]]);
      ink(x, k ? C.chant : C.fox, 10, 1.6); x.beginPath(); x.ellipse(p[0], p[1] + H * 0.18, W * 0.07, H * 0.03, 0, 0, Math.PI); x.stroke();
    });
    const bars = [0.8, 0.55, 0.68, 0.4, 0.6], by = H * 0.66;
    bars.forEach((v, i) => {
      const y = by + i * H * 0.06, len = W * 0.5 * v * ease(r - 0.1 - i * 0.06);
      ink(x, i === 0 ? C.chant : 'rgba(166,255,203,0.7)', 0, 4); poly(x, [[W * 0.12, y], [W * 0.12 + len, y]]);
      ink(x, 'rgba(143,165,138,0.6)', 0, 1); x.setLineDash([2, 4]); poly(x, [[W * 0.12 + len + 6, y], [W * 0.86, y]]); x.setLineDash([]);
      ink(x, C.lichen, 6); x.beginPath(); x.arc(W * 0.88, y, 3, 0, TAU); x.fill();
    });
    label(x, 'ميزان', W * 0.12, H * 0.14, C.lichen, Math.round(H * 0.1), 'left');
    label(x, 'source', W * 0.88, by - 12, C.lichen, 13);
    x.globalAlpha = 1;
  },

  recharj(x, W, H, t, r) {
    const bw = W * 0.24, bh = H * 0.62, bx = W / 2 - bw / 2, by = H * 0.16;
    x.globalAlpha = ease(r);
    ink(x, C.fox, 10, 1.8); x.beginPath(); x.roundRect(bx, by, bw, bh, 14); x.stroke();
    x.beginPath(); x.roundRect(W / 2 - bw * 0.18, by - 8, bw * 0.36, 8, 3); x.stroke();
    const level = ((t * 0.09) % 1.25) * 5;
    for (let i = 0; i < 5; i++) {
      const fill = clamp(level - i), y = by + bh - (i + 1) * (bh / 5.4);
      x.shadowBlur = 0;
      x.fillStyle = `rgba(166,255,203,${0.08 + 0.75 * fill})`;
      x.beginPath(); x.roundRect(bx + 10, y, bw - 20, bh / 5.4 - 8, 4); x.fill();
    }
    ink(x, C.chant, 14, 2); poly(x, [[W * 0.74, H * 0.3], [W * 0.7, H * 0.44], [W * 0.75, H * 0.44], [W * 0.71, H * 0.58]]);
    ink(x, C.copper, 6, 2); poly(x, [[W * 0.2, by + bh + 14], [W * 0.8, by + bh + 14]]);
    label(x, `${Math.min(100, Math.round(level * 20))}%`, W * 0.26, by + 24, C.fox, 22);
    x.globalAlpha = 1;
  },
};

function specimensRun() {
  const live = new Map();
  const views = [...document.querySelectorAll('canvas[data-viz]')].map((canvas) => ({ canvas, kind: canvas.dataset.viz, s: fit(canvas), t0: null, state: {} }));
  const watch = new IntersectionObserver((entries) => entries.forEach((e) => {
    const v = views.find((w) => w.canvas === e.target);
    if (e.isIntersecting) { if (v.t0 === null) v.t0 = performance.now(); live.set(v.canvas, v); } else live.delete(v.canvas);
  }), { rootMargin: '80px' });
  views.forEach((v) => watch.observe(v.canvas));
  addEventListener('resize', () => views.forEach((v) => { v.s = fit(v.canvas); if (still) paint(v, performance.now()); }));
  function paint(v, now) {
    const { x, W, H } = v.s; const t = still ? 8 : (now - v.t0) / 1000;
    x.clearRect(0, 0, W, H); x.save(); specimens[v.kind](x, W, H, t, still ? 1 : t / 2.6, v.state); x.restore();
  }
  if (still) { views.forEach((v) => { v.t0 = 0; paint(v, 0); }); return; }
  const loop = (now) => { live.forEach((v) => paint(v, now)); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}

function copyAddress() {
  const button = document.getElementById('copy'), status = document.getElementById('copied');
  button.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText('egouda@bokralabs.com'); button.textContent = 'Copied'; status.textContent = 'Email address copied'; }
    catch { button.textContent = 'Copy failed'; }
    button.classList.add('done');
    setTimeout(() => { button.textContent = 'Copy address'; button.classList.remove('done'); status.textContent = ''; }, 2400);
  });
}

hero();
spine();
specimensRun();
copyAddress();
