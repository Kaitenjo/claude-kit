import math, random, sys
W, H = 1600, 900
rnd = random.Random(int(sys.argv[1]) if len(sys.argv) > 1 else 3)
SPACING = float(sys.argv[2]) if len(sys.argv) > 2 else 62

# Points in a stretched, turned space, so the cells run long along a diagonal
# as on the sleeve.
FLOW = math.radians(-32)
STRETCH = 2.1
def to_screen(u, v):
    u *= STRETCH
    return (u * math.cos(FLOW) - v * math.sin(FLOW) + W / 2, u * math.sin(FLOW) + v * math.cos(FLOW) + H / 2)

# A few spots of larger cells, scattered and far apart.
spots = []
while len(spots) < 7:
    x, y = rnd.uniform(60, W - 60), rnd.uniform(60, H - 60)
    if all(math.hypot(x - a, y - b) > 430 for a, b in spots): spots.append((x, y))
def local_spacing(x, y):
    bump = max(math.exp(-((x - a) ** 2 + (y - b) ** 2) / (2 * 95 ** 2)) for a, b in spots)
    return SPACING * (0.78 + 0.75 * bump)
pts = []
R = 1150
tries = 0
while tries < 60000:
    tries += 1
    u, v = rnd.uniform(-R / STRETCH, R / STRETCH), rnd.uniform(-R, R)
    x, y = to_screen(u, v)
    if not (-120 < x < W + 120 and -120 < y < H + 120): continue
    local = local_spacing(x, y)
    if all((u - a) ** 2 + (v - b) ** 2 > (local / STRETCH) ** 2 for _, _, a, b in pts):
        pts.append((x, y, u, v))
P = [(x, y) for x, y, _, _ in pts]
n = len(P)

# Gabriel graph: p-q is an edge when no other point lies in the circle on p-q.
grid = {}
cell = SPACING * 2
for i, (x, y) in enumerate(P): grid.setdefault((int(x // cell), int(y // cell)), []).append(i)
def near(x, y, r):
    out = []
    for gx in range(int((x - r) // cell), int((x + r) // cell) + 1):
        for gy in range(int((y - r) // cell), int((y + r) // cell) + 1):
            out += grid.get((gx, gy), [])
    return out
edges = set()
for i, (x, y) in enumerate(P):
    for j in near(x, y, SPACING * 3.2):
        if j <= i: continue
        mx, my = (x + P[j][0]) / 2, (y + P[j][1]) / 2
        r2 = ((x - P[j][0]) ** 2 + (y - P[j][1]) ** 2) / 4
        if all(k in (i, j) or (P[k][0] - mx) ** 2 + (P[k][1] - my) ** 2 >= r2 for k in near(mx, my, math.sqrt(r2) + 1)):
            edges.add((i, j))
degree = [0] * n
for i, j in edges: degree[i] += 1; degree[j] += 1
for e in sorted(edges, key=lambda e: rnd.random()):
    i, j = e
    if degree[i] > 3 and degree[j] > 3 and rnd.random() < 0.45:
        edges.discard(e); degree[i] -= 1; degree[j] -= 1

def fmt(v): return str(round(v))
parts = []
def poly_q(a_l, c_l, b_l, b_r, c_r, a_r):
    # M a_l Q c_l b_l L b_r Q c_r a_r Z, in relative steps.
    x0, y0 = a_l
    s = f"M{fmt(x0)} {fmt(y0)}q{fmt(c_l[0]-x0)} {fmt(c_l[1]-y0)} {fmt(b_l[0]-x0)} {fmt(b_l[1]-y0)}"
    s += f"l{fmt(b_r[0]-b_l[0])} {fmt(b_r[1]-b_l[1])}"
    s += f"q{fmt(c_r[0]-b_r[0])} {fmt(c_r[1]-b_r[1])} {fmt(a_r[0]-b_r[0])} {fmt(a_r[1]-b_r[1])}z"
    parts.append(s.replace(' -', '-'))

def vine(a, b, wa, wb, bend):
    """A blade from a to b, thick at both ends and thin between: an arc, or
    an S where its two pulls go opposite ways."""
    (ax, ay), (bx, by) = a, b
    dx, dy = bx - ax, by - ay; L = math.hypot(dx, dy) or 1
    nx, ny = -dy / L, dx / L
    b2 = bend if rnd.random() < 0.5 else -bend * rnd.uniform(0.6, 1.0)
    c1 = (ax + dx / 3 + nx * bend * 1.5, ay + dy / 3 + ny * bend * 1.5)
    c2 = (ax + dx * 2 / 3 + nx * b2 * 1.5, ay + dy * 2 / 3 + ny * b2 * 1.5)
    # Mid-way a cubic sits at (2w + 6p) / 8 from the spine: an eighth of w, as the first version had.
    p = -0.17 * min(wa, wb)
    al, ar = (ax + nx * wa, ay + ny * wa), (ax - nx * wa, ay - ny * wa)
    bl, br = (bx + nx * wb, by + ny * wb), (bx - nx * wb, by - ny * wb)
    c1l, c1r = (c1[0] + nx * p, c1[1] + ny * p), (c1[0] - nx * p, c1[1] - ny * p)
    c2l, c2r = (c2[0] + nx * p, c2[1] + ny * p), (c2[0] - nx * p, c2[1] - ny * p)
    x0, y0 = al
    st = f"M{fmt(x0)} {fmt(y0)}c{fmt(c1l[0]-x0)} {fmt(c1l[1]-y0)} {fmt(c2l[0]-x0)} {fmt(c2l[1]-y0)} {fmt(bl[0]-x0)} {fmt(bl[1]-y0)}"
    st += f"l{fmt(br[0]-bl[0])} {fmt(br[1]-bl[1])}"
    st += f"c{fmt(c2r[0]-br[0])} {fmt(c2r[1]-br[1])} {fmt(c1r[0]-br[0])} {fmt(c1r[1]-br[1])} {fmt(ar[0]-br[0])} {fmt(ar[1]-br[1])}z"
    parts.append(st.replace(' -', '-'))
    mid = ((ax + bx) / 2 + nx * (bend + b2) * 0.56, (ay + by) / 2 + ny * (bend + b2) * 0.56)
    return mid, (nx, ny), L

def thorn(x, y, ang, L, w, hook):
    ca, sa = math.cos(ang), math.sin(ang); nx, ny = -sa, ca
    b1 = (x + nx * w, y + ny * w); b2 = (x - nx * w, y - ny * w)
    tip = (x + ca * L + nx * hook, y + sa * L + ny * hook)
    c1 = (x + ca * L * 0.5 + nx * w * 0.8, y + sa * L * 0.5 + ny * w * 0.8)
    c2 = (x + ca * L * 0.55 - nx * w * 0.1 + nx * hook * 0.4, y + sa * L * 0.55 - ny * w * 0.1 + ny * hook * 0.4)
    s = f"M{fmt(b1[0])} {fmt(b1[1])}q{fmt(c1[0]-b1[0])} {fmt(c1[1]-b1[1])} {fmt(tip[0]-b1[0])} {fmt(tip[1]-b1[1])}"
    s += f"q{fmt(c2[0]-tip[0])} {fmt(c2[1]-tip[1])} {fmt(b2[0]-tip[0])} {fmt(b2[1]-tip[1])}z"
    parts.append(s.replace(' -', '-'))

node_w = [rnd.uniform(2.6, 4.0) + degree[i] * 0.6 for i in range(n)]
for i, j in edges:
    a, b = P[i], P[j]
    bend = rnd.choice([-1, 1]) * rnd.uniform(8, 24)
    (mx, my), (nx, ny), L = vine(a, b, node_w[i], node_w[j], bend)
    # Thorns along the vine, pointing out, now and then a long hooked whip.
    for _ in range(rnd.choice([1, 1, 2, 2, 3])):
        t = rnd.uniform(0.25, 0.75)
        x = a[0] + (b[0] - a[0]) * t + nx * bend * 4 * t * (1 - t)
        y = a[1] + (b[1] - a[1]) * t + ny * bend * 4 * t * (1 - t)
        s = rnd.choice([-1, 1])
        ang = math.atan2(b[1] - a[1], b[0] - a[0]) + s * rnd.uniform(0.5, 1.0) + (math.pi if rnd.random() < 0.5 else 0) * 0
        long = rnd.random() < 0.22
        thorn(x, y, ang if s > 0 else ang, (rnd.uniform(24, 44) if long else rnd.uniform(7, 14)), rnd.uniform(1.4, 2.2) if long else rnd.uniform(1.1, 1.8), s * (rnd.uniform(10, 20) if long else rnd.uniform(1, 4)))
# Spikes off the busiest nodes, as the tattoo's knots throw.
for i in range(n):
    if degree[i] >= 4 and rnd.random() < 0.5:
        thorn(P[i][0], P[i][1], rnd.uniform(0, 2 * math.pi), rnd.uniform(28, 60), node_w[i] * 0.55, rnd.uniform(-18, 18))

d = ''.join(parts)

# Four-pointed stars, as on the leg: sharp, concave sides, one arm longer.
def star(x, y, size, deg):
    a = math.radians(deg)
    arms = [size * 1.5, size * 0.75, size * 1.05, size * 0.7]
    pts = []
    for k, L in enumerate(arms):
        t = a + k * math.pi / 2
        pts.append((x + math.cos(t) * L, y + math.sin(t) * L))
    inner = size * 0.045
    out = f"M{fmt(pts[0][0])} {fmt(pts[0][1])}"
    for k in range(4):
        t = a + k * math.pi / 2 + math.pi / 4
        cx, cy = x + math.cos(t) * inner, y + math.sin(t) * inner
        nx, ny = pts[(k + 1) % 4]
        out += f"Q{fmt(cx)} {fmt(cy)} {fmt(nx)} {fmt(ny)}"
    return out + 'Z'

# In the big cells first, then a few more where the web is dense.
stars = []
spots_sorted = sorted(spots, key=lambda p: p[0])
for k, (x, y) in enumerate(spots_sorted):
    stars.append((x + rnd.uniform(-20, 20), y + rnd.uniform(-20, 20), rnd.uniform(30, 46), rnd.uniform(-35, 35)))
while len(stars) < 11:
    x, y = rnd.uniform(40, W - 40), rnd.uniform(40, H - 40)
    if all(math.hypot(x - a, y - b) > 260 for a, b, _, _ in stars):
        stars.append((x, y, rnd.uniform(14, 22), rnd.uniform(-40, 40)))
# Neo-tribal ornaments: symmetric blades opening from a point, set clear of
# the stars.
import tribal
orn = []
placed_orn = []
for seed, size, variant, (x_lo, x_hi) in [(5, 1.05, 'wings', (1150, 1460)), (33, 0.95, 'horns', (140, 450))]:
    for _ in range(400):
        x, y = rnd.uniform(x_lo, x_hi), rnd.uniform(150, H * 0.6)
        if all(math.hypot(x - a, y - b) > 150 for a, b, _, _ in stars):
            break
    placed_orn.append((x, y))
    piece = tribal.ornament(seed, 1.0, variant)
    orn += tribal.place(piece, x, y, 180, size)
orn_d = ''.join(tribal.path(p) for p in orn)
star_svg = ''.join(
    f'<path class="star" style="animation-delay:-{i * 1.3:.1f}s" d="{star(x, y, sz, deg)}"/>'
    for i, (x, y, sz, deg) in enumerate(stars))
scene = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice">
<style>
.glow {{ opacity: .4; animation: pulse 7s ease-in-out infinite }}
.ink {{ animation: breathe 7s ease-in-out infinite }}
@keyframes pulse {{ 0%, 100% {{ opacity: .2 }} 50% {{ opacity: .5 }} }}
@keyframes breathe {{ 0%, 100% {{ opacity: .85 }} 50% {{ opacity: 1 }} }}
.orn {{ fill: #c80f1a; stroke: #ff4a52; stroke-width: 1.2; stroke-linejoin: round }}
.star {{ fill: url(#starfill); stroke: #ff3a44; stroke-width: 1.2; animation: twinkle 5s ease-in-out infinite }}
@keyframes twinkle {{ 0%, 100% {{ opacity: .8 }} 50% {{ opacity: 1 }} }}
</style>
<defs>
<radialGradient id="haze" cx=".5" cy=".5" r=".75"><stop offset="0" stop-color="#1c0003"/><stop offset="1" stop-color="#050202"/></radialGradient>
<radialGradient id="starfill"><stop offset="0" stop-color="#ff7a7e"/><stop offset=".3" stop-color="#e8141f"/><stop offset="1" stop-color="#9e0b15"/></radialGradient>
<linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset=".74" stop-color="#14080a" stop-opacity="0"/><stop offset=".9" stop-color="#14080a"/></linearGradient>
<filter id="blur" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="6"/></filter>
</defs>
<rect width="{W}" height="{H}" fill="url(#haze)"/>
<path id="ink" class="ink" fill="#d8101b" d="{d}"/>
<use href="#ink" class="glow" filter="url(#blur)"/>
<path class="orn" d="{orn_d}"/>
<g id="stars">{star_svg}</g>
<!-- the scene fades into the bar under the prompt, which the app paints solid -->
<rect width="{W}" height="{H}" fill="url(#floor)"/>

</svg>'''
open('scene.svg', 'w').write(scene)
import json
open('../hooks/scene.ts', 'w').write(
    f"// Made by tools/make_scene.py (python3 make_scene.py {' '.join(sys.argv[1:])}); do not edit by hand.\n"
    f"export const SCENE = {json.dumps(scene)}\n")
print(len(scene), n, len(edges))
