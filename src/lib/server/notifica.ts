/**
 * Email al progetto quando un utente crea un gruppo o un fazzolettone.
 * Senza le variabili SMTP_* non parte niente. Non solleva mai errori: il salvataggio è già
 * avvenuto e non deve dipendere dall'invio.
 */
import nodemailer from 'nodemailer';
import type { RequestEvent } from '@sveltejs/kit';
import { SMTP_HOST, SMTP_MITTENTE, SMTP_PASSWORD, SMTP_PORT, SMTP_USER } from '$app/env/private';
import { EMAIL, SITO } from '#lib/progetto.ts';
import {
	caricaGruppoPerId,
	percorsoFazzolettone,
	percorsoGruppo,
	testoPeriodo
} from '#lib/supabase/dati.ts';
import { testoNotifica } from './testo-notifica.ts';

/** Oltre questo tempo dalla creazione non si notifica più: evita richieste ripetute a mano. */
const MASSIMO_MS = 5 * 60 * 1000;

export async function notificaCreazione(
	{ locals, url }: Pick<RequestEvent, 'locals' | 'url'>,
	entita: 'gruppo' | 'fazzolettone',
	id: string
): Promise<void> {
	const { supabase: db, utente, profilo } = locals;
	if (!SMTP_HOST || !SMTP_MITTENTE || !utente?.email || !profilo) return;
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
		const porta = Number(SMTP_PORT) || 587;
		const posta = nodemailer.createTransport({
			host: SMTP_HOST,
			port: porta,
			secure: porta === 465,
			auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASSWORD } : undefined,
			// chi salva aspetta l'invio: meglio perdere una notifica che bloccare la pagina
			connectionTimeout: 4000,
			greetingTimeout: 4000,
			socketTimeout: 6000
		});
		await posta.sendMail({
			from: { name: 'Archivio Fazzolettoni', address: SMTP_MITTENTE },
			to: EMAIL,
			replyTo: utente.email,
			subject: oggetto,
			text: testo,
			// sempre uguale per la stessa creazione: un doppio invio si riconosce
			messageId: `<creazione-${rev.id}@${SITO}>`
		});
	} catch (e) {
		// niente email degli utenti nei log
		console.error('Notifica non inviata:', (e as { code?: string })?.code ?? 'errore');
	}
}
