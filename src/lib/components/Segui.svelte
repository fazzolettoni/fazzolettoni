<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { supabaseBrowser } from '#lib/supabase/browser.ts';

	/** Segue o smette di seguire una pagina: chi segue riceve il riepilogo via email. */
	let { entita, id, segue }: { entita: 'gruppo' | 'fazzolettone'; id: string; segue: boolean } =
		$props();

	let attivo = $state(untrack(() => segue));
	let attesa = $state(false);
	let errore = $state(false);

	async function cambia() {
		attesa = true;
		errore = false;
		const segui = supabaseBrowser().from('segue');
		const { error } = attivo
			? await segui.delete().eq('entita', entita).eq('entita_id', id)
			: await segui.insert({ entita, entita_id: id });
		attesa = false;
		// 23505: la seguiva già, per esempio da un'altra finestra
		if (error && error.code !== '23505') errore = true;
		else attivo = !attivo;
	}
</script>

{#if page.data.profilo}
	<button
		type="button"
		aria-pressed={attivo}
		disabled={attesa}
		title={attivo
			? 'Ricevi un riepilogo via email quando cambia. Premi per smettere'
			: 'Ricevi un riepilogo via email quando cambia, al massimo una volta al giorno'}
		onclick={cambia}>{errore ? 'Non riuscito, riprova' : attivo ? '✓ Segui già' : 'Segui'}</button
	>
{:else}
	<a href="/accedi?poi={encodeURIComponent(page.url.pathname)}">Segui</a>
{/if}

<style>
	button,
	a {
		font: inherit;
		font-size: 0.9rem;
		white-space: nowrap;
		padding: 0.25rem 0.7rem;
		border: 1px solid #2a5db0;
		border-radius: 6px;
		background: none;
		color: #2a5db0;
		text-decoration: none;
		cursor: pointer;
	}
	button[aria-pressed='true'] {
		border-color: #cfccc5;
		color: #666;
	}
</style>
