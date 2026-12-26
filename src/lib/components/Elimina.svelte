<!-- Riquadro per eliminare una pagina, con motivo e conferma. Da mostrare solo agli amministratori:
     il permesso vero lo controlla il database. Invia all'azione "elimina" della pagina. -->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		titolo,
		domanda,
		errore,
		children
	}: {
		/** Titolo e testo del pulsante, es. «Elimina il gruppo». */
		titolo: string;
		/** Domanda di conferma. */
		domanda: string;
		errore?: string;
		children: Snippet;
	} = $props();

	function conferma(e: SubmitEvent) {
		if (!confirm(`${domanda} La pagina sparisce dal sito; nello storico resta traccia.`))
			e.preventDefault();
	}
</script>

<form id="elimina" method="POST" action="?/elimina" onsubmit={conferma}>
	<h2>{titolo}</h2>
	<p>{@render children()}</p>
	<label>
		Motivo
		<input name="motivo" required placeholder="es. inserito due volte" />
	</label>
	{#if errore}<p class="errore">{errore}</p>{/if}
	<button>{titolo}</button>
</form>

<style>
	form {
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
	h2 {
		font-size: 1rem;
		margin: 0;
		color: #8a1f1f;
	}
	p {
		margin: 0;
		color: #555;
	}
	label {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
	}
	input {
		font: inherit;
		padding: 0.35rem 0.5rem;
		border: 1px solid #ccc;
		border-radius: 5px;
	}
	button {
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
</style>
