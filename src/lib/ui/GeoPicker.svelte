<script lang="ts">
	/**
	 * Searchable area filter — region, counties, cities, school districts, council districts,
	 * precincts, public-safety agencies and legislative districts.
	 *
	 * Ported from the v2 prototype's GeoPicker.tsx. The "only areas with data" switch is backed
	 * by a cached PocketBase scan (see getAreasWithData); when that list has not been loaded the
	 * switch is disabled rather than silently filtering nothing out.
	 */
	import { MapPin, Search, Check, ChevronDown } from '@lucide/svelte';
	import {
		GEO_TYPES,
		REGION,
		byName,
		geoType,
		geoTypeLabel,
		parentCounties
	} from '$lib/data/geography';
	import type { AreaRef } from '$lib/data/metricsTypes';
	import { cn } from './format';

	let {
		areas,
		value,
		onChange,
		/** jurisdiction_ids known to have at least one record; null when not loaded. */
		withData = null,
		onRequestWithData
	}: {
		areas: AreaRef[];
		value: string;
		onChange: (key: string) => void;
		withData?: string[] | null;
		onRequestWithData?: () => void;
	} = $props();

	let open = $state(false);
	let q = $state('');
	let type = $state('ALL');
	let onlyActive = $state(false);
	let root: HTMLDivElement;
	let input: HTMLInputElement | undefined = $state();

	const activeSet = $derived(withData ? new Set(withData) : null);
	const selected = $derived(areas.find((a) => a.jurisdiction_id === value));
	const selectedLabel = $derived(
		value === REGION ? '13-County Region' : (selected?.name ?? value)
	);

	/** Counties the selected area sits in — shown under the trigger for context. */
	const parents = $derived(parentCounties(value));

	const counts = $derived(
		Object.fromEntries(
			GEO_TYPES.map((t) => [
				t.code,
				areas.filter((a) => geoType(a.jurisdiction_id) === t.code).length
			])
		)
	);

	const results = $derived.by(() => {
		const needle = q.trim().toLowerCase();
		return areas.filter((a) => {
			const t = geoType(a.jurisdiction_id);
			if (t === 'HGAC') return false; // the region is offered as its own row
			if (type !== 'ALL' && t !== type) return false;
			if (needle && !a.name.toLowerCase().includes(needle)) return false;
			if (onlyActive && activeSet && !activeSet.has(a.jurisdiction_id)) return false;
			return true;
		});
	});

	const grouped = $derived(
		GEO_TYPES.map((t) => ({
			t,
			items: results.filter((a) => geoType(a.jurisdiction_id) === t.code).sort(byName)
		})).filter((g) => g.items.length)
	);

	const showRegion = $derived(
		type === 'ALL' && (!q.trim() || '13-county region'.includes(q.trim().toLowerCase()))
	);

	function pick(key: string) {
		onChange(key);
		open = false;
		q = '';
	}

	function toggleOnlyActive() {
		if (!activeSet) onRequestWithData?.();
		onlyActive = !onlyActive;
	}

	$effect(() => {
		if (!open) return;
		const onClick = (e: MouseEvent) => {
			if (root && !root.contains(e.target as Node)) open = false;
		};
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') open = false;
		};
		document.addEventListener('mousedown', onClick);
		document.addEventListener('keydown', onKey);
		queueMicrotask(() => input?.focus());
		return () => {
			document.removeEventListener('mousedown', onClick);
			document.removeEventListener('keydown', onKey);
		};
	});
</script>

<div class="relative" bind:this={root}>
	<button
		type="button"
		aria-label="Area"
		aria-haspopup="dialog"
		aria-expanded={open}
		onclick={() => (open = !open)}
		class="border-surface-line text-ink hover:bg-surface-subtle inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border bg-white px-3 text-sm"
	>
		<MapPin size={14} class="text-ink-faint" />
		<span class="text-ink-faint">Area:</span>
		<span class="max-w-[220px] truncate font-medium">{selectedLabel}</span>
		<ChevronDown size={14} class="text-ink-faint ml-auto" />
	</button>

	{#if open}
		<div
			class="border-surface-line absolute right-0 z-50 mt-1.5 w-[380px] max-w-[92vw] rounded-lg border bg-white shadow-lg"
			role="dialog"
			aria-label="Choose an area"
		>
			<div class="border-surface-line border-b p-2">
				<div class="relative">
					<Search size={14} class="text-ink-faint absolute top-2.5 left-2.5" />
					<input
						bind:this={input}
						bind:value={q}
						type="text"
						placeholder="Search {areas.length} areas…"
						class="border-surface-line text-ink placeholder:text-ink-faint w-full rounded-md border py-1.5 pr-3 pl-8 text-sm focus:outline-none"
					/>
				</div>
				<div class="mt-2 flex flex-wrap items-center gap-1">
					<button
						type="button"
						onclick={() => (type = 'ALL')}
						class={cn(
							'cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium',
							type === 'ALL' ? 'bg-hgac-navy text-white' : 'text-ink-muted hover:bg-surface-subtle'
						)}>All</button
					>
					{#each GEO_TYPES.filter((t) => t.code !== 'HGAC' && counts[t.code]) as t (t.code)}
						<button
							type="button"
							onclick={() => (type = t.code)}
							class={cn(
								'cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium',
								type === t.code
									? 'bg-hgac-navy text-white'
									: 'text-ink-muted hover:bg-surface-subtle'
							)}>{t.short} <span class="opacity-60">{counts[t.code]}</span></button
						>
					{/each}
				</div>
				<label class="text-ink-muted mt-2 flex cursor-pointer items-center gap-2 text-[11.5px]">
					<input
						type="checkbox"
						checked={onlyActive}
						onchange={toggleOnlyActive}
						class="accent-hgac-teal size-3.5 rounded"
					/>
					Only areas with reported data
					{#if onlyActive && !activeSet}
						<span class="text-ink-faint">· loading…</span>
					{/if}
				</label>
			</div>

			<div class="max-h-[340px] overflow-auto p-1">
				{#if showRegion}
					<button
						type="button"
						onclick={() => pick(REGION)}
						class="text-ink hover:bg-surface-subtle relative flex w-full cursor-pointer items-center rounded-md py-1.5 pr-3 pl-7 text-left text-sm"
					>
						{#if value === REGION}
							<Check size={14} class="text-hgac-teal absolute left-2" />
						{/if}
						<span class="font-medium">13-County Region</span>
					</button>
				{/if}

				{#each grouped as g (g.t.code)}
					<div
						class="text-ink-faint px-2 pt-2 pb-1 text-[11px] font-semibold tracking-wide uppercase"
					>
						{g.t.label}
					</div>
					{#each g.items as a (a.jurisdiction_id)}
						<button
							type="button"
							onclick={() => pick(a.jurisdiction_id)}
							class="text-ink hover:bg-surface-subtle relative flex w-full cursor-pointer items-center justify-between gap-2 rounded-md py-1.5 pr-3 pl-7 text-left text-sm"
						>
							{#if value === a.jurisdiction_id}
								<Check size={14} class="text-hgac-teal absolute left-2" />
							{/if}
							<span class="truncate">{a.name}</span>
							{#if activeSet && !activeSet.has(a.jurisdiction_id)}
								<span class="text-ink-faint shrink-0 text-[11px]">no data</span>
							{/if}
						</button>
					{/each}
				{/each}

				{#if !grouped.length && !showRegion}
					<p class="text-ink-muted p-4 text-center text-sm">No areas match “{q}”.</p>
				{/if}
			</div>
		</div>
	{/if}
</div>

{#if value !== REGION && parents.length && geoType(value) !== 'CNTY'}
	<span class="text-ink-faint hidden text-[11.5px] xl:inline">
		{geoTypeLabel(value)} in {parents.length}
		{parents.length > 1 ? 'counties' : 'county'}
	</span>
{/if}
