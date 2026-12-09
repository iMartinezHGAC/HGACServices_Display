/** Compact records for the portfolio drawer's project, link and event sections. */

export interface ProjectDetailLink {
	id: string;
	title: string;
	program: string;
	/** Program collection / parent_table, used to match the record to its portfolio card. */
	table: string;
}

export interface SidebarLink {
	display_text: string;
	url_string: string;
	program: string;
	table: string;
}

export interface SidebarEvent {
	id: string;
	name: string;
	/** PocketBase date string, e.g. "2025-10-21 12:00:00.000Z". */
	date: string;
	description: string;
	program: string;
	table: string;
}
