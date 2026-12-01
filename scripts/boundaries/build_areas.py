import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shp, geoutil, match, overlap

RAW = sys.argv[1]          # directory holding the Census zips
JURIS = sys.argv[2]        # jurisdictions list
COUNTIES = sys.argv[3]     # built counties.geo.json
OUT = sys.argv[4]          # src/lib/map
os.makedirs(OUT, exist_ok=True)

juris = json.load(open(JURIS, encoding='utf-8'))['list']
by_type = {}
for key, name, typ in juris:
    by_type.setdefault(typ, []).append((key, name))

counties = json.load(open(COUNTIES, encoding='utf-8'))['features']
cbox = [(f['properties']['key'], geoutil.bbox(f['geometry']), f['geometry']) for f in counties]
RX = (min(b[0] for _, b, _ in cbox), min(b[1] for _, b, _ in cbox),
      max(b[2] for _, b, _ in cbox), max(b[3] for _, b, _ in cbox))


def overlaps_region(geom):
    x0, y0, x1, y1 = geoutil.bbox(geom)
    return not (x1 < RX[0] or x0 > RX[2] or y1 < RX[1] or y0 > RX[3])


COUNTY_SCAN = overlap.Counties(counties, geoutil.bbox)

# A county counts as a parent when at least this much of the area's land sits in it.
# Below it the overlap is a detached annexed parcel or a boundary sliver, not a home county.
SHARE_FLOOR = 0.01


def parents_of(geom):
    sh = COUNTY_SCAN.shares(geom, geoutil.bbox(geom))
    if not sh:
        return [], {}
    ranked = sorted(sh.items(), key=lambda kv: -kv[1])
    keep = [k for k, v in ranked if v >= SHARE_FLOOR] or [ranked[0][0]]
    return keep, {k: round(v, 4) for k, v in ranked}


def build(layer, zip_name, typ, key_fn, tol, name_field='NAME'):
    recs = [(a, g) for a, g in shp.read(os.path.join(RAW, zip_name)) if overlaps_region(g)]
    wanted = key_fn(by_type.get(typ, []), recs)
    feats, parents, shares, matched = [], {}, {}, set()
    for key, name, attrs, geom in wanted:
        g = geoutil.clean(geom, nd=4, tol=tol)
        if g is None:
            continue
        matched.add(key)
        parents[key], shares[key] = parents_of(g)
        feats.append({'type': 'Feature',
                      'properties': {'key': key, 'name': name},
                      'geometry': g})
    feats.sort(key=lambda f: f['properties']['name'])
    path = os.path.join(OUT, layer + '.geo.json')
    with open(path, 'w', encoding='utf-8', newline='\n') as fh:
        json.dump({'type': 'FeatureCollection', 'features': feats}, fh, separators=(',', ':'))
        fh.write('\n')
    total = len(by_type.get(typ, []))
    missing = [n for k, n in by_type.get(typ, []) if k not in matched]
    print('%-8s %3d/%-3d  %6d pts  %7d bytes' % (
        layer, len(feats), total, sum(geoutil.npts(f['geometry']) for f in feats),
        os.path.getsize(path)))
    if missing:
        print('         unmatched:', ', '.join(sorted(missing)[:40]),
              '…' if len(missing) > 40 else '')
    ALL_SHARES.update(shares)
    return parents


ALL_SHARES = {}


def by_name(norm):
    def pick(wanted, recs):
        index = {}
        for a, g in recs:
            index.setdefault(norm(a['NAME']), []).append((a, g))
        out = []
        for key, name in wanted:
            hit = index.get(norm(name))
            if hit:
                out.append((key, name, hit[0][0], hit[0][1]))
        return out
    return pick


def by_number(field):
    def pick(wanted, recs):
        index = {}
        for a, g in recs:
            n = int(a[field])
            index.setdefault(n, []).append((a, g))
        out = []
        for key, name in wanted:
            n = match.district_no(name)
            hit = index.get(n)
            if hit:
                out.append((key, name, hit[0][0], hit[0][1]))
        return out
    return pick


parents = {}
parents.update(build('cities', 'cb_2025_48_place_500k.zip', 'CITY',
                     by_name(match.norm_place), tol=0.0004))
parents.update(build('isd', 'cb_2025_48_unsd_500k.zip', 'ISD',
                     by_name(match.norm_sd), tol=0.0006))
parents.update(build('txhd', 'cb_2025_48_sldl_500k.zip', 'TXHD',
                     by_number('SLDLST'), tol=0.0012))
parents.update(build('txsd', 'cb_2025_48_sldu_500k.zip', 'TXSD',
                     by_number('SLDUST'), tol=0.0012))
parents.update(build('ushd', 'cb_2025_us_cd119_500k.zip', 'USHD',
                     by_number('CD119FP'), tol=0.0012))

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'parents_from_shapes.json'),
          'w', encoding='utf-8', newline='\n') as fh:
    json.dump(parents, fh, indent=0, sort_keys=True)
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'shares.json'),
          'w', encoding='utf-8', newline=chr(10)) as fh:
    json.dump(ALL_SHARES, fh, indent=0, sort_keys=True)
print('shape-derived parents:', len(parents))
