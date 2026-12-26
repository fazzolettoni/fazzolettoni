import type { RequestEvent } from '@sveltejs/kit';
import { percorsoFazzolettone, percorsoGruppo, testoPeriodo } from '#lib/supabase/dati.ts';
import type { Fazzolettone, Gruppo } from '#lib/supabase/tipi.ts';

type Locals = RequestEvent['locals'];
type Entita = 'gruppo' | 'fazzolettone';

/** Tra queste pagine, quelle che l'utente segue (id). Vuoto per chi non ha fatto l'accesso. */
export async function seguite({ supabase, utente }: Locals, id: string[]): Promise<string[]> {
	if (!utente) return [];
	const { data } = await supabase.from('segue').select('entita_id').in('entita_id', id);
	return (data ?? []).map((r) => r.entita_id);
}

export interface PaginaSeguita {
	entita: Entita;
	id: string;
	titolo: string;
	percorso: string;
}

/** Tutte le pagine seguite, in ordine alfabetico. Quelle eliminate non compaiono. */
export async function pagineSeguite({ supabase }: Locals): Promise<PaginaSeguita[]> {
	const { data } = await supabase.from('segue').select('entita, entita_id');
	const di = (e: Entita) => (data ?? []).filter((r) => r.entita === e).map((r) => r.entita_id);
	const [gg, ff] = await Promise.all([
		supabase
			.from('gruppi')
			.select('id, nome, associazione, regione_slug, slug')
			.in('id', di('gruppo')),
		supabase
			.from('fazzolettoni')
			.select(
				'id, slug, data_inizio, data_fine, gruppo:gruppo_id(nome, associazione, regione_slug, slug)'
			)
			.in('id', di('fazzolettone'))
	]);
	const pagine: PaginaSeguita[] = [
		...(gg.data ?? []).map((g) => ({
			entita: 'gruppo' as const,
			id: g.id,
			titolo: g.nome,
			percorso: percorsoGruppo(g)
		})),
		...(ff.data ?? []).map((f) => {
			const g = f.gruppo as unknown as Gruppo;
			return {
				entita: 'fazzolettone' as const,
				id: f.id,
				titolo: `${g.nome} · fazzolettone, ${testoPeriodo(f as unknown as Fazzolettone)}`,
				percorso: percorsoFazzolettone(g, f)
			};
		})
	];
	return pagine.sort((a, b) => a.titolo.localeCompare(b.titolo, 'it', { numeric: true }));
}
