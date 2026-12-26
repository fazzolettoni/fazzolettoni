import { fail, redirect } from '@sveltejs/kit';
import { pagineSeguite } from '#lib/server/segue.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.utente) redirect(303, '/accedi?poi=/profilo');
	const [pagine, { data }] = await Promise.all([
		pagineSeguite(locals),
		locals.supabase.from('riepiloghi').select('attivo').maybeSingle()
	]);
	return { pagine, riepilogo: data?.attivo ?? true };
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		const nome = String((await request.formData()).get('nome') ?? '');
		const { error } = await locals.supabase.rpc('cambia_nome', { p_nome: nome });
		if (error) return fail(400, { errore: error.message, nome });
		return { salvato: true };
	}
};
