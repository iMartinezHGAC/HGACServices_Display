<script lang="ts">
	/**
	 * What the figures on this page do and do not mean. Ported from the v2 prototype's
	 * DataNotes.tsx, with the notes that apply to this live PocketBase build.
	 */
	import { AlertTriangle, Info } from '@lucide/svelte';
	import { Card, CardHeader } from '$lib/ui';
	import type { YearFilter } from '$lib/data/metricsTypes';

	let {
		year,
		undated,
		failed,
		asOf,
		currentYear,
		reportingPrograms = 0
	}: {
		year: YearFilter;
		undated: number;
		failed: string[];
		asOf: string;
		/** Newest year offered, which is still being reported into. */
		currentYear: number;
		/** Programs with any activity in the selected year, for the reporting-lag note. */
		reportingPrograms?: number;
	} = $props();

	const RULES: { title: string; body: string }[] = [
		{
			title: 'Each record counted once',
			body: 'A record is linked from several areas at once — every TIP project hangs off both the region and each county it touches. Regional figures de-duplicate by record id, so they are never the sum of the county column.'
		},
		{
			title: 'Areas overlap',
			body: 'A city sits inside a county, and a school district can cross county lines. Figures for small areas are the records filed under them and must not be added together.'
		},
		{
			title: 'Only the TIP is summed',
			body: 'The RTP, Let and 10-Year project lists overlap the Transportation Improvement Program, so they are shown for reference and never added into a funding total.'
		},
		{
			title: 'Some figures are estimates',
			body: 'When an area filed nothing for a program, its figures can be a population-weighted estimate apportioned from larger overlapping jurisdictions that did report. Cards marked “Estimated” were not filed by the area itself.'
		},
		{
			title: 'Project lists are snapshots',
			body: 'Each refresh re-files a whole project list under a new date, so the table holds several complete copies. Only the most recent snapshot is counted.'
		},
		{
			title: 'Reported funding is not a budget',
			body: 'It covers grants, service dollars, cooperative purchases and similar amounts reported by programs. It is not H-GAC’s budget or actual spending, and excludes the project lists.'
		},
		{
			title: 'Year-over-year is like-for-like',
			body: 'Change compares only programs that reported in both years, because many programs have not entered the current year yet and a raw comparison would read as a drop rather than a reporting lag.'
		},
		{
			title: 'People served counts services',
			body: 'Someone helped by two programs is counted by each, so these are services delivered rather than distinct residents.'
		}
	];
</script>

<Card id="notes">
	<CardHeader title="Data Notes" subtitle="How to read the figures on this page" />
	<div class="space-y-3 p-5 pt-3">
		<div class="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
			<AlertTriangle size={15} class="mt-0.5 shrink-0 text-amber-600" />
			<p class="text-[12.5px] leading-relaxed text-amber-900">
				<strong>Prototype — verify with program staff.</strong> These figures are read live from
				the Services Dashboard database and have not been checked by Data Services. Known issues
				in the source data (Work In Texas records with an end date before the start date, OSSF
				records where permitted equals unpermitted, a test grant, and a mislabelled grant year)
				are still counted here.
			</p>
		</div>

		{#if failed.length}
			<div class="flex gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2">
				<AlertTriangle size={15} class="mt-0.5 shrink-0 text-rose-600" />
				<p class="text-[12.5px] leading-relaxed text-rose-900">
					<strong>Partial totals.</strong> These program tables did not load, so their figures are
					missing: {failed.join(', ')}.
				</p>
			</div>
		{/if}

		{#if year === currentYear}
			<div class="flex gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2">
				<Info size={15} class="text-hgac-blue mt-0.5 shrink-0" />
				<p class="text-[12.5px] leading-relaxed text-sky-900">
					<strong>{currentYear} is year to date and still being reported into.</strong>
					Only {reportingPrograms} programs have filed {currentYear} data so far — Workforce, which
					is the bulk of reported funding, has none — so these figures are a reporting lag, not a
					drop in service. Compare with {currentYear - 1} or “All dates”.
				</p>
			</div>
		{/if}

		{#if year !== 'all' && undated > 0}
			<div class="flex gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2">
				<Info size={15} class="text-hgac-blue mt-0.5 shrink-0" />
				<p class="text-[12.5px] leading-relaxed text-sky-900">
					<strong>{undated.toLocaleString('en-US')} records have no date</strong> and so cannot be
					placed in {year}. They are excluded here but appear under “All dates”.
				</p>
			</div>
		{/if}

		<dl class="grid grid-cols-1 gap-x-6 gap-y-3 md:grid-cols-2">
			{#each RULES as r (r.title)}
				<div>
					<dt class="text-ink text-[12.5px] font-semibold">{r.title}</dt>
					<dd class="text-ink-muted mt-0.5 text-[12px] leading-relaxed">{r.body}</dd>
				</div>
			{/each}
		</dl>

		<p class="text-ink-faint border-surface-line border-t pt-3 text-[11.5px]">
			Source: H-GAC Services Dashboard database, read {asOf}. Boundaries are the Census
			cartographic files for 2025 — counties, cities and communities, school districts and
			the Texas House, Texas Senate and U.S. House districts. Council districts, county
			precincts and 9-1-1 agencies are not published by the Census and have no shapes here.
		</p>
	</div>
</Card>
