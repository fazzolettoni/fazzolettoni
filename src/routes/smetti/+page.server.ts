import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

// Il link nelle email non spegne da solo: alcuni programmi di posta aprono i link per controllarli
export const load: PageServerLoad = ({ url, setHeaders }) => {
	setHeaders({ 'referrer-policy': 'no-referrer' });
	return { gettone: url.searchParams.get('g') ?? '' };
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		const gettone = String((await request.formData()).get('gettone') ?? '');
		const { data, error } = await locals.supabase.rpc('ferma_riepilogo', { p_gettone: gettone });
		if (error || !data) return fail(400, { errore: true });
		return { fatto: true };
	}
};
