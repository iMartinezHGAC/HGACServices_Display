/**
 * Geography helpers for the Regional views.
 *
 * Jurisdictions themselves come from PocketBase (the `jurisdictions` collection, 529 areas).
 * This module adds the two things PocketBase does not record:
 *
 *   1. The area *type* taxonomy, derived from the `jurisdiction_id` prefix.
 *   2. The area → county lookup in `parents.json`.
 *
 * `parents.json` is reference data, not figures — no dashboard number comes from it. The 331
 * cities, school districts and legislative districts that have Census boundaries (see
 * `$lib/map/boundaries.ts`) are measured from those shapes: a county is listed when at least
 * 1% of the area's land falls inside it, which is what puts Katy ISD in Harris, Fort Bend and
 * Waller while keeping Alvin's detached annexed parcels from making it a Fort Bend city.
 * The remaining 180 — council districts, county precincts and 9-1-1 agencies — have no
 * published shapes and keep the v2 prototype's name-based lookup until a GIS office supplies
 * boundaries for them.
 */
import parentsRaw from './parents.json';

export type ScopeKey = string; // "HGAC_13", "CNTY_7", "CITY_12", …

/** The region's own jurisdiction — the default scope. */
export const REGION: ScopeKey = 'HGAC_13';

export interface GeoType {
	code: string;
	label: string;
	short: string;
}

/** Area types, in the order the picker lists them. */
export const GEO_TYPES: GeoType[] = [
	{ code: 'CNTY', label: 'Counties', short: 'County' },
	{ code: 'CITY', label: 'Cities & communities', short: 'City / community' },
	{ code: 'ISD', label: 'School districts', short: 'School district' },
	{ code: 'CCD', label: 'City council districts', short: 'Council district' },
	{ code: 'CCP', label: 'County precincts', short: 'County precinct' },
	{ code: 'PSAP', label: 'Police, sheriff & 9-1-1 agencies', short: 'Public safety agency' },
	{ code: 'TXHD', label: 'Texas House districts', short: 'Texas House district' },
	{ code: 'TXSD', label: 'Texas Senate districts', short: 'Texas Senate district' },
	{ code: 'USHD', label: 'U.S. House districts', short: 'U.S. House district' },
	{ code: 'HGAC', label: 'Regions', short: 'Region' }
];

const TYPE_BY_CODE = new Map(GEO_TYPES.map((t) => [t.code, t]));

/** Counties outside the 13-county planning region (drawn faded on the map). */
export const OUTSIDE_13 = new Set(['CNTY_2', 'CNTY_9']); // San Jacinto, Grimes

/** Area → the counties it falls in. Several areas span more than one county. */
export const PARENTS = parentsRaw as Record<string, string[]>;

/** `jurisdiction_id` prefix, e.g. "CITY_12" → "CITY". */
export function geoType(key: ScopeKey): string {
	const i = key.indexOf('_');
	return i === -1 ? key : key.slice(0, i);
}

export const geoTypeLabel = (key: ScopeKey) => TYPE_BY_CODE.get(geoType(key))?.short ?? '';
export const isCounty = (key: ScopeKey) => geoType(key) === 'CNTY';
export const isRegion = (key: ScopeKey) => geoType(key) === 'HGAC';

/** Counties an area sits in. Counties are their own parent; the region has none. */
export function parentCounties(key: ScopeKey): string[] {
	if (isCounty(key)) return [key];
	if (isRegion(key)) return [];
	return PARENTS[key] ?? [];
}

/** Areas (of any type but county/region) that sit in the given county. */
export function areaKeysInCounty(countyKey: string): string[] {
	return Object.entries(PARENTS)
		.filter(([, counties]) => counties.includes(countyKey))
		.map(([key]) => key);
}

/** Sorts area names naturally, so "District 2" precedes "District 10". */
export const byName = (a: { name: string }, b: { name: string }) =>
	a.name.localeCompare(b.name, undefined, { numeric: true });
