#!/usr/bin/env python3
"""Draw the two ASCII pictures on egouda.xyz and write them into site/index.html.

The day picture (light theme) is a sun over three pine ridges with the server as a small hut.
The night picture (dark theme) is a moonlit meadow with a lit cabin and a few fireflies.
The meadow strip at the foot of the page is grass, flowers and two mushrooms, in both looks.

Each picture is shaded: every character cell gets a layer (sky, sun, ridge...) and a density
from 0 to 1, and the density picks a character from a ramp, with ordered dithering so slopes
read smoothly. The result is plain text with colour spans, pasted between the
`<!-- day picture -->` / `<!-- night picture -->` / `<!-- meadow -->` markers, so the browser does no work to show it.

Run from the repository root: python3 tools/scenes.py
"""
import html, math, random, re, sys

W, H = 100, 26
RAMP = " .'`,:;-~=+*o#%@"
BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]


def shade(d, x, y):
    d = max(0.0, min(1.0, d)) * (len(RAMP) - 1)
    lo = int(d)
    return RAMP[min(len(RAMP) - 1, lo + (1 if d - lo > (BAYER[y % 4][x % 4] + 0.5) / 16 else 0))]


def texture(x, y, s):
    return 0.5 + 0.25 * math.sin(x * 0.71 + s) * math.cos(y * 1.13 - s) + 0.25 * math.sin((x + y) * 0.37 + s * 2)


def in_pine(px, foot, height, x, y):
    """Is cell (x, y) inside a three-tier pine standing at column px with its foot at row foot?"""
    if y > foot or y < foot - height:
        return False
    t = (foot - y) / height
    if t < 0.12:
        return abs(x - px) < 0.6
    tier = (t * 3) % 1
    return abs(x - px) <= (1 - t) * height * 0.55 * (0.55 + 0.45 * (1 - tier))


def draw(layer_at, stamps=(), w=W, h=H):
    cells = [[None] * w for _ in range(h)]
    for y in range(h):
        for x in range(w):
            cls, d = layer_at(x, y)
            cells[y][x] = (shade(d, x, y), cls)
    for sx, sy, art, cls in stamps:
        for dy, line in enumerate(art.split('\n')):
            for dx, ch in enumerate(line):
                if ch != '\0' and 0 <= sy + dy < h and 0 <= sx + dx < w:
                    cells[sy + dy][sx + dx] = (ch, cls)
    lines = []
    for row in cells:
        parts, cur, buf = [], None, ''
        for ch, cls in row:
            cls = cls if ch != ' ' else None
            if cls != cur:
                if buf:
                    parts.append(f'<i class={cur}>{html.escape(buf, quote=False)}</i>' if cur else buf)
                cur, buf = cls, ''
            buf += ch
        if buf:
            parts.append(f'<i class={cur}>{html.escape(buf, quote=False)}</i>' if cur else buf)
        lines.append(''.join(parts).rstrip())
    return '\n'.join(lines)


def day():
    sun = (76, 7)
    ridges = [(12.5, 2.4, 13, 0.6, 0.22), (16, 2.8, 17, 2.4, 0.42), (20, 2.0, 9, 4.1, 0.7)]
    tops = [[b - a * math.sin(x / wl + p) - 0.7 * math.sin(x / 3.9 + p) for x in range(W)] for b, a, wl, p, _ in ridges]
    pines = [(9, 1, 7), (16, 1, 6), (22, 1, 8), (54, 1, 6), (60, 1, 7), (5, 2, 10), (66, 2, 9), (73, 2, 11), (93, 2, 10)]

    def at(x, y):
        for px, ridge, height in pines:
            if ridge == 2 and in_pine(px, tops[2][px] + 0.5, height, x, y):
                return 'p', 0.92
        if y >= tops[2][x]:
            return 'n', ridges[2][4] + 0.18 * texture(x, y, 3) - (0.25 if y - tops[2][x] < 0.8 else 0)
        for px, ridge, height in pines:
            if ridge == 1 and in_pine(px, tops[1][px] + 0.5, height, x, y):
                return 'm', 0.7
        if y >= tops[1][x]:
            return 'm', ridges[1][4] + 0.15 * texture(x, y, 2) - (0.2 if y - tops[1][x] < 0.8 else 0)
        if y >= tops[0][x]:
            return 'f', ridges[0][4] + 0.12 * texture(x, y, 1) - (0.15 if y - tops[0][x] < 0.8 else 0)
        dx, dy = (x - sun[0]) * 0.5, y - sun[1]
        r = math.hypot(dx, dy)
        if r < 3.4:
            return 's', 0.95 - 0.25 * (r / 3.4)
        if r < 7.5:
            ray = abs(math.sin(math.atan2(dy, dx) * 6)) > 0.93
            return 's', ((0.42 if ray else 0.0) + 0.08) * (1 - (r - 3.4) / 4.1)
        return None, 0.0

    hut_x = 36
    hut = "  |  \n .+. \n/___\\\n|[=]|\n|[=]|"
    return draw(at, [(hut_x - 2, round(tops[2][hut_x]) - 5, hut, 'h')])


def night():
    random.seed(4)
    stars = {(random.randrange(W), random.randrange(15)): random.random() for _ in range(70)}
    moon = (18, 6)
    meadow = [17.5 - 1.3 * math.sin(x / 14 + 1) - 0.6 * math.sin(x / 5.3) for x in range(W)]
    trees = [(60, 9), (67, 12), (75, 10), (88, 13), (95, 9), (4, 8)]
    reeds = {x: random.choice([0, 0, 1, 2, 3]) for x in range(W)}

    def at(x, y):
        for px, height in trees:
            if in_pine(px, meadow[px] + 0.5, height, x, y):
                return 'w', 0.45 + 0.2 * texture(x, y, 5)
        if y >= meadow[x]:
            return 'g', 0.16 + 0.22 * texture(x * 1.7, y, 9) * (1 - (y - meadow[x]) / 14)
        if reeds[x] and meadow[x] - y < reeds[x]:
            return 'r', 0.33
        dx, dy = (x - moon[0]) * 0.5, y - moon[1]
        lit, shadow = math.hypot(dx, dy), math.hypot(dx - 1.2, dy + 0.7)
        if lit < 3.3 and shadow > 3.0:
            return 'o', 1.0
        if lit < 4.6:
            return 'o', 0.05 * (1 - lit / 4.6)
        return None, 0.0

    cabin_x = 36
    cy = round(meadow[cabin_x]) - 5
    cabin = "  /\\  \n /  \\ \n/____\\\n| [] |\n|____|"
    stamps = [(cabin_x - 3, cy, cabin, 'c'), (cabin_x, cy + 3, '[]', 'l')]
    for (sx, sy), v in stars.items():
        clear = sy < meadow[sx] - 4 and math.hypot((sx - moon[0]) * 0.5, sy - moon[1]) > 5
        clear = clear and not any(abs(sx - px) < h * 0.6 and sy > meadow[px] - h for px, h in trees)
        if clear:
            stamps.append((sx, sy, '.' if v < 0.7 else ('+' if v < 0.92 else '*'), 't'))
    fireflies = [(24, 12), (29, 10), (45, 13), (49, 11), (53, 14), (80, 11), (83, 14), (91, 10), (10, 13)]
    stamps += [(fx, fy, '*', f'y{i % 3}') for i, (fx, fy) in enumerate(fireflies)]
    return draw(at, stamps)


def meadow(w=W, h=5, seed=7):
    """Grass along the foot of the page: blades get denser towards the ground, with flowers
    standing above them and two mushrooms."""
    random.seed(seed)
    blades = ",'`.|/\\"

    def at(x, y):
        return None, 0.0

    stamps = []
    for x in range(w):
        for y in range(1, h):
            if random.random() < 0.18 + 0.2 * y:
                stamps.append((x, y, random.choice(blades if y < h - 1 else ",;:|/\\"), 'q'))
    x = 2
    while x < w - 3:
        x += random.randint(4, 9)
        if x >= w - 2:
            break
        top = random.choice([0, 0, 1])
        stamps.append((x, top, random.choice('@*o'), 'k'))
        stamps += [(x, y, '|', 'q') for y in range(top + 1, h)]
        if random.random() < 0.6:
            stamps.append((x - 1, top + 2, '\\', 'q'))
    for mx in (23, 71):
        stamps.append((mx, h - 3, ' .-. \n(___)\n  |  ', 'u'))
    return draw(at, stamps, w, h)


def write(path='site/index.html'):
    page = open(path, encoding='utf-8').read()
    for name, art in (('day picture', day()), ('night picture', night()), ('meadow', meadow())):
        pattern = re.compile(rf'(<!-- {name} -->\n<pre[^>]*>)(.*?)(</pre>)', re.S)
        if not pattern.search(page):
            sys.exit(f'{path}: no <!-- {name} --> marker followed by a <pre>')
        page = pattern.sub(lambda m: m.group(1) + art + m.group(3), page)
    open(path, 'w', encoding='utf-8').write(page)


if __name__ == '__main__':
    write(*sys.argv[1:])
