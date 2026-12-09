import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { PB_GENERIC_PASS, PB_GENERIC_USER } from '$env/static/private';
import { REGION } from '$lib/data/geography';

export interface RegionalProject {
	id: string;
	project_name: string;
	project_description: string;
	budget: number;
	start_date: string;
	end_date: string;
	custom_metrics: Record<string, string | number> | null;
	expand?: {
		program?: {
			program_name: string;
			parent_table: string;
			expand?: {
				links?: { display_text: string; url_string: string }[];
			};
		};
		/** Multi-relation: every jurisdiction this write-up is filed under. */
		jurisdiction?: { name: string; jurisdiction_id: string }[];
	};
}

export const load: PageServerLoad = async ({ locals, params, url }) => {
	try {
		await locals.pb
			.collection('users')
			.authWithPassword(PB_GENERIC_USER, PB_GENERIC_PASS, { requestKey: null });
	} catch (err) {
		console.error('regional project: generic authentication failed', err);
	}

	const scope = url.searchParams.get('scope') || REGION;

	try {
		const project = (await locals.pb.collection('one_liners').getOne(params.id, {
			expand: 'program.links,jurisdiction',
			requestKey: null
		})) as unknown as RegionalProject;

		return { project, scope };
	} catch (err) {
		console.error('regional project: failed to load', err);
		throw error(404, 'Project details not found');
	}
};
