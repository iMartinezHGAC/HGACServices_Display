<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { cn } from './format';

	let {
		class: className = '',
		children,
		...rest
	}: HTMLAttributes<HTMLDivElement> & { class?: string; children: Snippet } = $props();
</script>

<div
	class={cn('rounded-card border border-surface-line bg-surface shadow-card', className)}
	{...rest}
>
	{@render children()}
</div>
