<script lang="ts">
	import ModuloGruppo from '#lib/components/ModuloGruppo.svelte';
	import { percorsoGruppo } from '#lib/supabase/dati.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const g = $derived(data.gruppo);
	const quanti = $derived(g.fazzolettoni?.length ?? 0);

	function conferma(e: SubmitEvent) {
		const testo =
			`Eliminare «${g.nome}»` +
			(quanti
				? ` e ${quanti === 1 ? 'il suo fazzolettone' : `i suoi ${quanti} fazzolettoni`}`
				: '') +
			'? La pagina sparisce dal sito; nello storico resta traccia.';
		if (!confirm(testo)) e.preventDefault();
	}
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
		<form class="elimina" method="POST" action="?/elimina" onsubmit={conferma}>
			<h2>Elimina il gruppo</h2>
			<p>
				Per i gruppi inseriti per errore o due volte. Si cancellano anche
				{quanti === 0
					? 'i suoi fazzolettoni (questo non ne ha)'
					: quanti === 1
						? 'il suo fazzolettone'
						: `i suoi ${quanti} fazzolettoni`}. Il nome e l'indirizzo tornano liberi; nello storico
				delle modifiche resta traccia, con il motivo.
			</p>
			<label>
				Motivo
				<input name="motivo" required placeholder="es. inserito due volte" />
			</label>
			{#if form?.erroreElimina}<p class="errore">{form.erroreElimina}</p>{/if}
			<button>Elimina il gruppo</button>
		</form>
	{/if}
</main>

<style>
	main {
		max-width: 36rem;
		margin: 0 auto;
		padding: 1.2rem 1.5rem 3rem;
	}
	.elimina {
		margin-top: 3rem;
		padding: 1rem 1.2rem;
		border: 1px solid #e3b4b4;
		border-radius: 8px;
		background: #fdf5f5;
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
		font-size: 0.9rem;
	}
	.elimina h2 {
		font-size: 1rem;
		margin: 0;
		color: #8a1f1f;
	}
	.elimina p {
		margin: 0;
		color: #555;
	}
	.elimina label {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
	}
	.elimina input {
		font: inherit;
		padding: 0.35rem 0.5rem;
		border: 1px solid #ccc;
		border-radius: 5px;
	}
	.elimina button {
		align-self: flex-start;
		font: inherit;
		padding: 0.35rem 0.9rem;
		border: 0;
		border-radius: 6px;
		background: #b3261e;
		color: #fff;
		cursor: pointer;
	}
	.errore {
		color: #b3261e;
	}
	.briciole a {
		color: #2a5db0;
		text-decoration: none;
		font-size: 0.9rem;
	}
</style>
