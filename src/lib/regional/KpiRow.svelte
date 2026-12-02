<script lang="ts">
	/**
	 * Headline figures for the selected area, with year-over-year change.
	 * Ported from the v2 prototype's KpiRow.tsx.
	 */
	import {
		ArrowDownRight,
		ArrowUpRight,
		CircleDollarSign,
		LayoutGrid,
		Route,
		UsersRound,
		type LucideProps
	} from '@lucide/svelte';
	import { PROGRAMS } from '$lib/data/measures';
	import type { AreaRow, YearFilter } from '$lib/data/metricsTypes';
	import { Card, Tip, compact, full, pctChange } from '$lib/ui';
	import type { Component } from 'svelte';

	let {
		row,
		prior = null,
		year,
		priorYear = null
	}: {
		row: AreaRow;
		/** Same area, previous year — null when no comparison is possible. */
		prior?: AreaRow | null;
		year: YearFilter;
		priorYear?: number | null;
	} = $props();

	/**
	 * Like-for-like change: only programs that reported in BOTH years are compared, because
	 * many programs have not entered the current year's data yet and a raw year-over-year
	 * figure would read as a collapse rather than a reporting lag.
	 */
	function change(role: 'funding' | 'people' | 'planned'): { pct: number | null; n: number } {
		if (!prior) return { pct: null, n: 0 };
		let cur = 0;
		let prev = 0;
		let n = 0;
		for (const p of PROGRAMS) {
			if (!row.programs.includes(p.id) || !prior.programs.includes(p.id)) continue;
			const ids = p.measures.filter((m) => m.role === role).map((m) => m.id);
			if (!ids.length) continue;
			cur += ids.reduce((a, id) => a + (row.measures[id] ?? 0), 0);
			prev += ids.reduce((a, id) => a + (prior.measures[id] ?? 0), 0);
			n++;
		}
		return { pct: n ? pctChange(cur, prev) : null, n };
	}

	interface Kpi {
		label: string;
		icon: Component<LucideProps>;
		color: string;
		value: string;
		exact: string;
		pct: number | null;
		n: number;
		tip: string;
	}

	const kpis = $derived.by((): Kpi[] => {
		const f = change('funding');
		const pe = change('people');
		const pl = change('planned');
		return [
			{
				label: 'Reported funding',
				icon: CircleDollarSign,
				color: '#025773',
				value: compact(row.funding, 'usd'),
				exact: full(row.funding, 'usd'),
				pct: f.pct,
				n: f.n,
				tip: 'Grants, service dollars and cooperative purchases reported by programs. Excludes the TIP and other project lists. Not H-GAC’s budget or actual spending.'
			},
			{
				label: 'People served',
				icon: UsersRound,
				color: '#25b5af',
				value: compact(row.people),
				exact: full(row.people),
				pct: pe.pct,
				n: pe.n,
				tip: 'People reported served across programs. Someone helped by two programs is counted by each, so this is services delivered rather than distinct residents.'
			},
			{
				label: 'TIP programmed funding',
				icon: Route,
				color: '#002f47',
				value: compact(row.planned, 'usd'),
				exact: full(row.planned, 'usd'),
				pct: pl.pct,
				n: pl.n,
				tip: 'Multi-year funding programmed in the Transportation Improvement Program, from the most recent project list. Only the TIP is summed — the RTP, Let and 10-Year lists overlap it. Not annual spending.'
			},
			{
				label: 'Programs with activity',
				icon: LayoutGrid,
				color: '#c6093b',
				value: String(row.programs.length),
				exact: `${row.programs.length} of ${PROGRAMS.length} programs reported data`,
				pct: null,
				n: 0,
				tip: 'Programs reporting at least one non-zero measure for this area and period.'
			}
		];
	});
</script>

<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" data-print-avoid>
	{#each kpis as k (k.label)}
		{@const Icon = k.icon}
		<Card class="p-4">
			<div class="flex items-start justify-between gap-2">
				<div class="text-ink-muted flex items-center gap-1.5 text-[12.5px] font-medium">
					{k.label}
					<Tip content={k.tip} />
				</div>
				<span
					class="flex size-8 shrink-0 items-center justify-center rounded-lg"
					style="background: {k.color}1a; color: {k.color}"
				>
					<Icon size={16} strokeWidth={1.75} />
				</span>
			</div>
			<div class="tabular font-display text-hgac-navy mt-2 text-[26px] leading-none font-semibold">
				{k.value}
			</div>
			<div class="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
				<span class="text-ink-faint text-[11.5px]">{k.exact}</span>
				{#if year !== 'all' && priorYear !== null && k.pct !== null && isFinite(k.pct)}
					{@const up = k.pct >= 0}
					{@const Arrow = up ? ArrowUpRight : ArrowDownRight}
					<span
						class="flex items-center gap-0.5 text-[11.5px] font-medium whitespace-nowrap {up
							? 'text-emerald-700'
							: 'text-rose-700'}"
					>
						<Arrow size={13} />{Math.abs(k.pct).toFixed(0)}%
						<span class="text-ink-faint ml-0.5 font-normal">
							vs {priorYear} · {k.n} program{k.n === 1 ? '' : 's'} in both years
						</span>
					</span>
				{/if}
			</div>
		</Card>
	{/each}
</div>

{#if row.estimated?.length}
	<p class="text-ink-faint mt-2 text-[11.5px]">
		Includes {row.estimated.length} population-weighted estimate{row.estimated.length === 1
			? ''
			: 's'} for programs this area did not file itself. See the cards marked “Estimated”.
	</p>
{/if}
