/**
 * Program / measure catalog for the Regional Service & Impact views.
 *
 * Ported from the v2 prototype's `data/model.ts`, but every measure here is bound to a real
 * PocketBase field instead of a baked JSON snapshot. `src/lib/server/metrics.ts` walks
 * this catalog, issues one query per source table, and sums the bound fields per county.
 *
 * Roles decide what may be added up across programs:
 *   funding   dollars reported as delivered/administered  → summed into "Reported funding"
 *   people    people served                               → summed into "People served"
 *   planned   TIP programmed funding only                 → summed into "TIP programmed funding"
 *   activity  per-program counts                          → shown per program, never summed
 *   reference overlaps another total (RTP/Let/10-Year)    → shown per program, never summed
 *
 * The TIP-only rule and the overlap warnings come from the data rules in the v2 handover:
 * RTP, Let and 10-Year project lists overlap the TIP, so adding them double-counts.
 */

export type Unit = 'usd' | 'count' | 'lbs' | 'miles' | 'tons';
export type Role = 'funding' | 'people' | 'planned' | 'activity' | 'reference';

export type CategoryId =
	| 'transportation'
	| 'environmental'
	| 'community'
	| 'publicSafety'
	| 'aging'
	| 'workforce'
	| 'economic'
	| 'enterprise';

/**
 * `tab` is the legacy per-jurisdiction route segment (`/[uuid]/<tab>`), which is also the
 * `dashboard_tabs.tab_name` those pages filter on — it links a portfolio card through to the
 * record-level detail behind its figures.
 */
export const CATEGORIES: Record<CategoryId, { name: string; color: string; tab: string }> = {
	transportation: { name: 'Transportation & Mobility', color: '#025773', tab: 'transportation' },
	environmental: { name: 'Environmental', color: '#4f9a45', tab: 'environmental' },
	community: { name: 'Community Planning', color: '#1c9a95', tab: 'community_services' },
	publicSafety: { name: 'Public Safety', color: '#c6093b', tab: 'public_safety' },
	aging: { name: 'Aging & Disability', color: '#d97c0f', tab: 'aging_and_disability' },
	workforce: { name: 'Workforce Development', color: '#3b6f8c', tab: 'workforce' },
	economic: { name: 'Economic Development', color: '#6b7f8e', tab: 'economic_development' },
	enterprise: { name: 'Cooperative Purchasing', color: '#002f47', tab: 'enterprise_solutions' }
};

export interface Measure {
	id: string;
	label: string;
	unit: Unit;
	role: Role;
	/** PocketBase numeric field this measure sums. */
	field: string;
	/** Additional fields on the same (sub)table, summed together with `field` into this one measure. */
	extraFields?: string[];
	/**
	 * Subtable (relation) the field lives on, e.g. "tip" on 36_transportation_improvement_plan.
	 * Omitted when the field sits directly on the program's own collection.
	 */
	sub?: string;
	/** Shown in tooltips and tables (period or definition notes). */
	note?: string;
}

export interface Program {
	id: string;
	name: string;
	category: CategoryId;
	/** lucide icon name, resolved by $lib/ui/ProgramIcon.svelte */
	icon: string;
	summary: string;
	/** PocketBase collection backing this program (the `parent_table` on `programs`). */
	table: string;
	/**
	 * Subtables holding dated *project-list snapshots* rather than ongoing activity. Each refresh
	 * re-files the whole list under a new date, so summing every row double-counts the projects.
	 * The aggregator keeps only the most recent snapshot date for these.
	 */
	snapshotSubs?: string[];
	/** Collection has no from_date/to_date, so the reporting-window filter must be skipped. */
	noDates?: boolean;
	/**
	 * The collection has a `split_*` metric, so an area with no rows of its own can fall back to
	 * the population-weighted estimate from `/api/collections/{table}/weighted/{area}`.
	 */
	weighted?: boolean;
	/**
	 * How a record is assigned to a year:
	 *   start  (default) the year its from_date falls in
	 *   sepAug the Sep–Aug program year, so 2026 means Sep 2025 – Aug 2026 (Clean Rivers)
	 *   active every year the record is open, by from_date/to_date overlap (watershed plans)
	 */
	yearRule?: 'start' | 'sepAug' | 'active';
	/**
	 * For a program whose only measures are bare "*" counts on its own collection (no `sub`):
	 * count distinct values of this field (or combination of fields) instead of rows. Use when
	 * the same real-world record is re-filed once per jurisdiction it touches, so a row count
	 * overstates how many distinct things there are.
	 */
	distinctBy?: string | string[];
	/**
	 * Fields to list, one row per distinct `distinctBy` value, in `AreaRow.details[programId]` —
	 * for a program better shown as a table (e.g. award name/category) than a summed figure.
	 * Requires `distinctBy`.
	 */
	detailFields?: string[];
	/**
	 * Explicit ids of the two measures a card leads with. Overrides the automatic "which of
	 * these has a figure" ranking in Portfolio.svelte's `face()` — use this when a program has
	 * a fixed pair of headline figures regardless of which happen to be reported.
	 */
	headline?: [string, string];
	measures: Measure[];
}

export const PROGRAMS: Program[] = [
	/* ───────────────────────────── Transportation & Mobility ───────────────────────────── */
	{
		id: 'tip',
		name: 'Transportation Improvement Program',
		category: 'transportation',
		icon: 'Route',
		summary: 'Short-range program of funded road, transit and active-transportation projects.',
		table: '36_transportation_improvement_plan',
		snapshotSubs: ['tip', 'let'],
		headline: ['tip_usd', 'let_usd'],
		measures: [
			{
				id: 'tip_usd',
				label: 'TIP programmed funding',
				unit: 'usd',
				role: 'planned',
				sub: 'tip',
				field: 'funding',
				note: 'Multi-year programmed funding, not annual spending'
			},
			{
				id: 'tip_count',
				label: 'TIP projects',
				unit: 'count',
				role: 'activity',
				sub: 'tip',
				field: '*'
			},
			{
				id: 'let_usd',
				label: 'Let-for-construction funding',
				unit: 'usd',
				role: 'reference',
				sub: 'let',
				field: 'funding',
				note: 'Overlaps TIP funding — not added to totals'
			},
			{
				id: 'let_count',
				label: 'Projects let for construction',
				unit: 'count',
				role: 'activity',
				sub: 'let',
				field: '*'
			}
		]
	},
	{
		id: 'rtp',
		name: 'Regional Transportation Plan',
		category: 'transportation',
		icon: 'Map',
		summary: 'Long-range plan and 10-Year Plan of regional transportation investments.',
		table: '35_rtp',
		snapshotSubs: ['rtp_projects', 'yr10_projects'],
		measures: [
			{
				id: 'rtp_usd',
				label: 'RTP funding',
				unit: 'usd',
				role: 'reference',
				sub: 'rtp_projects',
				field: 'funding',
				note: 'Overlaps TIP funding — not added to totals'
			},
			{
				id: 'rtp_count',
				label: 'RTP projects',
				unit: 'count',
				role: 'activity',
				sub: 'rtp_projects',
				field: '*'
			},
			{
				id: 'yr10_usd',
				label: '10-Year Plan funding',
				unit: 'usd',
				role: 'reference',
				sub: 'yr10_projects',
				field: 'funding',
				note: 'Overlaps TIP funding — not added to totals'
			},
			{
				id: 'yr10_count',
				label: '10-Year Plan projects',
				unit: 'count',
				role: 'activity',
				sub: 'yr10_projects',
				field: '*'
			}
		]
	},
	{
		id: 'ratp',
		name: 'Regional & Active Transportation Plans',
		category: 'transportation',
		icon: 'Bike',
		summary: 'Regional active-transportation plans, Safe Routes to School, and local ped/bike plans.',
		table: '39_ratp',
		measures: [
			{
				id: 'ratp_count',
				label: 'Regional active transportation plans',
				unit: 'count',
				role: 'activity',
				sub: 'regional_active_transportation_plans',
				field: '*'
			},
			{
				id: 'ratp_usd',
				label: 'Regional active transportation plan budgets',
				unit: 'usd',
				role: 'reference',
				sub: 'regional_active_transportation_plans',
				field: 'project_budget',
				note: 'New program, not yet confirmed against TIP/RTP — not added to totals'
			},
			{
				id: 'srts_count',
				label: 'Safe Routes to School projects',
				unit: 'count',
				role: 'activity',
				sub: 'safe_routes_to_school',
				field: '*'
			},
			{
				id: 'srts_usd',
				label: 'Safe Routes to School project budgets',
				unit: 'usd',
				role: 'reference',
				sub: 'safe_routes_to_school',
				field: 'project_budget',
				note: 'New program, not yet confirmed against TIP/RTP — not added to totals'
			},
			{
				id: 'pblp_count',
				label: 'Pedestrian & bicycle local plans',
				unit: 'count',
				role: 'activity',
				sub: 'ped_bike_local_plans',
				field: '*'
			},
			{
				id: 'pblp_usd',
				label: 'Pedestrian & bicycle local plan budgets',
				unit: 'usd',
				role: 'reference',
				sub: 'ped_bike_local_plans',
				field: 'plan_budget',
				note: 'New program, not yet confirmed against TIP/RTP — not added to totals'
			}
		]
	},
	{
		id: 'tow',
		name: 'Regional Incident Management (Tow and Go)',
		category: 'transportation',
		icon: 'Truck',
		summary: 'No-cost tows and incident clearance that keep regional freeways moving.',
		table: '34_gc_tow_and_go',
		measures: [
			{
				id: 'tng_free',
				label: 'Free tows',
				unit: 'count',
				role: 'activity',
				sub: 'tng',
				field: 'free_tows'
			},
			{
				id: 'tng_paid',
				label: 'Paid tows',
				unit: 'count',
				role: 'activity',
				sub: 'tng',
				field: 'paid_tows'
			},
			{
				id: 'tng_incidents',
				label: 'Traffic incidents cleared',
				unit: 'count',
				role: 'activity',
				sub: 'tng',
				field: 'traffic_incident'
			},
			{
				id: 'tng_charge',
				label: 'Towing charges',
				unit: 'usd',
				role: 'reference',
				sub: 'tng',
				field: 'towing_charge',
				note: 'Fees charged for paid tows — not H-GAC funding, not added to totals'
			},
			{
				id: 'tng_charge_free',
				label: 'Towing charges waived',
				unit: 'usd',
				role: 'reference',
				sub: 'tng',
				field: 'towing_charge_free',
				note: 'Value of free tows provided — not H-GAC funding, not added to totals'
			},
			{
				id: 'map_total_services',
				label: 'MAP — Total services provided',
				unit: 'count',
				role: 'activity',
				sub: 'map',
				field: 'debris',
				extraFields: [
					'abandoned_vehicles',
					'gone_on_arrival',
					'information_assistance',
					'law_enforcement',
					'mechanical',
					'medical_fire',
					'towing_services',
					'traffic_control'
				],
				note: 'Motorist Assistance Program (MAP) — every service type combined'
			},
			{
				id: 'tng_traffic_control',
				label: 'MAP — Traffic-control services',
				unit: 'count',
				role: 'activity',
				sub: 'map',
				field: 'traffic_control',
				note: 'Motorist Assistance Program, not Tow and Go'
			}
		]
	},
	{
		id: 'studies',
		name: 'Transportation Planning Studies',
		category: 'transportation',
		icon: 'ClipboardList',
		summary: 'Mobility, corridor and Livable Centers studies with recommended projects.',
		table: '38_transportation_planning_studies',
		measures: [
			{ id: 'ps_studies', label: 'Studies on file', unit: 'count', role: 'activity', field: '*' },
			{
				id: 'ps_cost',
				label: 'Estimated cost of recommendations',
				unit: 'usd',
				role: 'reference',
				field: 'estimated_cost',
				note: 'Estimated, not awarded — not added to totals'
			}
		]
	},
	{
		id: 'tdm',
		name: 'Travel Demand Modeling',
		category: 'transportation',
		icon: 'Network',
		summary: 'Modeling support for local and regional project decisions.',
		table: '21_transportation_demand_modeling',
		measures: [
			{
				id: 'tdm_requests',
				label: 'Modeling requests',
				unit: 'count',
				role: 'activity',
				field: '*'
			},
			{
				id: 'tdm_scenarios',
				label: 'Scenarios modeled',
				unit: 'count',
				role: 'activity',
				field: 'scenarios'
			}
		]
	},
	{
		id: 'cv',
		name: 'Clean Vehicles',
		category: 'transportation',
		icon: 'Leaf',
		summary: 'Cleaner fleets that reduce emissions and improve regional air quality.',
		table: '37_clean_vehicles',
		headline: ['cv_emissions', 'cv_monitored'],
		measures: [
			{
				id: 'cv_emissions',
				label: 'Emissions reduction',
				unit: 'tons',
				role: 'activity',
				field: 'emissions_reduction'
			},
			{
				id: 'cv_monitored',
				label: 'Vehicles monitored',
				unit: 'count',
				role: 'activity',
				field: 'vehicles_monitored'
			},
			{
				id: 'cv_count',
				label: 'Vehicles replaced or retrofitted',
				unit: 'count',
				role: 'activity',
				field: 'vehicles_count'
			}
		]
	},

	/* ───────────────────────────────── Environmental ───────────────────────────────── */
	{
		id: 'crp',
		name: 'Water Quality Monitoring',
		category: 'environmental',
		icon: 'Droplets',
		summary: "Clean Rivers Program sampling of the region's waterways.",
		table: '02_water_quality_monitoring',
		yearRule: 'sepAug',
		measures: [
			{
				id: 'crp_cost',
				label: 'Monitoring funding provided',
				unit: 'usd',
				role: 'funding',
				sub: 'clean_rivers_program',
				field: 'monitoring_event_cost_hgac'
			},
			{
				id: 'crp_events',
				label: 'Monitoring events',
				unit: 'count',
				role: 'activity',
				sub: 'clean_rivers_program',
				field: 'monitoring_events',
				note: 'Program year Sep–Aug'
			},
			{
				id: 'crp_sites',
				label: 'Monitoring sites',
				unit: 'count',
				role: 'activity',
				sub: 'clean_rivers_program',
				field: 'monitoring_sites'
			},
			{
				id: 'crp_total_cost',
				label: 'Total monitoring costs',
				unit: 'usd',
				role: 'reference',
				sub: 'clean_rivers_program',
				field: 'monitoring_event_cost',
				note: 'Includes H-GAC funding and in-kind support — not added to totals'
			},
			{
				id: 'crp_inkind_cost',
				label: 'In-kind monitoring cost',
				unit: 'usd',
				role: 'reference',
				sub: 'clean_rivers_program',
				field: 'monitoring_event_cost_inkind',
				note: 'Overlaps total monitoring costs — not added to totals'
			}
		]
	},
	{
		id: 'ossf',
		name: 'Wastewater Planning & Assistance',
		category: 'environmental',
		icon: 'Waves',
		summary: 'On-site sewage facility (OSSF) inventory supporting water quality.',
		table: '03_wqmp',
		measures: [
			{
				id: 'ossf_permitted',
				label: 'Permitted OSSF systems',
				unit: 'count',
				role: 'activity',
				sub: 'ossf',
				field: 'permitted_ossf'
			},
			{
				id: 'ossf_unpermitted',
				label: 'Unpermitted OSSF systems',
				unit: 'count',
				role: 'activity',
				sub: 'ossf',
				field: 'unpermitted_ossf'
			}
		]
	},
	{
		id: 'trash',
		name: 'Trash Bash',
		category: 'environmental',
		icon: 'Recycle',
		summary: 'Volunteer waterway cleanups across the region.',
		table: '05_trash_bash',
		measures: [
			{
				id: 'tb_volunteers',
				label: 'Volunteers',
				unit: 'count',
				role: 'people',
				field: 'tot_volunteer_count'
			},
			{
				id: 'tb_vol_under_18',
				label: 'Volunteers under 18',
				unit: 'count',
				role: 'reference',
				field: 'vol_under_18',
				note: 'Overlaps total volunteers — not added to totals'
			},
			{
				id: 'tb_vol_scouts',
				label: 'Scout volunteers',
				unit: 'count',
				role: 'reference',
				field: 'vol_scouts',
				note: 'Overlaps total volunteers — not added to totals'
			},
			{
				id: 'tb_trash_lbs',
				label: 'Trash removed',
				unit: 'lbs',
				role: 'activity',
				field: 'trash_pounds'
			},
			{ id: 'tb_tires', label: 'Tires collected', unit: 'count', role: 'activity', field: 'tires' },
			{
				id: 'tb_miles',
				label: 'Miles cleaned',
				unit: 'miles',
				role: 'activity',
				field: 'miles_cleaned'
			}
		]
	},
	{
		id: 'watershed',
		name: 'Watershed Based Planning',
		category: 'environmental',
		icon: 'Mountain',
		summary: 'Watershed protection plans developed with local partners.',
		table: '07_watershed_based_planning',
		yearRule: 'active',
		/**
		 * Each plan is re-filed once per jurisdiction it touches (one real plan can hang off
		 * dozens of city/county rows), so a bare row count wildly overstates "plans active" —
		 * count distinct `plan_name` values instead.
		 */
		distinctBy: 'plan_name',
		measures: [
			{ id: 'ws_plans', label: 'Plans active in year', unit: 'count', role: 'activity', field: '*' }
		]
	},
	{
		id: 'wia',
		name: 'Water Innovation Awards',
		category: 'environmental',
		icon: 'Award',
		summary: 'Recognizing excellence in local water projects.',
		table: '13_water_innovation',
		/**
		 * Each award is re-filed once per jurisdiction it recognizes (e.g. a multi-city program
		 * award), so a bare row count overstates the number of awards actually given.
		 */
		distinctBy: ['project_name', 'category', 'award', 'from_date'],
		detailFields: ['project_name', 'category', 'award'],
		measures: [{ id: 'wi_awards', label: 'Awards', unit: 'count', role: 'activity', field: '*' }]
	},
	{
		id: 'solid',
		name: 'Solid Waste Grants',
		category: 'environmental',
		icon: 'Trash2',
		summary: 'Grants for recycling, collection and enforcement.',
		table: '01_solid_waste',
		measures: [
			{
				id: 'sw_grants_usd',
				label: 'Grant dollars',
				unit: 'usd',
				role: 'funding',
				sub: 'grants',
				field: 'grant_dollars'
			},
			{
				id: 'sw_attendees',
				label: 'Workshop attendees',
				unit: 'count',
				role: 'people',
				sub: 'workshop',
				field: 'workshop_attendees'
			},
			{
				id: 'sw_ta',
				label: 'Technical assistance',
				unit: 'count',
				role: 'activity',
				sub: 'assistance',
				field: 'tech_assistance'
			}
		]
	},
	{
		id: 'conservation',
		name: 'Regional Conservation',
		category: 'environmental',
		icon: 'Leaf',
		summary: 'Conservation planning, data support and priority project tracking.',
		table: '08_regional_conservation',
		measures: [
			{
				id: 'rc_priority_usd',
				label: 'Priority project dollars',
				unit: 'usd',
				role: 'funding',
				sub: 'priority_projects',
				field: 'priority_projects_dollars'
			},
			{
				id: 'rc_priority',
				label: 'Priority projects',
				unit: 'count',
				role: 'activity',
				sub: 'priority_projects',
				field: 'priority_projects_count'
			},
			{
				id: 'rc_ta',
				label: 'Technical assistance',
				unit: 'count',
				role: 'activity',
				sub: 'assistance',
				field: 'tech_assistance'
			},
			{
				id: 'rc_meetings',
				label: 'Meetings',
				unit: 'count',
				role: 'activity',
				sub: 'meetings',
				field: 'meetings_count'
			}
		]
	},
	{
		id: 'parks',
		name: 'Parks and Natural Areas',
		category: 'environmental',
		icon: 'Mountain',
		summary: 'Park awards and guided field trips to regional natural areas.',
		table: '10_parks_and_natural_areas',
		measures: [
			{
				id: 'pk_award_usd',
				label: 'Awarded project value',
				unit: 'usd',
				role: 'funding',
				sub: 'awards',
				field: 'project_value'
			},
			{
				id: 'pk_awards',
				label: 'Awards',
				unit: 'count',
				role: 'activity',
				sub: 'awards',
				field: '*'
			},
			{
				id: 'pk_trip_attendees',
				label: 'Field trip attendees',
				unit: 'count',
				role: 'people',
				sub: 'trips',
				field: 'attendees_count'
			},
			{
				id: 'pk_trips',
				label: 'Field trips',
				unit: 'count',
				role: 'activity',
				sub: 'trips',
				field: 'field_trips'
			}
		]
	},

	/* ──────────────────────────────── Community Planning ──────────────────────────────── */
	{
		id: 'livable',
		name: 'Livable Centers',
		category: 'community',
		icon: 'Building2',
		summary: 'Planning studies for walkable, connected, mixed-use places.',
		table: '14_livable_centers',
		measures: [
			{
				id: 'lc_cost',
				label: 'Study cost',
				unit: 'usd',
				role: 'funding',
				sub: 'studies',
				field: 'cost'
			},
			{
				id: 'lc_studies',
				label: 'Studies',
				unit: 'count',
				role: 'activity',
				sub: 'studies',
				field: '*'
			},
			{
				id: 'lc_ta',
				label: 'Task requests',
				unit: 'count',
				role: 'activity',
				sub: 'assistance',
				field: '*'
			}
		]
	},
	{
		id: 'mainstreet',
		name: 'Bringing Back Main Street',
		category: 'community',
		icon: 'Building2',
		summary: 'Downtown revitalization meetings with local partners.',
		table: '09_bb_main_street',
		measures: [
			{
				id: 'bb_attendees',
				label: 'Meeting attendees',
				unit: 'count',
				role: 'people',
				field: 'meeting_attendees'
			},
			{
				id: 'bb_meetings',
				label: 'Meetings',
				unit: 'count',
				role: 'activity',
				field: 'meeting_count'
			}
		]
	},
	{
		id: 'workshop',
		name: 'Annual Planning Workshop',
		category: 'community',
		icon: 'ClipboardList',
		summary: 'Regional planning workshop for member governments.',
		table: '12_fall_planning_workshop',
		measures: [
			{
				id: 'fpw_attendees',
				label: 'Attendees',
				unit: 'count',
				role: 'people',
				field: 'attendees_count'
			}
		]
	},

	/* ────────────────────────────────── Public Safety ────────────────────────────────── */
	{
		id: 'e911',
		name: '9-1-1 Emergency Communications',
		category: 'publicSafety',
		icon: 'PhoneCall',
		summary: 'Gulf Coast Regional 9-1-1 call routing and PSAP support.',
		table: '25_911',
		measures: [
			{
				id: 'e911_support_usd',
				label: 'PSAP support',
				unit: 'usd',
				role: 'funding',
				sub: 'support',
				field: 'dollar_amount'
			},
			{
				id: 'e911_wireless',
				label: '9-1-1 calls routed (wireless)',
				unit: 'count',
				role: 'activity',
				sub: 'routing',
				field: 'wireless'
			},
			{
				id: 'e911_voip',
				label: '9-1-1 calls routed (VoIP)',
				unit: 'count',
				role: 'activity',
				sub: 'routing',
				field: 'voip'
			},
			{
				id: 'e911_landline',
				label: '9-1-1 calls routed (landline/other)',
				unit: 'count',
				role: 'activity',
				sub: 'routing',
				field: 'landline_other'
			}
		]
	},
	{
		id: 'let',
		name: 'Law Enforcement Training',
		category: 'publicSafety',
		icon: 'ShieldCheck',
		summary: 'Certification and in-service training for regional officers.',
		table: '15_regional_law_enforcement_training',
		measures: [
			{
				id: 'let_participants',
				label: 'Participants',
				unit: 'count',
				role: 'people',
				field: 'participants'
			},
			{ id: 'let_classes', label: 'Classes', unit: 'count', role: 'activity', field: '*' },
			{
				id: 'let_hours',
				label: 'Contact hours',
				unit: 'count',
				role: 'activity',
				field: 'contact_hours_provided'
			}
		]
	},
	{
		id: 'cj',
		name: 'Criminal Justice Grants',
		category: 'publicSafety',
		icon: 'Scale',
		summary: 'Grant prioritization for justice, victim and juvenile programs.',
		table: '16_regional_criminal_justice_grants',
		measures: [
			{
				id: 'cj_usd',
				label: 'Grant dollars',
				unit: 'usd',
				role: 'funding',
				field: 'grant_dollars'
			},
			{ id: 'cj_count', label: 'Grants', unit: 'count', role: 'activity', field: '*' }
		]
	},
	{
		id: 'jmh',
		name: 'Juvenile Mental Health',
		category: 'publicSafety',
		icon: 'HeartHandshake',
		summary: 'Evaluations and counseling for youth in the justice system.',
		table: '19_regional_juvenile_mental_health',
		measures: [
			{
				id: 'jmh_usd',
				label: 'Service dollars',
				unit: 'usd',
				role: 'funding',
				field: 'dollar_amount'
			},
			{
				id: 'jmh_services',
				label: 'Services',
				unit: 'count',
				role: 'activity',
				field: 'service_count'
			}
		]
	},
	{
		id: 'hazard',
		name: 'Hazard Mitigation',
		category: 'publicSafety',
		icon: 'CloudLightning',
		summary: 'Technical assistance for local hazard mitigation plans.',
		table: '11_hazard_mitigation',
		headline: ['hm_plans_total', 'hm_ta'],
		measures: [
			{
				id: 'hm_ta',
				label: 'Technical assistance',
				unit: 'count',
				role: 'activity',
				sub: 'assistance',
				field: 'tech_assistance'
			},
			{
				id: 'hm_plans_total',
				label: 'Plans',
				unit: 'count',
				role: 'activity',
				sub: 'plans',
				field: 'legacy',
				extraFields: ['approved', 'in_progress'],
				note: 'Legacy, approved and in-progress plans'
			},
			{
				id: 'hm_approved',
				label: 'Approved plans',
				unit: 'count',
				role: 'activity',
				sub: 'plans',
				field: 'approved'
			},
			{
				id: 'hm_progress',
				label: 'Plans in progress',
				unit: 'count',
				role: 'activity',
				sub: 'plans',
				field: 'in_progress'
			}
		]
	},
	{
		id: 'prep',
		name: 'Emergency Preparedness Planning',
		category: 'publicSafety',
		icon: 'CloudLightning',
		summary: 'Preparedness workshops and grant support for local jurisdictions.',
		table: '18_regional_emergency_preparedness_planning',
		measures: [
			{
				id: 'ep_attendees',
				label: 'Workshop attendees',
				unit: 'count',
				role: 'people',
				field: 'attendees_count'
			},
			{
				id: 'ep_workshops',
				label: 'Workshops',
				unit: 'count',
				role: 'activity',
				field: 'workshop_count'
			},
			{ id: 'ep_grants', label: 'Grants', unit: 'count', role: 'activity', field: 'grants_count' }
		]
	},

	/* ─────────────────────────────── Aging & Disability ─────────────────────────────── */
	{
		id: 'nutrition',
		name: 'Aging — Nutrition & Transportation',
		category: 'aging',
		icon: 'Utensils',
		summary: 'Congregate and home-delivered meals and trips for older adults.',
		table: '26_aging_nutrition_transport',
		measures: [
			{
				id: 'aging_cong_cost',
				label: 'Congregate meal cost',
				unit: 'usd',
				role: 'funding',
				sub: 'congregate',
				field: 'cost'
			},
			{
				id: 'aging_home_cost',
				label: 'Home-delivered meal cost',
				unit: 'usd',
				role: 'funding',
				sub: 'home',
				field: 'cost'
			},
			{
				id: 'aging_trip_cost',
				label: 'Trip cost',
				unit: 'usd',
				role: 'funding',
				sub: 'transport',
				field: 'trips_cost'
			},
			{
				id: 'aging_cong_persons',
				label: 'Older adults served (congregate)',
				unit: 'count',
				role: 'people',
				sub: 'congregate',
				field: 'persons'
			},
			{
				id: 'aging_home_persons',
				label: 'Older adults served (home)',
				unit: 'count',
				role: 'people',
				sub: 'home',
				field: 'persons'
			},
			{
				id: 'aging_trip_persons',
				label: 'Riders served',
				unit: 'count',
				role: 'people',
				sub: 'transport',
				field: 'persons'
			},
			{
				id: 'aging_cong_meals',
				label: 'Congregate meals served',
				unit: 'count',
				role: 'activity',
				sub: 'congregate',
				field: 'meals'
			},
			{
				id: 'aging_home_meals',
				label: 'Home-delivered meals served',
				unit: 'count',
				role: 'activity',
				sub: 'home',
				field: 'meals'
			},
			{
				id: 'aging_trips',
				label: 'Trips provided',
				unit: 'count',
				role: 'activity',
				sub: 'transport',
				field: 'trips_provided'
			}
		]
	},
	{
		id: 'direct',
		name: 'Aging — Direct Services',
		category: 'aging',
		icon: 'HeartHandshake',
		summary: 'In-home assistance, respite, medical support and dwelling repair.',
		table: '27_aging_direct_services',
		measures: [
			{
				id: 'ads_repair_cost',
				label: 'Dwelling repair cost',
				unit: 'usd',
				role: 'funding',
				sub: 'repair',
				field: 'repair_cost'
			},
			{
				id: 'ads_assist_persons',
				label: 'Adults assisted',
				unit: 'count',
				role: 'people',
				sub: 'assistance',
				field: 'persons'
			},
			{
				id: 'ads_respite_persons',
				label: 'Respite clients',
				unit: 'count',
				role: 'people',
				sub: 'respite',
				field: 'persons'
			},
			{
				id: 'ads_health',
				label: 'Health services',
				unit: 'count',
				role: 'activity',
				sub: 'medical',
				field: 'health_services'
			},
			{
				id: 'ads_repairs',
				label: 'Dwellings repaired',
				unit: 'count',
				role: 'activity',
				sub: 'repair',
				field: 'repaired_dwellings'
			}
		]
	},
	{
		id: 'education',
		name: 'Aging — Education & Information',
		category: 'aging',
		icon: 'GraduationCap',
		summary: 'Benefits counseling, classes and information and referral.',
		table: '28_aging_education_information',
		measures: [
			{
				id: 'aei_attendees',
				label: 'Class attendees',
				unit: 'count',
				role: 'people',
				sub: 'class',
				field: 'attendees'
			},
			{
				id: 'aei_benefits',
				label: 'Benefits counseling',
				unit: 'count',
				role: 'activity',
				sub: 'counceling',
				field: 'benefits_counceling'
			},
			{
				id: 'aei_options',
				label: 'Options counseling',
				unit: 'count',
				role: 'activity',
				sub: 'counceling',
				field: 'options_counceling'
			},
			{
				id: 'aei_info',
				label: 'Information and referral',
				unit: 'count',
				role: 'activity',
				sub: 'info',
				field: 'info_referral'
			}
		]
	},
	{
		id: 'elder',
		name: 'Elder Justice Program',
		category: 'aging',
		icon: 'Users',
		summary: 'Advocacy, legal clinics and training to protect older adults.',
		table: '17_elder_justice',
		measures: [
			{
				id: 'ej_clients',
				label: 'New clients',
				unit: 'count',
				role: 'people',
				sub: 'crime_victims',
				field: 'new_client_count'
			},
			{
				id: 'ej_clinic_attendees',
				label: 'Legal clinic attendees',
				unit: 'count',
				role: 'people',
				sub: 'legal_clinics',
				field: 'legal_clinics_attendees'
			},
			{
				id: 'ej_training_attendees',
				label: 'Training attendees',
				unit: 'count',
				role: 'activity',
				sub: 'training',
				field: 'attendees_count'
			}
		]
	},
	{
		id: 'ombudsman',
		name: 'Aging — Long-term Care Ombudsman',
		category: 'aging',
		icon: 'ShieldCheck',
		summary: 'Advocacy visits to nursing and assisted-living facilities.',
		table: '29_longterm_care_ombudsman',
		measures: [
			{
				id: 'omb_nursing',
				label: 'Nursing home visits',
				unit: 'count',
				role: 'activity',
				field: 'nursing_home_visits'
			},
			{
				id: 'omb_assisted',
				label: 'Assisted living visits',
				unit: 'count',
				role: 'activity',
				field: 'assisted_living_visits'
			},
			{
				id: 'omb_consults',
				label: 'Consultations',
				unit: 'count',
				role: 'activity',
				field: 'consultations_count'
			}
		]
	},

	/* ────────────────────────────── Workforce Development ────────────────────────────── */
	{
		id: 'wit',
		name: 'Workforce — Work In Texas',
		category: 'workforce',
		icon: 'Briefcase',
		summary: 'Job-search, training and career services through Workforce Solutions.',
		table: '24_workforce_wit',
		weighted: true,
		measures: [
			{
				id: 'wf_wit_usd',
				label: 'Estimated funding',
				unit: 'usd',
				role: 'funding',
				field: 'estimated_funding'
			},
			{
				id: 'wf_wit_people',
				label: 'Individuals helped',
				unit: 'count',
				role: 'people',
				field: 'individuals_helped'
			}
		]
	},
	{
		id: 'childcare',
		name: 'Workforce — Child Care Connection',
		category: 'workforce',
		icon: 'Baby',
		summary: 'Child care scholarships for working families.',
		table: '23_workforce_TX3C',
		weighted: true,
		measures: [
			{
				id: 'wf_cc_usd',
				label: 'Estimated funding',
				unit: 'usd',
				role: 'funding',
				field: 'estimated_funding'
			},
			{
				id: 'wf_cc_children',
				label: 'Children helped',
				unit: 'count',
				role: 'people',
				field: 'children_helped'
			}
		]
	},
	{
		id: 'teams',
		name: 'Workforce — Adult Education (TEAMS)',
		category: 'workforce',
		icon: 'GraduationCap',
		summary: 'Adult education and literacy services.',
		table: '22_workforce_TEAMS',
		weighted: true,
		measures: [
			{
				id: 'wf_teams_usd',
				label: 'Estimated funding',
				unit: 'usd',
				role: 'funding',
				field: 'estimated_funding'
			},
			{
				id: 'wf_teams_people',
				label: 'Individuals helped',
				unit: 'count',
				role: 'people',
				field: 'individuals_helped'
			}
		]
	},

	/* ───────────────────────────── Economic Development ───────────────────────────── */
	{
		id: 'econ',
		name: 'Economic Development',
		category: 'economic',
		icon: 'TrendingUp',
		summary: 'Technical assistance and grant support for local economies.',
		table: '30_economic_development',
		measures: [
			{
				id: 'ed_grants_rcvd_usd',
				label: 'Grant dollars received',
				unit: 'usd',
				role: 'funding',
				sub: 'grants',
				field: 'grants_dollars_recieved'
			},
			{
				id: 'ed_project_budget',
				label: 'Project budget',
				unit: 'usd',
				role: 'reference',
				sub: 'projects',
				field: 'project_budget',
				note: 'Local project budgets — not H-GAC funding'
			},
			{
				id: 'ed_workshop_attendees',
				label: 'Workshop attendees',
				unit: 'count',
				role: 'people',
				sub: 'workshops',
				field: 'attendees'
			},
			{
				id: 'ed_ta',
				label: 'Technical assistance',
				unit: 'count',
				role: 'activity',
				sub: 'assistance',
				field: 'tech_assistance'
			},
			{
				id: 'ed_letters',
				label: 'Letters of support',
				unit: 'count',
				role: 'activity',
				sub: 'assistance',
				field: 'letters_of_support'
			}
		]
	},
	{
		id: 'loans',
		name: 'Small Business Loans',
		category: 'economic',
		icon: 'CircleDollarSign',
		summary: 'Underwriting and lending support for regional small businesses.',
		table: '32_small_business_loans',
		noDates: true,
		measures: [
			{
				id: 'sbl_applicants',
				label: 'Applicants',
				unit: 'count',
				role: 'people',
				field: 'applicant_count'
			},
			{
				id: 'sbl_funded',
				label: 'Loans funded',
				unit: 'count',
				role: 'activity',
				field: 'loans_funded'
			},
			{
				id: 'sbl_ta',
				label: 'Technical assistance',
				unit: 'count',
				role: 'activity',
				field: 'tech_assistance_given'
			}
		]
	},

	/* ───────────────────────────── Cooperative Purchasing ───────────────────────────── */
	{
		id: 'coop',
		name: 'HGACBuy Cooperative Purchasing',
		category: 'enterprise',
		icon: 'ShoppingCart',
		summary: 'Cooperative contracts that save local governments time and money.',
		table: '33_hgac_coop_purchasing',
		measures: [
			{
				id: 'coop_usd',
				label: 'Purchases by local governments',
				unit: 'usd',
				role: 'funding',
				field: 'dollars'
			},
			{ id: 'coop_orders', label: 'Orders', unit: 'count', role: 'activity', field: 'orders' }
		]
	},
	{
		id: 'energy',
		name: 'H-GAC Energy Corporation',
		category: 'enterprise',
		icon: 'Network',
		summary: 'Aggregated energy purchasing for member governments.',
		table: '31_hgac_energy_corp',
		measures: [
			{
				id: 'energy_usd',
				label: 'Energy purchases',
				unit: 'usd',
				role: 'funding',
				field: 'dollar_amount'
			},
			{
				id: 'energy_accounts',
				label: 'Accounts',
				unit: 'count',
				role: 'activity',
				field: 'accounts_count'
			}
		]
	}
];

/** Every measure, flattened, keyed by id. */
export const MEASURES: Map<string, Measure & { programId: string }> = new Map(
	PROGRAMS.flatMap((p) => p.measures.map((m) => [m.id, { ...m, programId: p.id }] as const))
);

export const measuresWithRole = (role: Role) =>
	[...MEASURES.values()].filter((m) => m.role === role);

/** Programs to aggregate for a filter value: a single program id, or every program for "all". */
export const programsIn = (programId: string) =>
	programId === 'all' ? PROGRAMS : PROGRAMS.filter((p) => p.id === programId);

/**
 * Distinct (table, sub) pairs this catalog needs, so the aggregator issues one query per table
 * rather than one per measure.
 */
export function sourceTables(programs: Program[] = PROGRAMS) {
	return programs.map((p) => ({
		table: p.table,
		subs: [...new Set(p.measures.map((m) => m.sub).filter((s): s is string => !!s))],
		snapshotSubs: p.snapshotSubs ?? [],
		noDates: p.noDates ?? false,
		yearRule: p.yearRule ?? 'start',
		distinctBy: p.distinctBy,
		detailFields: p.detailFields,
		measures: p.measures,
		programId: p.id
	}));
}
