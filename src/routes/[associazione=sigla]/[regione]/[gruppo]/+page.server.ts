import { error, redirect } from '@sveltejs/kit';
import { attuali, caricaGruppo, redirectStorico } from '#lib/supabase/dati.ts';
import { seguite } from '#lib/server/segue.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	const g = await caricaGruppo(locals.supabase, params.associazione, params.regione, params.gruppo);
	if (!g) {
		const nuovo = await redirectStorico(
			locals.supabase,
			`${params.associazione}/${params.regione}/${params.gruppo}`
		);
		if (nuovo) redirect(301, nuovo);
		error(404, 'Gruppo non trovato');
	}
	const inUso = new Set(attuali(g.fazzolettoni).map((f) => f.id));
	const segue = (await seguite(locals, [g.id])).length > 0;
	return { gruppo: g, inUso: [...inUso], segue };
};
