<script lang="ts">
	import Disegno from './Disegno.svelte';
	import { avvisiDesign, renderDesign } from '#lib/design/render.ts';
	import { daRivedereAttuali, testoMateriali } from '#lib/design/materiali.ts';
	import { TILE } from '#lib/design/tile.svelte.ts';
	import { scarica, scaricaDataUrl, scaricaPng, scaricaSvg } from '#lib/design/export.ts';
	import { gradiCasuali, immagineSocial, LATO_FOTO, type Didascalia } from '#lib/design/social.ts';
	import type { DatiFazzolettone } from '#lib/supabase/tipi.ts';
	import { linkSicuro, testoFonte } from '#lib/fonti.ts';

	let {
		dati,
		id,
		titolo,
		nomeFile,
		associazione = null,
		didascalia
	}: {
		dati: DatiFazzolettone;
		id: string;
		titolo?: string;
		nomeFile: string;
		/** Sigla dell'associazione, per il portafazzolettone del 3D. */
		associazione?: string | null;
		/** Testi della cover per i social; senza, il pulsante non c'è. */
		didascalia?: Didascalia;
	} = $props();

	let vista3D = $state<{
		istantanea(lato: number): string;
		ritratto(lato: number, gradi: number): string;
	} | null>(null);
	let preparando = $state(false);
	let errore3D = $state<string | null>(null);

	/** Il fazzolettone come si vede nell'anteprima, su sfondo trasparente. */
	async function scarica3D() {
		if (!vista3D) return;
		errore3D = null;
		try {
			await scaricaDataUrl(vista3D.istantanea(2000), `${nomeFile}-3d.png`);
		} catch (e) {
			errore3D = e instanceof Error ? e.message : String(e);
		}
	}

	async function scaricaCover() {
		if (!vista3D || !didascalia) return;
		preparando = true;
		errore3D = null;
		try {
			// il doppio della misura finale, poi ridotto: bordi più puliti
			const foto = vista3D.ritratto(LATO_FOTO * 2, gradiCasuali());
			const svg = renderDesign(dati.design, { id: 'social', tile: TILE }).svg;
			scarica(await immagineSocial(foto, svg, didascalia), `${nomeFile}-cover.png`);
		} catch (e) {
			errore3D = e instanceof Error ? e.message : String(e);
		} finally {
			preparando = false;
		}
	}

	const avvisi = $derived(avvisiDesign(dati.design, TILE));
	const materiali = $derived(testoMateriali(dati.design));
	const rivedere = $derived(daRivedereAttuali(dati.design, dati.da_rivedere));
	const quadrato = $derived(dati.design.forma === 'quadrato');
</script>

<section class="scheda">
	{#if titolo}<h2>{titolo}</h2>{/if}
	<div class="visuale">
		<!-- three.js si scarica a parte, solo nelle pagine che lo mostrano -->
		<div class="tre">
			{#await import('./Fazzolettone3D.svelte') then m}
				<m.default bind:this={vista3D} design={dati.design} {associazione} />
			{/await}
			<span class="aiuto">trascina per ruotare · rotella per lo zoom</span>
		</div>
		<div class="facce" class:quadrato>
			<figure class="fronte">
				<Disegno design={dati.design} id="{id}-f" />
				<figcaption>fronte, steso</figcaption>
			</figure>
			<figure class="retro">
				<Disegno design={dati.design} faccia="retro" id="{id}-r" />
				<figcaption>retro</figcaption>
			</figure>
		</div>
	</div>

	<div class="azioni">
		<button
			type="button"
			onclick={() => scaricaSvg(renderDesign(dati.design, { id: 'x', tile: TILE }).svg, nomeFile)}
			>SVG</button
		>
		<button
			type="button"
			onclick={() => scaricaPng(renderDesign(dati.design, { id: 'x', tile: TILE }).svg, nomeFile)}
			>PNG</button
		>
		<button
			type="button"
			disabled={!vista3D || preparando}
			title="PNG trasparente con la vista 3D come la vedi ora, con la rotazione e lo zoom scelti"
			onclick={scarica3D}>Scarica 3D</button
		>
		{#if didascalia}<button
				type="button"
				disabled={!vista3D || preparando}
				title="Immagine 1080×1350 con sfondo e didascalia. La rotazione è casuale: cambia a ogni clic"
				onclick={scaricaCover}>{preparando ? 'Preparo…' : 'Scarica cover'}</button
			>{/if}
		{#if errore3D}<span class="errore-3d">{errore3D}</span>{/if}
		{#if dati.affidabilita === 'importato'}<span class="et">importato</span>{/if}
		{#if avvisi.length}<span class="et arancio" title={avvisi.join('\n')}>disegno approssimato</span
			>{/if}
	</div>

	{#if rivedere.length}
		<ul class="rivedi">
			{#each rivedere as r}<li>{r}</li>{/each}
		</ul>
	{/if}
	{#if materiali}<p class="materiali">{materiali}</p>{/if}
	{#if dati.significato}<p class="significato">«{dati.significato}»</p>{/if}
	{#each dati.note ?? [] as n}<p class="nota">{n}</p>{/each}

	{#if dati.fonti?.length}
		<p class="fonti">
			{dati.fonti.length > 1 ? 'Fonti' : 'Fonte'}:
			{#each dati.fonti as f, i}{#if i};
				{/if}{@const link = linkSicuro(f.url)}{#if link}<a
						href={link}
						target="_blank"
						rel="noreferrer nofollow">{testoFonte(f)}</a
					>{:else}{testoFonte(f)}{/if}{/each}
		</p>
	{/if}

	<!-- I campi originali dell'import (dati_originali) restano nei dati ma non si mostrano:
		non si possono modificare dall'interfaccia. -->
	{#if avvisi.length}
		<details>
			<summary>Cosa è approssimato nel disegno</summary>
			<ul class="avvisi">
				{#each avvisi as a}<li>{a}</li>{/each}
			</ul>
		</details>
	{/if}
</section>

<style>
	.visuale {
		display: grid;
		grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
		gap: 1rem;
		align-items: center;
	}
	@media (max-width: 700px) {
		.visuale {
			grid-template-columns: 1fr;
		}
	}
	.tre {
		position: relative;
		height: min(65vh, 520px);
		background: #ece9e3;
		border-radius: 10px;
		overflow: hidden;
	}
	.aiuto {
		position: absolute;
		bottom: 0.4rem;
		left: 0;
		right: 0;
		text-align: center;
		font-size: 0.7rem;
		color: #888;
		pointer-events: none;
	}
	.scheda {
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
	}
	h2 {
		margin: 0;
		font-size: 1.05rem;
	}
	.facce {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		align-items: center;
	}
	figure {
		margin: 0;
		text-align: center;
	}
	.fronte {
		width: 100%;
	}
	.retro {
		width: 45%;
		opacity: 0.85;
	}
	.quadrato .fronte,
	.quadrato .retro {
		width: 60%;
	}
	figcaption {
		font-size: 0.72rem;
		color: #999;
	}
	.azioni {
		display: flex;
		gap: 0.4rem;
		align-items: center;
		flex-wrap: wrap;
	}
	.azioni button {
		font: inherit;
		font-size: 0.8rem;
		padding: 0.2rem 0.6rem;
		border: 1px solid #ccc;
		background: #fff;
		border-radius: 5px;
		cursor: pointer;
	}
	.errore-3d {
		font-size: 0.75rem;
		color: #b3261e;
	}
	.et {
		font-size: 0.72rem;
		padding: 0.05rem 0.5rem;
		border-radius: 999px;
		background: #eee;
		color: #555;
	}
	.et.arancio {
		background: #fff1d6;
		color: #8a5408;
	}
	.rivedi {
		margin: 0;
		padding: 0.4rem 0.6rem 0.4rem 1.4rem;
		background: #fff8ea;
		border-radius: 6px;
		font-size: 0.85rem;
		color: #7a4a06;
	}
	.materiali {
		font-size: 0.85rem;
		color: #555;
		margin: 0.4rem 0;
	}
	.significato {
		margin: 0;
		font-style: italic;
		color: #555;
	}
	.nota,
	.fonti {
		margin: 0;
		font-size: 0.85rem;
		color: #555;
	}
	.fonti a {
		color: #2a5db0;
	}
	details summary {
		font-size: 0.85rem;
		color: #666;
		cursor: pointer;
	}
	.avvisi {
		font-size: 0.8rem;
		color: #555;
	}
</style>
