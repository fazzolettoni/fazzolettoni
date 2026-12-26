import { SITO } from '#lib/progetto.ts';
import { testoPeriodo } from '#lib/supabase/dati.ts';
import type { DataParziale, Revisione } from '#lib/supabase/tipi.ts';

export interface ModificaSeguita {
	entita: Revisione['entita'];
	entita_id: string;
	tipo: Revisione['tipo'];
	autore: string | null;
	commento: string | null;
	gruppo: string | null;
	/** Null se la pagina non c'è più. */
	percorso: string | null;
	data_inizio: DataParziale | null;
	data_fine: DataParziale | null;
}

const unaRiga = (t: string) => t.replace(/\s+/g, ' ').trim();

/** Una voce per pagina: chi salva più volte di fila non deve riempire l'email. */
export function testoRiepilogo(
	modifiche: ModificaSeguita[],
	gettone: string
): { oggetto: string; testo: string; smetti: string } {
	const pagine = new Map<string, ModificaSeguita[]>();
	for (const m of modifiche) pagine.set(m.entita_id, [...(pagine.get(m.entita_id) ?? []), m]);

	const voci = [...pagine.values()].map((mm) => {
		const ultima = mm.at(-1)!;
		const nome = unaRiga(ultima.gruppo ?? 'Pagina eliminata');
		const titolo =
			ultima.entita === 'gruppo'
				? `${nome} · gruppo`
				: `${nome} · fazzolettone${ultima.percorso ? `, ${testoPeriodo(ultima)}` : ''}`;
		const autori = [...new Set(mm.map((m) => unaRiga(m.autore ?? 'sconosciuto')))].join(', ');
		const cosa = mm.some((m) => m.tipo === 'eliminazione')
			? 'eliminato'
			: mm.some((m) => m.tipo === 'creazione')
				? 'aggiunto'
				: mm.length === 1
					? '1 modifica'
					: `${mm.length} modifiche`;
		const commenti = [...new Set(mm.map((m) => unaRiga(m.commento ?? '')).filter(Boolean))];
		return {
			nome,
			testo: [
				titolo,
				`${cosa} da ${autori}`,
				...commenti.map((c) => `«${c}»`),
				...(ultima.percorso ? [`https://${SITO}${ultima.percorso}/storico`] : [])
			].join('\n')
		};
	});

	const nomi = [...new Set(voci.map((v) => v.nome))];
	const smetti = `https://${SITO}/smetti?g=${gettone}`;
	return {
		oggetto:
			nomi.length === 1 ? `Novità su ${nomi[0]}` : `Novità su ${nomi.length} gruppi che segui`,
		testo: [
			'Ciao, ecco cosa è cambiato nelle pagine che segui.',
			...voci.map((v) => v.testo),
			`Scegli cosa seguire: https://${SITO}/profilo\nSmetti di ricevere il riepilogo: ${smetti}`
		].join('\n\n'),
		smetti
	};
}
