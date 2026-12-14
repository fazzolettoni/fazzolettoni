/** E-mail dei gruppi dagli elenchi regionali AGESCI e da ScoutWiki (file fuori dal repository). */
import { emailValida } from '../gruppi';

/**
 * Si importano solo le caselle assegnate dall'associazione al gruppo (es.
 * mariano1@lombardia.agesci.it). Quelle su gmail e simili possono essere di una persona: no.
 */
export function emailIstituzionale(testo: string | null | undefined): string | null {
	// due caselle nella stessa cella: non si sa quale sia quella giusta
	const e = (testo ?? '').toLowerCase().replace(/\s+/g, '').replace('@piemnte.', '@piemonte.');
	return emailValida(e) && /@([a-z-]+\.agesci|cngei)\.it$/.test(e) ? e : null;
}

/** Legge un CSV con virgolette e restituisce una riga per oggetto, con i nomi delle colonne. */
export function leggiCsv(testo: string): Record<string, string>[] {
	const righe: string[][] = [[]];
	let campo = '';
	let dentro = false;
	const t = testo.replace(/^﻿/, '');
	for (let i = 0; i < t.length; i++) {
		const c = t[i];
		if (dentro) {
			if (c !== '"') campo += c;
			else if (t[i + 1] === '"') {
				campo += '"';
				i++;
			} else dentro = false;
		} else if (c === '"') dentro = true;
		else if (c === ',' || c === '\n') {
			righe.at(-1)!.push(campo);
			campo = '';
			if (c === '\n') righe.push([]);
		} else if (c !== '\r') campo += c;
	}
	righe.at(-1)!.push(campo);
	const [testa, ...corpo] = righe.filter((r) => r.some(Boolean));
	return corpo.map((r) => Object.fromEntries(testa.map((k, i) => [k, r[i] ?? ''])));
}
