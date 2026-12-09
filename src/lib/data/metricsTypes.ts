/**
 * Shapes for the aggregated figures behind the Regional views.
 *
 * Kept out of `$lib/server` so client components can import the types without tripping
 * SvelteKit's server-only import guard. Values are produced by `$lib/server/metrics.ts`.
 */

/** A calendar year, or "all" for every record regardless of date. */
export type YearFilter = number | 'all';

export interface AreaRow {
	/** jurisdiction_id, e.g. "CNTY_7" — matches the `key` in counties.geo.json. */
	key: string;
	/** PocketBase record id, for linking through to that area's dashboard. */
	id: string;
	name: string;
	/** False for the two counties outside the 13-county planning region. */
	in13: boolean;
	/** measure id → summed value */
	measures: Record<string, number>;
	/** role totals, pre-summed server-side */
	funding: number;
	people: number;
	planned: number;
	/** program ids that reported any non-zero measure for this area */
	programs: string[];
	/**
	 * Program ids whose figures here include a population-weighted estimate apportioned from
	 * overlapping jurisdictions (see `weighted_data.go`). These are not rows the area filed.
	 */
	estimated?: string[];
	/**
	 * Per-record detail rows for programs whose catalog entry sets `detailFields` (e.g. Water
	 * Innovation Awards' project/category/award list), keyed by program id. Deduplicated the
	 * same way as that program's `distinctBy` measures, since the source record is re-filed once
	 * per jurisdiction it touches.
	 */
	details?: Record<string, Record<string, string>[]>;
}

export interface AreaRef {
	id: string;
	name: string;
	jurisdiction_id: string;
}

export interface Metrics {
	/** The 15 counties, always present so the map can shade every shape. */
	counties: AreaRow[];
	/**
	 * Regional figure, de-duplicated by record id.
	 *
	 * A record is linked from several jurisdictions at once — every TIP project row hangs off
	 * both the region parent and each county it touches — so adding the county column up
	 * double-counts. This row counts each underlying record exactly once.
	 */
	region: AreaRow;
	/** The currently selected area, or null when it reported nothing. */
	scope: AreaRow | null;
	/** Every jurisdiction, for the area picker. */
	areas: AreaRef[];
	/** Program tables that failed to load, so the UI can say the totals are partial. */
	failed: string[];
	/** Records skipped because they carry no from_date and a year filter is active. */
	undated: number;
	asOf: string;
}
