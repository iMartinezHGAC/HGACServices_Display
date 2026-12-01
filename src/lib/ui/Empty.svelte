<script lang="ts">
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
</script>

<div
	class="border-surface-line text-ink-muted flex h-full min-h-[120px] items-center justify-center rounded-lg border border-dashed p-6 text-center text-sm"
>
	{@render children()}
</div>
