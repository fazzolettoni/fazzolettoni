/**
 * Immagine per i social (Instagram, formato verticale 4:5): il fazzolettone indossato in 3D,
 * il disegno steso e una didascalia con gruppo, associazione e indirizzo del sito.
 */
import { carattereTitoli } from '../tre/nodo';
import { SITO } from '../progetto';

export const LARGHEZZA = 1080;
export const ALTEZZA = 1350;
/** Riquadro della foto 3D, in alto. Sotto resta la fascia della didascalia. */
export const LATO_FOTO = 1080;

const FONDO = '#f4f2ee';
const INCHIOSTRO = '#222';
const GRIGIO = '#6b6b6b';
const MARGINE = 72;

export interface Didascalia {
	/** Il nome del gruppo, es. "Catania 14". */
	titolo: string;
	/** Es. "AGESCI · Sicilia · dal 1975". */
	sotto: string;
}

/** Rotazione della cover, diversa ogni volta: tra 15° e 32°, verso destra o verso sinistra. */
export function gradiCasuali(caso: () => number = Math.random): number {
	const ampiezza = 15 + caso() * 17;
	return caso() < 0.5 ? -ampiezza : ampiezza;
}

function immagine(src: string): Promise<HTMLImageElement> {
	return new Promise((ok, ko) => {
		const img = new Image();
		img.onload = () => ok(img);
		img.onerror = () => ko(new Error('Immagine non caricabile'));
		img.src = src;
	});
}

/** Corpo più grande (fino a `max`) con cui il testo sta in `larghezza`. */
function corpo(
	ctx: CanvasRenderingContext2D,
	testo: string,
	font: (px: number) => string,
	larghezza: number,
	max: number,
	min: number
) {
	ctx.font = font(100);
	const px = Math.max(min, Math.min(max, (larghezza / ctx.measureText(testo).width) * 100));
	ctx.font = font(px);
	return px;
}

/**
 * foto: PNG trasparente della vista 3D (quadrato, anche più grande di LATO_FOTO: si riduce).
 * svg: il disegno steso del fronte.
 */
export async function immagineSocial(foto: string, svg: string, d: Didascalia): Promise<Blob> {
	const famiglia = await carattereTitoli().catch(() => 'system-ui');
	const svgUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
	try {
		const [f, disegno] = await Promise.all([immagine(foto), immagine(svgUrl)]);
		const canvas = document.createElement('canvas');
		canvas.width = LARGHEZZA;
		canvas.height = ALTEZZA;
		const ctx = canvas.getContext('2d')!;
		ctx.imageSmoothingQuality = 'high';
		ctx.fillStyle = FONDO;
		ctx.fillRect(0, 0, LARGHEZZA, ALTEZZA);
		ctx.drawImage(f, 0, 0, LATO_FOTO, LATO_FOTO);

		// il disegno steso a destra nella fascia in basso, dentro un riquadro 240×180
		const fascia = ALTEZZA - LATO_FOTO;
		const k = Math.min(240 / disegno.width, 180 / disegno.height);
		const dw = disegno.width * k;
		const dh = disegno.height * k;
		ctx.drawImage(disegno, LARGHEZZA - MARGINE - dw, LATO_FOTO + (fascia - dh) / 2 - 10, dw, dh);

		// didascalia a sinistra
		const spazio = LARGHEZZA - 2 * MARGINE - 240 - 40;
		ctx.textBaseline = 'alphabetic';
		ctx.fillStyle = INCHIOSTRO;
		const t = corpo(ctx, d.titolo, (px) => `800 ${px}px "${famiglia}"`, spazio, 84, 40);
		const yTitolo = LATO_FOTO + 40 + t;
		ctx.fillText(d.titolo, MARGINE, yTitolo);
		ctx.fillStyle = GRIGIO;
		corpo(ctx, d.sotto, (px) => `500 ${px}px system-ui, -apple-system, sans-serif`, spazio, 34, 22);
		ctx.fillText(d.sotto, MARGINE, yTitolo + 54);
		ctx.font = `600 26px system-ui, -apple-system, sans-serif`;
		ctx.fillStyle = '#9a9a9a';
		ctx.fillText(SITO, MARGINE, ALTEZZA - 48);

		const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'));
		if (!blob) throw new Error('Immagine non generata');
		return blob;
	} finally {
		URL.revokeObjectURL(svgUrl);
	}
}
