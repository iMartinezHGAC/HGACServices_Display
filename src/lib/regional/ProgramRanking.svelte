<script lang="ts">
	/**
	 * Programs ranked by funding or people served, with a per-category highlight strip.
	 * Ported from the v2 prototype's ProgramRanking.tsx.
	 */
	import { CATEGORIES, PROGRAMS, type CategoryId, type Role } from '$lib/data/measures';
	import type { AreaRow } from '$lib/data/metricsTypes';
	import { Card, CardHeader, Empty, ProgramIcon, compact, full } from '$lib/ui';

	let {
		row,
		onPick
	}: { row: AreaRow; onPick?: (programId: string) => void } = $props();

	const MODES: { id: Role; label: string }[] = [
		{ id: 'funding', label: 'Funding' },
		{ id: 'people', label: 'People served' }
	];
	let mode = $state<Role>('funding');
	const unit = $derived(mode === 'people' ? ('count' as const) : ('usd' as const));

	const ranked = $derived(
		PROGRAMS.map((p) => ({
			p,
			v: p.measures
				.filter((m) => m.role === mode)
				.reduce((a, m) => a + (row.measures[m.id] ?? 0), 0)
		}))
			.filter((r) => r.v > 0)
			.sort((a, b) => b.v - a.v)
			.slice(0, 9)
	);
	const max = $derived(Math.max(0, ...ranked.map((r) => r.v)));

	/** The first reported measure in each category — a plain-language "what happened here". */
	const highlights = $derived.by(() => {
		const out: { cat: CategoryId; icon: string; text: string; programId: string }[] = [];
		for (const cat of Object.keys(CATEGORIES) as CategoryId[]) {
			for (const p of PROGRAMS.filter((x) => x.category === cat)) {
				const m = p.measures.find((mm) => (row.measures[mm.id] ?? 0) > 0);
				if (!m) continue;
				const label = /^[A-Z][a-z]/.test(m.label)
					? m.label[0].toLowerCase() + m.label.slice(1)
					: m.label;
				out.push({
					cat,
					icon: p.icon,
					programId: p.id,
					text: `${compact(row.measures[m.id], m.unit)} ${label}`
				});
				break;
			}
		}
		return out;
	});
</script>

<Card id="programs" class="flex h-full flex-col">
	<CardHeader
		title="Investment & Services by Program"
		subtitle="Click a program to filter every panel"
	>
		{#snippet action()}
			<div
				class="border-surface-line no-print flex rounded-lg border p-0.5 text-[12px]"
				role="tablist"
				aria-label="Ranking measure"
			>
				{#each MODES as m (m.id)}
					<button
						type="button"
						role="tab"
						aria-selected={mode === m.id}
						onclick={() => (mode = m.id)}
						class="cursor-pointer rounded-md px-2.5 py-1 {mode === m.id
							? 'bg-hgac-navy text-white'
							: 'text-ink-muted hover:text-ink'}">{m.label}</button
					>
				{/each}
			</div>
		{/snippet}
	</CardHeader>

	<div class="flex-1 space-y-2 p-5 pt-3">
		{#if !ranked.length}
			<Empty>No {mode === 'people' ? 'people served' : 'reported funding'} for this selection.</Empty>
		{:else}
			{#each ranked as r (r.p.id)}
				<button
					type="button"
					onclick={() => onPick?.(r.p.id)}
					class="hover:bg-surface-subtle -mx-1 block w-full cursor-pointer rounded-md px-1 py-0.5 text-left"
					title={full(r.v, unit)}
				>
					<div class="flex items-center justify-between gap-3 text-[12.5px]">
						<span class="text-ink flex min-w-0 items-center gap-2">
							<ProgramIcon
								name={r.p.icon}
								size={14}
								strokeWidth={1.75}
								color={CATEGORIES[r.p.category].color}
							/>
							<span class="truncate">{r.p.name}</span>
						</span>
						<span class="tabular text-ink shrink-0 font-medium">{compact(r.v, unit)}</span>
					</div>
					<div class="bg-surface-subtle mt-1 h-1.5 w-full overflow-hidden rounded-full">
						<div
							class="h-full rounded-full"
							style="width: {max ? (r.v / max) * 100 : 0}%; background: {CATEGORIES[r.p.category]
								.color}"
						></div>
					</div>
				</button>
			{/each}
		{/if}
	</div>

	{#if highlights.length}
		<div class="border-surface-line border-t p-5 pt-3">
			<div class="text-ink-faint mb-2 text-[11px] font-semibold tracking-wide uppercase">
				Across the service areas
			</div>
			<div class="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
				{#each highlights as h (h.cat)}
					<button
						type="button"
						onclick={() => onPick?.(h.programId)}
						class="hover:bg-surface-subtle flex cursor-pointer items-center gap-2 rounded-md px-1 py-0.5 text-left text-[12px]"
					>
						<ProgramIcon
							name={h.icon}
							size={13}
							strokeWidth={1.75}
							color={CATEGORIES[h.cat].color}
						/>
						<span class="text-ink-muted truncate">{h.text}</span>
					</button>
				{/each}
			</div>
		</div>
	{/if}
</Card>
