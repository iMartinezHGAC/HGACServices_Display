<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		title,
		subtitle,
		action
	}: { title: string | Snippet; subtitle?: string | Snippet; action?: Snippet } = $props();
</script>

<div class="flex flex-wrap items-start justify-between gap-3 px-5 pt-4">
	<div>
		<h2 class="section-title">
			{#if typeof title === 'string'}{title}{:else}{@render title()}{/if}
		</h2>
		{#if subtitle}
			<p class="text-ink-muted mt-0.5 text-xs">
				{#if typeof subtitle === 'string'}{subtitle}{:else}{@render subtitle()}{/if}
			</p>
		{/if}
	</div>
	{#if action}{@render action()}{/if}
</div>
