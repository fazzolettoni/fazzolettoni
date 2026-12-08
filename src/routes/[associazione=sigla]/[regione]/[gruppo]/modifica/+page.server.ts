import { error, fail, redirect } from '@sveltejs/kit';
import { caricaGruppo } from '#lib/supabase/dati.ts';
import { salvaGruppo } from '#lib/server/gruppo.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	if (!locals.utente) redirect(303, `/accedi?poi=${encodeURIComponent(url.pathname)}`);
	const g = await caricaGruppo(locals.supabase, params.associazione, params.regione, params.gruppo);
	if (!g) error(404, 'Gruppo non trovato');
	const { data } = await locals.supabase.from('associazioni').select('sigla, nome').order('sigla');
	return { gruppo: g, associazioni: data ?? [] };
};

export const actions: Actions = {
	elimina: async ({ params, locals, request }) => {
		if (locals.profilo?.ruolo !== 'amministratore') error(403, 'Solo gli amministratori');
		const g = await caricaGruppo(
			locals.supabase,
			params.associazione,
			params.regione,
			params.gruppo
		);
		if (!g) error(404, 'Gruppo non trovato');
		const motivo = String((await request.formData()).get('motivo') ?? '').trim();
		const { error: e } = await locals.supabase.rpc('elimina_gruppo', {
			p_id: g.id,
			p_motivo: motivo
		});
		if (e) return fail(400, { erroreElimina: e.message });
		redirect(303, '/');
	},
	salva: async (event) => {
		const { params, locals } = event;
		const g = await caricaGruppo(
			locals.supabase,
			params.associazione,
			params.regione,
			params.gruppo
		);
		if (!g) error(404, 'Gruppo non trovato');
		// l'associazione arriva dal modulo: si può cambiare
		return salvaGruppo(event, g.id, null);
	}
};
