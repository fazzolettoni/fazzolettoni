import { describe, expect, it } from 'vitest';
import { testoRiepilogo, type ModificaSeguita } from './testo-riepilogo';

const m: ModificaSeguita = {
	entita: 'fazzolettone',
	entita_id: 'f1',
	tipo: 'modifica',
	autore: 'utente-a',
	commento: null,
	gruppo: 'Prova 1',
	percorso: '/agesci/sicilia/prova-1/1',
	data_inizio: { anno: 1990 },
	data_fine: null
};

describe('testoRiepilogo', () => {
	it('raccoglie in una voce le modifiche alla stessa pagina', () => {
		const { oggetto, testo } = testoRiepilogo([m, m, { ...m, autore: 'utente-b' }], 'xyz');
		expect(oggetto).toBe('Novità su Prova 1');
		expect(testo).toContain('Prova 1 · fazzolettone, dal 1990\n3 modifiche da utente-a, utente-b');
		expect(testo.match(/\/prova-1\/1\/storico/g)).toHaveLength(1);
		expect(testo).toContain('/smetti?g=xyz');
	});
	it('distingue pagine aggiunte ed eliminate', () => {
		const { oggetto, testo } = testoRiepilogo(
			[
				{ ...m, tipo: 'creazione' },
				{
					...m,
					entita: 'gruppo',
					entita_id: 'g2',
					tipo: 'eliminazione',
					gruppo: 'Prova 2',
					percorso: null
				}
			],
			'xyz'
		);
		expect(oggetto).toBe('Novità su 2 gruppi che segui');
		expect(testo).toContain('aggiunto da utente-a');
		expect(testo).toContain('Prova 2 · gruppo\neliminato da utente-a');
	});
});
