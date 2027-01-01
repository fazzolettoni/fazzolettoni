/**
 * Le mappe che danno corpo al tessuto: spessore, superficie e verso dei fili, disegnate dalla
 * stessa descrizione da cui nasce la texture dei colori (e con la stessa geometria).
 */
import * as THREE from 'three';
import {
	assi,
	bandaDritta,
	percorso,
	rettangoloTratto,
	rientra,
	sagoma,
	type P
} from '../design/geometria';
import { ASSET_TILE, type TileCaricata } from '../design/render';
import {
	DEFAULT,
	normalizzaLati,
	profiloDi,
	type Design,
	type Faccia,
	type Materiale
} from '../design/schema';

/** Quale parte del disegno finisce su una faccia del modello (vedi `textureDi` in modello.ts). */
export type Parte = 'tutta' | 'sotto' | 'sopra';

/**
 * Disegno della superficie: tela, saia (gabardine), pelo (lana), liscio (raso e seta), nastro
 * (fili fini e fitti, lungo la fettuccia: il poliestere).
 */
const TRAME = { tela: 0, saia: 1, pelo: 2, liscio: 3, nastro: 4 } as const;
/** Il numero più alto di TRAME: nella mappa vale 1. */
export const TRAMA_MAX = 4;

interface Resa {
	/** 0 = specchio, 1 = opaco. */
	ruvido: number;
	/** Alone chiaro ai bordi, tipico dei tessuti con il pelo. */
	velluto: number;
	/** Quanto il riflesso si allunga di traverso ai fili. */
	riflesso: number;
	trama: keyof typeof TRAME;
	/** Spessore in mm di una fettuccia piatta. */
	spessore: number;
}

/** Spessori indicativi, da correggere misurando fettucce vere. */
const RESE: Record<Materiale, Resa> = {
	cotone: { ruvido: 0.85, velluto: 0.15, riflesso: 0, trama: 'tela', spessore: 0.5 },
	misto_sintetico: { ruvido: 0.7, velluto: 0.1, riflesso: 0, trama: 'tela', spessore: 0.5 },
	gabardine: { ruvido: 0.7, velluto: 0.1, riflesso: 0.15, trama: 'saia', spessore: 0.5 },
	lana: { ruvido: 1, velluto: 0.6, riflesso: 0, trama: 'pelo', spessore: 0.77 },
	raso: { ruvido: 0.3, velluto: 0, riflesso: 0.75, trama: 'liscio', spessore: 0.5 },
	seta: { ruvido: 0.38, velluto: 0.2, riflesso: 0.5, trama: 'liscio', spessore: 0.5 },
	poliestere: { ruvido: 0.36, velluto: 0, riflesso: 0.45, trama: 'nastro', spessore: 0.5 },
	nylon: { ruvido: 0.45, velluto: 0, riflesso: 0.2, trama: 'tela', spessore: 0.5 }
};
/** Senza informazioni si disegna cotone, come prima. */
const resa = (m: Materiale | null | undefined) => RESE[m ?? 'cotone'] ?? RESE.cotone;

/** Spessore in mm che corrisponde al bianco nella mappa: due tubolari incrociate e poco più. */
export const SPESSORE_MAX = 2.5;
const SPESSORE_TUBOLARE = 1.1;
const SPESSORE_TOPPA = 0.66;

/**
 * Sezione di una fettuccia: [distanza dal bordo 0–1, altezza 0–1].
 * La tubolare è cucita lungo il centro: resta piatta, con i due bordi curvi e un po' gonfi.
 */
const TUBOLARE: [number, number][] = [
	[0, 0],
	[0.03, 0.5],
	[0.08, 0.8],
	[0.16, 0.97],
	[0.24, 1],
	[0.34, 0.92],
	[0.44, 0.72],
	[0.5, 0.64]
];

export interface Mappe {
	spessore: THREE.CanvasTexture;
	/** R = velluto, G = ruvidità, B = trama. */
	superficie: THREE.CanvasTexture;
	/** RG = direzione del riflesso, B = quanto si allunga. */
	verso: THREE.CanvasTexture;
	/** Larghezza in mm coperta dalla texture. */
	larghezza_mm: number;
	dispose(): void;
}

const byte = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255);
const rgb = (r: number, g: number, b: number) => `rgb(${byte(r)},${byte(g)},${byte(b)})`;
const tracciato = (punti: P[]) => new Path2D(percorso(punti));

function tela(w: number, h: number) {
	const canvas = document.createElement('canvas');
	canvas.width = w;
	canvas.height = h;
	return canvas.getContext('2d')!;
}

function comeTexture(ctx: CanvasRenderingContext2D) {
	const t = new THREE.CanvasTexture(ctx.canvas);
	t.flipY = false; // convenzione glTF
	t.repeat.set(1, 2); // la sagoma occupa solo la metà superiore delle UV
	t.anisotropy = 8;
	return t;
}

/**
 * `lato`: larghezza in pixel della mappa degli spessori (le altre sono più piccole).
 * `faccia` null = solo il fondo, senza fettucce (il retro del triangolo).
 */
export async function mappe(
	d: Design,
	faccia: Faccia | null,
	parte: Parte,
	lato: number,
	tile: Record<string, TileCaricata> = {}
): Promise<Mappe> {
	const forma = d.forma === 'quadrato' ? 'quadrato' : 'triangolo';
	const misura = forma === 'quadrato' ? d.dimensioni_mm?.lato : d.dimensioni_mm?.cateto;
	const sag = sagoma(
		forma,
		Number.isFinite(misura) ? misura! : forma === 'quadrato' ? DEFAULT.lato_mm : DEFAULT.cateto_mm
	);

	const L = faccia ? lato : 16;
	const alto = tela(L, L / 2);
	const sup = tela(faccia ? L / 2 : L, faccia ? L / 4 : L / 2);
	const verso = tela(sup.canvas.width, sup.canvas.height);
	const tutte = [alto, sup, verso];
	for (const c of tutte) {
		const k = c.canvas.width / sag.larghezza;
		// stessa disposizione della texture dei colori: metà sotto, oppure metà sopra ribaltata
		if (parte === 'sopra') c.setTransform(k, 0, 0, -k, 0, c.canvas.height);
		else c.setTransform(k, 0, 0, k, 0, parte === 'sotto' ? (-sag.altezza / 2) * k : 0);
	}
	const segno = parte === 'sopra' ? -1 : 1;

	const superficie = (r: Resa) => rgb(r.velluto, r.ruvido, TRAME[r.trama] / TRAMA_MAX);
	/** Il riflesso corre di traverso ai fili, che seguono la direzione `u`. */
	const direzione = (u: P, forza: number) => rgb(0.5 - 0.5 * u.y * segno, 0.5 + 0.5 * u.x, forza);

	const fondo = resa(d.fronte.fondo.materiale);
	const B = sag.larghezza * 2;
	const riempi = (c: CanvasRenderingContext2D, colore: string) => {
		c.fillStyle = colore;
		c.fillRect(-B, -B, 2 * B, 2 * B);
	};
	riempi(alto, '#000');
	riempi(sup, superficie(fondo));
	riempi(verso, direzione({ x: Math.SQRT1_2, y: -Math.SQRT1_2 }, fondo.riflesso));

	let prossima = 0;
	(faccia?.fettucce ?? []).forEach((f, i) => {
		const w = Number.isFinite(f.larghezza_mm) ? f.larghezza_mm! : DEFAULT.larghezza_mm;
		const d0 =
			f.distanza_bordo_mm === 'adiacente'
				? prossima
				: (f.distanza_bordo_mm ?? (i === 0 ? 0 : prossima));
		prossima = d0 + w;
		if (w <= 0) return;
		const r = resa(f.materiale);
		const tubolare = profiloDi(f) === 'tubolare';
		const spessore = tubolare ? SPESSORE_TUBOLARE : r.spessore;
		const lati = f.lati ? normalizzaLati(f.lati, forma) : DEFAULT.lati[forma];
		const bordi = sag.bordi.filter((b) => lati.includes(b.lato));

		for (const c of tutte) c.save();
		if (f.tratto) {
			const clip = new Path2D();
			for (const b of bordi)
				clip.addPath(
					tracciato(rettangoloTratto(b, sag, f.tratto.da_mm, f.tratto.a_mm, d0 + w + 1))
				);
			for (const c of tutte) c.clip(clip);
		}
		const cornice = (x: number) =>
			rientra(
				sag,
				sag.bordi.map((b) => (lati.includes(b.lato) ? x : 0))
			);
		const fuori = cornice(d0);
		const dentro = cornice(d0 + w);

		sag.bordi.forEach((b, j) => {
			if (!lati.includes(b.lato)) return;
			const { u, n } = assi(b, sag);
			const s = (j + 1) % sag.bordi.length;
			const pezzo = tracciato(
				f.incrocio === 'incrociato'
					? bandaDritta(b, sag, d0, d0 + w)
					: [fuori[j], fuori[s], dentro[s], dentro[j]]
			);

			// spessore: si somma a quello che c'è sotto, così gli incroci si alzano
			const g = alto.createLinearGradient(
				b.a.x + n.x * d0,
				b.a.y + n.y * d0,
				b.a.x + n.x * (d0 + w),
				b.a.y + n.y * (d0 + w)
			);
			const smusso = Math.min(0.5 / w, 0.25);
			// i nastri di poliestere hanno la cimosa: un cordoncino di circa 1,5 mm lungo i bordi
			const cimosa = r.trama === 'nastro' && w >= 8;
			const sezione: [number, number][] = tubolare
				? TUBOLARE
				: cimosa
					? [
							[0, 0.5],
							[0.4 / w, 1.35],
							[1 / w, 1.35],
							[1.5 / w, 0.75],
							[2 / w, 1],
							[0.5, 1]
						]
					: [
							[0, 0.3],
							[smusso, 1],
							[0.5, 1]
						];
			for (const [x, y] of sezione) {
				const v = (y * spessore) / SPESSORE_MAX;
				g.addColorStop(x, rgb(v, v, v));
				g.addColorStop(1 - x, rgb(v, v, v));
			}
			alto.globalCompositeOperation = 'lighter';
			alto.fillStyle = g;
			alto.fill(pezzo);

			// le piatte sono cucite lungo i due bordi; la tubolare al centro, dove c'è già il solco
			if (!tubolare && w >= 8) {
				alto.save();
				alto.clip(pezzo);
				alto.globalCompositeOperation = 'difference';
				const v = 0.18 / SPESSORE_MAX;
				alto.strokeStyle = rgb(v, v, v);
				alto.lineWidth = 0.7;
				alto.setLineDash([2.6, 1.2]);
				const rientro = cimosa ? 3.5 : 2;
				for (const x of [rientro, w - rientro]) {
					const [p, q] = bandaDritta(b, sag, d0 + x, d0 + x);
					alto.beginPath();
					alto.moveTo(p.x, p.y);
					alto.lineTo(q.x, q.y);
					alto.stroke();
				}
				alto.restore();
			}

			sup.fillStyle = superficie(r);
			sup.fill(pezzo);
			verso.fillStyle = direzione(u, r.riflesso);
			verso.fill(pezzo);
		});
		for (const c of tutte) c.restore();
	});

	// --- toppe: cucite sopra, quindi in rilievo. I loghi sono stampati e restano piatti.
	const lmin = Math.min(sag.larghezza, sag.altezza);
	for (const el of faccia?.elementi ?? []) {
		if (el.tipo !== 'toppa' || !el.asset || !ASSET_TILE.test(el.asset)) continue;
		const t = tile[el.asset];
		if (!t) continue;
		const img = new Image();
		img.src = t.href;
		try {
			await img.decode();
		} catch {
			continue; // senza immagine non se ne conosce la forma
		}
		const w = (el.larghezza_mm ?? 0) > 0 ? el.larghezza_mm! : (el.scala ?? 0.2) * lmin;
		const h = (w * t.altezza) / t.larghezza || w;
		const forma = tela(512, Math.max(1, Math.min(2048, Math.round((512 * h) / w))));
		const stampa = (c: CanvasRenderingContext2D, colore: string) => {
			forma.globalCompositeOperation = 'copy';
			forma.drawImage(img, 0, 0, forma.canvas.width, forma.canvas.height);
			forma.globalCompositeOperation = 'source-in';
			forma.fillStyle = colore;
			forma.fillRect(0, 0, forma.canvas.width, forma.canvas.height);
			c.save();
			c.translate((el.posizione?.x ?? 0.5) * sag.larghezza, (el.posizione?.y ?? 0.5) * sag.altezza);
			c.rotate(((el.rotazione ?? 0) * Math.PI) / 180);
			c.drawImage(forma.canvas, -w / 2, -h / 2, w, h);
			c.restore();
		};
		const v = SPESSORE_TOPPA / SPESSORE_MAX;
		alto.globalCompositeOperation = 'lighter';
		stampa(alto, rgb(v, v, v));
		stampa(sup, superficie(RESE.cotone));
		stampa(verso, direzione({ x: 1, y: 0 }, 0));
	}

	const [ta, ts, tv] = tutte.map(comeTexture);
	return {
		spessore: ta,
		superficie: ts,
		verso: tv,
		larghezza_mm: sag.larghezza,
		dispose() {
			for (const t of [ta, ts, tv]) t.dispose();
		}
	};
}
