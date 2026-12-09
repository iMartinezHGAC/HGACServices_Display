<script lang="ts">
	/**
	 * Agency Service Portfolio — one card per program, with its headline measures and a
	 * side drawer holding every measure. Ported from the v2 prototype's Portfolio.tsx.
	 *
	 * The prototype read a baked JSON snapshot that could say "not reported" as distinct from
	 * zero. Here the figures come from the aggregator, where a measure key is present only when
	 * at least one record matched — so `m.id in row.measures` carries the same meaning and is
	 * what decides between a number and "Not reported".
	 */
	import { ArrowDownRight, ArrowRight, ArrowUpRight, ExternalLink, X } from '@lucide/svelte';
	import {
		CATEGORIES,
		PROGRAMS,
		type CategoryId,
		type Measure,
		type Program
	} from '$lib/data/measures';
	import type { AreaRow, YearFilter } from '$lib/data/metricsTypes';
	import type { ProjectDetailLink, SidebarEvent, SidebarLink } from '$lib/data/sidebarTypes';
	import { Badge, Card, Empty, ProgramIcon, compact, full, pctChange } from '$lib/ui';

	let {
		row,
		prior = null,
		year,
		priorYear = null,
		scopeName,
		/** PocketBase record id of the area in view, for the link through to its legacy tab. */
		scopeId = '',
		/** jurisdiction_id of the area in view, for the project write-up links. */
		scope = '',
		program,
		projectDetails = [],
		links = [],
		events = [],
		onPick,
		onLegacyLink
	}: {
		row: AreaRow;
		prior?: AreaRow | null;
		year: YearFilter;
		priorYear?: number | null;
		scopeName: string;
		scopeId?: string;
		scope?: string;
		program: string;
		/** Project write-ups, links and events, each tagged with its program table. */
		projectDetails?: ProjectDetailLink[];
		links?: SidebarLink[];
		events?: SidebarEvent[];
		onPick?: (programId: string) => void;
		/** Called just before the drawer's link into the legacy per-jurisdiction pages is followed. */
		onLegacyLink?: () => void;
	} = $props();

	let cat = $state<CategoryId | 'all'>('all');
	let open = $state<Program | null>(null);

	const yearLabel = $derived(year === 'all' ? 'All dates' : String(year));

	/** Present only when the aggregator matched at least one record for that measure. */
	const reported = (r: AreaRow | null, m: Measure) => !!r && m.id in r.measures;
	const valueOf = (r: AreaRow | null, m: Measure) => r?.measures[m.id] ?? 0;

	/** Only programs with data in the selected period get a card. */
	const active = $derived(PROGRAMS.filter((p) => row.programs.includes(p.id)));

	/** True when this program's figures come from the population-weighted fallback. */
	const isEstimated = (id: string) => row.estimated?.includes(id) ?? false;
	const estimatedActive = $derived(active.filter((p) => isEstimated(p.id)).length);

	/** Only offer a category chip when something under it has data for this selection. */
	const chips = $derived(
		(Object.keys(CATEGORIES) as CategoryId[]).filter((c) => active.some((p) => p.category === c))
	);

	const shown = $derived(active.filter((p) => cat === 'all' || p.category === cat));

	/**
	 * The two measures a card leads with. `p.headline` pins a fixed pair for programs where the
	 * automatic ranking picks the wrong figures (e.g. TIP, where "TIP projects" otherwise beats
	 * "Let-for-construction funding"). Otherwise the prototype's rule applies: measures carrying
	 * a figure come first — a reported $0 is true but makes a poor headline — then ones with only
	 * a prior year, and overlap measures (RTP/Let/10-Year, which double-count the TIP) sort after
	 * their peers either way.
	 */
	function face(p: Program): Measure[] {
		if (p.headline) {
			const byId = new Map(p.measures.map((m) => [m.id, m]));
			const picked = p.headline.map((id) => byId.get(id)).filter((m): m is Measure => !!m);
			if (picked.length === 2) return picked;
		}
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

	/** Column labels for a program's `detailFields` table (e.g. Water Innovation Awards). */
	const DETAIL_LABELS: Record<string, string> = {
		project_name: 'Project',
		category: 'Category',
		award: 'Award'
	};

	/** The drawer only shows the records filed for the program on the card. */
	const projectDetailsFor = (p: Program) => projectDetails.filter((d) => d.table === p.table);
	const linksFor = (p: Program) => links.filter((l) => l.table === p.table);
	const eventsFor = (p: Program) => events.filter((e) => e.table === p.table);

	const projectHref = (id: string) =>
		`/regional/project/${id}${scope ? `?scope=${encodeURIComponent(scope)}` : ''}`;

	function eventDate(value: string): string {
		if (!value) return '';
		const date = new Date(value.replace(' ', 'T'));
		if (isNaN(date.getTime())) return value;
		return date.toLocaleDateString('en-US', {
			month: 'short',
			day: 'numeric',
			year: 'numeric',
			timeZone: 'UTC'
		});
	}

	const close = () => (open = null);
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && close()} />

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
				{#if year !== 'all'}
					<span class="text-ink-faint">· {year}</span>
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
				<Card class="flex flex-col overflow-hidden" data-print-avoid>
					<div class="h-1" style="background: {color}"></div>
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
								onclick={() => (open = p)}
							>
								View details <ArrowRight size={13} />
							</button>
						</div>
					</div>
				</Card>
			{/each}
		</div>
	{/if}
</section>

{#if open}
	{@const p = open}
	{@const color = CATEGORIES[p.category].color}
	{@const headline = face(p)}
	{@const remaining = p.measures.filter((m) => !headline.includes(m))}
	{@const detailRows = row.details?.[p.id] ?? []}
	{@const detailCols = Object.keys(detailRows[0] ?? {})}
	{@const programProjects = projectDetailsFor(p)}
	{@const programLinks = linksFor(p)}
	{@const programEvents = eventsFor(p)}
	<div class="no-print fixed inset-0 z-50 flex justify-end">
		<!-- A real button, so the backdrop closes on click and on Enter/Space like any control. -->
		<button
			type="button"
			aria-label="Close {p.name} details"
			class="bg-hgac-navy/30 absolute inset-0 cursor-default"
			onclick={close}
		></button>
		<div
			role="dialog"
			aria-modal="true"
			aria-label={p.name}
			class="relative h-full w-full max-w-[520px] overflow-y-auto bg-white p-6 shadow-2xl"
		>
			<div class="flex items-start justify-between gap-4">
				<div class="flex items-center gap-3">
					<span
						class="flex size-11 items-center justify-center rounded-lg"
						style="background: {color}16; color: {color}"
					>
						<ProgramIcon name={p.icon} size={21} strokeWidth={1.75} />
					</span>
					<div>
						<div class="text-ink-muted text-[12px]">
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
						<h3 class="font-display text-hgac-navy text-lg font-semibold">{p.name}</h3>
					</div>
				</div>
				<button
					type="button"
					onclick={close}
					class="text-ink-muted hover:bg-surface-subtle cursor-pointer rounded-md p-1"
					aria-label="Close"
				>
					<X size={18} />
				</button>
			</div>

			<p class="text-ink-muted mt-3 text-sm">{p.summary}</p>
			<div class="text-ink-faint mt-1 text-[12px]">{scopeName} · {yearLabel}</div>

			<!-- The two measures the card leads with, shown at full size. -->
			<div class="mt-5 grid grid-cols-2 gap-4">
				{#each headline as m (m.id)}
					{@const pct = change(m)}
					<div class="bg-surface-subtle rounded-lg p-3">
						<div
							class="tabular font-display text-ink text-[22px] leading-none font-semibold"
							title={reported(row, m) ? full(valueOf(row, m), m.unit) : 'Not reported'}
						>
							{reported(row, m) ? compact(valueOf(row, m), m.unit) : '—'}
						</div>
						<div class="text-ink-muted mt-1 text-[12px] leading-tight">{m.label}</div>
						{#if pct !== null}
							{@const up = pct >= 0}
							{@const Arrow = up ? ArrowUpRight : ArrowDownRight}
							<div class="mt-1.5">
								<Badge tone={up ? 'up' : 'down'}>
									<Arrow size={11} />
									{Math.abs(pct).toFixed(0)}% vs {priorYear}
								</Badge>
							</div>
						{/if}
					</div>
				{/each}
			</div>

			{#if remaining.length}
				<div class="text-ink-faint mt-6 text-[11px] font-semibold tracking-wide uppercase">
					Other measures
				</div>
				<table class="mt-2 w-full text-sm">
					<thead>
						<tr
							class="border-surface-line text-ink-faint border-b text-left text-[11px] tracking-wide uppercase"
						>
							<th class="py-2 font-semibold">Measure</th>
							<th class="py-2 text-right font-semibold">{yearLabel}</th>
							{#if priorYear !== null}
								<th class="py-2 text-right font-semibold">{priorYear}</th>
							{/if}
						</tr>
					</thead>
					<tbody>
						{#each remaining as m (m.id)}
							<tr class="border-surface-line/70 border-b align-top">
								<td class="py-2.5 pr-3">
									<div class="text-ink font-medium">{m.label}</div>
									{#if m.note}
										<div class="text-ink-faint mt-0.5 text-[11.5px]">{m.note}</div>
									{:else if m.role === 'reference'}
										<div class="text-ink-faint mt-0.5 text-[11.5px]">
											Overlaps another total — never added up.
										</div>
									{/if}
								</td>
								<td class="tabular py-2.5 text-right">
									{#if reported(row, m)}
										<span title={full(valueOf(row, m), m.unit)}
											>{compact(valueOf(row, m), m.unit)}</span
										>
									{:else}
										<span class="text-ink-faint">Not reported</span>
									{/if}
								</td>
								{#if priorYear !== null}
									<td class="tabular py-2.5 text-right">
										{#if reported(prior, m)}
											<span title={full(valueOf(prior, m), m.unit)}
												>{compact(valueOf(prior, m), m.unit)}</span
											>
										{:else}
											<span class="text-ink-faint">{prior ? 'Not reported' : 'n/a'}</span>
										{/if}
									</td>
								{/if}
							</tr>
						{/each}
					</tbody>
				</table>
			{/if}

			{#if detailRows.length}
				<div class="border-surface-line mt-6 border-t pt-4">
					<div class="text-ink-faint text-[11px] font-semibold tracking-wide uppercase">
						{p.name}
					</div>
					<table class="mt-2 w-full text-sm">
						<thead>
							<tr
								class="border-surface-line text-ink-faint border-b text-left text-[11px] tracking-wide uppercase"
							>
								{#each detailCols as col (col)}
									<th class="py-2 pr-3 font-semibold">{DETAIL_LABELS[col] ?? col}</th>
								{/each}
							</tr>
						</thead>
						<tbody>
							{#each detailRows as d, i (i)}
								<tr class="border-surface-line/70 border-b align-top">
									{#each detailCols as col (col)}
										<td class="text-ink py-2 pr-3">{d[col]}</td>
									{/each}
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}

			{#if programProjects.length}
				<div class="border-surface-line mt-6 border-t pt-4">
					<div class="text-ink-faint text-[11px] font-semibold tracking-wide uppercase">
						Project Details
					</div>
					<ul class="mt-2 space-y-1.5">
						{#each programProjects as d (d.id)}
							<li>
								<a
									href={projectHref(d.id)}
									class="text-hgac-blue text-[13px] font-medium hover:underline"
								>
									{d.title}
								</a>
							</li>
						{/each}
					</ul>
				</div>
			{/if}

			{#if programLinks.length}
				<div class="border-surface-line mt-6 border-t pt-4">
					<div class="text-ink-faint text-[11px] font-semibold tracking-wide uppercase">Links</div>
					<ul class="mt-2 space-y-1.5">
						{#each programLinks as l (l.url_string)}
							<li>
								<a
									href={l.url_string}
									target="_blank"
									rel="noopener noreferrer"
									class="text-hgac-blue inline-flex items-center gap-1.5 text-[13px] font-medium hover:underline"
								>
									{l.display_text} <ExternalLink size={12} />
								</a>
							</li>
						{/each}
					</ul>
				</div>
			{/if}

			{#if programEvents.length}
				<div class="border-surface-line mt-6 border-t pt-4">
					<div class="text-ink-faint text-[11px] font-semibold tracking-wide uppercase">Events</div>
					<ul class="mt-2 space-y-2">
						{#each programEvents as e (e.id)}
							<li>
								<div class="text-ink text-[13px] font-medium">{e.name}</div>
								<div class="text-ink-faint mt-0.5 text-[11.5px]">{eventDate(e.date)}</div>
							</li>
						{/each}
					</ul>
				</div>
			{/if}

			<p class="text-ink-faint mt-4 text-[11.5px]">
				Source: H-GAC program records in the Services Dashboard, counted once per record for this
				area.
			</p>
		</div>
	</div>
{/if}
