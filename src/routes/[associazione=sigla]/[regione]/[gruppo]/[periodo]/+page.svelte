<script lang="ts">
	import Elimina from '#lib/components/Elimina.svelte';
	import Segui from '#lib/components/Segui.svelte';
	import SchedaFazzolettone from '#lib/components/SchedaFazzolettone.svelte';
	import { percorsoFazzolettone, percorsoGruppo, testoPeriodo } from '#lib/supabase/dati.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const g = $derived(data.gruppo);
	const f = $derived(data.fazzolettone);
	const dati = $derived(data.versione?.dati ?? f.rev.dati);
	const base = $derived(percorsoFazzolettone(g, f));
	// non mentre si guarda una versione passata: si elimina il fazzolettone intero
	const puoEliminare = $derived(data.profilo?.ruolo === 'amministratore' && !data.versione);
</script>

<svelte:head><title>{g.nome} · {testoPeriodo(f)} · Fazzolettoni</title></svelte:head>

<main>
	<p class="briciole">
		<a href="/">Gruppi</a> › <a href={percorsoGruppo(g)}>{g.nome}</a> › {testoPeriodo(f)}
	</p>
	<header>
		<h1>{g.nome} <span>{testoPeriodo(f)}</span></h1>
		<nav>
			{#if data.segueGruppo}<span class="segui-gruppo">✓ Segui già il gruppo</span>
			{:else}{#key f.id}<Segui entita="fazzolettone" id={f.id} segue={data.segue} />{/key}{/if}
			<a class="bottone" href="/editor?fazzolettone={f.id}">Modifica</a>
			<a href="{base}/storico">Storico</a>
			{#if puoEliminare}<a class="elimina" href="#elimina">Elimina</a>{/if}
		</nav>
	</header>
	{#if data.versione}
		<p class="vecchia">
			Stai vedendo una versione del {new Date(data.versione.creata_il).toLocaleString('it-IT')}.
			<a href={base}>Vai alla versione attuale</a> · <a href="{base}/storico">storico</a>
		</p>
	{/if}
	<article>
		<SchedaFazzolettone
			{dati}
			id="fz-{f.id}"
			nomeFile="{g.slug}-{f.slug}"
			associazione={g.associazione}
			didascalia={{
				titolo: g.nome,
				sotto: [
					g.associazione.toUpperCase(),
					g.regione,
					f.data_inizio || f.data_fine ? testoPeriodo(f) : null
				]
					.filter(Boolean)
					.join(' · ')
			}}
		/>
	</article>
	{#if puoEliminare}
		<Elimina
			titolo="Elimina il fazzolettone"
			domanda="Eliminare il fazzolettone di «{g.nome}» ({testoPeriodo(f)})?"
			errore={form?.erroreElimina}
		>
			Per i fazzolettoni inseriti per errore o due volte. Il gruppo e gli altri suoi fazzolettoni
			restano; nello storico delle modifiche resta traccia, con il motivo.
		</Elimina>
	{/if}
</main>

<style>
	main {
		max-width: 900px;
		margin: 0 auto;
		padding: 1.2rem 1.5rem 3rem;
	}
	.briciole {
		font-size: 0.85rem;
		color: #777;
		margin: 0;
	}
	a {
		color: #2a5db0;
		text-decoration: none;
	}
	header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 1rem;
		flex-wrap: wrap;
	}
	h1 span {
		font-weight: normal;
		color: #777;
		font-size: 1rem;
	}
	nav {
		display: flex;
		gap: 0.9rem;
		align-items: center;
	}
	.bottone {
		background: #2a5db0;
		color: #fff;
		padding: 0.3rem 0.8rem;
		border-radius: 6px;
	}
	nav a.elimina {
		color: #b3261e;
	}
	.segui-gruppo {
		color: #666;
		font-size: 0.9rem;
	}
	.vecchia {
		background: #fff1d6;
		color: #7a4a06;
		padding: 0.5rem 0.8rem;
		border-radius: 8px;
		font-size: 0.9rem;
	}
	article {
		background: #fff;
		border: 1px solid #e3e1dc;
		border-radius: 10px;
		padding: 1rem 1.2rem;
	}
</style>
