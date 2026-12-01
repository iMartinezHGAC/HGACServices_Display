<script lang="ts">
	import type { Snippet } from 'svelte';
	import { cn } from './format';

	let {
		tone = 'neutral',
		class: className = '',
		children
	}: {
		tone?: 'neutral' | 'warn' | 'up' | 'down' | 'info';
		class?: string;
		children: Snippet;
	} = $props();

	const tones = {
		neutral: 'bg-surface-subtle text-ink-muted',
		warn: 'bg-amber-50 text-amber-700',
		up: 'bg-emerald-50 text-emerald-700',
		down: 'bg-rose-50 text-rose-700',
		info: 'bg-sky-50 text-hgac-blue'
	};
</script>

<span
	class={cn(
		'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium',
		tones[tone],
		className
	)}
>
	{@render children()}
</span>
