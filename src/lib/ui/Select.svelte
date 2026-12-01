<script lang="ts">
	/**
	 * Grouped dropdown, replacing the prototype's Radix `Select` with a plain Svelte 5 one
	 * (no extra runtime dependency). Supports option groups, keyboard navigation and
	 * click-outside dismissal.
	 */
	import type { Snippet } from 'svelte';
	import { cn } from './format';

	export interface Option {
		value: string;
		label: string;
		group?: string;
		disabled?: boolean;
	}

	let {
		value,
		onChange,
		options,
		label,
		icon,
		class: className = ''
	}: {
		value: string;
		onChange: (v: string) => void;
		options: Option[];
		label: string;
		icon?: Snippet;
		class?: string;
	} = $props();

	let open = $state(false);
	let active = $state(-1);
	let root: HTMLDivElement;
	let listbox: HTMLDivElement | undefined = $state();

	const selected = $derived(options.find((o) => o.value === value));
	const enabled = $derived(options.filter((o) => !o.disabled));
	/** Options in render order, grouped; groups keep their first-seen order. */
	const groups = $derived.by(() => {
		const names = [...new Set(options.map((o) => o.group ?? ''))];
		return names.map((g) => ({ name: g, items: options.filter((o) => (o.group ?? '') === g) }));
	});

	function openList() {
		open = true;
		active = Math.max(0, enabled.findIndex((o) => o.value === value));
	}

	function pick(o: Option) {
		if (o.disabled) return;
		onChange(o.value);
		open = false;
		active = -1;
	}

	function onKeydown(e: KeyboardEvent) {
		if (!open) {
			if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
				e.preventDefault();
				openList();
			}
			return;
		}
		if (e.key === 'Escape') {
			e.preventDefault();
			open = false;
		} else if (e.key === 'ArrowDown') {
			e.preventDefault();
			active = (active + 1) % enabled.length;
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			active = (active - 1 + enabled.length) % enabled.length;
		} else if (e.key === 'Home') {
			e.preventDefault();
			active = 0;
		} else if (e.key === 'End') {
			e.preventDefault();
			active = enabled.length - 1;
		} else if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			if (enabled[active]) pick(enabled[active]);
		} else if (e.key === 'Tab') {
			open = false;
		}
	}

	// Keep the highlighted option in view while arrowing through a long list.
	$effect(() => {
		if (!open || active < 0 || !listbox) return;
		const el = listbox.querySelector<HTMLElement>(`[data-idx="${active}"]`);
		el?.scrollIntoView({ block: 'nearest' });
	});

	$effect(() => {
		if (!open) return;
		const onDocClick = (e: MouseEvent) => {
			if (root && !root.contains(e.target as Node)) open = false;
		};
		document.addEventListener('mousedown', onDocClick);
		return () => document.removeEventListener('mousedown', onDocClick);
	});
</script>

<div class="relative" bind:this={root}>
	<button
		type="button"
		aria-label={label}
		aria-haspopup="listbox"
		aria-expanded={open}
		onclick={() => (open ? (open = false) : openList())}
		onkeydown={onKeydown}
		class={cn(
			'border-surface-line text-ink hover:bg-surface-subtle inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border bg-white px-3 text-sm',
			className
		)}
	>
		{#if icon}{@render icon()}{/if}
		<span class="text-ink-faint">{label}:</span>
		<span class="max-w-[220px] truncate font-medium">{selected?.label ?? ''}</span>
		<svg
			class="text-ink-faint ml-auto size-3.5 shrink-0"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			stroke-linecap="round"
			stroke-linejoin="round"
			aria-hidden="true"
		>
			<path d="m6 9 6 6 6-6" />
		</svg>
	</button>

	{#if open}
		<div
			bind:this={listbox}
			role="listbox"
			aria-label={label}
			tabindex="-1"
			class="border-surface-line absolute right-0 z-50 mt-1.5 max-h-[420px] min-w-[220px] overflow-auto rounded-lg border bg-white p-1 shadow-lg"
		>
			{#each groups as g (g.name)}
				{#if g.name}
					<div
						class="text-ink-faint px-2 pt-2 pb-1 text-[11px] font-semibold tracking-wide uppercase"
					>
						{g.name}
					</div>
				{/if}
				{#each g.items as o (o.value)}
					{@const idx = enabled.indexOf(o)}
					<div
						role="option"
						aria-selected={o.value === value}
						aria-disabled={o.disabled}
						data-idx={idx}
						tabindex="-1"
						onclick={() => pick(o)}
						onkeydown={onKeydown}
						onmouseenter={() => (active = idx)}
						class={cn(
							'text-ink relative flex items-center rounded-md py-1.5 pr-3 pl-7 text-sm outline-none select-none',
							o.disabled ? 'text-ink-faint cursor-not-allowed' : 'cursor-pointer',
							!o.disabled && idx === active && 'bg-surface-subtle'
						)}
					>
						{#if o.value === value}
							<svg
								class="text-hgac-teal absolute left-2 size-3.5"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2.5"
								stroke-linecap="round"
								stroke-linejoin="round"
								aria-hidden="true"
							>
								<path d="M20 6 9 17l-5-5" />
							</svg>
						{/if}
						{o.label}
					</div>
				{/each}
			{/each}
		</div>
	{/if}
</div>
