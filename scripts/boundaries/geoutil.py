"""Shared geometry helpers for the boundary build."""


def round_ring(ring, nd=4):
    """Rounds to a fixed grid and drops repeats.

    Rounding (rather than Douglas-Peucker) keeps shared borders identical on both sides:
    neighbouring counties carry the same vertices in the Census file and land on the same
    grid, so no slivers open up between them.
    """
    out = []
    for x, y in ring:
        p = [round(x, nd), round(y, nd)]
        if not out or p != out[-1]:
            out.append(p)
    if len(out) > 1 and out[0] != out[-1]:
        out.append(out[0][:])
    return out if len(out) >= 4 else None


def simplify(ring, tol):
    """Douglas-Peucker, for layers that do not share borders with their neighbours."""
    if len(ring) <= 4:
        return ring
    keep = [False] * len(ring)
    keep[0] = keep[-1] = True
    stack = [(0, len(ring) - 1)]
    while stack:
        a, b = stack.pop()
        if b <= a + 1:
            continue
        x0, y0 = ring[a]
        x1, y1 = ring[b]
        dx, dy = x1 - x0, y1 - y0
        n = dx * dx + dy * dy
        worst, wi = -1.0, -1
        for i in range(a + 1, b):
            x, y = ring[i]
            if n == 0:
                d = (x - x0) ** 2 + (y - y0) ** 2
            else:
                t = ((x - x0) * dx + (y - y0) * dy) / n
                t = 0.0 if t < 0 else 1.0 if t > 1 else t
                d = (x - x0 - t * dx) ** 2 + (y - y0 - t * dy) ** 2
            if d > worst:
                worst, wi = d, i
        if worst > tol * tol:
            keep[wi] = True
            stack += [(a, wi), (wi, b)]
    return [p for p, k in zip(ring, keep) if k]


def clean(geom, nd=4, tol=0.0):
    """Rounds (and optionally simplifies) a polygon, dropping rings that collapse."""
    polys = geom['coordinates'] if geom['type'] == 'MultiPolygon' else [geom['coordinates']]
    out = []
    for poly in polys:
        rings = []
        for i, r in enumerate(poly):
            s = simplify(r, tol) if tol else r
            s = round_ring(s, nd)
            if s is None:
                if i == 0:
                    rings = []
                    break
                continue
            rings.append(s)
        if rings:
            out.append(rings)
    if not out:
        return None
    return {'type': 'Polygon', 'coordinates': out[0]} if len(out) == 1 else \
           {'type': 'MultiPolygon', 'coordinates': out}


def bbox(geom):
    polys = geom['coordinates'] if geom['type'] == 'MultiPolygon' else [geom['coordinates']]
    xs = [p[0] for poly in polys for r in poly for p in r]
    ys = [p[1] for poly in polys for r in poly for p in r]
    return min(xs), min(ys), max(xs), max(ys)


def npts(geom):
    polys = geom['coordinates'] if geom['type'] == 'MultiPolygon' else [geom['coordinates']]
    return sum(len(r) for poly in polys for r in poly)


def in_ring(pt, ring):
    x, y = pt
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def contains(geom, pt):
    polys = geom['coordinates'] if geom['type'] == 'MultiPolygon' else [geom['coordinates']]
    for poly in polys:
        if in_ring(pt, poly[0]) and not any(in_ring(pt, h) for h in poly[1:]):
            return True
    return False
