"""How much of an area lies in each county, by scanline.

Vertex tests are not enough: Texas cities carry detached annexed parcels, so a stray
vertex in a neighbouring county would make Alvin look like a Fort Bend city. Measuring
the share of land instead keeps the main body honest and still catches the districts
that genuinely straddle county lines, such as Katy ISD.
"""
STEP = 0.001  # ~110 m between scan rows


def edges(geom):
    polys = geom['coordinates'] if geom['type'] == 'MultiPolygon' else [geom['coordinates']]
    out = []
    for poly in polys:
        for ring in poly:            # holes included: even-odd pairing handles them
            for i in range(len(ring) - 1):
                out.append((ring[i][0], ring[i][1], ring[i + 1][0], ring[i + 1][1]))
    return out


def spans(edge_list, y):
    """Inside x-intervals of the shape at latitude y."""
    xs = []
    for x0, y0, x1, y1 in edge_list:
        if (y0 > y) != (y1 > y):
            xs.append(x0 + (y - y0) * (x1 - x0) / (y1 - y0))
    xs.sort()
    return [(xs[i], xs[i + 1]) for i in range(0, len(xs) - 1, 2)]


def _length(iv):
    return sum(b - a for a, b in iv)


def _intersect(a, b):
    out, i, j = [], 0, 0
    while i < len(a) and j < len(b):
        lo, hi = max(a[i][0], b[j][0]), min(a[i][1], b[j][1])
        if hi > lo:
            out.append((lo, hi))
        if a[i][1] < b[j][1]:
            i += 1
        else:
            j += 1
    return out


def rows_for(bbox):
    y0, y1 = bbox[1], bbox[3]
    i0, i1 = int(y0 / STEP), int(y1 / STEP) + 1
    return range(i0, i1 + 1)


class Counties:
    """Pre-scans the county shapes once, so each area only scans itself."""

    def __init__(self, features, bbox_of):
        self.keys = [f['properties']['key'] for f in features]
        self.boxes = [bbox_of(f['geometry']) for f in features]
        self.rows = []
        for f in features:
            e = edges(f['geometry'])
            b = bbox_of(f['geometry'])
            self.rows.append({i: spans(e, i * STEP) for i in rows_for(b)})

    def shares(self, geom, bbox):
        e = edges(geom)
        total = 0.0
        hits = {k: 0.0 for k in self.keys}
        for i in rows_for(bbox):
            y = i * STEP
            iv = spans(e, y)
            if not iv:
                continue
            total += _length(iv)
            for k, box, rows in zip(self.keys, self.boxes, self.rows):
                if box[1] > y or box[3] < y or box[0] > bbox[2] or box[2] < bbox[0]:
                    continue
                civ = rows.get(i)
                if civ:
                    hits[k] += _length(_intersect(iv, civ))
        if total <= 0:
            return {}
        return {k: v / total for k, v in hits.items() if v > 0}
