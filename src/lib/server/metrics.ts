/**
 * PocketBase aggregation for the Regional views.
 *
 * Walks the catalog in `$lib/data/measures.ts` and issues ONE query per program table for a
 * whole set of jurisdictions, then sums each bound field per area. That keeps a 15-county map
 * at ~35 requests rather than one per county per program, and results are cached in-process.
 *
 * Two rules from H-GAC's data guidance are enforced here, because getting either wrong changes
 * headline figures by billions:
 *
 *   Snapshots   The project lists (TIP, Let, RTP, 10-Year) are re-filed in full on every
 *               refresh, each row stamped with the load date, so the table holds several
 *               complete copies. Only the most recent is counted.
 *   Duplication A record is linked from several jurisdictions at once — every TIP project row
 *               hangs off both the region parent and each county it touches. The regional
 *               total de-duplicates by record id, so summing the county column is never how a
 *               regional figure is produced.
 */
import type PocketBase from 'pocketbase';
import { PROGRAMS, sourceTables, type Measure, type Program } from '$lib/data/measures';
import { OUTSIDE_13, REGION } from '$lib/data/geography';
import type { AreaRow, Metrics, YearFilter } from '$lib/data/metricsTypes';

type Row = Record<string, unknown> & { expand?: Record<string, unknown> };
type Spec = ReturnType<typeof sourceTables>[number];

const num = (v: unknown): number => {
	const n = typeof v === 'number' ? v : Number(v);
	return Number.isFinite(n) ? n : 0;
};

/** Normalizes PocketBase's expanded relation (absent | single object | array) to an array. */
const rel = (v: unknown): Row[] => (Array.isArray(v) ? (v as Row[]) : v ? [v as Row] : []);

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/* ──────────────────────────────── year handling ──────────────────────────────── */

/**
 * Window a year selection covers, as PocketBase date strings.
 * `sepAug` shifts to the Clean Rivers program year (2026 = Sep 2025 – Aug 2026).
 */
function yearWindow(year: number, rule: Spec['yearRule']): { start: string; end: string } {
	if (rule === 'sepAug')
		return { start: `${year - 1}-09-01 00:00:00`, end: `${year}-08-31 23:59:59` };
	return { start: `${year}-01-01 00:00:00`, end: `${year}-12-31 23:59:59` };
}

/**
 * Does this record belong to the selected year?
 *
 * `start`/`sepAug` assign a record to the year its from_date falls in; `active` counts a record
 * in every year it is open, which is how multi-year watershed plans are reported. A record with
 * no from_date cannot be placed in a year, so a year filter drops it — `Metrics.undated` counts
 * those so the page can say so rather than quietly shrinking.
 */
function inYear(row: Row, year: number, rule: Spec['yearRule']): boolean | 'undated' {
	const from = str(row.from_date);
	if (!from) return 'undated';
	const { start, end } = yearWindow(year, rule);
	if (rule === 'active') {
		const to = str(row.to_date);
		return from <= end && (!to || to >= start);
	}
	return from >= start && from <= end;
}

/* ──────────────────────────────── query building ──────────────────────────────── */

/**
 * PocketBase rejects an over-long filter expression with a 400: around 50 OR clauses
 * (~2.5 KB) is the ceiling, so a county's ~170 child areas have to be asked for in batches.
 */
const MAX_CLAUSES = 40;

/**
 * Filters for a table across a set of jurisdictions, split so none exceeds the clause ceiling.
 *
 * The date clause is deliberately NOT pushed into PocketBase: `active` and `sepAug` need
 * per-row logic, and relation-field date filters behave differently from direct ones. Rows are
 * fetched for the jurisdictions and assigned to years in `inYear` instead.
 */
function jurisdictionFilters(keys: string[] | null, prefixes: string[] | null): string[] {
	const head: string[] = [];
	if (prefixes) for (const p of prefixes) head.push(`jurisdiction.jurisdiction_id ~ "${p}_"`);
	const clauses = (keys ?? []).map(
		(k) => `jurisdiction.jurisdiction_id = "${k.replace(/"/g, '')}"`
	);

	if (!head.length && !clauses.length) return [''];
	if (head.length + clauses.length <= MAX_CLAUSES)
		return [`(${[...head, ...clauses].join(' || ')})`];

	const out: string[] = [];
	if (head.length) out.push(`(${head.join(' || ')})`);
	for (let i = 0; i < clauses.length; i += MAX_CLAUSES)
		out.push(`(${clauses.slice(i, i + MAX_CLAUSES).join(' || ')})`);
	return out;
}

/** Adds every measure bound to `row` into `into`. */
function accumulate(into: Record<string, number>, measures: Measure[], row: Row, sub?: string) {
	for (const m of measures) {
		if ((m.sub ?? undefined) !== sub) continue;
		// "*" counts records rather than summing a field (e.g. "TIP projects").
		into[m.id] = (into[m.id] ?? 0) + (m.field === '*' ? 1 : num(row[m.field]));
	}
}

/**
 * Content fingerprint for a record on a table with no subtables (`spec.subs.length === 0`).
 *
 * Several of these tables file the same real-world activity once per jurisdiction it touches
 * — a county row and a region row are two distinct PocketBase records (different `id`s, no
 * shared relation), not one record linked to several parents. `from_date` plus every summed
 * field is the only thing that identifies "this is the same filing" across those copies; there
 * is no shared key in the data (`source_jurisdiction` is never populated).
 */
function recordSignature(measures: Measure[], row: Row): string {
	const parts = [str(row.from_date)];
	for (const m of measures) {
		if (m.sub !== undefined) continue;
		parts.push(m.field === '*' ? '' : String(num(row[m.field])));
	}
	return parts.join('\u0001');
}

/**
 * Most recent snapshot date per snapshot subtable, across everything fetched.
 *
 * Chosen *within the selected year*, because the project lists hold one complete copy per
 * refresh (2025-12-03 and 2026-10-15). Picking the globally newest list and then applying the
 * year filter would leave 2025 with no projects at all; each year must use its own latest list.
 *
 * One region-wide date is used rather than a per-area one, so every area is compared against
 * the same list.
 */
function latestSnapshots(
	results: { spec: Spec; records: Row[] }[],
	year: YearFilter
): Map<string, string> {
	const latest = new Map<string, string>();
	for (const { spec, records } of results) {
		for (const sub of spec.snapshotSubs) {
			const key = `${spec.table}.${sub}`;
			for (const rec of records) {
				for (const row of rel(rec.expand?.[sub])) {
					const d = str(row.from_date);
					if (!d) continue;
					if (year !== 'all' && inYear(row, year, spec.yearRule) !== true) continue;
					if (d > (latest.get(key) ?? '')) latest.set(key, d);
				}
			}
		}
	}
	return latest;
}

function emptyRow(key: string, id: string, name: string): AreaRow {
	return {
		key,
		id,
		name,
		in13: !OUTSIDE_13.has(key),
		measures: {},
		funding: 0,
		people: 0,
		planned: 0,
		programs: [],
		estimated: []
	};
}

/** Fills in role totals and "programs with activity" once every measure has been summed. */
function finalize(row: AreaRow, programs: Program[]) {
	row.funding = 0;
	row.people = 0;
	row.planned = 0;
	row.programs = [];
	for (const p of programs) {
		let reported = false;
		for (const m of p.measures) {
			const v = row.measures[m.id] ?? 0;
			if (v) reported = true;
			if (m.role === 'funding') row.funding += v;
			else if (m.role === 'people') row.people += v;
			else if (m.role === 'planned') row.planned += v;
		}
		if (reported) row.programs.push(p.id);
	}
}

/* ──────────────────────────────── the aggregator ──────────────────────────────── */

interface AggregateArgs {
	pb: PocketBase;
	programs: Program[];
	year: YearFilter;
	/** Exact jurisdiction_id values to include. */
	keys?: string[] | null;
	/** jurisdiction_id prefixes to include, e.g. ["CNTY"]. */
	prefixes?: string[] | null;
	/** Known areas, so an area with no activity still gets a (zeroed) row. */
	areas: { id: string; name: string; jurisdiction_id: string }[];
}

interface AggregateResult {
	rows: Map<string, AreaRow>;
	/** Every record counted once, whichever jurisdictions filed it. */
	total: AreaRow;
	/**
	 * Per area, the program tables that have at least one row filed under it — regardless of
	 * year. Used to decide whether the weighted fallback may supply an estimate.
	 */
	tablesByArea: Map<string, Set<string>>;
	failed: string[];
	undated: number;
}

async function aggregate({
	pb,
	programs,
	year,
	keys = null,
	prefixes = null,
	areas
}: AggregateArgs): Promise<AggregateResult> {
	const specs = sourceTables(programs);
	const failed: string[] = [];
	const filters = jurisdictionFilters(keys, prefixes);

	const results = await Promise.all(
		specs.map(async (spec) => {
			const expand = ['jurisdiction', ...spec.subs].join(',');
			try {
				// One request per filter batch; a record can only match one batch, since each
				// names a disjoint set of jurisdictions.
				//
				// `requestKey: null` disables the SDK's auto-cancellation, which otherwise treats
				// concurrent reads of the same collection as duplicates and aborts all but the
				// last — silently zeroing every batch but one.
				const pages = await Promise.all(
					filters.map(
						(filter, i) =>
							pb.collection(spec.table).getFullList({
								batch: 500,
								filter,
								expand,
								requestKey: `${spec.table}:${i}:${Math.random().toString(36).slice(2)}`
							}) as unknown as Promise<Row[]>
					)
				);
				return { spec, records: pages.flat() };
			} catch (err) {
				console.error(`metrics: failed to load ${spec.table}`, err);
				failed.push(spec.table);
				return { spec, records: [] as Row[] };
			}
		})
	);

	const snapshots = latestSnapshots(results, year);
	const rows = new Map<string, AreaRow>(
		areas.map((a) => [a.jurisdiction_id, emptyRow(a.jurisdiction_id, a.id, a.name)])
	);
	const tablesByArea = new Map<string, Set<string>>();
	const total = emptyRow('__total__', '', 'Total');
	const seen = new Set<string>();
	let undated = 0;

	for (const { spec, records } of results) {
		const yearOf = (row: Row) => (year === 'all' ? true : inYear(row, year, spec.yearRule));

		// Every in-year county-tier signature for this table, so a region-tier row that is a
		// duplicate filing of one of them (same date, same summed values) can be told apart
		// from a region-only filing that has no county twin. Built once per table, not per
		// record, since it doesn't depend on which record is currently being visited.
		//
		// Skipped when every measure is a bare "*" count: `from_date` would then be the whole
		// signature, and distinct real records (e.g. one plan per county, all opened on the
		// same program-cycle date) legitimately share a date — collapsing those would undercount
		// instead of fixing the overcount.
		const canDedupeByContent = spec.measures.some((m) => m.field !== '*');
		const countySignatures = new Set<string>();
		if (!spec.subs.length && canDedupeByContent) {
			for (const rec of records) {
				const juris = rec.expand?.jurisdiction as { jurisdiction_id?: string } | undefined;
				if (!juris?.jurisdiction_id?.startsWith('CNTY_')) continue;
				const v = spec.noDates ? true : yearOf(rec);
				if (v !== true) continue;
				countySignatures.add(recordSignature(spec.measures, rec));
			}
		}

		for (const rec of records) {
			const juris = rec.expand?.jurisdiction as { jurisdiction_id?: string } | undefined;
			const row = juris?.jurisdiction_id ? rows.get(juris.jurisdiction_id) : undefined;

			// Remember that this table filed something for the area, even if the record falls
			// outside the selected year. The weighted fallback must only fill a real gap.
			if (row) {
				const tables = tablesByArea.get(row.key) ?? new Set<string>();
				tables.add(spec.table);
				tablesByArea.set(row.key, tables);
			}

			// Fields on the program's own collection. A table whose dates live on its subtables
			// (spec.subs non-empty) is filtered by those rows instead, not by the parent.
			if (!spec.subs.length) {
				const v = spec.noDates ? true : yearOf(rec);
				if (v === 'undated') undated++;
				if (v === true) {
					if (row) accumulate(row.measures, spec.measures, rec, undefined);
					// A region-tier row whose content matches an in-year county row is the same
					// filing re-tagged to the region, not additional activity — counting both
					// in the total would double it (see recordSignature doc comment above).
					const isRegionDuplicate =
						canDedupeByContent &&
						juris?.jurisdiction_id === REGION &&
						countySignatures.has(recordSignature(spec.measures, rec));
					const k = `${spec.table}|${str(rec.id)}`;
					if (!seen.has(k) && !isRegionDuplicate) {
						seen.add(k);
						accumulate(total.measures, spec.measures, rec, undefined);
					}
				}
			} else if (row) {
				accumulate(row.measures, spec.measures, rec, undefined);
			}

			for (const sub of spec.subs) {
				const keep = spec.snapshotSubs.includes(sub)
					? snapshots.get(`${spec.table}.${sub}`)
					: undefined;
				for (const subRow of rel(rec.expand?.[sub])) {
					if (keep && str(subRow.from_date) !== keep) continue; // older copy of the same list
					// `keep` is already the in-year snapshot, so no further year test is needed.
					const v = keep ? true : spec.noDates ? true : yearOf(subRow);
					if (v === 'undated') undated++;
					if (v !== true) continue;
					if (row) accumulate(row.measures, spec.measures, subRow, sub);
					const k = `${spec.table}.${sub}|${str(subRow.id)}`;
					if (seen.has(k)) continue;
					seen.add(k);
					accumulate(total.measures, spec.measures, subRow, sub);
				}
			}
		}
	}

	for (const row of rows.values()) finalize(row, programs);
	finalize(total, programs);
	return { rows, total, failed, undated, tablesByArea };
}

/* ──────────────────────────────── public API ──────────────────────────────── */

const TTL_MS = 5 * 60 * 1000;
const cache = new Map<string, { at: number; data: unknown }>();

function cached<T>(key: string, build: () => Promise<T>): Promise<T> {
	const hit = cache.get(key);
	if (hit && Date.now() - hit.at < TTL_MS) return Promise.resolve(hit.data as T);
	return build().then((data) => {
		cache.set(key, { at: Date.now(), data });
		if (cache.size > 40) cache.delete(cache.keys().next().value as string);
		return data;
	});
}

type WeightedRow = Row & { _estimated?: boolean };

/**
 * Rows from `/api/collections/{table}/weighted/{area}`: the area's own filings plus rows from
 * overlapping jurisdictions whose `split_*` metrics have already been apportioned by weight.
 * The endpoint intentionally returns flat rows, so only measures on the collection itself can
 * be estimated — the catalog marks those programs with `weighted: true`.
 */
async function fetchWeightedRecords(
	pb: PocketBase,
	table: string,
	areaId: string
): Promise<WeightedRow[]> {
	const url = pb.buildURL(
		`/api/collections/${encodeURIComponent(table)}/weighted/${encodeURIComponent(areaId)}`
	);
	try {
		const res = await fetch(url);
		if (!res.ok) throw new Error(`HTTP ${res.status}`);
		const body = (await res.json()) as { records?: WeightedRow[] };
		return Array.isArray(body.records) ? body.records : [];
	} catch (err) {
		console.error(`metrics: weighted fallback failed for ${table}/${areaId}`, err);
		return [];
	}
}

/**
 * Fills a scope row that has no direct rows for a weighted program. This mirrors the legacy
 * page loaders: the estimate is only used when the area filed nothing at all for that table,
 * and the returned records are filtered to the same year as the rest of the page.
 *
 * The caller passes a copy of the row, so cached aggregates are never mutated.
 */
async function applyWeightedEstimates({
	pb,
	area,
	row,
	programs,
	year,
	directTables
}: {
	pb: PocketBase;
	area: { id: string; jurisdiction_id: string; name: string };
	row: AreaRow;
	programs: Program[];
	year: YearFilter;
	directTables: Set<string>;
}): Promise<{ undated: number }> {
	const specs = sourceTables(programs).filter(
		(spec) =>
			programs.find((p) => p.id === spec.programId)?.weighted === true &&
			!directTables.has(spec.table) &&
			spec.measures.every((m) => !m.sub)
	);
	if (!specs.length) return { undated: 0 };

	const results = await Promise.all(
		specs.map(async (spec) => ({
			spec,
			records: await cached(`weighted|${spec.table}|${area.id}`, () =>
				fetchWeightedRecords(pb, spec.table, area.id)
			)
		}))
	);

	let undated = 0;
	const estimated = new Set(row.estimated ?? []);
	for (const { spec, records } of results) {
		let counted = false;
		for (const rec of records) {
			// The area's own rows are already in the aggregate; only apportioned rows are new.
			if (rec._estimated === false) continue;
			const v = year === 'all' ? true : inYear(rec, year, spec.yearRule);
			if (v === 'undated') undated++;
			if (v !== true) continue;
			accumulate(row.measures, spec.measures, rec, undefined);
			counted = true;
		}
		if (counted) estimated.add(spec.programId);
	}
	if (estimated.size) row.estimated = [...estimated];
	finalize(row, programs);
	return { undated };
}

/** Every jurisdiction, from PocketBase. */
export function getAreas(pb: PocketBase) {
	return cached('areas', async () => {
		const list = (await pb.collection('jurisdictions').getFullList({
			batch: 600,
			sort: 'name',
			requestKey: null
		})) as unknown as { id: string; name: string; jurisdiction_id: string }[];
		return list.map((a) => ({ id: a.id, name: a.name, jurisdiction_id: a.jurisdiction_id }));
	});
}

/**
 * jurisdiction_ids that have at least one record in any program table.
 *
 * Powers the "only areas with data" switch in the area picker. PocketBase has no DISTINCT, so
 * this scans every table for its jurisdiction column only (~45k ids, no other fields) and is
 * cached; it is never on the path of a normal page load unless the switch is used.
 */
export function getAreasWithData(pb: PocketBase) {
	return cached('areasWithData', async () => {
		const areas = await getAreas(pb);
		const byId = new Map(areas.map((a) => [a.id, a.jurisdiction_id]));
		const withData = new Set<string>();
		await Promise.all(
			[...new Set(PROGRAMS.map((p) => p.table))].map(async (table) => {
				try {
					const rows = (await pb
						.collection(table)
						.getFullList({ batch: 1000, fields: 'jurisdiction', requestKey: null })) as unknown as {
						jurisdiction?: string;
					}[];
					for (const r of rows) {
						const key = r.jurisdiction ? byId.get(r.jurisdiction) : undefined;
						if (key) withData.add(key);
					}
				} catch (err) {
					console.error(`metrics: areasWithData scan failed for ${table}`, err);
				}
			})
		);
		return [...withData];
	});
}

/**
 * Figures for the map (all counties) plus the selected scope.
 *
 * The county rows always come back, because the map shades every county regardless of which
 * area is selected. When `scope` is a smaller area, a second pass aggregates that area alone.
 */
export async function getMetrics(
	pb: PocketBase,
	opts: { year: YearFilter; program: string; scope: string }
): Promise<Metrics> {
	const { year, program, scope } = opts;
	const programs = program === 'all' ? PROGRAMS : PROGRAMS.filter((p) => p.id === program);
	const areas = await getAreas(pb);

	const counties = await cached(`counties|${year}|${program}`, () =>
		aggregate({
			pb,
			programs,
			year,
			prefixes: ['CNTY'],
			keys: [REGION],
			areas: areas.filter(
				(a) => a.jurisdiction_id.startsWith('CNTY_') || a.jurisdiction_id === REGION
			)
		})
	);

	const countyRows = [...counties.rows.values()]
		.filter((r) => r.key !== REGION)
		.sort((a, b) => a.name.localeCompare(b.name));

	// The region figure is the de-duplicated total, never the sum of the county column.
	const regionRow: AreaRow = { ...counties.total, key: REGION, name: 'H-GAC 13 County Region' };

	let scopeRow: AreaRow | null =
		scope === REGION ? regionRow : (counties.rows.get(scope) ?? null);
	let tablesForScope =
		scope === REGION
			? new Set<string>()
			: (counties.tablesByArea.get(scope) ?? new Set<string>());
	let failed = counties.failed;
	let undated = counties.undated;

	// A city, school district, precinct or agency needs its own pass.
	if (!scopeRow) {
		const area = areas.find((a) => a.jurisdiction_id === scope);
		if (area) {
			const one = await cached(`area|${scope}|${year}|${program}`, () =>
				aggregate({ pb, programs, year, keys: [scope], areas: [area] })
			);
			scopeRow = one.rows.get(scope) ?? null;
			tablesForScope = one.tablesByArea.get(scope) ?? tablesForScope;
			failed = [...new Set([...failed, ...one.failed])];
			undated += one.undated;
		}
	}

	// Population-weighted estimates fill a scope with no direct rows for a weighted program.
	// Copy the row first: aggregates are cached and must not be mutated in place. The region
	// total and the county column stay counts of actual filings.
	if (scopeRow && scope !== REGION) {
		const area = areas.find((a) => a.jurisdiction_id === scope);
		if (area) {
			const copy: AreaRow = {
				...scopeRow,
				measures: { ...scopeRow.measures },
				programs: [...scopeRow.programs],
				estimated: [...(scopeRow.estimated ?? [])]
			};
			const weighted = await applyWeightedEstimates({
				pb,
				area,
				row: copy,
				programs,
				year,
				directTables: tablesForScope
			});
			scopeRow = copy;
			undated += weighted.undated;
		}
	}

	return {
		counties: countyRows,
		region: regionRow,
		scope: scopeRow,
		areas,
		failed,
		undated,
		asOf: new Date().toISOString()
	};
}

/**
 * Per-area figures for every area inside a county, for the "areas in this county" table.
 * Runs only when a county (or an area within one) is selected.
 */
export async function getAreasInCounty(
	pb: PocketBase,
	opts: { countyKey: string; year: YearFilter; program: string; areaKeys: string[] }
): Promise<AreaRow[]> {
	const { countyKey, year, program, areaKeys } = opts;
	if (!areaKeys.length) return [];
	const programs = program === 'all' ? PROGRAMS : PROGRAMS.filter((p) => p.id === program);
	const allAreas = await getAreas(pb);
	const areas = allAreas.filter((a) => areaKeys.includes(a.jurisdiction_id));

	const res = await cached(`inCounty|${countyKey}|${year}|${program}`, () =>
		aggregate({ pb, programs, year, keys: areaKeys, areas })
	);
	return [...res.rows.values()].sort((a, b) => b.funding - a.funding);
}
