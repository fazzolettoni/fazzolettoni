import { describe, expect, it } from 'vitest';
import { emailIstituzionale, leggiCsv } from './email';

describe('e-mail dei gruppi', () => {
	it('accetta solo le caselle date dall’associazione', () => {
		expect(emailIstituzionale('Mariano1@lombardia.agesci.it')).toBe('mariano1@lombardia.agesci.it');
		expect(emailIstituzionale('baranzate1@lombardia.agesci .it')).toBe(
			'baranzate1@lombardia.agesci.it'
		);
		expect(emailIstituzionale('catania@cngei.it')).toBe('catania@cngei.it');
		for (const e of [
			'scout.1@gmail.com',
			'a@finto-agesci.it',
			'a1@piemonte.agesci.it; b1@piemonte.agesci.it',
			'',
			undefined
		])
			expect(emailIstituzionale(e)).toBeNull();
	});

	it('legge il CSV con virgole e virgolette', () => {
		expect(leggiCsv('a,b\r\n"x, ""y""",2\n')).toEqual([{ a: 'x, "y"', b: '2' }]);
	});
});
