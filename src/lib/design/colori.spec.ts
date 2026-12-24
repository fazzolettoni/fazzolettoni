import { describe, expect, it } from 'vitest';
import { leggiHex } from './colori';

describe('leggiHex', () => {
	it('accetta il codice con o senza #, maiuscolo o breve', () => {
		expect(leggiHex('#1d3f8f')).toBe('#1d3f8f');
		expect(leggiHex(' 1D3F8F ')).toBe('#1d3f8f');
		expect(leggiHex('#abc')).toBe('#aabbcc');
	});

	it('rifiuta quello che non è un colore', () => {
		for (const t of ['', '#', 'blu', '#12345', '#1d3f8f00']) expect(leggiHex(t)).toBeNull();
	});
});
