<script lang="ts">
	import { onMount } from 'svelte';
	import * as THREE from 'three';
	import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
	import type { Design } from '#lib/design/schema.ts';
	import {
		MODELLO,
		inquadra,
		istanza,
		nuovoRenderer,
		studio,
		type Istanza,
		type Studio
	} from '#lib/tre/modello.ts';

	/** Vista 3D interattiva del fazzolettone indossato (trascina per ruotare). */
	let {
		design,
		associazione = null,
		modello = MODELLO
	}: { design: Design; associazione?: string | null; modello?: string } = $props();

	let contenitore: HTMLDivElement;
	let errore = $state<string | null>(null);
	let pronto = $state(false);
	let fazz: Istanza | null = null;
	let ridisegna = () => {};
	let scatta: ((w: number, h: number, vista?: THREE.PerspectiveCamera) => string) | null = null;
	let vistaStandard: ((gradi: number) => THREE.PerspectiveCamera) | null = null;

	/**
	 * La vista di ora (rotazione, zoom e proporzioni del riquadro) ridisegnata su sfondo
	 * trasparente, con `lato` pixel sul lato lungo. PNG come data URL.
	 */
	export function istantanea(lato: number): string {
		if (!scatta || !pronto) throw new Error('Il modello 3D non è ancora pronto');
		const { clientWidth: w, clientHeight: h } = contenitore;
		const k = lato / Math.max(w, h);
		return scatta(Math.round(w * k), Math.round(h * k));
	}

	/**
	 * Foto quadrata con l'inquadratura di partenza, girata di `gradi` attorno all'asse verticale:
	 * non dipende da come è stata mossa la vista, e non la muove. PNG trasparente come data URL.
	 */
	export function ritratto(lato: number, gradi: number): string {
		if (!scatta || !vistaStandard || !pronto) throw new Error('Il modello 3D non è ancora pronto');
		return scatta(lato, lato, vistaStandard(gradi));
	}

	$effect(() => {
		const d = $state.snapshot(design) as Design;
		const a = associazione;
		if (pronto && fazz)
			fazz
				.applica(d, a)
				.then(() => ridisegna())
				.catch((e) => (errore = String(e)));
	});

	onMount(() => {
		const renderer = nuovoRenderer();
		renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
		contenitore.appendChild(renderer.domElement);
		const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
		const controlli = new OrbitControls(camera, renderer.domElement);
		controlli.enableDamping = true;

		let luci: Studio | null = null;
		const disegna = (vista = camera, angolo = controlli.getAzimuthalAngle()) => {
			if (!luci) return;
			luci.orienta(angolo);
			renderer.render(luci.scena, vista);
		};
		ridisegna = () => disegna();
		// anche la rotella muove la camera, fuori dal ciclo: si ascolta l'evento, che copre tutto
		let mosso = false;
		controlli.addEventListener('change', () => (mosso = true));
		const dimensiona = () => {
			const w = contenitore.clientWidth;
			const h = contenitore.clientHeight;
			renderer.setSize(w, h);
			camera.aspect = w / h;
			camera.updateProjectionMatrix();
			ridisegna();
		};
		scatta = (w, h, vista = camera) => {
			renderer.setPixelRatio(1);
			renderer.setSize(w, h, false);
			vista.aspect = w / h;
			vista.updateProjectionMatrix();
			// le luci seguono chi guarda
			disegna(vista, vista === camera ? undefined : vista.rotation.reorder('YXZ').y);
			// letto subito dopo il disegno, prima che il browser svuoti il buffer
			const png = renderer.domElement.toDataURL('image/png');
			renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
			dimensiona();
			return png;
		};
		const ro = new ResizeObserver(dimensiona);
		ro.observe(contenitore);

		let attivo = true;
		const ciclo = () => {
			if (!attivo) return;
			// fermo il modello, fermo il disegno: sui telefoni si risparmia batteria
			controlli.update();
			if (mosso) disegna();
			mosso = false;
			requestAnimationFrame(ciclo);
		};

		istanza(modello)
			.then((i) => {
				if (!attivo) return i.dispose();
				fazz = i;
				luci = studio(renderer, i.centro);
				luci.scena.add(i.oggetto);
				inquadra(camera, i);
				controlli.target.copy(i.centro);
				vistaStandard = (gradi) => {
					const v = new THREE.PerspectiveCamera(camera.fov);
					inquadra(v, i);
					v.position
						.sub(i.centro)
						.applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(gradi))
						.add(i.centro);
					v.lookAt(i.centro);
					return v;
				};
				pronto = true;
				dimensiona();
				ciclo();
			})
			.catch((e) => (errore = `Modello non caricabile: ${e}`));

		return () => {
			attivo = false;
			ro.disconnect();
			controlli.dispose();
			fazz?.dispose();
			luci?.dispose();
			renderer.dispose();
			renderer.domElement.remove();
		};
	});
</script>

<div class="vista" bind:this={contenitore}>
	{#if errore}<p class="errore">{errore}</p>{:else if !pronto}<p>Carico il modello…</p>{/if}
</div>

<style>
	.vista {
		position: relative;
		width: 100%;
		height: 100%;
		min-height: 320px;
	}
	.vista :global(canvas) {
		display: block;
		touch-action: none;
	}
	p {
		position: absolute;
		inset: 0;
		margin: auto;
		height: fit-content;
		text-align: center;
		color: #777;
	}
	.errore {
		color: #b3261e;
	}
</style>
