/** Number and class helpers shared by the v2 UI primitives. Ported from the prototype's lib/utils.ts. */
import type { Unit } from '$lib/data/measures';

/** Joins class names; later values win for plain conditional use (no Tailwind conflict merging). */
export function cn(...parts: (string | false | null | undefined)[]): string {
	return parts.filter(Boolean).join(' ');
}

/** Short display form: $1.2B, 184K, 12.5 mi. */
export function compact(n: number, unit: Unit = 'count'): string {
	const abs = Math.abs(n);
	const pre = unit === 'usd' ? '$' : '';
	let s: string;
	if (abs >= 1e9) s = (n / 1e9).toFixed(abs >= 1e10 ? 1 : 2) + 'B';
	else if (abs >= 1e6) s = (n / 1e6).toFixed(abs >= 1e7 ? 1 : 2) + 'M';
	else if (abs >= 1e4) s = (n / 1e3).toFixed(abs >= 1e5 ? 0 : 1) + 'K';
	else
		s = n.toLocaleString('en-US', {
			maximumFractionDigits: unit === 'miles' || unit === 'tons' ? 1 : 0
		});
	const suf = unit === 'lbs' ? ' lbs' : unit === 'miles' ? ' mi' : unit === 'tons' ? ' tons' : '';
	return pre + s + suf;
}

/** Full display form with thousands separators, for tooltips and exports. */
export function full(n: number, unit: Unit = 'count'): string {
	const s = n.toLocaleString('en-US', {
		maximumFractionDigits: unit === 'miles' || unit === 'tons' ? 1 : 0
	});
	const suf = unit === 'lbs' ? ' lbs' : unit === 'miles' ? ' mi' : unit === 'tons' ? ' tons' : '';
	return (unit === 'usd' ? '$' : '') + s + suf;
}

/** Percent change, or null when there is no comparable prior value. */
export function pctChange(cur: number, prev: number): number | null {
	if (!prev) return null;
	return ((cur - prev) / prev) * 100;
}
