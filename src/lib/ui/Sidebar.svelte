<script lang="ts">
	/**
	 * Fixed navy section nav, ported from the v2 prototype's Sidebar.tsx.
	 * Highlights whichever section currently sits under the sticky filter bar.
	 */
	import logo from '$lib/assets/HGAC_logo.svg';
	import {
		BarChart3,
		FileWarning,
		LayoutDashboard,
		LayoutGrid,
		Map,
		SquareStack,
		type LucideProps
	} from '@lucide/svelte';
	import type { Component } from 'svelte';

	let {
		scopeName,
		yearLabel,
		programLabel,
		asOf,
		/** The page's own scroll container; falls back to the window. */
		scroller = null
	}: {
		scopeName: string;
		yearLabel: string;
		programLabel: string;
		asOf: string;
		scroller?: HTMLElement | null;
	} = $props();

	const NAV: { href: string; label: string; icon: Component<LucideProps> }[] = [
		{ href: 'overview', label: 'Executive Overview', icon: LayoutDashboard },
		{ href: 'map', label: 'Regional Map', icon: Map },
		{ href: 'programs', label: 'Program Investment', icon: BarChart3 },
		{ href: 'portfolio', label: 'Service Portfolio', icon: LayoutGrid },
		{ href: 'areas', label: 'Areas & Counties', icon: SquareStack },
		{ href: 'notes', label: 'Data Notes', icon: FileWarning }
	];

	let active = $state('overview');
	/** Last link clicked; wins the highlight when two sections sit side by side. */
	let clicked: string | null = null;

	const headerOffset = () =>
		(document.getElementById('overview')?.getBoundingClientRect().height ?? 0) + 12;

	function go(e: MouseEvent, id: string) {
		e.preventDefault();
		clicked = id;
		const el = document.getElementById(id);
		const box = scroller ?? document.scrollingElement ?? document.documentElement;
		if (id === 'overview' || !el) box.scrollTo({ top: 0, behavior: 'smooth' });
		else {
			const base = scroller ? scroller.getBoundingClientRect().top : 0;
			const top = el.getBoundingClientRect().top - base + box.scrollTop - headerOffset();
			box.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
		}
		active = id;
	}

	$effect(() => {
		const box = scroller ?? window;
		const update = () => {
			const line = headerOffset() + 40;
			let cur = NAV[0].href;
			let curTop = -Infinity;
			for (const n of NAV.slice(1)) {
				const t = document.getElementById(n.href)?.getBoundingClientRect().top;
				if (t !== undefined && t <= line && t > curTop + 2) {
					cur = n.href;
					curTop = t;
				}
			}
			const ct = clicked ? document.getElementById(clicked)?.getBoundingClientRect().top : undefined;
			if (ct !== undefined && Math.abs(ct - curTop) <= 2) cur = clicked!;
			const el = scroller ?? document.documentElement;
			if (el.scrollTop + el.clientHeight >= el.scrollHeight - 4) cur = NAV[NAV.length - 1].href;
			active = cur;
		};
		update();
		box.addEventListener('scroll', update, { passive: true });
		window.addEventListener('resize', update);
		return () => {
			box.removeEventListener('scroll', update);
			window.removeEventListener('resize', update);
		};
	});
</script>

<aside
	class="bg-hgac-navy no-print fixed inset-y-0 left-0 z-30 hidden w-[232px] flex-col text-white lg:flex"
>
	<div class="flex items-center gap-3 px-5 pt-5 pb-6">
		<!-- The mark is a red tile with the lettering knocked out, so it is shown in brand
		     colour; a white/inverted treatment flattens it to a blank square. -->
		<img
			src={logo}
			alt="Houston-Galveston Area Council"
			class="h-14 w-14 shrink-0 rounded-md"
		/>
		<div class="leading-tight">
			<div class="font-display text-[14px] font-semibold">Regional Service</div>
			<div class="font-display text-[14px] font-semibold">&amp; Impact Report</div>
		</div>
	</div>

	<nav class="flex-1 space-y-0.5 px-3" aria-label="Dashboard sections">
		{#each NAV as n (n.href)}
			{@const Icon = n.icon}
			<a
				href="#{n.href}"
				onclick={(e) => go(e, n.href)}
				aria-current={active === n.href ? 'location' : undefined}
				class="flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] transition-colors {active ===
				n.href
					? 'bg-white/10 text-white'
					: 'text-white/75 hover:bg-white/5 hover:text-white'}"
			>
				<Icon size={16} strokeWidth={1.75} />
				{n.label}
			</a>
		{/each}
	</nav>

	<div class="mx-3 mb-3 rounded-lg border border-white/10 bg-white/5 p-3 text-[12px]">
		<div class="text-white/50">Current view</div>
		<div class="mt-1 font-medium">{scopeName}</div>
		<div class="text-white/60">{yearLabel} · {programLabel}</div>
		<div class="mt-3 text-white/50">Data read</div>
		<div class="flex items-center gap-1.5">
			<span class="bg-hgac-teal h-1.5 w-1.5 rounded-full"></span>{asOf}
		</div>
	</div>

	<div class="border-t border-white/10 px-5 py-3 text-[11px] text-white/50">
		Serving Today <span class="text-hgac-red">▪</span> Planning for Tomorrow
	</div>
</aside>
