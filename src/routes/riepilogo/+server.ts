/**
 * Riepilogo giornaliero delle pagine seguite. Lo chiama Vercel (vedi vercel.json) con
 * CRON_SECRET; senza quella variabile e la chiave di servizio non fa niente.
 */
import { createClient } from '@supabase/supabase-js';
import { timingSafeEqual } from 'node:crypto';
import { CRON_SECRET, SUPABASE_SERVICE_ROLE_KEY } from '$app/env/private';
import { PUBLIC_SUPABASE_URL } from '$app/env/public';
import { EMAIL } from '#lib/progetto.ts';
import { apriPosta, postaConfigurata, registra } from '#lib/server/posta.ts';
import { testoRiepilogo, type ModificaSeguita } from '#lib/server/testo-riepilogo.ts';
import type { RequestHandler } from './$types';

export const config = { maxDuration: 60 };
/** Ci si ferma prima del limite: chi resta fuori riceve tutto il giorno dopo. */
const TEMPO_MS = 45_000;

interface Riga {
	utente: string;
	email: string;
	gettone: string;
	fino: number;
	modifiche: ModificaSeguita[];
}

function autorizzata(request: Request) {
	if (!CRON_SECRET) return false;
	const atteso = Buffer.from(`Bearer ${CRON_SECRET}`);
	const dato = Buffer.from(request.headers.get('authorization') ?? '');
	return atteso.length === dato.length && timingSafeEqual(atteso, dato);
}

export const GET: RequestHandler = async ({ request }) => {
	if (!autorizzata(request)) return new Response('Accesso riservato', { status: 401 });
	if (!SUPABASE_SERVICE_ROLE_KEY || !postaConfigurata())
		return new Response('Mancano SUPABASE_SERVICE_ROLE_KEY o SMTP_*', { status: 503 });

	const inizio = Date.now();
	const db = createClient(PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
		auth: { persistSession: false }
	});
	const { data, error } = await db.rpc('riepiloghi_da_inviare');
	if (error) {
		console.error('Riepilogo:', error.code, error.message);
		return new Response('Errore nel leggere le modifiche', { status: 500 });
	}
	const righe = (data ?? []) as Riga[];
	const posta = apriPosta(true);
	let inviati = 0;
	let falliti = 0;
	for (const r of righe) {
		if (Date.now() - inizio > TEMPO_MS) break;
		try {
			await posta.spedisci({
				a: r.email,
				rispondiA: EMAIL,
				...testoRiepilogo(r.modifiche, r.gettone),
				chiave: `riepilogo-${r.utente}-${r.fino}`
			});
			// subito dopo ogni invio: se il giro si interrompe, nessuno riceve due volte
			const { error: e } = await db.rpc('segna_riepilogo', { p_utente: r.utente, p_fino: r.fino });
			if (e) throw e;
			inviati++;
		} catch (e) {
			registra(e);
			falliti++;
		}
	}
	posta.chiudi();
	return Response.json(
		{ inviati, falliti, rimandati: righe.length - inviati - falliti },
		{ status: falliti ? 500 : 200 }
	);
};
