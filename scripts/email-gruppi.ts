/**
 * Aggiunge l'e-mail ai gruppi già presenti, dagli elenchi nella cartella dati (agesci-gruppi/ e
 * scoutwiki/). Solo caselle dell'associazione, solo dove il campo è vuoto (completa_gruppo).
 *
 *   npx tsx --env-file=.env.local scripts/email-gruppi.ts <cartella dati>            # prova
 *   npx tsx --env-file=.env.local scripts/email-gruppi.ts <cartella dati> --scrivi   # scrive
 */
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { emailIstituzionale, leggiCsv } from '../src/lib/import/email';
import { chiaveNome } from '../src/lib/import/indirizzi';

const cartella = process.argv.slice(2).find((a) => !a.startsWith('--'));
const scrivi = process.argv.includes('--scrivi');
if (!cartella) {
	console.error('Uso: scripts/email-gruppi.ts <cartella dati> [--scrivi]');
	process.exit(1);
}
const db = createClient(process.env.PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
	auth: { persistSession: false }
});

const chiave = (ass: string, regione: string, nome: string) =>
	[ass.toLowerCase(), chiaveNome(regione), chiaveNome(nome)].join('|');
const trovate = new Map<string, { email: string; fonte: string; nota: string }>();
function aggiungi(k: string, testo: string, fonte: string, nota: string) {
	const email = emailIstituzionale(testo);
	if (email && !trovate.has(k)) trovate.set(k, { email, fonte, nota });
}
// prima gli elenchi regionali, poi ScoutWiki per quelli che mancano
for (const r of leggiCsv(readFileSync(`${cartella}/agesci-gruppi/gruppi.csv`, 'utf8')))
	aggiungi(
		chiave('agesci', r.regione, r.gruppo),
		r.email,
		`Elenco gruppi AGESCI ${r.regione}`,
		r.fonte
	);
const wiki: Record<string, string>[] = JSON.parse(
	readFileSync(`${cartella}/scoutwiki/gruppi.json`, 'utf8')
);
for (const r of wiki)
	aggiungi(
		chiave(r.associazione, r.regione, r.nome),
		r.email,
		'ScoutWiki (it.scoutwiki.org)',
		r.url
	);

console.log(
	`${process.env.PUBLIC_SUPABASE_URL} · ${scrivi ? 'SCRITTURA' : 'prova (aggiungi --scrivi)'}`
);
type Riga = {
	id: string;
	nome: string;
	associazione: string;
	regione: string;
	rev: { dati: { email?: string | null } } | null;
};
const gruppi: Riga[] = [];
for (let da = 0; ; da += 1000) {
	const { data, error } = await db
		.from('gruppi')
		.select('id, nome, associazione, regione, rev:revisione_corrente(dati)')
		.order('id')
		.range(da, da + 999);
	if (error) throw error;
	gruppi.push(...(data as unknown as Riga[]));
	if (data.length < 1000) break;
}
let presenti = 0;
let aggiunte = 0;
for (const g of gruppi) {
	if (g.rev?.dati.email) {
		presenti++;
		continue;
	}
	const t = trovate.get(chiave(g.associazione, g.regione, g.nome));
	if (!t) continue;
	if (scrivi) {
		const { error } = await db.rpc('completa_gruppo', {
			p_id: g.id,
			p_aggiunte: { email: t.email },
			p_fonte: t.fonte,
			p_commento: `E-mail del gruppo da ${t.nota}`
		});
		if (error) {
			console.error(`  ${g.nome}: ${error.message}`);
			continue;
		}
	}
	aggiunte++;
	console.log(`  ${g.nome} (${g.associazione}): ${t.email} · ${t.fonte}`);
}
console.log(
	`\n${gruppi.length} gruppi · ${presenti} con e-mail · ${aggiunte} ${scrivi ? 'aggiunte' : 'da aggiungere'} · ${gruppi.length - presenti - aggiunte} senza`
);
