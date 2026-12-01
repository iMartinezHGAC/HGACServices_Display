<script lang="ts">
	/**
	 * Export menu — copy or download the current view as CSV, or print.
	 * Ported from the v2 prototype's Header export dropdown.
	 */
	import { ClipboardCopy, Download, FileDown, Printer, Table2 } from '@lucide/svelte';
	import { buildCountyCsv, buildCsv, copyText, downloadCsv, filename } from '$lib/data/csv';
	import type { AreaRow, YearFilter } from '$lib/data/metricsTypes';
	import Button from './Button.svelte';

	let {
		row,
		counties,
		year,
		program
	}: { row: AreaRow; counties: AreaRow[]; year: YearFilter; program: string } = $props();

	let open = $state(false);
	let copied = $state<'' | 'ok' | 'fail'>('');
	let menu: HTMLDivElement;

	async function copy() {
		const ok = await copyText(buildCsv(row, year, program));
		copied = ok ? 'ok' : 'fail';
		setTimeout(() => (copied = ''), 2500);
	}

	$effect(() => {
		if (!open) return;
		const onClick = (e: MouseEvent) => {
			if (menu && !menu.contains(e.target as Node)) open = false;
		};
		document.addEventListener('mousedown', onClick);
		return () => document.removeEventListener('mousedown', onClick);
	});

	const item =
		'flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-surface-subtle';
</script>

<div class="relative" bind:this={menu}>
	<Button onclick={() => (open = !open)} aria-expanded={open}>
		<Download size={15} /> Export
	</Button>
	{#if open}
		<div
			class="border-surface-line absolute right-0 z-40 mt-2 w-60 rounded-lg border bg-white p-1 shadow-lg"
		>
			<button type="button" class={item} onclick={copy}>
				<ClipboardCopy size={15} class="text-hgac-blue" />
				{copied === 'ok'
					? 'Copied — paste into Excel'
					: copied === 'fail'
						? 'Copy blocked by browser'
						: 'Copy this view (CSV)'}
			</button>
			<button
				type="button"
				class={item}
				onclick={() => {
					downloadCsv(buildCsv(row, year, program), filename(row, year, program));
					open = false;
				}}
			>
				<FileDown size={15} class="text-hgac-blue" /> Download this view (CSV)
			</button>
			<button
				type="button"
				class={item}
				onclick={() => {
					downloadCsv(
						buildCountyCsv(counties, year),
						`HGAC_counties_${year === 'all' ? 'all_dates' : year}.csv`
					);
					open = false;
				}}
			>
				<Table2 size={15} class="text-hgac-blue" /> Download all counties (CSV)
			</button>
			<button
				type="button"
				class={item}
				onclick={() => {
					open = false;
					setTimeout(() => window.print(), 50);
				}}
			>
				<Printer size={15} class="text-hgac-blue" /> Print / save as PDF
			</button>
		</div>
	{/if}
</div>
