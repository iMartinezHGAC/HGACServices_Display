<script lang="ts">
	/** Resolves a lucide icon by the `icon` name on a Program in $lib/data/measures.ts. */
	import {
		Award, Baby, Bike, Briefcase, Building2, CircleDollarSign, ClipboardList, CloudLightning,
		Droplets, GraduationCap, HeartHandshake, Leaf, Map, Mountain, Network, PhoneCall,
		Recycle, Route, Scale, ShieldCheck, ShoppingCart, Trash2, TrendingUp, Truck, Users,
		Utensils, Waves, type LucideProps
	} from '@lucide/svelte';
	import type { Component } from 'svelte';

	const ICONS: Record<string, Component<LucideProps>> = {
		Award, Baby, Bike, Briefcase, Building2, CircleDollarSign, ClipboardList, CloudLightning,
		Droplets, GraduationCap, HeartHandshake, Leaf, Map, Mountain, Network, PhoneCall,
		Recycle, Route, Scale, ShieldCheck, ShoppingCart, Trash2, TrendingUp, Truck, Users,
		Utensils, Waves
	};

	let { name, ...rest }: { name: string } & LucideProps = $props();
	const Icon = $derived(ICONS[name] ?? Award);
</script>

<Icon {...rest} />
