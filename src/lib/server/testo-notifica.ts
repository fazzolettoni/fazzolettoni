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
