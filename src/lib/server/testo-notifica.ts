import { EMAIL, GUIDA } from '#lib/progetto.ts';

export interface DatiNotifica {
	entita: 'gruppo' | 'fazzolettone';
	gruppo: string;
	/** Es. "AGESCI · Sicilia". */
	dove: string;
	periodo: string | null;
	autore: string;
	email: string;
	commento: string | null;
	link: string;
}

export function testoNotifica(d: DatiNotifica): { oggetto: string; testo: string } {
	const nome = d.gruppo.replace(/\s+/g, ' ').trim();
	const cosa = d.entita === 'gruppo' ? 'Nuovo gruppo' : 'Nuovo fazzolettone';
	const righe = [
		`${cosa}: ${nome} (${d.dove})`,
		d.periodo && `In uso: ${d.periodo}`,
		d.commento && `Commento: ${d.commento}`,
		d.link,
		'',
		`Aggiunto da: ${d.autore}`,
		`Email: ${d.email}`,
		'',
		"Rispondendo a questa email scrivi direttamente all'autore."
	];
	return { oggetto: `${cosa}: ${nome}`, testo: righe.filter((r) => r !== null).join('\n') };
}

export function testoIscrizione(d: { nome: string; email: string }): {
	oggetto: string;
	testo: string;
} {
	return {
		oggetto: `Nuovo iscritto: ${d.nome}`,
		testo: [
			"Si è iscritto un nuovo utente all'archivio.",
			'',
			`Nome: ${d.nome}`,
			`Email: ${d.email}`,
			'',
			'Rispondendo a questa email scrivi direttamente a questa persona.'
		].join('\n')
	};
}

/** Mandata a chi si iscrive, al primo accesso. */
export function testoBenvenuto(): { oggetto: string; testo: string } {
	return {
		oggetto: "Benvenuto nell'Archivio Fazzolettoni",
		testo: `Ciao, grazie per esserti iscritto!

L'archivio raccoglie i fazzolettoni dei gruppi scout italiani, e cresce con chi li conosce. La piattaforma è open source e i dati caricati liberamente riutilizzabili con licenza CC-BY.

Puoi cominciare dal tuo gruppo: cercalo e, se manca, aggiungilo. Qui una piccola guida su come aggiungere gruppi e fazzolettoni:
${GUIDA}

Se il tuo gruppo c'è già, puoi aggiungere link, email e date. Per i fazzolettoni, controlla dimensioni, materiali e colori delle fettucce, che potrebbero essere stati lasciati vuoti.

Per qualunque domanda o suggerimento scrivi pure a questo indirizzo: ${EMAIL}
`
	};
}
