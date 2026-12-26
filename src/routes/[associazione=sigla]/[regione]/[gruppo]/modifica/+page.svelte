<script lang="ts">
	import Elimina from '#lib/components/Elimina.svelte';
	import ModuloGruppo from '#lib/components/ModuloGruppo.svelte';
	import { percorsoGruppo } from '#lib/supabase/dati.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const g = $derived(data.gruppo);
	const quanti = $derived(g.fazzolettoni?.length ?? 0);
	const domanda = $derived(
		`Eliminare «${g.nome}»` +
			(quanti
				? ` e ${quanti === 1 ? 'il suo fazzolettone' : `i suoi ${quanti} fazzolettoni`}`
				: '') +
			'?'
	);
</script>

<svelte:head><title>Modifica · {g.nome} · Fazzolettoni</title></svelte:head>

<main>
	<p class="briciole"><a href={percorsoGruppo(g)}>← {g.nome}</a></p>
	<h1>Modifica gruppo</h1>
	<ModuloGruppo
		dati={g.rev?.dati ?? g}
		associazioni={data.associazioni}
		associazione={g.associazione}
		errore={form?.errore}
		testoBottone="Salva"
		azione="?/salva"
	/>

	{#if data.profilo?.ruolo === 'amministratore'}
		<Elimina titolo="Elimina il gruppo" {domanda} errore={form?.erroreElimina}>
			Per i gruppi inseriti per errore o due volte. Si cancellano anche
			{quanti === 0
				? 'i suoi fazzolettoni (questo non ne ha)'
				: quanti === 1
					? 'il suo fazzolettone'
					: `i suoi ${quanti} fazzolettoni`}. Il nome e l'indirizzo tornano liberi; nello storico
			delle modifiche resta traccia, con il motivo.
		</Elimina>
	{/if}
</main>

<style>
	main {
		max-width: 36rem;
		margin: 0 auto;
		padding: 1.2rem 1.5rem 3rem;
	}
	.briciole a {
		color: #2a5db0;
		text-decoration: none;
		font-size: 0.9rem;
	}
</style>
