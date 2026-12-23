/**
 * Calcola quanto ogni vertice del modello 3D è nascosto tra le pieghe (occlusione ambientale) e
 * quanto spazio ha davanti prima di toccare un altro strato: il rilievo delle fettucce non deve
 * bucarlo. Salva due byte per vertice accanto al modello. Va rilanciato solo se cambia il GLB:
 *
 *   npx tsx scripts/occlusione.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const MODELLO = 'static/modelli/fazzolettone.glb';
const USCITA = 'static/modelli/fazzolettone-occlusione.bin';
const RAGGI = 64;
/** Oltre questa distanza (in unità del modello, circa metri) un ostacolo non conta. */
const PORTATA = 0.12;
const CELLA = 0.006;
/** Quante volte si sfuma l'occlusione tra vertici vicini. */
const PASSATE = 12;
/** Spazio libero che corrisponde a 255 (circa 5 mm). */
const SPAZIO_MAX = 0.005;

// il loader di three vuole le immagini, che in Node non ci sono: si tolgono dal file
function senzaTexture(file: Buffer): ArrayBuffer {
	const n = file.readUInt32LE(12);
	const json = JSON.parse(file.subarray(20, 20 + n).toString());
	for (const m of json.materials) json.materials[json.materials.indexOf(m)] = { name: m.name };
	delete json.images;
	delete json.textures;
	const testo = Buffer.from(JSON.stringify(json));
	const j = Buffer.concat([testo, Buffer.alloc((4 - (testo.length % 4)) % 4, ' ')]);
	const testa = Buffer.from(file.subarray(0, 20));
	testa.writeUInt32LE(20 + j.length + file.length - 20 - n, 8);
	testa.writeUInt32LE(j.length, 12);
	return new Uint8Array(Buffer.concat([testa, j, file.subarray(20 + n)])).buffer;
}

const gltf = await new GLTFLoader().parseAsync(senzaTexture(readFileSync(MODELLO)), '');
gltf.scene.updateMatrixWorld(true);
let stoffa: THREE.Mesh | null = null;
const triangoli: number[] = [];
gltf.scene.traverse((o) => {
	if (!(o instanceof THREE.Mesh)) return;
	const nome = (o.material as THREE.Material).name;
	if (nome === 'FAZZOLETTONE') stoffa = o;
	else if (nome !== 'BLOCCO') return; // il segnaposto del collo non si vede
	const v = new THREE.Vector3();
	for (const i of o.geometry.getIndex()!.array) {
		v.fromBufferAttribute(o.geometry.getAttribute('position'), i).applyMatrix4(o.matrixWorld);
		triangoli.push(v.x, v.y, v.z);
	}
});
if (!stoffa) throw new Error('Nel modello manca il materiale FAZZOLETTONE');

// --- griglia uniforme: ogni cella elenca i triangoli che la toccano
const celle = new Map<string, number[]>();
const cella = (x: number) => Math.floor(x / CELLA);
for (let t = 0; t < triangoli.length; t += 9) {
	const [da, a] = [Math.min, Math.max].map((f) =>
		[0, 1, 2].map((e) => cella(f(triangoli[t + e], triangoli[t + 3 + e], triangoli[t + 6 + e])))
	);
	for (let x = da[0]; x <= a[0]; x++)
		for (let y = da[1]; y <= a[1]; y++)
			for (let z = da[2]; z <= a[2]; z++) {
				const k = `${x},${y},${z}`;
				const l = celle.get(k);
				if (l) l.push(t);
				else celle.set(k, [t]);
			}
}

const [A, B, C, colpo] = Array.from({ length: 4 }, () => new THREE.Vector3());
/** Distanza del primo ostacolo lungo il raggio, al massimo PORTATA. */
function ostacolo(raggio: THREE.Ray): number {
	let ultima = '';
	for (let s = 0; s < PORTATA; s += CELLA / 2) {
		const p = raggio.at(s, colpo);
		const k = `${cella(p.x)},${cella(p.y)},${cella(p.z)}`;
		if (k === ultima) continue;
		ultima = k;
		let vicino = PORTATA;
		for (const t of celle.get(k) ?? []) {
			A.fromArray(triangoli, t);
			B.fromArray(triangoli, t + 3);
			C.fromArray(triangoli, t + 6);
			if (raggio.intersectTriangle(A, B, C, false, colpo))
				vicino = Math.min(vicino, colpo.distanceTo(raggio.origin));
		}
		if (vicino < PORTATA) return vicino;
	}
	return PORTATA;
}

const mesh = stoffa as THREE.Mesh;
const posizioni = mesh.geometry.getAttribute('position');
const normali = mesh.geometry.getAttribute('normal');
const matNormali = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
const uscita = new Uint8Array(posizioni.count * 2);
const n = new THREE.Vector3();
const giro = new THREE.Quaternion();
const su = new THREE.Vector3(0, 0, 1);
const raggio = new THREE.Ray();
for (let i = 0; i < posizioni.count; i++) {
	n.fromBufferAttribute(normali, i).applyMatrix3(matNormali).normalize();
	giro.setFromUnitVectors(su, n);
	raggio.origin
		.fromBufferAttribute(posizioni, i)
		.applyMatrix4(mesh.matrixWorld)
		.addScaledVector(n, 0.0001);
	// un ventaglio di raggi quasi dritti: conta l'ostacolo più vicino
	let libero = SPAZIO_MAX;
	for (let r = 0; r < 17; r++) {
		const apertura = r === 0 ? 0 : r % 2 ? 0.5 : 1;
		raggio.direction
			.set(apertura * Math.cos(r * 0.7854), apertura * Math.sin(r * 0.7854), 1)
			.normalize();
		const altezza = raggio.direction.z;
		raggio.direction.applyQuaternion(giro);
		libero = Math.min(libero, ostacolo(raggio) * altezza);
	}
	raggio.origin.addScaledVector(n, 0.0014);
	let somma = 0;
	for (let r = 0; r < RAGGI; r++) {
		// spirale sull'emisfero, più fitta attorno alla normale
		const u = (r + 0.5) / RAGGI;
		const angolo = r * 2.399963;
		raggio.direction
			.set(Math.sqrt(u) * Math.cos(angolo), Math.sqrt(u) * Math.sin(angolo), Math.sqrt(1 - u))
			.applyQuaternion(giro);
		somma += Math.sqrt(ostacolo(raggio) / PORTATA);
	}
	uscita[i * 2] = Math.round((255 * somma) / RAGGI);
	uscita[i * 2 + 1] = Math.round((255 * libero) / SPAZIO_MAX);
}

// --- si sfuma l'occlusione lungo la stoffa: sotto un orlo passa da scuro a chiaro in un solo
// triangolo, e senza sfumarla si vedrebbero i triangoli come dentini scuri
const vicini = Array.from({ length: posizioni.count }, () => new Set<number>());
const indici = mesh.geometry.getIndex()!.array;
for (let t = 0; t < indici.length; t += 3)
	for (const [a, b] of [
		[0, 1],
		[1, 2],
		[2, 0]
	]) {
		vicini[indici[t + a]].add(indici[t + b]);
		vicini[indici[t + b]].add(indici[t + a]);
	}
let luce = Float32Array.from(vicini, (_, i) => uscita[i * 2]);
for (let giro = 0; giro < PASSATE; giro++)
	luce = luce.map((v, i) => {
		if (!vicini[i].size) return v;
		let somma = 0;
		for (const j of vicini[i]) somma += luce[j];
		return (v + somma / vicini[i].size) / 2;
	});
luce.forEach((v, i) => (uscita[i * 2] = Math.round(v)));

writeFileSync(USCITA, uscita);
console.log(`${USCITA}: ${posizioni.count} vertici`);
