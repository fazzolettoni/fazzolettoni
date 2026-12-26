/** Invio delle email del sito. Senza le variabili SMTP_* non parte niente. */
import nodemailer from 'nodemailer';
import { SMTP_HOST, SMTP_MITTENTE, SMTP_PASSWORD, SMTP_PORT, SMTP_USER } from '$app/env/private';
import { SITO } from '#lib/progetto.ts';

export interface Messaggio {
	a: string;
	rispondiA: string;
	oggetto: string;
	testo: string;
	/** Sempre uguale per lo stesso evento: un doppio invio si riconosce. */
	chiave: string;
	/** Pagina per smettere di ricevere questo tipo di email. */
	smetti?: string;
}

export const postaConfigurata = () => !!SMTP_HOST && !!SMTP_MITTENTE;

/** `inSerie`: tiene aperta la connessione per più messaggi; alla fine va chiamata `chiudi`. */
export function apriPosta(inSerie = false) {
	const porta = Number(SMTP_PORT) || 587;
	const opzioni = {
		host: SMTP_HOST,
		port: porta,
		secure: porta === 465,
		auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASSWORD } : undefined,
		// spesso c'è un utente che aspetta: meglio perdere un'email che bloccare la pagina
		connectionTimeout: 4000,
		greetingTimeout: 4000,
		socketTimeout: 6000
	};
	const posta = inSerie
		? nodemailer.createTransport({ ...opzioni, pool: true, maxConnections: 1 })
		: nodemailer.createTransport(opzioni);
	return {
		async spedisci(m: Messaggio) {
			await posta.sendMail({
				from: { name: 'Archivio Fazzolettoni', address: SMTP_MITTENTE! },
				to: m.a,
				replyTo: m.rispondiA,
				subject: m.oggetto,
				text: m.testo,
				messageId: `<${m.chiave}@${SITO}>`,
				headers: m.smetti ? { 'List-Unsubscribe': `<${m.smetti}>` } : undefined
			});
		},
		chiudi: () => posta.close()
	};
}

/** Niente email degli utenti nei log. */
export const registra = (e: unknown) =>
	console.error('Email non inviata:', (e as { code?: string })?.code ?? 'errore');
