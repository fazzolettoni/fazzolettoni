import { describe, expect, it } from 'vitest';
import { testoNotifica, type DatiNotifica } from './testo-notifica';

const dati: DatiNotifica = {
	entita: 'fazzolettone',
	gruppo: 'Prova 1',
	dove: 'AGESCI · Sicilia',
	periodo: 'dal 1990',
	autore: 'utente-abc123',
	email: 'autore@example.com',
	commento: null,
	link: 'https://example.com/agesci/sicilia/prova-1/1990'
};

describe('testoNotifica', () => {
	it('riporta gruppo, link ed email di chi ha aggiunto', () => {
		const { oggetto, testo } = testoNotifica(dati);
		expect(oggetto).toBe('Nuovo fazzolettone: Prova 1');
		expect(testo).toContain(dati.link);
		expect(testo).toContain('Email: autore@example.com');
		expect(testo).not.toContain('Commento');
	});
	it("tiene l'oggetto su una riga sola", () => {
		const { oggetto } = testoNotifica({ ...dati, entita: 'gruppo', gruppo: 'Prova\r\nBcc: x 1' });
		expect(oggetto).toBe('Nuovo gruppo: Prova Bcc: x 1');
	});
});
