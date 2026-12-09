<script lang="ts">
	/**
	 * Regional Service & Impact — the v2 design system running on live PocketBase data.
	 *
	 * Filters (year, area, program) live in the URL, so a view can be linked and shared and so
	 * the server can aggregate only what the view needs. The legacy [uuid]/<tab> pages are
	 * untouched; this route is where the new look is being built up.
	 */
	import logo from '$lib/assets/HGAC_logo.svg';
	import { goto } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import { CalendarDays, Layers, RotateCcw } from '@lucide/svelte';
	import RegionMap from '$lib/map/RegionMap.svelte';
	import AreasInCounty from '$lib/regional/AreasInCounty.svelte';
	import DataNotes from '$lib/regional/DataNotes.svelte';
	import KpiRow from '$lib/regional/KpiRow.svelte';
	import Portfolio from '$lib/regional/Portfolio.svelte';
	import ProgramRanking from '$lib/regional/ProgramRanking.svelte';
	import { CATEGORIES, PROGRAMS } from '$lib/data/measures';
	import { REGION, geoTypeLabel, isCounty, parentCounties } from '$lib/data/geography';
	import type { AreaRow } from '$lib/data/metricsTypes';
	import { Button, Card, ExportMenu, GeoPicker, Select, Sidebar, compact } from '$lib/ui';
	import { jurisState } from '../../state/jurisState.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const juris = jurisState();

	const metrics = $derived(data.metrics);
	const counties = $derived(metrics?.counties ?? []);
	const areas = $derived(metrics?.areas ?? []);

	/** Figures for whatever is selected; an area that reported nothing still renders as zeros. */
	const scopeRow = $derived<AreaRow | null>(
		metrics ? (metrics.scope ?? (data.scope === REGION ? metrics.region : null)) : null
	);
	const scopeName = $derived(
		data.scope === REGION
			? '13-County Region'
			: (areas.find((a) => a.jurisdiction_id === data.scope)?.name ?? data.scope)
	);

	/** The selected area's PocketBase record id, for links into the legacy `/[uuid]/<tab>` pages. */
	const scopeId = $derived(areas.find((a) => a.jurisdiction_id === data.scope)?.id ?? '');

	/**
	 * Those legacy pages take their header name and logo from a cookie the selector writes, not
	 * from the uuid in the URL — so a link straight into one would read as whichever area was
	 * last picked there while showing this area's figures. Hand them the area in view first.
	 */
	function handOffToLegacy() {
		const area = areas.find((a) => a.jurisdiction_id === data.scope);
		if (!area) return;
		juris.clearUUID(); // drops the previously selected area's logo
		juris.setJurisdiction({ collectionId: '', collectionName: 'jurisdictions', ...area });
	}

	const yearOptions = $derived([
		...data.years.map((y: number) => ({
			value: String(y),
			label: y === 2026 ? '2026 (year to date)' : String(y)
		})),
		{ value: 'all', label: 'All dates' }
	]);
	const yearLabel = $derived(
		data.year === 'all' ? 'All dates' : data.year === 2026 ? '2026 (YTD)' : String(data.year)
	);

	const programOptions = [
		{ value: 'all', label: 'All programs', group: '' },
		...PROGRAMS.map((p) => ({ value: p.id, label: p.name, group: CATEGORIES[p.category].name }))
	];
	const programLabel = $derived(
		data.program === 'all'
			? 'All programs'
			: (PROGRAMS.find((p) => p.id === data.program)?.name ?? 'All programs')
	);

	const filtered = $derived(data.scope !== REGION || data.program !== 'all');

	/** Filters are URL state, so the server can aggregate exactly what the view needs. */
	function setParams(next: Record<string, string | null>) {
		const q = new URLSearchParams(page.url.searchParams);
		for (const [k, v] of Object.entries(next)) {
			if (v === null) q.delete(k);
			else q.set(k, v);
		}
		goto(`?${q}`, { keepFocus: true, noScroll: true });
	}

	const setYear = (v: string) => setParams({ year: v === String(data.defaultYear) ? null : v });
	const setProgram = (v: string) => setParams({ program: v === 'all' ? null : v });
	const setScope = (v: string) => setParams({ scope: v === REGION ? null : v });
	const reset = () => setParams({ scope: null, program: null });

	const asOfLabel = $derived(
		metrics
			? new Date(metrics.asOf).toLocaleString('en-US', {
					month: 'short',
					day: 'numeric',
					hour: 'numeric',
					minute: '2-digit'
				})
			: '—'
	);

	const countyName = $derived(
		data.county ? (counties.find((c) => c.key === data.county)?.name ?? data.county) : ''
	);

	/** The page scrolls inside the app shell, not the window, so the sidebar tracks this box. */
	let scroller: HTMLElement | undefined = $state();

	/**
	 * Aggregating a large area can take twenty seconds or more on a cold cache, and SvelteKit
	 * holds the old view until the load resolves — so without this the page looks as though
	 * the click did nothing.
	 */
	const busy = $derived(!!navigating.to);
</script>

<svelte:head>
	<title>Regional Service &amp; Impact — H-GAC</title>
</svelte:head>

<Sidebar
	{scopeName}
	{yearLabel}
	{programLabel}
	asOf={asOfLabel}
	scroller={scroller ?? null}
/>

<div
	bind:this={scroller}
	class="bg-surface-subtle text-ink font-body h-full w-full overflow-y-auto lg:pl-[232px]"
	data-print-reset
>
	<header
		id="overview"
		class="border-surface-line sticky top-0 z-20 border-b bg-white/95 backdrop-blur print:static"
	>
		{#if busy}
			<div
				class="no-print bg-surface-line absolute inset-x-0 bottom-0 h-0.5 overflow-hidden"
				role="status"
				aria-label="Loading the selected view"
			>
				<div class="bg-hgac-teal h-full w-1/3 animate-[slide_1.1s_ease-in-out_infinite]"></div>
			</div>
		{/if}
		<div class="mx-auto flex max-w-[1680px] flex-wrap items-center gap-x-6 gap-y-3 px-6 py-3">
			<!-- The sidebar carries the mark on large screens, and is not printed; this one
			     fills in below that breakpoint and on paper. -->
			<img
				src={logo}
				alt="Houston-Galveston Area Council"
				class="h-12 w-12 shrink-0 rounded-md lg:hidden print:block"
			/>
			<div>
				<h1 class="font-display text-hgac-navy text-[20px] leading-tight font-semibold">
					Regional Service &amp; Impact Report
					{#if filtered}
						<span class="text-hgac-blue">
							— {scopeName}{data.program !== 'all' ? ` · ${programLabel}` : ''}
						</span>
					{/if}
				</h1>
				<p class="text-ink-muted text-[12.5px]">
					{#if data.scope === REGION}
						Each record counted once across region and county filings
					{:else if isCounty(data.scope)}
						Records filed under this county · areas overlap, so county figures are not additive
					{:else}
						{geoTypeLabel(data.scope)}{parentCounties(data.scope).length
							? ` in ${parentCounties(data.scope)
									.map((k) => counties.find((c) => c.key === k)?.name ?? k)
									.join(', ')}`
							: ''}
					{/if}
				</p>
			</div>

			<div class="no-print ml-auto flex flex-wrap items-center gap-2">
				<Select
					label="Year"
					value={String(data.year)}
					onChange={setYear}
					options={yearOptions}
				>
					{#snippet icon()}<CalendarDays size={14} class="text-ink-faint" />{/snippet}
				</Select>

				<GeoPicker
					{areas}
					value={data.scope}
					onChange={setScope}
					withData={data.withData}
					onRequestWithData={() => setParams({ withData: '1' })}
				/>

				<Select label="Program" value={data.program} onChange={setProgram} options={programOptions}>
					{#snippet icon()}<Layers size={14} class="text-ink-faint" />{/snippet}
				</Select>

				{#if filtered}
					<Button variant="ghost" onclick={reset}>
						<RotateCcw size={14} /> Regional view
					</Button>
				{/if}

				{#if scopeRow && metrics}
					<ExportMenu row={scopeRow} {counties} year={data.year} program={data.program} />
				{/if}
			</div>
		</div>
	</header>

	<div
		class="mx-auto max-w-[1680px] space-y-6 px-6 py-5 transition-opacity duration-200"
		class:opacity-60={busy}
	>
		{#if !metrics || !scopeRow}
			<Card class="p-6">
				<p class="text-ink">Could not load the regional figures from PocketBase.</p>
				{#if data.error}<p class="text-ink-muted mt-1 text-sm">{data.error}</p>{/if}
			</Card>
		{:else}
			<KpiRow
				row={scopeRow}
				prior={data.prior}
				year={data.year}
				priorYear={data.priorYear}
			/>

			<div class="grid grid-cols-1 gap-3 xl:grid-cols-5">
				<div class="xl:col-span-3">
					<RegionMap
						{counties}
						areaRows={data.areasInCounty}
						program={data.program}
						scope={data.scope}
						{scopeName}
						onSelect={setScope}
						periodLabel={yearLabel}
					/>
				</div>
				<div class="xl:col-span-2">
					<ProgramRanking row={scopeRow} onPick={setProgram} />
				</div>
			</div>

			<Portfolio
				row={scopeRow}
				prior={data.prior}
				year={data.year}
				priorYear={data.priorYear}
				{scopeName}
				{scopeId}
				scope={data.scope}
				program={data.program}
				projectDetails={data.projectDetails}
				links={data.links}
				events={data.events}
				onPick={setProgram}
				onLegacyLink={handOffToLegacy}
			/>

			{#if data.county}
				<AreasInCounty
					{countyName}
					rows={data.areasInCounty}
					onPick={setScope}
				/>
			{/if}

			<Card id="counties">
				<div class="flex flex-wrap items-start justify-between gap-3 px-5 pt-4">
					<div>
						<h2 class="section-title">Counties</h2>
						<p class="text-ink-muted mt-0.5 text-xs">
							Each county's own filings. Areas overlap, so these never add up to the regional
							figure.
						</p>
					</div>
				</div>
				<div class="overflow-x-auto p-5 pt-3">
					<table class="w-full text-[12.5px]" data-print-table>
						<thead>
							<tr class="border-surface-line text-ink-muted border-b text-left">
								<th class="py-2 pr-3 font-medium">County</th>
								<th class="py-2 pr-3 text-right font-medium">Reported funding</th>
								<th class="py-2 pr-3 text-right font-medium">People served</th>
								<th class="py-2 pr-3 text-right font-medium">TIP programmed</th>
								<th class="py-2 text-right font-medium">Programs</th>
							</tr>
						</thead>
						<tbody>
							{#each counties as c (c.key)}
								<tr
									class="border-surface-line hover:bg-surface-subtle cursor-pointer border-b last:border-0"
									class:bg-surface-subtle={c.key === data.scope}
									onclick={() => setScope(c.key === data.scope ? REGION : c.key)}
								>
									<td class="text-ink py-1.5 pr-3">
										{c.name}
										{#if !c.in13}
											<span class="text-ink-faint">· outside 13-county region</span>
										{/if}
									</td>
									<td class="tabular py-1.5 pr-3 text-right">{compact(c.funding, 'usd')}</td>
									<td class="tabular py-1.5 pr-3 text-right">{compact(c.people)}</td>
									<td class="tabular py-1.5 pr-3 text-right">{compact(c.planned, 'usd')}</td>
									<td class="tabular py-1.5 text-right">{c.programs.length}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</Card>

			<DataNotes
				year={data.year}
				undated={metrics.undated}
				failed={metrics.failed}
				asOf={asOfLabel}
				currentYear={data.currentYear}
				reportingPrograms={scopeRow.programs.length}
			/>

			<footer
				class="border-surface-line text-ink-faint flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-[11.5px]"
			>
				<span>Houston-Galveston Area Council · h-gac.com</span>
				<span>Serving Today <span class="text-hgac-red">▪</span> Planning for Tomorrow</span>
			</footer>
		{/if}
	</div>
</div>
