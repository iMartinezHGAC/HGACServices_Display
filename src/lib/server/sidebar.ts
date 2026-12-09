/**
 * Extras for the portfolio's “View details” drawer: the selected program's project write-ups,
 * its resource links, and its events for the area in view.
 *
 * These are small per-jurisdiction collections (`one_liners`, `events_json`) plus the program
 * catalogue's `program_links`. One query each, filtered by the selected area's PocketBase record
 * id — the same `jurisdiction.id ?=` relation filter the legacy tab pages use.
 */
import type PocketBase from 'pocketbase';
import type { ProjectDetailLink, SidebarEvent, SidebarLink } from '$lib/data/sidebarTypes';

type Row = Record<string, any>;

export interface SidebarExtras {
	projectDetails: ProjectDetailLink[];
	links: SidebarLink[];
	events: SidebarEvent[];
}

const empty = (): SidebarExtras => ({ projectDetails: [], links: [], events: [] });

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

export async function getSidebarExtras(
	pb: PocketBase,
	opts: {
		/** PocketBase record id of the area in view. */
		areaId: string;
		/** Program tables the selected program filter covers, for project details and events. */
		contentTables: string[];
		/** Program tables with data in view, whose resource links belong in the sidebar. */
		linkTables: string[];
	}
): Promise<SidebarExtras> {
	const { areaId, contentTables, linkTables } = opts;
	if (!areaId) return empty();

	const content = new Set(contentTables);
	const linked = new Set(linkTables);

	const [projects, events, programs] = await Promise.all([
		pb
			.collection('one_liners')
			.getFullList({
				filter: `jurisdiction.id ?= "${areaId}"`,
				expand: 'program',
				sort: '-start_date',
				requestKey: null
			})
			.catch((err) => {
				console.error('sidebar: failed to load project details', err);
				return [] as Row[];
			}),
		pb
			.collection('events_json')
			.getFullList({
				filter: `jurisdiction.id ?= "${areaId}"`,
				sort: '-event_date',
				requestKey: null
			})
			.catch((err) => {
				console.error('sidebar: failed to load events', err);
				return [] as Row[];
			}),
		pb
			.collection('programs')
			.getFullList({ expand: 'links', requestKey: null })
			.catch((err) => {
				console.error('sidebar: failed to load program links', err);
				return [] as Row[];
			})
	]);

	const projectDetails: ProjectDetailLink[] = (projects as Row[])
		.filter((r) => content.has(text(r.expand?.program?.parent_table)))
		.map((r) => ({
			id: text(r.id),
			title: text(r.project_name),
			program: text(r.expand?.program?.program_name),
			table: text(r.expand?.program?.parent_table)
		}))
		.filter((p) => p.id && p.title);

	const sidebarEvents: SidebarEvent[] = (events as Row[])
		.filter((r) => content.has(text(r.program)))
		.map((r) => ({
			id: text(r.id),
			name: text(r.event_name),
			date: text(r.event_date),
			description: text(r.event_description),
			program: text(r.program),
			table: text(r.program)
		}))
		.filter((e) => e.name);

	const links: SidebarLink[] = [];
	const seen = new Set<string>();
	for (const program of programs as Row[]) {
		if (!linked.has(text(program.parent_table))) continue;
		for (const link of (program.expand?.links ?? []) as Row[]) {
			const url = text(link.url_string);
			const label = text(link.display_text);
			if (!url || !label || seen.has(url)) continue;
			seen.add(url);
			links.push({
				display_text: label,
				url_string: url,
				program: text(program.program_name),
				table: text(program.parent_table)
			});
		}
	}
	links.sort(
		(a, b) => a.program.localeCompare(b.program) || a.display_text.localeCompare(b.display_text)
	);

	return { projectDetails, links, events: sidebarEvents };
}
