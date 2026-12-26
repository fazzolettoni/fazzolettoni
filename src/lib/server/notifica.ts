/**
 * Email al progetto quando qualcuno si iscrive o crea un gruppo o un fazzolettone, e benvenuto
 * a chi si iscrive.
 * Senza le variabili SMTP_* non parte niente. Non solleva mai errori: l'accesso o il salvataggio
 * sono già avvenuti e non devono dipendere dall'invio.
 */
import type { RequestEvent } from '@sveltejs/kit';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { EMAIL } from '#lib/progetto.ts';
import {
	caricaGruppoPerId,
	percorsoFazzolettone,
	percorsoGruppo,
	testoPeriodo
} from '#lib/supabase/dati.ts';
import { apriPosta, postaConfigurata, registra, type Messaggio } from './posta.ts';
import { testoBenvenuto, testoIscrizione, testoNotifica } from './testo-notifica.ts';

/** Oltre questo tempo dalla creazione non si notifica più: evita richieste ripetute a mano. */
const MASSIMO_MS = 5 * 60 * 1000;

/** Chi si è registrato prima non è una novità: al prossimo accesso non si notifica. */
const ISCRIZIONI_DAL = Date.parse('2026-12-26T00:00:00Z');

const spedisci = (m: Messaggio) => apriPosta().spedisci(m);

/**
 * Da chiamare a ogni accesso: al primo manda il benvenuto all'utente e la notifica al progetto.
 * Cosa è già partito resta scritto nei metadati dell'utente, solo a invio riuscito: se la posta
 * non va, si riprova all'accesso dopo.
 */
export async function primoAccesso(db: SupabaseClient, utente: User): Promise<void> {
	const email = utente.email;
	if (!postaConfigurata() || !email || Date.parse(utente.created_at) < ISCRIZIONI_DAL) return;
	const fatti = utente.user_metadata ?? {};
	const nuovi: Record<string, true> = {};
	const una = async (nome: string, invia: () => Promise<void>) => {
		if (fatti[nome]) return;
		try {
			await invia();
			nuovi[nome] = true;
		} catch (e) {
			registra(e);
		}
	};
	// insieme, per non far aspettare due volte
	await Promise.all([
		una('benvenuto_inviato', () =>
			spedisci({
				a: email,
				rispondiA: EMAIL,
				...testoBenvenuto(),
				chiave: `benvenuto-${utente.id}`
			})
		),
		una('iscrizione_notificata', async () => {
			const { data: profilo } = await db
				.from('profili')
				.select('nome')
				.eq('id', utente.id)
				.maybeSingle();
			await spedisci({
				a: EMAIL,
				rispondiA: email,
				...testoIscrizione({ nome: profilo?.nome ?? 'senza nome', email }),
				chiave: `iscrizione-${utente.id}`
			});
		})
	]);
	if (!Object.keys(nuovi).length) return;
	try {
		const { error } = await db.auth.updateUser({ data: nuovi });
		if (error) throw error;
	} catch (e) {
		registra(e);
	}
}

export async function notificaCreazione(
	{ locals, url }: Pick<RequestEvent, 'locals' | 'url'>,
	entita: 'gruppo' | 'fazzolettone',
	id: string
): Promise<void> {
	const { supabase: db, utente, profilo } = locals;
	if (!postaConfigurata() || !utente?.email || !profilo) return;
	if (profilo.ruolo === 'amministratore') return;
	try {
		// solo creazioni vere, appena fatte da chi chiede la notifica
		const { data: rev } = await db
			.from('revisioni')
			.select('id, commento')
			.eq('entita', entita)
			.eq('entita_id', id)
			.eq('tipo', 'creazione')
			.eq('autore', utente.id)
			.gt('creata_il', new Date(Date.now() - MASSIMO_MS).toISOString())
			.maybeSingle();
		if (!rev) return;

		let idGruppo = id;
		if (entita === 'fazzolettone') {
			const { data: f } = await db
				.from('fazzolettoni')
				.select('gruppo_id')
				.eq('id', id)
				.maybeSingle();
			if (!f) return;
			idGruppo = f.gruppo_id;
		}
		const g = await caricaGruppoPerId(db, idGruppo);
		if (!g) return;
		const f = g.fazzolettoni.find((x) => x.id === id);

		const { oggetto, testo } = testoNotifica({
			entita,
			gruppo: g.nome,
			dove: `${g.associazione.toUpperCase()} · ${g.regione}`,
			periodo: f ? testoPeriodo(f) : null,
			autore: profilo.nome,
			email: utente.email,
			commento: rev.commento,
			link: url.origin + (f ? percorsoFazzolettone(g, f) : percorsoGruppo(g))
		});
		await spedisci({
			a: EMAIL,
			rispondiA: utente.email,
			oggetto,
			testo,
			chiave: `creazione-${rev.id}`
		});
	} catch (e) {
		registra(e);
	}
}
