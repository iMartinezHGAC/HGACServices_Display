<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import { cn } from './format';

	let {
		variant = 'default',
		class: className = '',
		children,
		...rest
	}: HTMLButtonAttributes & {
		variant?: 'default' | 'outline' | 'ghost';
		class?: string;
		children: Snippet;
	} = $props();

	const variants = {
		default: 'bg-hgac-navy text-white hover:bg-hgac-blue',
		outline: 'border border-surface-line bg-white text-ink hover:bg-surface-subtle',
		ghost: 'text-hgac-blue hover:bg-surface-subtle'
	};
</script>

<button
	type="button"
	class={cn(
		'inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50',
		variants[variant],
		className
	)}
	{...rest}
>
	{@render children()}
</button>
