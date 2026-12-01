<script lang="ts">
	/**
	 * Tooltip, replacing the prototype's Radix `Tooltip`. Built on tippy.js, which the app
	 * already depends on, so the new UI and the legacy header share one tooltip engine.
	 */
	import type { Snippet } from 'svelte';
	import tippy, { type Instance, type Placement } from 'tippy.js';

	let {
		content,
		placement = 'top',
		children
	}: { content: string; placement?: Placement; children?: Snippet } = $props();

	/** Attachment so the trigger can be either the caller's own element or the default info dot. */
	function tip(node: HTMLElement) {
		let instance: Instance | null = tippy(node, {
			content,
			placement,
			theme: 'hgac',
			delay: [150, 0],
			maxWidth: 280
		});
		return () => {
			instance?.destroy();
			instance = null;
		};
	}

	// Keep the tooltip text in sync when `content` changes after mount.
	let el: HTMLElement | undefined = $state();
	$effect(() => {
		const inst = (el as unknown as { _tippy?: Instance })?._tippy;
		inst?.setContent(content);
	});
</script>

{#if children}
	<span bind:this={el} class="inline-flex" {@attach tip}>{@render children()}</span>
{:else}
	<button
		bind:this={el}
		type="button"
		aria-label={content}
		class="text-ink-faint hover:text-hgac-blue inline-flex cursor-help"
		{@attach tip}
	>
		<svg
			class="size-3.5"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			stroke-linecap="round"
			stroke-linejoin="round"
			aria-hidden="true"
		>
			<circle cx="12" cy="12" r="10" />
			<path d="M12 16v-4M12 8h.01" />
		</svg>
	</button>
{/if}

<style>
	/* Navy tooltip matching the v2 design system; sits alongside the legacy 'slateful' theme. */
	:global(.tippy-box[data-theme~='hgac']) {
		background-color: #002f47;
		color: #fff;
		border-radius: 8px;
		font-family: Inter, system-ui, sans-serif;
		font-size: 12px;
		line-height: 1.6;
		box-shadow: 0 8px 24px rgba(0, 47, 71, 0.22);
	}
	:global(.tippy-box[data-theme~='hgac'] .tippy-content) {
		padding: 8px 12px;
	}
	:global(.tippy-box[data-theme~='hgac'][data-placement^='top'] > .tippy-arrow::before) {
		border-top-color: #002f47;
	}
	:global(.tippy-box[data-theme~='hgac'][data-placement^='bottom'] > .tippy-arrow::before) {
		border-bottom-color: #002f47;
	}
	:global(.tippy-box[data-theme~='hgac'][data-placement^='left'] > .tippy-arrow::before) {
		border-left-color: #002f47;
	}
	:global(.tippy-box[data-theme~='hgac'][data-placement^='right'] > .tippy-arrow::before) {
		border-right-color: #002f47;
	}
</style>
