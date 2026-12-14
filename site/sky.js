// The change between day and night, drawn in letters.
//
// The page works without this file: CSS already swaps the two pictures with a short wipe.
// When it loads, switching instead plays a small scene. Going to night, the sun sinks behind
// the ridges, dusk sweeps down the sky as a band of scrambling letters (violet above, amber at
// the horizon) while the whole page's background goes amber, then violet, the moon rises, the
// stars come out one by one, then the fireflies, and the cabin lamp switches on last. Going to
// day plays the same scene backwards as a sunrise.
// Switching again midway turns it round from wherever it is. Nothing runs before or after.
// With reduced motion the CSS crossfade stays and this does nothing.

const root = document.documentElement;
const art = document.querySelector('.art');
const prefersDark = matchMedia('(prefers-color-scheme: dark)');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const DURATION = 2600;          // ms for the whole scene
const FRAME = 33;               // ms between drawings (about 30 a second)
const RAMP = " .'`,:;-~=+*o#%@";
const BLANK = { ch: ' ', cls: '' };

// Read a picture back out of its <pre>: rows of { ch, cls } cells.
function read(pre) {
  const rows = [[]];
  for (const node of pre.childNodes) {
    const cls = node.nodeType === 1 ? node.className : '';
    for (const ch of node.textContent) {
      if (ch === '\n') rows.push([]);
      else rows.at(-1).push({ ch, cls });
    }
  }
  return rows;
}

const day = read(art.querySelector('.day'));
const night = read(art.querySelector('.night'));
const H = Math.max(day.length, night.length);
const W = 100;
const cellOf = (grid, x, y) => grid[y]?.[x] ?? BLANK;
const noise = Array.from({ length: W * H }, (_, i) => {
  const v = Math.sin(i * 12.9898) * 43758.5453;
  return v - Math.floor(v);
});
const clamp = v => Math.min(1, Math.max(0, v));
const ease = t => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const cellsWith = (grid, test) => grid.flatMap((row, y) => row.flatMap((c, x) => (test(c.cls) ? [{ x, y, ...c }] : [])));

const sun = cellsWith(day, cls => cls === 's');
const moon = cellsWith(night, cls => cls === 'o');
const stars = cellsWith(night, cls => cls === 't');
const fireflies = cellsWith(night, cls => cls.startsWith('y'));
const lamp = cellsWith(night, cls => cls === 'l');

// When night reaches a cell: the top of the sky first, with a little unevenness.
const nightfall = (x, y) => 0.18 + 0.5 * (y / H) + 0.1 * noise[y * W + x];
const DUSK = 0.1;               // how long a cell scrambles on its way to night
const isSky = cls => cls === '' || cls === 's' || cls === 'o' || cls === 't' || cls.startsWith('y');

// The whole picture at a point p of the sunset (0 = full day, 1 = full night).
function scene(p) {
  const grid = [];
  for (let y = 0; y < H; y++) {
    const row = [];
    for (let x = 0; x < W; x++) {
      const t = nightfall(x, y);
      const d = cellOf(day, x, y);
      const n = cellOf(night, x, y);
      if (p < t) row.push(d.cls === 's' ? BLANK : d);
      else if (p < t + DUSK) {
        const empty = d.ch === ' ' && n.ch === ' ';
        row.push(empty && Math.random() > 0.35 ? BLANK
          : { ch: RAMP[1 + Math.floor(Math.random() * 10)], cls: y < H * 0.55 ? 'zv' : 'za' });
      } else if (n.cls === 'l') row.push({ ch: n.ch, cls: 'c' });       // window still dark
      else row.push(isSky(n.cls) ? BLANK : n);
    }
    grid.push(row);
  }
  const put = (x, y, cell) => { if (y >= 0 && y < H) grid[y][x] = cell; };
  // the sun sinks behind the ridges, only ever drawn over daytime sky
  const sunDrop = Math.round(ease(clamp(p / 0.55)) * 16);
  for (const c of sun) {
    const y = c.y + sunDrop;
    if (y < H && isSky(cellOf(day, c.x, y).cls) && p < nightfall(c.x, y)) put(c.x, y, c);
  }
  // the moon rises from behind the meadow, only over sky that is already night
  const rise = clamp((p - 0.5) / 0.4);
  if (rise > 0) {
    const moonDrop = Math.round((1 - ease(rise)) * 12);
    for (const c of moon) {
      const y = c.y + moonDrop;
      if (y < H && isSky(cellOf(night, c.x, y).cls) && p >= nightfall(c.x, y) + DUSK) put(c.x, y, c);
    }
  }
  const dark = c => p >= nightfall(c.x, c.y) + DUSK;
  for (const c of stars) if (dark(c) && p > 0.55 + 0.4 * noise[c.y * W + c.x]) put(c.x, c.y, c);
  for (const c of fireflies) if (p > 0.84 + 0.1 * noise[c.y * W + c.x]) put(c.x, c.y, c);
  if (p > 0.95) for (const c of lamp) put(c.x, c.y, c);
  return grid;
}

const escape = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function render(grid) {
  return grid.map(row => {
    let html = '', cls = null, run = '';
    const flush = () => { if (run) html += cls ? `<i class=${cls}>${escape(run)}</i>` : escape(run); };
    for (const c of row) {
      const k = c.ch === ' ' ? '' : c.cls;
      if (k !== cls) { flush(); cls = k; run = ''; }
      run += c.ch;
    }
    flush();
    return html.trimEnd();
  }).join('\n');
}

const live = document.createElement('pre');
live.className = 'live';
live.setAttribute('aria-hidden', 'true');
art.append(live);

// the [look] panel's light choice: day, night, or the device's own (auto); still means no scene
const picked = (name) => document.querySelector(`input[name=${name}]:checked`)?.value;
const showingNight = () => picked('look') === 'night' || (picked('look') !== 'day' && prefersDark.matches);
const still = () => calm.matches || picked('motion') === 'still';
let toNight = showingNight();
let progress = 1;
let started = 0;
let from = 0;
let lastDraw = 0;
let raf = 0;
live.classList.toggle('to-night', toNight);
if (!calm.matches) art.classList.add('js');   // hand the swap over from the CSS wipe

function tick(now) {
  progress = Math.min(1, from + (now - started) / DURATION);
  if (now - lastDraw >= FRAME || progress === 1) {
    lastDraw = now;
    live.innerHTML = render(scene(toNight ? progress : 1 - progress));
  }
  if (progress < 1) raf = requestAnimationFrame(tick);
  else { raf = 0; art.classList.remove('playing'); root.classList.remove('dusk', 'dawn'); }
}

function change() {
  const target = showingNight();
  if (target === toNight || still()) { toNight = target; return; }
  from = raf ? 1 - progress : 0;      // turn round from wherever the sky is
  toNight = target;
  started = performance.now();
  live.classList.toggle('to-night', toNight);
  // the whole page's sky (html.dusk / html.dawn in the CSS) picks up where it was
  root.classList.remove('dusk', 'dawn');
  root.style.setProperty('--sky-start', `${-from * DURATION}ms`);
  root.classList.add(toNight ? 'dusk' : 'dawn');
  art.classList.add('playing');
  if (!raf) raf = requestAnimationFrame(tick);
}

document.addEventListener('change', (e) => { if (e.target.name === 'look') change(); });
prefersDark.addEventListener('change', change);
