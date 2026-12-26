<script lang="ts">
	import type { PageProps } from './$types';
	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Riepilogo via email · Fazzolettoni</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main>
	<h1>Riepilogo via email</h1>
	{#if form && 'fatto' in form}
		<p>
			Fatto: non riceverai più il riepilogo delle pagine che segui. Se cambi idea lo riaccendi dal
			<a href="/profilo">profilo</a>.
		</p>
	{:else}
		<p>Vuoi smettere di ricevere il riepilogo delle pagine che segui?</p>
		{#if form}<p class="errore">
				Il link non è valido. Puoi spegnere il riepilogo dal <a href="/profilo">profilo</a>.
			</p>{/if}
		<form method="POST" action="/smetti">
			<input type="hidden" name="gettone" value={data.gettone} />
			<button>Smetti di mandarmelo</button>
		</form>
	{/if}
</main>

<style>
	main {
		max-width: 28rem;
		margin: 3rem auto;
		padding: 0 1rem;
	}
	button {
		font: inherit;
		padding: 0.55rem 1rem;
		background: #2a5db0;
		color: #fff;
		border: 0;
		border-radius: 6px;
		cursor: pointer;
	}
	a {
		color: #2a5db0;
	}
	.errore {
		color: #b3261e;
	}
</style>
