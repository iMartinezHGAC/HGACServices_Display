<script lang="ts">
	import { ArrowLeft, ExternalLink } from '@lucide/svelte';
	import { CATEGORIES, PROGRAMS } from '$lib/data/measures';
	import { Card, ProgramIcon, full } from '$lib/ui';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const project = $derived(data.project);
	const program = $derived(project.expand?.program);
	const catalog = $derived(PROGRAMS.find((p) => p.table === program?.parent_table));
	const category = $derived(catalog ? CATEGORIES[catalog.category].name : 'Program');
	const color = $derived(catalog ? CATEGORIES[catalog.category].color : '#025773');
	const links = $derived(program?.expand?.links ?? []);
	const jurisdictions = $derived(
		(project.expand?.jurisdiction ?? []).map((j) => j.name).filter(Boolean)
	);
	const customMetrics = $derived(Object.entries(project.custom_metrics ?? {}));
	const backHref = $derived(`/regional?scope=${encodeURIComponent(data.scope)}`);

	function formatDate(value: string): string {
		if (!value) return '';
		const date = new Date(value.replace(' ', 'T'));
		if (isNaN(date.getTime())) return value;
		return date.toLocaleDateString('en-US', {
			month: 'long',
			day: 'numeric',
			year: 'numeric',
			timeZone: 'UTC'
		});
	}

	const start = $derived(formatDate(project.start_date));
	const end = $derived(formatDate(project.end_date));
</script>

<svelte:head>
	<title>{project.project_name} — H-GAC</title>
</svelte:head>

<div class="bg-surface-subtle text-ink font-body h-full w-full overflow-y-auto">
	<div class="mx-auto max-w-[920px] px-6 py-8">
		<a
			href={backHref}
			class="text-ink-muted hover:text-hgac-blue inline-flex items-center gap-1.5 text-[13px] font-medium"
		>
			<ArrowLeft size={14} /> Back to regional view
		</a>

		<Card class="mt-4 overflow-hidden">
			<div class="h-1" style="background: {color}"></div>
			<div class="p-6 sm:p-8">
				<div class="flex items-start gap-4">
					<span
						class="flex size-12 shrink-0 items-center justify-center rounded-xl"
						style="background: {color}16; color: {color}"
					>
						<ProgramIcon name={catalog?.icon ?? 'LayoutGrid'} size={24} strokeWidth={1.75} />
					</span>
					<div class="min-w-0">
						<div class="text-ink-faint text-[12px]">
							{category}{program ? ` · ${program.program_name}` : ''}
						</div>
						<h1 class="font-display text-hgac-navy mt-1 text-[26px] leading-tight font-semibold">
							{project.project_name}
						</h1>
					</div>
				</div>

				<div class="text-ink-muted mt-5 flex flex-wrap gap-x-8 gap-y-2 text-[13px]">
					{#if start}
						<div>
							<span class="text-ink-faint">Dates</span>
							<div class="text-ink font-medium">{start}{end && end !== start ? ` – ${end}` : ''}</div>
						</div>
					{/if}
					{#if project.budget}
						<div>
							<span class="text-ink-faint">Budget</span>
							<div class="text-ink font-medium">{full(project.budget, 'usd')}</div>
						</div>
					{/if}
					{#if jurisdictions.length}
						<div class="min-w-0">
							<span class="text-ink-faint">Filed under</span>
							<div class="text-ink font-medium">{jurisdictions.slice(0, 4).join(', ')}{jurisdictions.length > 4 ? ` +${jurisdictions.length - 4}` : ''}</div>
						</div>
					{/if}
				</div>

				{#if customMetrics.length}
					<div class="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
						{#each customMetrics as [name, value] (name)}
							<div class="bg-surface-subtle rounded-lg p-3">
								<div class="tabular font-display text-ink text-[20px] leading-none font-semibold">
									{String(value)}
								</div>
								<div class="text-ink-muted mt-1 text-[11.5px] leading-tight">{name}</div>
							</div>
						{/each}
					</div>
				{/if}

				{#if project.project_description}
					<div class="project-writeup mt-7">
						<!-- The write-up is authored as HTML in PocketBase. -->
						{@html project.project_description}
					</div>
				{:else}
					<p class="text-ink-muted mt-7 text-sm">No project write-up has been filed for this record.</p>
				{/if}

				{#if links.length}
					<div class="border-surface-line mt-8 border-t pt-4">
						<h2 class="text-ink-faint text-[11px] font-semibold tracking-wide uppercase">Links</h2>
						<ul class="mt-2 space-y-1.5">
							{#each links as link (link.url_string)}
								<li>
									<a
										href={link.url_string}
										target="_blank"
										rel="noopener noreferrer"
										class="text-hgac-blue inline-flex items-center gap-1.5 text-[13px] font-medium hover:underline"
									>
										{link.display_text} <ExternalLink size={12} />
									</a>
								</li>
							{/each}
						</ul>
					</div>
				{/if}
			</div>
		</Card>
	</div>
</div>

<style>
	.project-writeup :global(p) {
		margin: 0.75rem 0;
		color: var(--color-ink-muted);
		font-size: 14px;
		line-height: 1.7;
	}

	.project-writeup :global(h1),
	.project-writeup :global(h2),
	.project-writeup :global(h3) {
		margin: 1.4rem 0 0.5rem;
		color: var(--color-hgac-navy);
		font-family: var(--font-display);
		font-weight: 600;
		line-height: 1.3;
	}

	.project-writeup :global(h1) {
		font-size: 22px;
	}

	.project-writeup :global(h2) {
		font-size: 18px;
	}

	.project-writeup :global(h3) {
		font-size: 15px;
	}

	.project-writeup :global(ul),
	.project-writeup :global(ol) {
		margin: 0.75rem 0;
		padding-left: 1.35rem;
		color: var(--color-ink-muted);
		font-size: 14px;
		line-height: 1.7;
	}

	.project-writeup :global(ul) {
		list-style: disc;
	}

	.project-writeup :global(ol) {
		list-style: decimal;
	}

	.project-writeup :global(li) {
		margin: 0.35rem 0;
	}

	.project-writeup :global(strong) {
		color: var(--color-ink);
	}

	.project-writeup :global(a) {
		color: var(--color-hgac-blue);
		text-decoration: underline;
	}

	.project-writeup :global(img) {
		margin: 1rem 0;
		max-width: 100%;
		height: auto;
		border-radius: 8px;
	}
</style>
