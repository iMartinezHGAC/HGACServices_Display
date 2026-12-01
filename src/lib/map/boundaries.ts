/**
 * Boundary layers for the Regional Impact Map.
 *
 * The shapes come from the Census cartographic boundary files for 2025 (`cb_2025_*_500k`),
 * matched to H-GAC `jurisdiction_id`s by name for places and school districts and by number
 * for the legislative districts. All 331 areas of these five types matched; council
 * districts, county precincts and 9-1-1 agencies are not published by the Census and so have
 * no shapes here — those would have to come from the city, county and H-GAC GIS teams.
 *
 * Each file is around 130–380 KB, so they are imported dynamically: a visitor who never
 * leaves the county view never downloads them.
 */

export type BoundaryGeo = GeoJSON.FeatureCollection<
	GeoJSON.Polygon | GeoJSON.MultiPolygon,
	{ key: string; name: string }
>;

export interface BoundaryLayer {
	id: string;
	/** `jurisdiction_id` prefix the layer covers, e.g. "CITY". */
	prefix: string;
	label: string;
	load: () => Promise<{ default: unknown }>;
}

export const BOUNDARY_LAYERS: BoundaryLayer[] = [
	{
		id: 'cities',
		prefix: 'CITY',
		label: 'Cities & communities',
		load: () => import('./cities.geo.json')
	},
	{ id: 'isd', prefix: 'ISD', label: 'School districts', load: () => import('./isd.geo.json') },
	{
		id: 'txhd',
		prefix: 'TXHD',
		label: 'Texas House districts',
		load: () => import('./txhd.geo.json')
	},
	{
		id: 'txsd',
		prefix: 'TXSD',
		label: 'Texas Senate districts',
		load: () => import('./txsd.geo.json')
	},
	{
		id: 'ushd',
		prefix: 'USHD',
		label: 'U.S. House districts',
		load: () => import('./ushd.geo.json')
	}
];

const cache = new Map<string, BoundaryGeo>();

/** Fetches a layer's geometry once and keeps it for the rest of the session. */
export async function loadBoundaries(id: string): Promise<BoundaryGeo> {
	const hit = cache.get(id);
	if (hit) return hit;
	const layer = BOUNDARY_LAYERS.find((l) => l.id === id);
	if (!layer) throw new Error(`unknown boundary layer: ${id}`);
	const mod = await layer.load();
	const data = mod.default as BoundaryGeo;
	cache.set(id, data);
	return data;
}
