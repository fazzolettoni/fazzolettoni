import { describe, expect, it } from 'vitest';
import { gradiCasuali } from './social';

describe('gradiCasuali', () => {
	it('gira sempre tra 15° e 32°, sia a destra sia a sinistra', () => {
		const g = Array.from({ length: 500 }, () => gradiCasuali());
		expect(g.every((x) => Math.abs(x) >= 15 && Math.abs(x) <= 32)).toBe(true);
		expect(g.some((x) => x < 0)).toBe(true);
		expect(g.some((x) => x > 0)).toBe(true);
	});
});
