#!/bin/sh
# Downloads the Census cartographic boundary files the map is built from.
# 2025 vintage, 1:500,000 — generalised and clipped to the shoreline.
set -e
VINTAGE=2025
DEST=census_raw
mkdir -p "$DEST"
for f in \
  cb_${VINTAGE}_us_county_500k \
  cb_${VINTAGE}_48_place_500k \
  cb_${VINTAGE}_48_unsd_500k \
  cb_${VINTAGE}_48_sldl_500k \
  cb_${VINTAGE}_48_sldu_500k \
  cb_${VINTAGE}_us_cd119_500k
do
  echo "  $f.zip"
  curl -sS -o "$DEST/$f.zip" \
    "https://www2.census.gov/geo/tiger/GENZ${VINTAGE}/shp/$f.zip"
done
echo "downloaded into $DEST/"
