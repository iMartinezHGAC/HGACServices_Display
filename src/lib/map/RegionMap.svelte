<script lang="ts">
	/**
	 * Regional Impact Map — ported from the v2 prototype's RegionMap.tsx to Svelte 5.
	 *
	 * Counties are shaded by the selected metric; hovering shows the county's figures and
	 * clicking selects it. Every value comes from PocketBase via `$lib/server/metrics.ts` —
	 * there is no baked snapshot here.
	 *
	 * The boundary layer switch draws the smaller areas on top of the counties: cities and
	 * communities, school districts, and the three sets of legislative districts. Those
	 * shapes come from the Census cartographic boundary files (see `boundaries.ts`) and are
	 * fetched only when their layer is first picked, so the page does not carry a megabyte
	 * of geometry it may never draw.
	 *
	 * Council districts, county precincts and 9-1-1 agencies have no published shapes; when
	 * one of those is selected the counties it falls in are outlined instead, with a note.
	 */
	import maplibregl, { type LngLatBoundsLike, type MapLayerMouseEvent } from 'maplibre-gl';
	import 'maplibre-gl/dist/maplibre-gl.css';
	import { Layers, Loader2, Maximize2, RotateCcw } from '@lucide/svelte';
	import geo from './counties.geo.json';
	import { BOUNDARY_LAYERS, loadBoundaries, type BoundaryGeo } from './boundaries';
	import type { AreaRow } from '$lib/data/metricsTypes';
	import { PROGRAMS, type Unit } from '$lib/data/measures';
	import { REGION, geoType, geoTypeLabel, isCounty, parentCounties } from '$lib/data/geography';
	import { Button, Card, CardHeader, Select, compact } from '$lib/ui';

	type Geo = GeoJSON.FeatureCollection<
		GeoJSON.Polygon | GeoJSON.MultiPolygon,
		{ key: string; name: string; in13: boolean }
	>;
	const GEO = geo as unknown as Geo;
	const EMPTY: BoundaryGeo = { type: 'FeatureCollection', features: [] };

	/** Light→navy ramp; matches the brand blues. */
	const RAMP = ['#e3f1f2', '#a9d8d6', '#5fb7b3', '#25898f', '#025773', '#002f47'];

	let {
		counties,
		/**
		 * Per-area figures for whatever the page has aggregated — the areas inside the county
		 * in view. Boundary layers shade the areas found here and leave the rest unshaded.
		 */
		areaRows = [],
		program = 'all',
		/** Any jurisdiction_id, not just a county. */
		scope = REGION,
		scopeName = '',
		onSelect,
		/** Label for the period the figures cover, shown in the legend. */
		periodLabel = ''
	}: {
		counties: AreaRow[];
		areaRows?: AreaRow[];
		program?: string;
		scope?: string;
		scopeName?: string;
		onSelect?: (key: string) => void;
		periodLabel?: string;
	} = $props();

	/* ──────────────────────────── boundary layer ──────────────────────────── */

	const layerFor = (key: string) =>
		BOUNDARY_LAYERS.find((l) => l.prefix === geoType(key))?.id ?? null;

	const layerOptions = [
		{ value: 'counties', label: 'Counties' },
		...BOUNDARY_LAYERS.map((l) => ({ value: l.id, label: l.label }))
	];

	let layer = $state('counties');
	let overlay = $state<BoundaryGeo>(EMPTY);
	let loading = $state(false);

	/** Selecting an area from the picker or a table follows it into its own layer. */
	$effect(() => {
		const want = layerFor(scope);
		if (want) layer = want;
		else if (scope === REGION || isCounty(scope)) layer = 'counties';
	});

	/** Geometry is fetched on demand, and only once per layer. */
	$effect(() => {
		const id = layer;
		if (id === 'counties') {
			overlay = EMPTY;
			loading = false;
			return;
		}
		loading = true;
		loadBoundaries(id)
			.then((data) => {
				if (layer === id) overlay = data;
			})
			.catch((err) => {
				console.error('map: could not load the %s boundaries', id, err);
				if (layer === id) overlay = EMPTY;
			})
			.finally(() => {
				if (layer === id) loading = false;
			});
	});

	/** The selected area's own shape, once its layer is loaded. */
	const selectedFeature = $derived(
		overlay.features.find((f) => f.properties.key === scope) ?? null
	);
	/** Counties to outline: the selected county, or the counties an un-mapped area falls in. */
	const outlined = $derived(selectedFeature ? [] : parentCounties(scope));
	/** A selected area that has no published boundary — council district, precinct, agency. */
	const needsNote = $derived(
		scope !== REGION && !isCounty(scope) && !layerFor(scope) && !selectedFeature
	);

	/* ──────────────────────────── metric options ──────────────────────────── */

	const metricOptions = $derived.by((): { value: string; label: string; unit: Unit }[] => {
		if (program !== 'all') {
			const p = PROGRAMS.find((x) => x.id === program);
			if (p) return p.measures.map((m) => ({ value: m.id, label: m.label, unit: m.unit }));
		}
		return [
			{ value: 'funding', label: 'Reported funding', unit: 'usd' },
			{ value: 'people', label: 'People served', unit: 'count' },
			{ value: 'planned', label: 'TIP programmed funding', unit: 'usd' },
			{ value: 'programs', label: 'Programs with activity', unit: 'count' }
		];
	});

	let metricSel = $state('funding');
	const metric = $derived(
		metricOptions.some((m) => m.value === metricSel) ? metricSel : metricOptions[0].value
	);
	const metricMeta = $derived(metricOptions.find((m) => m.value === metric) ?? metricOptions[0]);
	const unit = $derived(metricMeta.unit);

	/** Value of the active metric for one area. Role totals are pre-summed server-side. */
	function valueFor(c: AreaRow): number {
		if (metric === 'funding') return c.funding;
		if (metric === 'people') return c.people;
		if (metric === 'planned') return c.planned;
		if (metric === 'programs') return c.programs.length;
		return c.measures[metric] ?? 0;
	}

	const vals = $derived(
		Object.fromEntries(counties.map((c) => [c.key, valueFor(c)])) as Record<string, number>
	);
	const byKey = $derived(new Map(counties.map((c) => [c.key, c])));
	const max = $derived(Math.max(0, ...counties.filter((c) => c.in13).map((c) => vals[c.key] ?? 0)));

	/** The same, for whichever areas the page has figures for. */
	const areaByKey = $derived(new Map(areaRows.map((a) => [a.key, a])));
	const areaVals = $derived(
		Object.fromEntries(areaRows.map((a) => [a.key, valueFor(a)])) as Record<string, number>
	);
	const areaMax = $derived(Math.max(0, ...areaRows.map((a) => areaVals[a.key] ?? 0)));

	/** sqrt scale so the many small counties stay distinguishable next to Harris. */
	function ramp(v: number, top: number): string {
		if (v <= 0 || top <= 0) return '#eef2f5';
		return RAMP[Math.min(RAMP.length - 1, Math.floor(Math.sqrt(v / top) * (RAMP.length - 0.001)))];
	}
	const color = (v: number) => ramp(v, max);

	/** Areas on this layer that the page has no figures for, so the shading is partial. */
	const unshaded = $derived(
		layer === 'counties' ? 0 : overlay.features.filter((f) => !areaByKey.has(f.properties.key)).length
	);
	/**
	 * Whether the layer on top has any figures of its own. With none — the usual case at
	 * region level, where only the county in view is aggregated — the layer is drawn as bare
	 * outlines and the county choropleth underneath keeps its full shading, rather than both
	 * fading into a pale mesh.
	 */
	const shadingAreas = $derived(
		layer !== 'counties' && overlay.features.some((f) => areaByKey.has(f.properties.key))
	);

	/** The ramp the legend explains is whichever one is actually painted. */
	const legendTop = $derived(shadingAreas ? areaMax : max);
	const legendStops = $derived(
		legendTop > 0 ? [0.04, 0.2, 0.45, 0.7, 1].map((t) => legendTop * t) : []
	);

	/* ──────────────────────────── geometry helpers ──────────────────────────── */

	type Poly = GeoJSON.Polygon | GeoJSON.MultiPolygon;
	const ringsOf = (g: Poly) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);

	/** Centroid of a feature's largest ring, for the county name marker. */
	function centroid(g: Poly): [number, number] {
		const polys = ringsOf(g);
		const area = (r: number[][]) =>
			Math.abs(
				r.reduce((a, p, i) => {
					const q = r[(i + 1) % r.length];
					return a + p[0] * q[1] - q[0] * p[1];
				}, 0) / 2
			);
		let best = polys[0];
		let bestA = 0;
		for (const p of polys) {
			const a = area(p[0]);
			if (a > bestA) {
				bestA = a;
				best = p;
			}
		}
		const ring = best[0];
		let x = 0;
		let y = 0;
		let A = 0;
		for (let i = 0; i < ring.length - 1; i++) {
			const [x0, y0] = ring[i];
			const [x1, y1] = ring[i + 1];
			const c = x0 * y1 - x1 * y0;
			A += c;
			x += (x0 + x1) * c;
			y += (y0 + y1) * c;
		}
		return [x / (3 * A), y / (3 * A)];
	}

	function bounds(g: Poly): LngLatBoundsLike {
		let w = 180;
		let s = 90;
		let e = -180;
		let n = -90;
		for (const poly of ringsOf(g))
			for (const [x, y] of poly[0]) {
				w = Math.min(w, x);
				e = Math.max(e, x);
				s = Math.min(s, y);
				n = Math.max(n, y);
			}
		return [
			[w, s],
			[e, n]
		];
	}

	/** Extra room at the bottom left, so the legend never sits over Matagorda. */
	const FIT = { top: 20, right: 20, bottom: 86, left: 20 };

	/** Bounding box of the 13-county region, used for the initial fit and the reset button. */
	const BOUNDS: LngLatBoundsLike = (() => {
		let w = 180;
		let s = 90;
		let e = -180;
		let n = -90;
		for (const f of GEO.features) {
			if (!f.properties.in13) continue;
			const [[fw, fs], [fe, fn]] = bounds(f.geometry) as [[number, number], [number, number]];
			w = Math.min(w, fw);
			e = Math.max(e, fe);
			s = Math.min(s, fs);
			n = Math.max(n, fn);
		}
		return [
			[w, s],
			[e, n]
		];
	})();

	/* ──────────────────────────── map lifecycle ──────────────────────────── */

	let map: maplibregl.Map | null = null;
	let ready = $state(false);
	let markers: maplibregl.Marker[] = [];

	/** Creates the map once the container is in the DOM, and tears it down on unmount. */
	function mount(node: HTMLDivElement) {
		const m = new maplibregl.Map({
			container: node,
			style: {
				version: 8,
				sources: {
					base: {
						type: 'raster',
						tileSize: 256,
						maxzoom: 16,
						attribution: 'Basemap © Esri, HERE, Garmin, © OpenStreetMap contributors',
						tiles: [
							'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}'
						]
					}
				},
				layers: [
					{ id: 'bg', type: 'background', paint: { 'background-color': '#f4f7f9' } },
					{
						id: 'base',
						type: 'raster',
						source: 'base',
						paint: { 'raster-opacity': 0.85, 'raster-saturation': -0.6 }
					}
				]
			},
			bounds: BOUNDS,
			fitBoundsOptions: { padding: FIT },
			attributionControl: { compact: true },
			dragRotate: false,
			pitchWithRotate: false,
			scrollZoom: false,
			touchZoomRotate: true
		});
		m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left');

		let inited = false;
		const init = () => {
			if (inited || !m.isStyleLoaded()) return;
			inited = true;
			m.addSource('counties', { type: 'geojson', data: GEO, promoteId: 'key' });
			m.addLayer({
				id: 'fill',
				type: 'fill',
				source: 'counties',
				paint: {
					'fill-color': ['coalesce', ['feature-state', 'color'], '#eef2f5'],
					'fill-opacity': ['case', ['get', 'in13'], 0.82, 0.35]
				}
			});
			m.addLayer({
				id: 'line',
				type: 'line',
				source: 'counties',
				paint: { 'line-color': '#ffffff', 'line-width': 1.4 }
			});

			// The boundary layer sits on top of the county choropleth and is empty until a
			// layer other than Counties is picked.
			m.addSource('areas', { type: 'geojson', data: EMPTY, promoteId: 'key' });
			m.addLayer({
				id: 'area-fill',
				type: 'fill',
				source: 'areas',
				paint: {
					'fill-color': ['coalesce', ['feature-state', 'color'], '#ffffff'],
					'fill-opacity': ['case', ['boolean', ['feature-state', 'known'], false], 0.85, 0.35]
				}
			});
			m.addLayer({
				id: 'area-line',
				type: 'line',
				source: 'areas',
				paint: { 'line-color': '#5b6b78', 'line-width': 0.7, 'line-opacity': 0.75 }
			});
			m.addLayer({
				id: 'area-hover',
				type: 'line',
				source: 'areas',
				paint: {
					'line-color': '#25b5af',
					'line-width': ['case', ['boolean', ['feature-state', 'hover'], false], 2.5, 0]
				}
			});
			m.addLayer({
				id: 'area-sel',
				type: 'line',
				source: 'areas',
				paint: {
					'line-color': '#c6093b',
					'line-width': ['case', ['boolean', ['feature-state', 'sel'], false], 3, 0]
				}
			});

			m.addLayer({
				id: 'hover',
				type: 'line',
				source: 'counties',
				paint: {
					'line-color': '#25b5af',
					'line-width': ['case', ['boolean', ['feature-state', 'hover'], false], 2.5, 0]
				}
			});
			m.addLayer({
				id: 'sel',
				type: 'line',
				source: 'counties',
				paint: {
					'line-color': '#c6093b',
					'line-width': ['case', ['boolean', ['feature-state', 'sel'], false], 3, 0]
				}
			});

			for (const f of GEO.features) {
				const el = document.createElement('div');
				el.className =
					'pointer-events-none select-none text-center font-display text-[11px] font-semibold leading-tight';
				el.dataset.key = f.properties.key;
				el.textContent = f.properties.name.replace(' County', '');
				markers.push(new maplibregl.Marker({ element: el }).setLngLat(centroid(f.geometry)).addTo(m));
			}
			m.resize();
			m.fitBounds(BOUNDS, { padding: FIT, duration: 0 });
			ready = true;
		};
		m.on('styledata', init);
		m.on('load', init);

		// Keep the canvas in step with the panel, without stealing the view the user has
		// panned or zoomed to; the fit buttons are there for that.
		const ro = new ResizeObserver(() => m.resize());
		ro.observe(node);
		map = m;

		return () => {
			ro.disconnect();
			markers = [];
			m.remove();
			map = null;
			ready = false;
		};
	}

	/** Pushes the chosen boundary layer into the map. */
	$effect(() => {
		const m = map;
		const data = overlay;
		if (!m || !ready) return;
		(m.getSource('areas') as maplibregl.GeoJSONSource | undefined)?.setData(data);
		const showing = data.features.length > 0;
		const shading = shadingAreas;
		// County shading recedes only when the layer above it is carrying its own figures.
		m.setPaintProperty('fill', 'fill-opacity', [
			'case',
			['get', 'in13'],
			shading ? 0.3 : 0.82,
			shading ? 0.12 : 0.35
		]);
		m.setPaintProperty('line', 'line-color', showing ? '#8a98a4' : '#ffffff');
		m.setPaintProperty('line', 'line-width', showing ? 1 : 1.4);
		// Areas with no figures are outlines only, so the counties stay readable through them.
		m.setPaintProperty('area-fill', 'fill-opacity', [
			'case',
			['boolean', ['feature-state', 'known'], false],
			0.85,
			shading ? 0.25 : 0
		]);
		m.setPaintProperty('area-line', 'line-color', shading ? '#5b6b78' : '#002f47');
		m.setPaintProperty('area-line', 'line-width', shading ? 0.7 : 0.9);
		for (const mk of markers) mk.getElement().style.display = showing ? 'none' : '';
	});

	/** Recolours the county shapes and their labels whenever the metric or selection changes. */
	$effect(() => {
		const m = map;
		if (!m || !ready) return;
		// Touch the reactive sources so this re-runs on metric/selection change.
		void vals;
		void outlined;
		void max;
		for (const f of GEO.features) {
			const key = f.properties.key;
			const v = vals[key] ?? 0;
			m.setFeatureState(
				{ source: 'counties', id: key },
				{ color: color(v), sel: outlined.includes(key) }
			);
			const el = m.getContainer().querySelector<HTMLDivElement>(`[data-key="${key}"]`);
			if (el) {
				const dark = v > 0 && max > 0 && Math.sqrt(v / max) > 0.5;
				el.style.color = !f.properties.in13 ? '#9aa7b1' : dark ? '#ffffff' : '#0f2533';
				el.style.textShadow = dark
					? '0 1px 2px rgba(0,0,0,.35)'
					: '0 1px 2px rgba(255,255,255,.9)';
			}
		}
	});

	/** Shades the boundary layer with whatever per-area figures the page holds. */
	$effect(() => {
		const m = map;
		const data = overlay;
		if (!m || !ready) return;
		void areaVals;
		void areaMax;
		for (const f of data.features) {
			const key = f.properties.key;
			const row = areaByKey.get(key);
			m.setFeatureState(
				{ source: 'areas', id: key },
				{
					color: row ? ramp(areaVals[key] ?? 0, areaMax) : '#ffffff',
					known: !!row,
					sel: key === scope
				}
			);
		}
	});

	/**
	 * Frames the selected area once its shape is available, and returns to the full region
	 * whenever the selection is reset. Without the region branch, the header's “Regional view”
	 * reset changes the data but leaves the map zoomed on the city that was selected.
	 */
	$effect(() => {
		const m = map;
		if (!m || !ready) return;
		if (scope === REGION) {
			m.fitBounds(BOUNDS, { padding: FIT, duration: 600 });
			return;
		}
		const f = selectedFeature;
		if (f) m.fitBounds(bounds(f.geometry), { padding: 48, maxZoom: 12, duration: 600 });
	});

	/**
	 * Hover popup and click-to-select. Both the boundary layer and the counties under it stay
	 * live: the topmost shape under the pointer wins, so clicking open country while the
	 * Cities layer is on still picks the county.
	 */
	$effect(() => {
		const m = map;
		if (!m || !ready) return;
		void vals;
		void areaVals;
		void metric;
		const onAreas = overlay.features.length > 0;

		let hovered: { source: string; id: string } | null = null;
		const popup = new maplibregl.Popup({
			closeButton: false,
			closeOnClick: false,
			offset: 12,
			maxWidth: '260px'
		});
		const label = metricMeta.label;
		const line = (l: string, v: string) =>
			`<div style="display:flex;justify-content:space-between;gap:12px"><span style="color:#5b6b78">${l}</span><b>${v}</b></div>`;

		/** The shape under the pointer: the boundary layer first, then the county beneath it. */
		function hit(point: maplibregl.Point) {
			if (onAreas) {
				const f = m!.queryRenderedFeatures(point, { layers: ['area-fill'] })[0];
				if (f) return { f, source: 'areas', areas: true };
			}
			const f = m!.queryRenderedFeatures(point, { layers: ['fill'] })[0];
			return f ? { f, source: 'counties', areas: false } : null;
		}

		const clear = () => {
			if (hovered) m.setFeatureState(hovered, { hover: false });
			hovered = null;
			popup.remove();
			m.getCanvas().style.cursor = '';
		};

		const move = (e: MapLayerMouseEvent) => {
			const h = hit(e.point);
			if (!h) {
				clear();
				return;
			}
			const key = h.f.properties!.key as string;
			if (hovered && (hovered.id !== key || hovered.source !== h.source))
				m.setFeatureState(hovered, { hover: false });
			hovered = { source: h.source, id: key };
			m.setFeatureState(hovered, { hover: true });
			m.getCanvas().style.cursor = 'pointer';

			const name = h.f.properties!.name as string;
			const c = h.areas ? areaByKey.get(key) : byKey.get(key);
			const in13 = h.areas || h.f.properties!.in13 === true || h.f.properties!.in13 === 'true';
			const value = h.areas ? areaVals[key] : vals[key];
			const body = c
				? `${line(label, compact(value ?? 0, unit))}
					${line('Reported funding', compact(c.funding, 'usd'))}
					${line('People served', compact(c.people))}
					${line('Programs with activity', String(c.programs.length))}`
				: `<div style="color:#5b6b78">No figures aggregated for this area in the current view.</div>`;
			popup
				.setLngLat(e.lngLat)
				.setHTML(
					`<div style="font:12px Inter,sans-serif;color:#0f2533">
						<div style="font:600 13px Jost,sans-serif;color:#002f47;margin-bottom:4px">${name}${
							in13 ? '' : " <span style='color:#8a98a4;font-weight:400'>(outside 13-county region)</span>"
						}</div>
						${body}
						<div style="margin-top:6px;color:#8a98a4;font-size:11px">Click to filter the dashboard</div>
					</div>`
				)
				.addTo(m);
		};

		const click = (e: MapLayerMouseEvent) => {
			const key = hit(e.point)?.f.properties?.key as string | undefined;
			if (key) onSelect?.(key === scope ? REGION : key);
		};

		m.on('mousemove', move);
		m.on('mouseout', clear);
		m.on('click', click);
		return () => {
			m.off('mousemove', move);
			m.off('mouseout', clear);
			m.off('click', click);
			popup.remove();
		};
	});

	const fit = () => map?.fitBounds(BOUNDS, { padding: FIT });
</script>

<Card id="map" class="flex h-full flex-col">
	<CardHeader
		title="Regional Impact Map"
		subtitle="Click an area to filter every panel on this page"
	>
		{#snippet action()}
			<div class="no-print flex flex-wrap items-center gap-2">
				<Select label="Boundaries" value={layer} onChange={(v) => (layer = v)} options={layerOptions}>
					{#snippet icon()}<Layers size={14} class="text-ink-faint" />{/snippet}
				</Select>
				<Select
					label="Metric"
					value={metric}
					onChange={(v) => (metricSel = v)}
					options={metricOptions.map(({ value, label }) => ({ value, label }))}
				/>
				<Button
					variant="outline"
					title="Reset to regional view"
					onclick={() => {
						onSelect?.(REGION);
						fit();
					}}
				>
					<RotateCcw size={14} /> Region
				</Button>
			</div>
		{/snippet}
	</CardHeader>

	<div
		class="border-surface-line relative m-4 mt-3 min-h-[380px] flex-1 overflow-hidden rounded-lg border"
	>
		<!--
			The geometry is set inline, not by the `absolute inset-0` classes alone: MapLibre's
			own stylesheet carries `.maplibregl-map { position: relative }` at the same
			specificity and loads after Tailwind's utilities, so it wins and the container
			collapses to nothing. An inline style outranks both.
		-->
		<div
			class="absolute inset-0"
			style="position: absolute; inset: 0"
			role="application"
			aria-label="Map of H-GAC counties and areas"
			{@attach mount}
		></div>

		{#if !ready}
			<div
				class="bg-surface-subtle text-ink-muted absolute inset-0 flex items-center justify-center text-sm"
			>
				Loading map…
			</div>
		{/if}

		{#if loading}
			<div
				class="border-surface-line text-ink-muted shadow-card absolute top-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-lg border bg-white/95 px-3 py-1.5 text-[12px]"
			>
				<Loader2 size={13} class="animate-spin" /> Loading boundaries…
			</div>
		{/if}

		{#if needsNote}
			<div
				class="border-surface-line text-ink-muted shadow-card absolute top-3 right-14 left-14 rounded-lg border bg-white/95 px-3 py-2 text-[12px]"
			>
				<span class="text-ink font-medium">{scopeName}</span>
				({geoTypeLabel(scope).toLowerCase()})
				{#if outlined.length}
					sits in {outlined.map((k) => counties.find((c) => c.key === k)?.name ?? k).join(', ')},
					outlined in red. Council districts, county precincts and 9-1-1 agencies have no published
					boundaries, so the other panels carry its figures.
				{:else}
					has no published boundary. The other panels show its figures.
				{/if}
			</div>
		{/if}

		<!-- Legend -->
		<div
			class="border-surface-line shadow-card absolute bottom-3 left-3 max-w-[min(300px,calc(100%-1.5rem))] rounded-lg border bg-white/95 px-3 py-2 text-[11px]"
		>
			<div class="text-ink mb-1 font-medium">
				{metricMeta.label}{periodLabel ? ` · ${periodLabel}` : ''}
			</div>
			{#if legendTop > 0}
				<div class="flex items-center gap-1">
					{#each legendStops as v (v)}
						<div class="flex flex-col items-center">
							<span class="h-2.5 w-9 rounded-sm" style="background: {ramp(v, legendTop)}"></span>
							<span class="tabular text-ink-muted mt-0.5">{compact(v, unit)}</span>
						</div>
					{/each}
				</div>
			{:else}
				<div class="text-ink-muted">No values reported for this selection</div>
			{/if}
			<div class="text-ink-faint mt-1 flex items-start gap-1.5 leading-snug">
				<span
					class="border-surface-line mt-0.5 h-2.5 w-2.5 shrink-0 rounded-sm border bg-[#eef2f5]"
				></span>
				{#if unshaded}
					<span>
						{unshaded} of {overlay.features.length} areas outlined only — select a county to aggregate
						them
					</span>
				{:else}
					<span>None reported · faded = outside 13-county region</span>
				{/if}
			</div>
		</div>

		<button
			type="button"
			class="no-print border-surface-line text-ink-muted hover:text-hgac-blue shadow-card absolute top-3 right-3 cursor-pointer rounded-md border bg-white p-1.5"
			onclick={fit}
			aria-label="Fit map to region"
		>
			<Maximize2 size={14} />
		</button>
	</div>
</Card>
