import type { PageServerLoad } from './$types';
import { PB_GENERIC_USER, PB_GENERIC_PASS } from '$env/static/private';
import { getAreasInCounty, getAreasWithData, getMetrics } from '$lib/server/metrics';
import { getSidebarExtras } from '$lib/server/sidebar';
import { PROGRAMS } from '$lib/data/measures';
import { REGION, areaKeysInCounty, isCounty, parentCounties } from '$lib/data/geography';
import type { YearFilter } from '$lib/data/metricsTypes';

/** Years offered in the filter, newest first. Data exists from 2020 but thins out before 2024. */
const YEARS = [2026, 2025, 2024];

/** The newest year, which is still being reported into and so reads as incomplete. */
const CURRENT_YEAR = YEARS[0];

/**
 * Default year.
 *
 * Not the current year: most programs have not filed {CURRENT_YEAR} data yet (Workforce, which
 * is the bulk of reported funding, has none), so defaulting there shows a near-empty page that
 * looks like a collapse rather than a reporting lag. The last fully-reported year is the
 * honest default; the filter still offers the current year and All dates.
 */
const DEFAULT_YEAR = YEARS[1];

function parseYear(raw: string | null): YearFilter {
	if (raw === 'all') return 'all';
	const n = Number(raw);
	return YEARS.includes(n) ? n : DEFAULT_YEAR;
}

export const load: PageServerLoad = async ({ locals, url }) => {
	const year = parseYear(url.searchParams.get('year'));
	const programRaw = url.searchParams.get('program') ?? 'all';
	const program =
		programRaw === 'all' || PROGRAMS.some((p) => p.id === programRaw) ? programRaw : 'all';
	const scope = url.searchParams.get('scope') ?? REGION;
	const wantsWithData = url.searchParams.get('withData') === '1';

	// The program tables are readable only to the site's generic visitor account.
	// `requestKey: null` disables the SDK's auto-cancellation, which otherwise aborts this
	// sign-in whenever two page loads overlap.
	try {
		await locals.pb
			.collection('users')
			.authWithPassword(PB_GENERIC_USER, PB_GENERIC_PASS, { requestKey: null });
	} catch (error) {
		console.error('regional: generic authentication failed', error);
	}

	try {
		const metrics = await getMetrics(locals.pb, { year, program, scope });

		// Year-over-year comparison for the KPI row.
		const priorYear = year === 'all' ? null : year - 1;
		const prior =
			priorYear === null
				? null
				: await getMetrics(locals.pb, { year: priorYear, program, scope })
						.then((m) => m.scope)
						.catch(() => null);

		// Areas inside the county in view — the selected county, or the one a smaller area sits in.
		const county = isCounty(scope) ? scope : (parentCounties(scope)[0] ?? null);
		const areasInCounty = county
			? await getAreasInCounty(locals.pb, {
					countyKey: county,
					year,
					program,
					areaKeys: areaKeysInCounty(county)
				}).catch((err) => {
					console.error('regional: areas-in-county failed', err);
					return [];
				})
			: [];

		// Project details, resource links and events for the “View details” drawer. Content
		// follows the program filter; links follow the programs that actually have data in view.
		const area = metrics.areas.find((a) => a.jurisdiction_id === scope) ?? null;
		const selectedPrograms = program === 'all' ? PROGRAMS : PROGRAMS.filter((p) => p.id === program);
		const linkProgramIds = program === 'all' ? (metrics.scope?.programs ?? []) : [program];
		const extras = area
			? await getSidebarExtras(locals.pb, {
					areaId: area.id,
					contentTables: selectedPrograms.map((p) => p.table),
					linkTables: PROGRAMS.filter((p) => linkProgramIds.includes(p.id)).map((p) => p.table)
				})
			: { projectDetails: [], links: [], events: [] };

		return {
			year,
			program,
			scope,
			priorYear,
			prior,
			metrics,
			county,
			areasInCounty,
			years: YEARS,
			currentYear: CURRENT_YEAR,
			defaultYear: DEFAULT_YEAR,
			withData: wantsWithData ? await getAreasWithData(locals.pb).catch(() => null) : null,
			...extras
		};
	} catch (error) {
		console.error('regional: failed to build metrics', error);
		return {
			year,
			program,
			scope,
			priorYear: null,
			prior: null,
			metrics: null,
			county: null,
			areasInCounty: [],
			years: YEARS,
			currentYear: CURRENT_YEAR,
			defaultYear: DEFAULT_YEAR,
			withData: null,
			projectDetails: [],
			links: [],
			events: [],
			error: error instanceof Error ? error.message : 'Unknown error'
		};
	}
};
