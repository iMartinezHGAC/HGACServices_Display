# Map boundaries

Builds the GeoJSON the Regional Impact Map draws, and the area → county lookup in
`src/lib/data/parents.json`, from the U.S. Census cartographic boundary files.

Nothing here runs at build or request time. It is a one-off pipeline, kept in the repo so
the shapes can be rebuilt when the Census publishes a new vintage, when Texas redistricts,
or when a jurisdiction is added to PocketBase. Only Python 3 and `curl` are needed — no
GDAL, no mapshaper, no Node dependencies.

## Running it

```sh
cd scripts/boundaries
./fetch.sh                      # downloads the Census zips into ./census_raw
python -I build_counties.py census_raw/cb_2025_us_county_500k.zip ../../src/lib/map/counties.geo.json
python -I build_areas.py census_raw jurisdictions.json ../../src/lib/map/counties.geo.json ../../src/lib/map
```

`build_areas.py` also writes `parents_from_shapes.json` and `shares.json` beside itself.
Merge the former into `src/lib/data/parents.json` — it only covers the 331 areas that have
Census shapes, and the other 180 keep their existing entries.

## What comes from where

| Layer               | Census file              | Matched on      |
| ------------------- | ------------------------ | --------------- |
| `counties.geo.json` | `cb_2025_us_county_500k` | county FIPS     |
| `cities.geo.json`   | `cb_2025_48_place_500k`  | place name      |
| `isd.geo.json`      | `cb_2025_48_unsd_500k`   | district name   |
| `txhd.geo.json`     | `cb_2025_48_sldl_500k`   | district number |
| `txsd.geo.json`     | `cb_2025_48_sldu_500k`   | district number |
| `ushd.geo.json`     | `cb_2025_us_cd119_500k`  | district number |

All 331 cities, school districts and legislative districts in PocketBase matched a shape.
Council districts (97), county precincts (60) and 9-1-1 agencies (23) are not published by
the Census; those would have to come from the city, county and H-GAC GIS teams.

The 500k cartographic files are clipped to the shoreline, unlike the raw TIGER/Line
boundaries, which run out into the Gulf.

## Notes on the two decisions that matter

**Rounding, not Douglas-Peucker, for counties.** Neighbouring counties carry identical
vertices along their shared border. Rounding both sides to the same 4-decimal grid keeps
them identical; simplifying each county independently would open slivers between them. The
other layers do not tile the plane, so they are simplified as well as rounded.

**A county is a parent at 1% of the area's land.** Texas cities annex detached parcels, so
a stray vertex in the next county is not evidence of anything — testing vertices made Alvin
look like a Fort Bend city. `overlap.py` measures the share of each area that falls in each
county by scanline instead. That keeps Alvin in Brazoria while correctly putting Katy ISD in
Harris (65%), Fort Bend (24%) and Waller (9%).

## `jurisdictions.json`

A snapshot of the `jurisdictions` collection — `[id, name, type]` — used only to match names
to `jurisdiction_id`s. Refresh it from PocketBase if areas are added or renamed; no figure on
the dashboard comes from it.
