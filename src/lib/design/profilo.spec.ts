import { describe, expect, it } from 'vitest';
import { profiloDi } from './schema';

describe('profilo delle fettucce', () => {
	it('usa quello indicato', () => {
		expect(profiloDi({ profilo: 'piatta', materiale: 'lana' })).toBe('piatta');
		expect(profiloDi({ profilo: 'tubolare', materiale: 'cotone' })).toBe('tubolare');
	});
	it('se manca lo deduce dal tessuto', () => {
		expect(profiloDi({ materiale: 'lana' })).toBe('tubolare');
		expect(profiloDi({ materiale: 'nylon', profilo: null })).toBe('tubolare');
		expect(profiloDi({ materiale: 'raso' })).toBe('piatta');
		expect(profiloDi({})).toBe('piatta');
	});
});
