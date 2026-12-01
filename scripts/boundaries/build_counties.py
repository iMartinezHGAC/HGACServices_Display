import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shp, geoutil

RAW, OUT = sys.argv[1], sys.argv[2]

# jurisdiction_id -> (county FIPS, inside the 13-county planning region)
COUNTIES = {
    'CNTY_1': ('48157', True), 'CNTY_2': ('48407', False), 'CNTY_3': ('48481', True),
    'CNTY_4': ('48473', True), 'CNTY_5': ('48471', True), 'CNTY_6': ('48167', True),
    'CNTY_7': ('48201', True), 'CNTY_8': ('48089', True), 'CNTY_9': ('48185', False),
    'CNTY_10': ('48291', True), 'CNTY_11': ('48071', True), 'CNTY_12': ('48039', True),
    'CNTY_13': ('48321', True), 'CNTY_14': ('48015', True), 'CNTY_15': ('48339', True),
}
BY_FIPS = {fips: (key, in13) for key, (fips, in13) in COUNTIES.items()}

feats = []
for attrs, geom in shp.read(RAW):
    hit = BY_FIPS.get(attrs['GEOID'])
    if not hit:
        continue
    key, in13 = hit
    g = geoutil.clean(geom, nd=4)
    feats.append({
        'type': 'Feature',
        'properties': {'key': key, 'fips': attrs['GEOID'],
                       'name': attrs['NAMELSAD'], 'in13': in13},
        'geometry': g,
    })

assert len(feats) == 15, len(feats)
feats.sort(key=lambda f: f['properties']['name'])
doc = {'type': 'FeatureCollection', 'features': feats}
with open(OUT, 'w', encoding='utf-8', newline='\n') as fh:
    json.dump(doc, fh, separators=(',', ':'))
    fh.write('\n')
print('counties', len(feats), 'points', sum(geoutil.npts(f['geometry']) for f in feats),
      'bytes', os.path.getsize(OUT))
