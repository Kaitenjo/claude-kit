import math, random
W, H = 1600, 900

def centerline(x, y, ang, L, bend, n=16, wave=0.0):
    """A smooth spine: turns by `bend` overall, harder near its end (a hook);
    `wave` makes an S."""
    pts = [(x, y)]; a = ang
    for i in range(n):
        t = i / n
        a += bend / n * (0.5 + 2.2 * t * t) + wave * math.cos(t * math.pi * 2) / n
        x += math.cos(a) * L / n; y += math.sin(a) * L / n
        pts.append((x, y))
    return pts

def taper(pts, width, base=0.55):
    """A filled blade along the spine: wide at `base`, sharp at the tip,
    narrow at the root."""
    n = len(pts) - 1
    left, right = [], []
    for i, (x, y) in enumerate(pts):
        t = i / n
        a0 = pts[max(i - 1, 0)]; a1 = pts[min(i + 1, n)]
        dx, dy = a1[0] - a0[0], a1[1] - a0[1]; l = math.hypot(dx, dy) or 1
        nx, ny = -dy / l, dx / l
        w = width * (t / base if t < base else (1 - t) / (1 - base)) ** 0.8 if t < 1 else 0
        w = max(w, 0.6 if 0 < t < 1 else 0)
        left.append((x + nx * w / 2, y + ny * w / 2)); right.append((x - nx * w / 2, y - ny * w / 2))
    return left + right[::-1]

class Piece:
    def __init__(self): self.polys = []
    def blade(self, pts, width, base=0.5): self.polys.append(taper(pts, width, base))
    def thorn(self, x, y, ang, L, w):
        ca, sa = math.cos(ang), math.sin(ang); nx, ny = -sa, ca
        self.polys.append([(x + nx * w / 2, y + ny * w / 2), (x + ca * L * 0.6 + nx * w * 0.15, y + sa * L * 0.6 + ny * w * 0.15), (x + ca * L, y + sa * L), (x - nx * w / 2, y - ny * w / 2)])

def grow(p, rnd, x, y, ang, L, width, bend, depth, side, wave=0.0):
    pts = centerline(x, y, ang, L, bend, n=14 if depth == 0 else 8, wave=wave)
    p.blade(pts, width, base=rnd.uniform(0.3, 0.5))
    n = len(pts) - 1
    for i in range(2, n - 2):
        a0, a1 = pts[i - 1], pts[i + 1]
        a = math.atan2(a1[1] - a0[1], a1[0] - a0[0])
        x1, y1 = pts[i]
        if depth < 2 and rnd.random() < (0.38 if depth == 0 else 0.18):
            s = side if (depth > 0 or i % 2 == 0) else -side
            grow(p, rnd, x1, y1, a + s * rnd.uniform(0.3, 0.7), L * rnd.uniform(0.32, 0.55), width * rnd.uniform(0.5, 0.7), s * rnd.uniform(1.4, 3.0), depth + 1, s)
        elif rnd.random() < 0.35:
            s = rnd.choice([-1, 1])
            p.thorn(x1, y1, a + s * rnd.uniform(0.6, 1.1) - 0.2 * s, width * rnd.uniform(0.9, 1.6), width * 0.5)

def wings(seed, size):
    """Symmetric: blades sweep out from the middle on both sides."""
    rnd = random.Random(seed); p = Piece()
    for j in range(6):
        # Fanned out from the middle, from steep to level and a little below,
        # each sweeping outwards and hooking at its tip.
        ang = -1.25 + j * 0.3 + rnd.uniform(-0.06, 0.06)
        bend = (-1 if j < 3 else 1) * rnd.uniform(0.7, 1.3)
        grow(p, rnd, 8 * size, (j * 10 - 25) * size, ang, size * (300 - abs(j - 2) * 40), size * 13, bend, 0, 1 if j < 3 else -1, wave=rnd.uniform(-0.8, 0.8))
    mirrored = [[(-x, y) for x, y in poly] for poly in p.polys]
    p.polys += mirrored
    # A spike down the middle.
    p.blade(centerline(0, -size * 120, math.pi / 2, size * 300, 0), size * 12, 0.4)
    return p

def flow(seed, size):
    """Asymmetric: one long S-blade with offshoots, as a sleeve tattoo runs."""
    rnd = random.Random(seed); p = Piece()
    grow(p, rnd, 0, 0, -math.pi / 2, size * 460, size * 22, rnd.choice([-1, 1]) * 0.6, 0, 1, wave=rnd.choice([-1, 1]) * rnd.uniform(3.2, 4.2))
    return p

def place(piece, x0, y0, deg, k):
    a = math.radians(deg); ca, sa = math.cos(a), math.sin(a)
    return [[(x0 + (x * ca - y * sa) * k, y0 + (x * sa + y * ca) * k) for x, y in poly] for poly in piece.polys]

def bbox(polys):
    xs = [x for p in polys for x, _ in p]; ys = [y for p in polys for _, y in p]
    return min(xs), min(ys), max(xs), max(ys)

def path(poly):
    p = [(round(x), round(y)) for x, y in poly]
    d = [f"M{p[0][0]} {p[0][1]}l"]
    steps = []
    for (x0, y0), (x1, y1) in zip(p, p[1:]):
        if (x1, y1) != (x0, y0): steps.append(f"{x1-x0} {y1-y0}")
    return (d[0] + ' '.join(steps) + 'z').replace(' -', '-')


VARIANTS = {
    # Wide wings: five blades fanned from steep to below level.
    'wings': [(-1.25, 0.85, 1.2, 0.0), (-0.75, 1.1, 1.0, 0.2), (-0.3, 1.25, -0.7, 0.3), (0.12, 1.0, -1.3, 0.0), (0.55, 0.75, -1.8, 0.0)],
    # Horns: three long blades swept steeply up and hooked, one short below.
    'horns': [(-1.45, 1.45, 1.9, 0.0), (-1.0, 1.15, 2.3, 0.4), (-0.55, 0.8, 2.6, 0.0), (0.45, 0.55, -2.4, 0.0)],
}

def ornament(seed, size, variant='wings'):
    """A neo-tribal butterfly: a few bold blades per side opening from one
    point, each sweeping out and hooking at its tip; no twigs."""
    rnd = random.Random(seed); p = Piece()
    blades = VARIANTS[variant]
    for ang, L, bend, wave in blades:
        a = ang + rnd.uniform(-0.08, 0.08)
        pts = centerline(4, 0, a, size * 170 * L * rnd.uniform(0.9, 1.1), bend * rnd.uniform(0.85, 1.15), n=14, wave=wave * 2)
        p.blade(pts, size * rnd.uniform(15, 20), base=rnd.uniform(0.22, 0.32))
        # One sharp barb off the outer side of the longer blades.
        if L > 0.9:
            i = 6
            (x0, y0), (x1, y1) = pts[i], pts[i + 1]
            d = math.atan2(y1 - y0, x1 - x0)
            p.thorn(x0, y0, d - 0.9 * (1 if bend > 0 else -1), size * 30, size * 8)
    p.polys += [[(-x, y) for x, y in poly] for poly in p.polys]
    # The spine down the middle and a diamond at the heart.
    s = size
    if variant == 'wings':
        p.blade(centerline(0, -size * 120, math.pi / 2, size * 330, 0, n=10), size * 10, 0.35)
        p.polys.append([(0, -16 * s), (7 * s, 0), (0, 16 * s), (-7 * s, 0)])
    else:
        # A short spike up, a long one down, and a larger diamond with an eye.
        p.blade(centerline(0, 0, -math.pi / 2, size * 110, 0, n=8), size * 12, 0.3)
        p.blade(centerline(0, 0, math.pi / 2, size * 250, 0, n=10), size * 12, 0.3)
        p.polys.append([(0, -30 * s), (14 * s, 0), (0, 30 * s), (-14 * s, 0), (0, -30 * s), (0, -12 * s), (-6 * s, 0), (0, 12 * s), (6 * s, 0), (0, -12 * s)])
    return p
