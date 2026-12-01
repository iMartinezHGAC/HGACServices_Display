<script lang="ts">
	/**
	 * The cities, school districts, council districts, precincts and agencies inside a county,
	 * with their own reported figures. Ported from the v2 prototype's AreasInCounty.tsx.
	 */
	import { ArrowUpDown } from '@lucide/svelte';
	import { GEO_TYPES, byName, geoType, parentCounties } from '$lib/data/geography';
	import type { AreaRow } from '$lib/data/metricsTypes';
	import { Badge, Card, CardHeader, Empty, Tip, compact } from '$lib/ui';

	let {
		countyName,
		rows,
		loading = false,
		onPick
	}: {
		countyName: string;
		rows: AreaRow[];
		loading?: boolean;
		onPick?: (key: string) => void;
	} = $props();

	type ColId = 'funding' | 'people' | 'planned' | 'programs';
	const COLS: { id: ColId; label: string; unit: 'usd' | 'count' }[] = [
		{ id: 'funding', label: 'Reported funding', unit: 'usd' },
		{ id: 'people', label: 'People served', unit: 'count' },
		{ id: 'planned', label: 'TIP programmed', unit: 'usd' },
		{ id: 'programs', label: 'Programs', unit: 'count' }
	];

	let type = $state('ALL');
	let onlyActive = $state(true);
	let sort = $state<ColId>('funding');

	const val = (r: AreaRow, c: ColId) => (c === 'programs' ? r.programs.length : r[c]);

	const types = $derived(
		GEO_TYPES.filter((t) => rows.some((r) => geoType(r.key) === t.code))
	);

	const shown = $derived(
		rows
			.filter((r) => type === 'ALL' || geoType(r.key) === type)
			.filter((r) => !onlyActive || r.programs.length > 0)
			.sort((a, b) => val(b, sort) - val(a, sort) || byName(a, b))
	);
</script>

<Card id="areas">
	<CardHeader
		title="Areas in {countyName}"
		subtitle="Figures are the records filed under each area. Areas overlap, so these never add up to the county."
	>
		{#snippet action()}
			<div class="no-print flex flex-wrap items-center gap-2">
				<label class="text-ink-muted flex cursor-pointer items-center gap-1.5 text-[11.5px]">
					<input
						type="checkbox"
						bind:checked={onlyActive}
						class="accent-hgac-teal size-3.5 rounded"
					/>
					Only areas with data
				</label>
				<div class="border-surface-line flex flex-wrap rounded-lg border p-0.5 text-[11px]">
					<button
						type="button"
						onclick={() => (type = 'ALL')}
						class="cursor-pointer rounded-md px-2 py-1 {type === 'ALL'
							? 'bg-hgac-navy text-white'
							: 'text-ink-muted hover:text-ink'}">All</button
					>
					{#each types as t (t.code)}
						<button
							type="button"
							onclick={() => (type = t.code)}
							class="cursor-pointer rounded-md px-2 py-1 {type === t.code
								? 'bg-hgac-navy text-white'
								: 'text-ink-muted hover:text-ink'}">{t.short}</button
						>
					{/each}
				</div>
			</div>
		{/snippet}
	</CardHeader>

	<div class="overflow-x-auto p-5 pt-3">
		{#if loading}
			<Empty>Loading areas in {countyName}…</Empty>
		{:else if !shown.length}
			<Empty>
				No areas {onlyActive ? 'with reported data ' : ''}in {countyName} for this selection.
			</Empty>
		{:else}
			<table class="w-full text-[12.5px]" data-print-table>
				<thead>
					<tr class="border-surface-line text-ink-muted border-b text-left">
						<th class="py-2 pr-3 font-medium">Area</th>
						{#each COLS as c (c.id)}
							<th class="py-2 pr-3 text-right font-medium">
								<button
									type="button"
									onclick={() => (sort = c.id)}
									class="inline-flex cursor-pointer items-center gap-1 {sort === c.id
										? 'text-ink'
										: ''}"
								>
									{c.label}
									<ArrowUpDown size={11} class={sort === c.id ? '' : 'opacity-40'} />
								</button>
							</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each shown as r (r.key)}
						{@const shared = parentCounties(r.key).length > 1}
						<tr
							class="border-surface-line hover:bg-surface-subtle cursor-pointer border-b last:border-0"
							onclick={() => onPick?.(r.key)}
						>
							<td class="text-ink py-1.5 pr-3">
								<span class="flex items-center gap-1.5">
									{r.name}
									{#if shared}
										<Tip
											content="This area crosses county lines, so it appears under more than one county."
										>
											<Badge tone="neutral">shared</Badge>
										</Tip>
									{/if}
								</span>
							</td>
							{#each COLS as c (c.id)}
								<td class="tabular py-1.5 pr-3 text-right">
									{compact(val(r, c.id), c.unit)}
								</td>
							{/each}
						</tr>
					{/each}
				</tbody>
			</table>
			<p class="text-ink-faint mt-2 text-[11px]">
				{shown.length} of {rows.length} areas shown.
			</p>
		{/if}
	</div>
</Card>
