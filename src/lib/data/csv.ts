/**
 * CSV export for the current view. Ported from the v2 prototype's lib/export.ts, but built
 * from the live aggregated figures rather than a baked snapshot.
 */
import { CATEGORIES, programsIn } from './measures';
import type { AreaRow, YearFilter } from './metricsTypes';

const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;

/** One row per measure, with its role and note so a reader can see what may be summed. */
export function buildCsv(row: AreaRow, year: YearFilter, programId: string): string {
	const rows: (string | number)[][] = [
		['Area', 'Year', 'Program category', 'Program', 'Measure', 'Value', 'Unit', 'Role', 'Note']
	];
	const yearLabel = year === 'all' ? 'All dates' : String(year);
	for (const p of programsIn(programId)) {
		for (const m of p.measures) {
			const v = row.measures[m.id];
			if (v === undefined) continue;
			rows.push([
				row.name,
				yearLabel,
				CATEGORIES[p.category].name,
				p.name,
				m.label,
				v,
				m.unit,
				m.role,
				m.note ?? ''
			]);
		}
	}
	return rows.map((r) => r.map(cell).join(',')).join('\r\n');
}

/** Every county as a row, matching what the map and the county table show. */
export function buildCountyCsv(counties: AreaRow[], year: YearFilter): string {
	const rows: (string | number)[][] = [
		[
			'County',
			'Year',
			'In 13-county region',
			'Reported funding',
			'People served',
			'TIP programmed funding',
			'Programs with activity'
		]
	];
	const yearLabel = year === 'all' ? 'All dates' : String(year);
	for (const c of counties) {
		rows.push([
			c.name,
			yearLabel,
			c.in13 ? 'yes' : 'no',
			c.funding,
			c.people,
			c.planned,
			c.programs.length
		]);
	}
	return rows.map((r) => r.map(cell).join(',')).join('\r\n');
}

export function filename(row: AreaRow, year: YearFilter, programId: string): string {
	const area = row.name.replace(/\W+/g, '_');
	return `HGAC_${area}_${year === 'all' ? 'all_dates' : year}${programId === 'all' ? '' : '_' + programId}.csv`;
}

/** Copies to the clipboard; returns false when the browser refuses. */
export async function copyText(text: string): Promise<boolean> {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		return false;
	}
}

export function downloadCsv(csv: string, name: string) {
	const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
	const a = document.createElement('a');
	a.href = URL.createObjectURL(blob);
	a.download = name;
	a.click();
	URL.revokeObjectURL(a.href);
}
