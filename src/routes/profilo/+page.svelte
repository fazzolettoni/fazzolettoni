<script lang="ts">
	import { untrack } from 'svelte';
	import Segui from '#lib/components/Segui.svelte';
	import { supabaseBrowser } from '#lib/supabase/browser.ts';
	import type { PageProps } from './$types';
	let { data, form }: PageProps = $props();

	let riepilogo = $state(untrack(() => data.riepilogo));
	let erroreRiepilogo = $state(false);

	async function cambiaRiepilogo() {
		const { error } = await supabaseBrowser().rpc('imposta_riepilogo', { p_attivo: riepilogo });
		erroreRiepilogo = !!error;
		if (error) riepilogo = !riepilogo;
	}
</script>

<svelte:head><title>Profilo · Fazzolettoni</title></svelte:head>

<main>
	<h1>Il tuo profilo</h1>
	<p>Il nome compare nello storico accanto alle tue modifiche. L'email resta privata.</p>
	<form method="POST">
		<label>
			Nome pubblico
			<input name="nome" value={form?.nome ?? data.profilo?.nome} minlength="2" maxlength="40" />
		</label>
		{#if form?.errore}<p class="errore">{form.errore}</p>{/if}
		{#if form?.salvato}<p class="ok">Salvato.</p>{/if}
		<button>Salva</button>
	</form>

	<h2>Pagine che segui</h2>
	<label class="scelta">
		<input type="checkbox" bind:checked={riepilogo} onchange={cambiaRiepilogo} />
		Mandami un'email quando cambiano, al massimo una al giorno
	</label>
	{#if erroreRiepilogo}<p class="errore">Non sono riuscito a salvare la scelta, riprova.</p>{/if}
	{#if data.pagine.length}
		<ul>
			{#each data.pagine as p (p.id)}
				<li><a href={p.percorso}>{p.titolo}</a><Segui entita={p.entita} id={p.id} segue /></li>
			{/each}
		</ul>
	{:else}
		<p class="nota">
			Nessuna. Segui in automatico i gruppi e i fazzolettoni che crei; per gli altri c'è il pulsante
			«Segui» nella loro pagina.
		</p>
	{/if}

	<p class="nota">Ruolo: {data.profilo?.ruolo}</p>
</main>

<style>
	main {
		max-width: 28rem;
		margin: 3rem auto;
		padding: 0 1rem;
	}
	form {
		display: flex;
		flex-direction: column;
		gap: 0.8rem;
	}
	label {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
		font-size: 0.9rem;
	}
	input[name='nome'] {
		font: inherit;
		padding: 0.5rem;
		border: 1px solid #ccc;
		border-radius: 6px;
	}
	form button {
		font: inherit;
		padding: 0.55rem;
		background: #2a5db0;
		color: #fff;
		border: 0;
		border-radius: 6px;
		cursor: pointer;
	}
	h2 {
		font-size: 1.1rem;
		margin: 2rem 0 0.6rem;
	}
	.scelta {
		flex-direction: row;
		align-items: baseline;
		gap: 0.5rem;
	}
	ul {
		list-style: none;
		padding: 0;
	}
	li {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 1rem;
		padding: 0.5rem 0;
		border-bottom: 1px solid #e3e1dc;
	}
	li a {
		color: #2a5db0;
		text-decoration: none;
	}
	.ok {
		color: #2c7a3f;
		margin: 0;
	}
	.errore {
		color: #b3261e;
		margin: 0;
	}
	.nota {
		color: #777;
		font-size: 0.85rem;
	}
</style>
