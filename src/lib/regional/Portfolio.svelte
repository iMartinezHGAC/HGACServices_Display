<script lang="ts">
	/**
	 * Agency Service Portfolio — one card per program, with its headline measures and a
	 * drawer holding every measure. Ported from the v2 prototype's Portfolio.tsx.
	 *
	 * The prototype read a baked JSON snapshot that could say "not reported" as distinct from
	 * zero. Here the figures come from the aggregator, where a measure key is present only when
	 * at least one record matched — so `m.id in row.measures` carries the same meaning and is
	 * what decides between a number and "Not reported".
	 */
	import { flip } from 'svelte/animate';
	import { fade, scale } from 'svelte/transition';
	import { ArrowDownRight, ArrowRight, ArrowUpRight, Minimize2 } from '@lucide/svelte';
	import {
		CATEGORIES,
		PROGRAMS,
		type CategoryId,
		type Measure,
		type Program
	} from '$lib/data/measures';
	import type { AreaRow, YearFilter } from '$lib/data/metricsTypes';
	import { Badge, Card, Empty, ProgramIcon, compact, full, pctChange } from '$lib/ui';

	let {
		row,
		prior = null,
		year,
		priorYear = null,
		scopeName,
		/** PocketBase record id of the area in view, for the link through to its legacy tab. */
		scopeId = '',
		program,
		onPick,
		onLegacyLink
	}: {
		row: AreaRow;
		prior?: AreaRow | null;
		year: YearFilter;
		priorYear?: number | null;
		scopeName: string;
		scopeId?: string;
		program: string;
		onPick?: (programId: string) => void;
		/** Called just before the drawer's link into the legacy per-jurisdiction pages is followed. */
		onLegacyLink?: () => void;
	} = $props();

	let cat = $state<CategoryId | 'all'>('all');
	/** Program id currently expanded to fill a 2x2 block of the grid (mockup only). */
	let expandedId = $state<string | null>(null);

	/** Deterministic-looking dummy series so the mock chart doesn't reshuffle on every render. */
	function dummySeries(seed: string, n: number, min: number, max: number): number[] {
		let h = 0;
		for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
		return Array.from({ length: n }, (_, i) => {
			h = (h * 1103515245 + 12345 + i) >>> 0;
			return min + (h % 1000) / 1000 * (max - min);
		});
	}

	const yearLabel = $derived(year === 'all' ? 'All dates' : String(year));

	/** Present only when the aggregator matched at least one record for that measure. */
	const reported = (r: AreaRow | null, m: Measure) => !!r && m.id in r.measures;
	const valueOf = (r: AreaRow | null, m: Measure) => r?.measures[m.id] ?? 0;

	/** Programs with activity in the year on screen or the one before it. */
	const active = $derived(
		PROGRAMS.filter((p) => row.programs.includes(p.id) || !!prior?.programs.includes(p.id))
	);

	/** Only offer a category chip when something under it has data for this selection. */
	const chips = $derived(
		(Object.keys(CATEGORIES) as CategoryId[]).filter((c) => active.some((p) => p.category === c))
	);

	const shown = $derived(active.filter((p) => cat === 'all' || p.category === cat));

	/** True when this program's figures come from the population-weighted fallback. */
	const isEstimated = (id: string) => row.estimated?.includes(id) ?? false;
	const estimatedActive = $derived(active.filter((p) => isEstimated(p.id)).length);

	/**
	 * The two measures a card leads with. The prototype simply took the first two declared;
	 * with live data those are often ones the area has not filed, so measures carrying a figure
	 * come first — a reported $0 is true but makes a poor headline — then ones with only a prior
	 * year, and overlap measures (RTP/Let/10-Year, which double-count the TIP) sort after their
	 * peers either way.
	 */
	function face(p: Program): Measure[] {
		const rank = (m: Measure) =>
			(valueOf(row, m) ? 0 : reported(row, m) ? 2 : valueOf(prior, m) ? 4 : 6) +
			(m.role === 'reference' ? 1 : 0);
		return p.measures
			.map((m, i) => ({ m, i }))
			.sort((a, b) => rank(a.m) - rank(b.m) || a.i - b.i)
			.slice(0, 2)
			.map((x) => x.m);
	}

	/** Year-over-year change for one measure, or null when there is nothing to compare. */
	function change(m: Measure): number | null {
		if (year === 'all' || priorYear === null) return null;
		if (!reported(row, m) || !reported(prior, m)) return null;
		const c = pctChange(valueOf(row, m), valueOf(prior, m));
		return c !== null && isFinite(c) ? c : null;
	}

	const closeExpanded = () => (expandedId = null);
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && closeExpanded()} />

<section id="portfolio" class="space-y-3">
	<div class="flex flex-wrap items-end justify-between gap-3">
		<div>
			<h2 class="font-display text-hgac-navy text-[18px] font-semibold">Agency Service Portfolio</h2>
			<p class="text-ink-muted text-[12.5px]">
				{active.length}
				{active.length === 1 ? 'program' : 'programs'} with data in {scopeName}
				{#if estimatedActive}
					<span class="text-ink-faint">({estimatedActive} estimated)</span>
				{/if}
				{#if year !== 'all' && priorYear !== null}
					<span class="text-ink-faint">· {priorYear} or {year}</span>
				{/if}
			</p>
		</div>
		{#if chips.length > 1}
			<div class="no-print flex flex-wrap gap-1.5">
				{#each ['all', ...chips] as c (c)}
					<button
						type="button"
						onclick={() => (cat = c as CategoryId | 'all')}
						class="cursor-pointer rounded-full border px-3 py-1 text-[12px] {cat === c
							? 'border-hgac-navy bg-hgac-navy text-white'
							: 'border-surface-line text-ink-muted hover:text-ink bg-white'}"
					>
						{c === 'all' ? 'All areas' : CATEGORIES[c as CategoryId].name}
					</button>
				{/each}
			</div>
		{/if}
	</div>

	{#if !shown.length}
		<Empty>No programs report data for this selection.</Empty>
	{:else}
		<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
			{#each shown as p (p.id)}
				{@const color = CATEGORIES[p.category].color}
				{@const current = row.programs.includes(p.id)}
				{@const isExpanded = expandedId === p.id}
				<div
					animate:flip={{ duration: 350 }}
					class="transition-[grid-column,grid-row] duration-300 ease-in-out {isExpanded
						? 'col-span-1 row-span-1 sm:col-span-2 sm:row-span-2 z-10'
						: ''}"
				>
					<Card
						class="flex h-full flex-col overflow-hidden {isExpanded ? 'shadow-xl ring-1 ring-black/5' : ''}"
						data-print-avoid
					>
						<div class="h-1" style="background: {color}"></div>

						{#if !isExpanded}
							<div class="flex flex-1 flex-col p-4">
								<div class="flex items-start gap-3">
									<span
										class="flex size-9 shrink-0 items-center justify-center rounded-lg"
										style="background: {color}16; color: {color}"
									>
										<ProgramIcon name={p.icon} size={18} strokeWidth={1.75} />
									</span>
									<div class="min-w-0">
										<h3 class="font-display text-hgac-navy text-[14.5px] leading-snug font-semibold">
											{p.name}
										</h3>
										<div class="text-ink-faint text-[11.5px]">
											{CATEGORIES[p.category].name}
											{#if isEstimated(p.id)}
												<span
													class="text-ink-faint"
													title="Population-weighted estimate from overlapping jurisdictions that reported"
												>
													· Estimated
												</span>
											{/if}
										</div>
									</div>
								</div>

								<div class="mt-3 grid grid-cols-2 gap-3">
									{#each face(p) as m (m.id)}
										{@const pct = change(m)}
										<div>
											<div
												class="tabular font-display text-ink text-[20px] leading-none font-semibold"
												title={reported(row, m) ? full(valueOf(row, m), m.unit) : 'Not reported'}
											>
												{reported(row, m) ? compact(valueOf(row, m), m.unit) : '—'}
											</div>
											<div class="text-ink-muted mt-1 text-[11.5px] leading-tight">{m.label}</div>
											{#if pct !== null}
												{@const up = pct >= 0}
												{@const Arrow = up ? ArrowUpRight : ArrowDownRight}
												<div class="mt-1">
													<Badge tone={up ? 'up' : 'down'}>
														<Arrow size={11} />
														{Math.abs(pct).toFixed(0)}%
													</Badge>
												</div>
											{/if}
										</div>
									{/each}
								</div>

								<p class="text-ink-muted mt-3 text-[12.5px] leading-snug">{p.summary}</p>

								{#if !current}
									<div class="mt-3">
										<Badge tone="neutral">
											{year === 'all' ? 'No data reported' : `No ${year} data yet`}
										</Badge>
									</div>
								{/if}

								<div
									class="border-surface-line mt-auto flex items-center justify-between gap-2 border-t pt-2.5"
								>
									<button
										type="button"
										class="no-print text-ink-muted hover:text-hgac-blue cursor-pointer text-[12px]"
										onclick={() => onPick?.(program === p.id ? 'all' : p.id)}
									>
										{program === p.id ? 'Clear filter' : 'Filter dashboard'}
									</button>
									<button
										type="button"
										class="text-hgac-blue no-print inline-flex cursor-pointer items-center gap-1 text-[12.5px] font-medium hover:underline"
										onclick={() => (expandedId = p.id)}
									>
										View details <ArrowRight size={13} />
									</button>
								</div>
							</div>
						{:else}
							{@const bars = dummySeries(p.id + 'bars', 7, 15, 100)}
							{@const line = dummySeries(p.id + 'line', 8, 10, 90)}
							<div class="flex h-full flex-col p-5" transition:fade={{ duration: 150 }}>
								<div class="flex items-start justify-between gap-4">
									<div class="flex items-center gap-3">
										<span
											class="flex size-11 shrink-0 items-center justify-center rounded-lg"
											style="background: {color}16; color: {color}"
										>
											<ProgramIcon name={p.icon} size={21} strokeWidth={1.75} />
										</span>
										<div class="min-w-0">
											<h3 class="font-display text-hgac-navy text-lg font-semibold">{p.name}</h3>
											<div class="text-ink-faint text-[12px]">
												{CATEGORIES[p.category].name} · {scopeName} · {yearLabel}{#if isEstimated(
													p.id
												)}, estimated{/if}
											</div>
										</div>
									</div>
									<button
										type="button"
										class="text-ink-muted hover:bg-surface-subtle no-print inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-surface-line px-2.5 py-1.5 text-[12.5px] font-medium"
										onclick={() => (expandedId = null)}
									>
										<Minimize2 size={13} />
										Shrink
									</button>
								</div>

								<div
									class="mt-4 grid flex-1 grid-cols-1 gap-4 sm:grid-cols-2"
									in:scale={{ start: 0.97, duration: 200, delay: 60 }}
								>
									<!-- Mock stat row -->
									<div class="bg-surface-subtle rounded-lg p-4 sm:col-span-2">
										<div class="grid grid-cols-3 gap-4 text-center">
											{#each face(p) as m (m.id)}
												<div>
													<div class="tabular font-display text-ink text-[22px] font-semibold">
														{reported(row, m) ? compact(valueOf(row, m), m.unit) : '—'}
													</div>
													<div class="text-ink-muted mt-0.5 text-[11.5px]">{m.label}</div>
												</div>
											{/each}
											<div>
												<div class="tabular font-display text-ink text-[22px] font-semibold">
													{Math.round(bars.reduce((a, b) => a + b, 0))}
												</div>
												<div class="text-ink-muted mt-0.5 text-[11.5px]">Mock composite index</div>
											</div>
										</div>
									</div>

									<!-- Mock bar chart -->
									<div class="bg-surface-subtle flex h-36 items-end gap-2 rounded-lg p-4">
										{#each bars as h, i (i)}
											<div
												class="flex-1 rounded-t"
												style="height: {h}%; background: {color}; opacity: {0.45 + (i / bars.length) * 0.5}"
											></div>
										{/each}
									</div>

									<!-- Mock line chart -->
									<div class="bg-surface-subtle h-36 rounded-lg p-4">
										<svg viewBox="0 0 100 40" class="h-full w-full" preserveAspectRatio="none">
											<polyline
												points={line
													.map((v, i) => `${(i / (line.length - 1)) * 100},${40 - (v / 100) * 40}`)
													.join(' ')}
												fill="none"
												stroke={color}
												stroke-width="2"
											/>
										</svg>
									</div>
								</div>

								<p class="text-ink-faint mt-3 text-[11px] leading-snug">
									Mockup only — chart data above is illustrative, not drawn from H-GAC records.
								</p>
							</div>
						{/if}
					</Card>
				</div>
			{/each}
		</div>
	{/if}
</section>
