/**
 * Il fazzolettone indossato in 3D: modello GLB + texture generate dal renderer SVG.
 *
 * Nel modello la sagoma occupa la metà superiore della texture (u 0–1, v 0–0,5), lato lungo in
 * alto: la stessa forma del nostro SVG, che ha proporzioni 2:1. Il modello si scarica una volta
 * sola e si condivide tra tutte le viste.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Design } from '../design/schema';
import { renderDesign } from '../design/render';
import { caricaTile } from '../design/tile.svelte';
import { textureNodo } from './nodo';
import { mappe, type Mappe, type Parte } from './rilievo';
import { tessuto, type Tessuto } from './tessuto';

export const MODELLO = '/modelli/fazzolettone.glb';
/** Occlusione e spazio libero tra le pieghe, due byte per vertice: si rigenera con scripts/occlusione.ts. */
const OCCLUSIONE = '/modelli/fazzolettone-occlusione.bin';
/** Larghezza in pixel delle texture (alte la metà): per la vista grande e per le miniature. */
const LATO_VISTA = 4096;
const LATO_MINIATURA = 2048;

/**
 * Il tessuto del modello è un solido sottile: le due facce hanno le stesse UV ma specchiate.
 * Il verso dei triangoli nello spazio UV le distingue: gruppo 0 = fronte, 1 = retro.
 * I triangoli del bordo (UV degeneri) vanno col fronte.
 */
function dividiFacce(g: THREE.BufferGeometry) {
	const uv = g.getAttribute('uv');
	const idx = g.getIndex();
	if (!uv || !idx) return;
	const a = idx.array;
	const fronte: number[] = [];
	const retro: number[] = [];
	for (let t = 0; t < a.length; t += 3) {
		const [i, j, k] = [a[t], a[t + 1], a[t + 2]];
		const u1 = uv.getX(j) - uv.getX(i);
		const v1 = uv.getY(j) - uv.getY(i);
		const u2 = uv.getX(k) - uv.getX(i);
		const v2 = uv.getY(k) - uv.getY(i);
		(u1 * v2 - u2 * v1 > 0 ? retro : fronte).push(i, j, k);
	}
	g.setIndex([...fronte, ...retro]);
	g.clearGroups();
	g.addGroup(0, fronte.length, 0);
	g.addGroup(fronte.length, retro.length, 1);
}

/**
 * Tangenti morbide, che servono al riflesso allungato del raso: senza, ogni triangolo ha la sua e
 * il riflesso è sfaccettato. Si fa la media tra i vertici nello stesso punto e con la stessa faccia.
 */
function tangenti(g: THREE.BufferGeometry) {
	g.computeTangents();
	const [P, N, T] = ['position', 'normal', 'tangent'].map(
		(n) => g.getAttribute(n) as THREE.BufferAttribute
	);
	const chiave = (i: number) =>
		[P.getX(i), P.getY(i), P.getZ(i)].map((x) => Math.round(x * 200)).join() +
		'/' +
		[N.getX(i), N.getY(i), N.getZ(i)].map((x) => Math.round(x * 2)).join();
	const chiavi = Array.from({ length: P.count }, (_, i) => chiave(i));
	const somme = new Map<string, THREE.Vector3>();
	const t = new THREE.Vector3();
	const n = new THREE.Vector3();
	chiavi.forEach((k, i) => {
		const s = somme.get(k) ?? new THREE.Vector3();
		t.fromBufferAttribute(T, i);
		if (Number.isFinite(t.x + t.y + t.z)) s.add(t);
		somme.set(k, s);
	});
	chiavi.forEach((k, i) => {
		n.fromBufferAttribute(N, i);
		t.copy(somme.get(k)!).projectOnPlane(n);
		// sullo spessore del tessuto le UV sono degeneri: va bene una direzione qualsiasi
		if (t.lengthSq() < 1e-6)
			t.set(Math.abs(n.x) < 0.8 ? 1 : 0, Math.abs(n.x) < 0.8 ? 0 : 1, 0).projectOnPlane(n);
		t.normalize();
		T.setXYZW(i, t.x, t.y, t.z, T.getW(i) < 0 ? -1 : 1);
	});
}

/** L'occlusione dei vertici; se il file manca o non corrisponde al modello, nessuna ombra. */
async function occlusione(vertici: number): Promise<Uint8Array> {
	try {
		const r = await fetch(OCCLUSIONE);
		const dati = new Uint8Array(r.ok ? await r.arrayBuffer() : []);
		if (dati.length === vertici * 2) return dati;
	} catch {
		// il modello si vede lo stesso
	}
	return new Uint8Array(vertici * 2).fill(255);
}

const caricati = new Map<string, Promise<THREE.Group>>();

/** Il modello preparato (facce divise, collo nascosto), scaricato una volta per URL. */
function modello(url: string): Promise<THREE.Group> {
	let p = caricati.get(url);
	if (!p) {
		p = new GLTFLoader().loadAsync(url).then(async (gltf) => {
			const mesh: THREE.Mesh[] = [];
			gltf.scene.traverse((o) => {
				if (o instanceof THREE.Mesh) mesh.push(o);
			});
			for (const o of mesh) {
				const m = o.material as THREE.MeshStandardMaterial;
				if (m.name === 'FAZZOLETTONE') {
					dividiFacce(o.geometry);
					tangenti(o.geometry);
					const occ = await occlusione(o.geometry.getAttribute('position').count);
					o.geometry.setAttribute('occlusione', new THREE.BufferAttribute(occ, 2, true));
				} else if (m.name === 'fallback Material') o.visible = false; // segnaposto del collo
			}
			return gltf.scene;
		});
		p.catch(() => caricati.delete(url));
		caricati.set(url, p);
	}
	return p;
}

export interface Istanza {
	oggetto: THREE.Object3D;
	centro: THREE.Vector3;
	/** Diagonale del riquadro: serve a inquadrare. */
	misura: number;
	/** Applica fronte e retro di un design e la sigla dell'associazione sul portafazzolettone. */
	applica(d: Design, associazione?: string | null): Promise<void>;
	dispose(): void;
}

/** Una copia del modello con materiali propri (la geometria è condivisa). */
export async function istanza(url = MODELLO, lato = LATO_VISTA): Promise<Istanza> {
	const oggetto = (await modello(url)).clone(true);
	const fronte = tessuto();
	const retro = tessuto();
	// il portafazzolettone: mai la texture del modello (logo AGESCI, un marchio)
	const nodo = new THREE.MeshPhysicalMaterial({
		roughness: 0.5,
		clearcoat: 0.35,
		clearcoatRoughness: 0.35
	});
	oggetto.traverse((o) => {
		if (!(o instanceof THREE.Mesh)) return;
		const m = o.material as THREE.MeshStandardMaterial;
		if (m.name === 'FAZZOLETTONE') o.material = [fronte.materiale, retro.materiale];
		else if (m.name === 'BLOCCO') o.material = nodo;
		else return;
		o.castShadow = o.receiveShadow = true;
	});
	const box = new THREE.Box3().setFromObject(oggetto);
	oggetto.visible = false; // finché non ha i suoi colori
	let ultima = 0;
	let chiusa = false;
	return {
		oggetto,
		centro: box.getCenter(new THREE.Vector3()),
		misura: box.getSize(new THREE.Vector3()).length(),
		async applica(d, associazione) {
			const questa = ++ultima;
			const [facce, tn] = await Promise.all([textureDi(d, lato), textureNodo(associazione)]);
			// nell'editor le modifiche si accavallano: vale solo l'ultima
			if (questa !== ultima || chiusa) {
				for (const f of facce) {
					f.colori.dispose();
					f.mappe.dispose();
				}
				return;
			}
			if (nodo.map !== tn) {
				nodo.map = tn; // condivisa tra le viste: non si libera
				nodo.needsUpdate = true;
			}
			([fronte, retro] as Tessuto[]).forEach((t, i) => t.veste(facce[i].colori, facce[i].mappe));
			oggetto.visible = true;
		},
		dispose() {
			chiusa = true;
			fronte.dispose();
			retro.dispose();
			nodo.dispose();
		}
	};
}

interface Vestito {
	colori: THREE.CanvasTexture;
	mappe: Mappe;
}

/**
 * Colori e rilievo delle due facce del modello (esterna e interna) per un design.
 *
 * Il modello usa le stesse UV sulle due facce: un punto del tessuto ha la stessa coordinata
 * davanti e dietro, quindi il retro si disegna senza specchiarlo.
 *
 * Il quadrato si indossa piegato lungo la diagonale orizzontale: fuori resta la metà inferiore
 * del fronte (già con il lato lungo in alto), dentro finisce la metà superiore, ribaltata dalla
 * piega. Il retro del quadrato resta chiuso tra i due strati e non si vede.
 */
async function textureDi(d: Design, lato: number): Promise<[Vestito, Vestito]> {
	const tile = await caricaTile(d);
	const r = (faccia: 'fronte' | 'retro', id: string) =>
		renderDesign(d, { faccia, id, texture: true, tile }).svg;
	if (d.forma === 'quadrato') {
		const img = await immagine(r('fronte', 'q3d'));
		const [sotto, sopra] = await Promise.all([
			mappe(d, d.fronte, 'sotto', lato, tile),
			mappe(d, d.fronte, 'sopra', lato, tile)
		]);
		return [
			{ colori: texture(img, 'sotto', lato), mappe: sotto },
			{ colori: texture(img, 'sopra', lato), mappe: sopra }
		];
	}
	const [f, b, mf, mb] = await Promise.all([
		immagine(r('fronte', 'f3d')),
		immagine(r('retro', 'r3d')),
		mappe(d, d.fronte, 'tutta', lato, tile),
		mappe(d, null, 'tutta', lato)
	]);
	return [
		{ colori: texture(f, 'tutta', lato), mappe: mf },
		{ colori: texture(b, 'tutta', lato / 2), mappe: mb }
	];
}

async function immagine(svg: string): Promise<HTMLImageElement> {
	const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
	try {
		const img = new Image();
		await new Promise<void>((ok, ko) => {
			img.onload = () => ok();
			img.onerror = () => ko(new Error('SVG non caricabile'));
			img.src = url;
		});
		return img;
	} finally {
		URL.revokeObjectURL(url);
	}
}

/** La sagoma occupa la metà superiore delle UV (u 0–1, v 0–0,5): basta una texture 2:1. */
function texture(img: HTMLImageElement, parte: Parte, L: number): THREE.CanvasTexture {
	const canvas = document.createElement('canvas');
	canvas.width = L;
	canvas.height = L / 2;
	const ctx = canvas.getContext('2d')!;
	const w = img.width;
	const h = img.height;
	if (parte === 'tutta') ctx.drawImage(img, 0, 0, L, L / 2);
	else if (parte === 'sotto') ctx.drawImage(img, 0, h / 2, w, h / 2, 0, 0, L, L / 2);
	else {
		// ribaltata attorno alla piega: la diagonale orizzontale resta in alto
		ctx.translate(0, L / 2);
		ctx.scale(1, -1);
		ctx.drawImage(img, 0, 0, w, h / 2, 0, 0, L, L / 2);
	}
	const t = new THREE.CanvasTexture(canvas);
	t.flipY = false; // convenzione glTF
	t.repeat.set(1, 2);
	t.colorSpace = THREE.SRGBColorSpace;
	t.anisotropy = 8;
	return t;
}

/** L'ambiente che si riflette sui tessuti: uno studio con pannelli luminosi. */
function ambiente(renderer: THREE.WebGLRenderer): THREE.Texture {
	const s = new THREE.Scene();
	s.background = new THREE.Color(0.42, 0.42, 0.43);
	const pannello = (
		w: number,
		h: number,
		x: number,
		y: number,
		z: number,
		luce: number,
		colore = 0xffffff
	) => {
		const m = new THREE.Mesh(
			new THREE.PlaneGeometry(w, h),
			new THREE.MeshBasicMaterial({
				color: new THREE.Color(colore).multiplyScalar(luce),
				side: THREE.DoubleSide
			})
		);
		m.position.set(x, y, z);
		m.lookAt(0, 0, 0);
		s.add(m);
	};
	pannello(3, 4, -4, 3, 3, 6);
	pannello(2, 4, 4.5, 1.5, 2, 2.2);
	pannello(4, 1.5, 0, 5, -1, 4);
	pannello(8, 8, 0, -5, 0, 0.3, 0xd8c8b0);
	const g = new THREE.PMREMGenerator(renderer);
	const t = g.fromScene(s, 0.02).texture;
	g.dispose();
	s.traverse((o) => {
		if (!(o instanceof THREE.Mesh)) return;
		o.geometry.dispose();
		(o.material as THREE.Material).dispose();
	});
	return t;
}

export interface Studio {
	scena: THREE.Scene;
	/** Gira luci e riflessi con la camera (radianti): anche da dietro il modello è illuminato. */
	orienta(angolo: number): void;
	dispose(): void;
}

/** Luci comuni a tutte le viste, puntate sul centro del modello. */
export function studio(renderer: THREE.WebGLRenderer, centro: THREE.Vector3): Studio {
	const s = new THREE.Scene();
	const env = ambiente(renderer);
	s.environment = env;
	s.environmentIntensity = 0.75;
	const luci = new THREE.Group();
	luci.position.copy(centro);
	s.add(luci);
	const luce = (colore: number, forza: number, x: number, y: number, z: number) => {
		const l = new THREE.DirectionalLight(colore, forza);
		l.position.set(x, y, z);
		luci.add(l, l.target); // il bersaglio resta al centro del gruppo
		return l;
	};
	const chiave = luce(0xfff4e6, 2.1, -1, 1.2, 1.3);
	luce(0xdfeaff, 0.5, 1.4, 0.3, 0.8);
	chiave.castShadow = true;
	chiave.shadow.mapSize.set(2048, 2048);
	const c = chiave.shadow.camera;
	c.left = c.bottom = -0.35;
	c.right = c.top = 0.35;
	c.near = 0.1;
	c.far = 4;
	chiave.shadow.bias = -0.0006;
	chiave.shadow.normalBias = 0.0015;
	chiave.shadow.radius = 5;
	return {
		scena: s,
		orienta(angolo) {
			luci.rotation.y = angolo;
			s.environmentRotation.y = angolo;
		},
		dispose() {
			env.dispose();
			chiave.dispose();
		}
	};
}

export function inquadra(camera: THREE.PerspectiveCamera, i: Istanza, distanza = 1.3) {
	camera.position.copy(i.centro).add(new THREE.Vector3(0, i.misura * 0.15, i.misura * distanza));
	camera.near = i.misura / 100;
	camera.far = i.misura * 10;
	camera.lookAt(i.centro);
	camera.updateProjectionMatrix();
}

export function nuovoRenderer(opzioni: THREE.WebGLRendererParameters = {}) {
	const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, ...opzioni });
	r.toneMapping = THREE.NeutralToneMapping;
	r.shadowMap.enabled = true;
	r.shadowMap.type = THREE.PCFShadowMap;
	return r;
}

// ------------------------------------------------------------------ foto per le gallerie

/**
 * Un solo renderer per tutte le miniature: i browser reggono pochi contesti WebGL per pagina.
 * Le richieste passano una alla volta.
 */
let fotografo: Promise<{
	renderer: THREE.WebGLRenderer;
	s: THREE.Scene;
	camera: THREE.PerspectiveCamera;
	i: Istanza;
	perno: THREE.Group;
}> | null = null;
let coda: Promise<unknown> = Promise.resolve();

function preparaFotografo() {
	fotografo ??= istanza(MODELLO, LATO_MINIATURA).then((i) => {
		const renderer = nuovoRenderer({ preserveDrawingBuffer: true });
		const { scena: s } = studio(renderer, i.centro);
		// la rotazione avviene attorno al centro del modello
		const perno = new THREE.Group();
		perno.position.copy(i.centro);
		i.oggetto.position.sub(i.centro);
		perno.add(i.oggetto);
		s.add(perno);
		const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
		inquadra(camera, i, 1.25);
		return { renderer, s, camera, i, perno };
	});
	return fotografo;
}

export interface OpzioniFoto {
	/** Rotazione attorno all'asse verticale, in gradi. */
	gradi?: number;
	/** Sigla dell'associazione, scritta sul portafazzolettone. */
	associazione?: string | null;
	larghezza?: number;
	altezza?: number;
}

/** Un'immagine PNG (object URL) del fazzolettone indossato. Va liberata con revokeObjectURL. */
export function fotografa(d: Design, o: OpzioniFoto = {}): Promise<string> {
	const lavoro = coda.then(async () => {
		const { renderer, s, camera, i, perno } = await preparaFotografo();
		const w = o.larghezza ?? 360;
		const h = o.altezza ?? 450;
		renderer.setPixelRatio(1);
		renderer.setSize(w, h, false);
		camera.aspect = w / h;
		camera.updateProjectionMatrix();
		perno.rotation.y = THREE.MathUtils.degToRad(o.gradi ?? 0);
		await i.applica(d, o.associazione);
		renderer.render(s, camera);
		const blob = await new Promise<Blob | null>((ok) =>
			renderer.domElement.toBlob(ok, 'image/png')
		);
		if (!blob) throw new Error('Immagine non generata');
		return URL.createObjectURL(blob);
	});
	coda = lavoro.catch(() => {});
	return lavoro;
}

/** Rotazione stabile e mai nulla (tra 15° e 32°, a destra o a sinistra) ricavata da un testo. */
export function gradiDa(chiave: string): number {
	let h = 2166136261;
	for (const c of chiave) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
	const x = (h >>> 0) / 2 ** 32;
	const ampiezza = 15 + (x * 2 - Math.floor(x * 2)) * 17;
	return x < 0.5 ? -ampiezza : ampiezza;
}
