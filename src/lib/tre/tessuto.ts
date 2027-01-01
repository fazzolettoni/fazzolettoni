/**
 * Il materiale dei fazzolettoni: rilievo, trama e riflesso presi dalle mappe di rilievo.ts,
 * ombre tra le pieghe già calcolate nei vertici.
 */
import * as THREE from 'three';
import { SPESSORE_MAX, TRAMA_MAX, type Mappe } from './rilievo';

/**
 * Dove si incontrano due versi opposti la mappa dà un vettore nullo: three lo normalizza così
 * com'è e il pixel esce nero.
 */
const RIFLESSO = THREE.ShaderChunk.lights_physical_fragment.replace(
	'normalize( 2.0 * anisotropyPolar.rg - vec2( 1.0 ) )',
	'normalize( 2.0 * anisotropyPolar.rg - vec2( 1.0 ) + vec2( 1e-4, 0.0 ) )'
);

/** Un millimetro di stoffa nelle unità della mesh. */
const MM_MODELLO = 0.0935;

export interface Tessuto {
	materiale: THREE.MeshPhysicalMaterial;
	/** Cambia colori e mappe, liberando quelli di prima. */
	veste(colori: THREE.Texture, m: Mappe): void;
	dispose(): void;
}

export function tessuto(): Tessuto {
	const materiale = new THREE.MeshPhysicalMaterial({
		metalness: 0,
		roughness: 1,
		anisotropy: 1,
		sheen: 1,
		sheenRoughness: 0.5,
		sheenColor: 0xffffff,
		displacementScale: SPESSORE_MAX * MM_MODELLO
	});
	const u = {
		tSpessore: { value: null as THREE.Texture | null },
		tSuperficie: { value: null as THREE.Texture | null },
		uLarghezza: { value: 1 },
		uPasso: { value: new THREE.Vector2(1, 1) },
		uMorbido: { value: 0 }
	};
	let mappe: Mappe | null = null;

	materiale.customProgramCacheKey = () => 'tessuto';
	materiale.onBeforeCompile = (s) => {
		Object.assign(s.uniforms, u);
		s.vertexShader = s.vertexShader
			.replace(
				'#include <common>',
				/* glsl */ `#include <common>
				attribute vec2 occlusione; // x = luce che arriva, y = spazio libero / 5 mm
				uniform float uMorbido, uLarghezza;
				varying float vOcclusione;
				varying vec2 vTessuto;`
			)
			.replace(
				'#include <uv_vertex>',
				/* glsl */ `#include <uv_vertex>
				vOcclusione = occlusione.x;
				vTessuto = vec2(uv.x, uv.y * 2.0);`
			)
			// lo spostamento vero usa la mappa sfocata: i vertici distano circa 4 mm e seguirebbero
			// i bordi a scatti. Lo spigolo netto lo fanno le normali.
			.replace(
				'#include <displacementmap_vertex>',
				/* glsl */ `#ifdef USE_DISPLACEMENTMAP
				// sull'orlo si annulla, o la faccia si stacca dallo spessore del tessuto; dove il
				// tessuto è coperto da un altro strato anche, o la fettuccia lo bucherebbe
				vec2 orlo = vTessuto * vec2(uLarghezza, uLarghezza * 0.5);
				float dentro = min(orlo.y, (min(orlo.x, uLarghezza - orlo.x) - orlo.y) * 0.7071);
				transformed += normalize(objectNormal)
					* min(textureLod(displacementMap, vDisplacementMapUv, uMorbido).x
						* smoothstep(1.0, 6.0, dentro), occlusione.y * ${((0.4 * 5) / SPESSORE_MAX).toFixed(3)}) * displacementScale;
				#endif`
			);
		s.fragmentShader = s.fragmentShader
			.replace(
				'#include <common>',
				/* glsl */ `#include <common>
				varying float vOcclusione;
				varying vec2 vTessuto;
				uniform sampler2D tSpessore, tSuperficie;
				uniform float uLarghezza;
				uniform vec2 uPasso;
				float spessore(vec2 p) { return texture2D(tSpessore, p).r * ${SPESSORE_MAX.toFixed(1)}; }
				float caso(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
				float rumore(vec2 p) {
					vec2 i = floor(p), f = fract(p);
					f = f * f * (3.0 - 2.0 * f);
					return mix(mix(caso(i), caso(i + vec2(1.0, 0.0)), f.x),
						mix(caso(i + vec2(0.0, 1.0)), caso(i + vec2(1.0, 1.0)), f.x), f.y);
				}
				// altezza dei fili in mm, in coordinate della stoffa. t: vedi TRAME
				float trama(vec2 mm, float t) {
					if (t < 0.5) { // tela: fili alternati
						vec2 q = mm / 0.9 * PI;
						float sopra = step(0.0, sin(q.x) * sin(q.y));
						return 0.10 * mix(abs(sin(q.x)), abs(sin(q.y)), sopra);
					}
					if (t < 1.5) return 0.14 * abs(sin((mm.x + mm.y * 0.35) / 1.5 * PI)); // saia
					if (t < 2.5) // pelo: fibre arruffate, senza una direzione
						return 0.16 * rumore(mm * vec2(3.9, 2.6)) + 0.11 * rumore(mm.yx * vec2(8.3, 4.7) + 7.0);
					if (t < 3.5) return 0.0; // liscio
					// nastro: fili fini, lungo e di traverso alla fettuccia (che nelle UV sta a 45 gradi)
					vec2 q = vec2(mm.x + mm.y, mm.x - mm.y) * 0.7071 / 0.62 * PI;
					float sopra = step(0.0, sin(q.x) * sin(q.y));
					return 0.05 * mix(abs(sin(q.x)), abs(sin(q.y)), sopra);
				}`
			)
			.replace(
				'#include <color_fragment>',
				/* glsl */ `#include <color_fragment>
				vec4 superficie = texture2D(tSuperficie, vTessuto);
				float tipoTrama = floor(superficie.b * ${TRAMA_MAX.toFixed(1)} + 0.5);
				vec2 stoffa = vTessuto * vec2(uLarghezza, uLarghezza * 0.5);
				if (tipoTrama == 2.0)
					diffuseColor.rgb *= 0.72 + 0.56 * (0.65 * rumore(stoffa * vec2(4.3, 2.9)) + 0.35 * rumore(stoffa * 0.8));`
			)
			.replace(
				'#include <normal_fragment_maps>',
				/* glsl */ `vec2 pendenza;
				{
					vec2 passo = uPasso;
					float mm = 2.0 * uLarghezza * passo.x;
					pendenza = vec2(
						spessore(vTessuto + vec2(passo.x, 0.0)) - spessore(vTessuto - vec2(passo.x, 0.0)),
						spessore(vTessuto + vec2(0.0, passo.y)) - spessore(vTessuto - vec2(0.0, passo.y))) / mm;
					// spigoli troppo ripidi riflettono la luce di taglio e diventano bianchi
					pendenza *= min(1.0, 0.9 / max(length(pendenza), 1e-4));
					vec2 s0 = dFdx(stoffa), s1 = dFdy(stoffa);
					// da lontano i fili sono più piccoli di un pixel: si spengono, o farebbero moiré
					float vicino = 1.0 - smoothstep(0.25, 0.8, max(length(s0), length(s1)));
					if (vicino > 0.0) {
						const float e = 0.12;
						pendenza += vicino / (2.0 * e) * vec2(
							trama(stoffa + vec2(e, 0.0), tipoTrama) - trama(stoffa - vec2(e, 0.0), tipoTrama),
							trama(stoffa + vec2(0.0, e), tipoTrama) - trama(stoffa - vec2(0.0, e), tipoTrama));
					}
					vec3 q0 = cross(normal, dFdx(-vViewPosition)), q1 = cross(dFdy(-vViewPosition), normal);
					vec3 T = q1 * s0.x + q0 * s1.x, B = q1 * s0.y + q0 * s1.y;
					float lungo = max(dot(T, T), dot(B, B));
					// sullo spessore del tessuto le UV sono degeneri: lì niente rilievo
					if (lungo > 1e-20 && abs(s0.x * s1.y - s0.y * s1.x) > 1e-5)
						normal = normalize(normal - (T * pendenza.x + B * pendenza.y) * inversesqrt(lungo));
				}`
			)
			.replace(
				'#include <lights_physical_fragment>',
				/* glsl */ `${RIFLESSO}
				// i fili sintetici lucidi riflettono più di una superficie liscia (più strati di fibre),
				// e il riflesso prende un po' il colore del filo
				if (tipoTrama > 3.5)
					material.specularColor = material.specularColorBlended =
						0.13 * mix(vec3(1.0), diffuseColor.rgb, 0.35);
				material.sheenColor = mix(vec3(1.0), diffuseColor.rgb, 0.8) * superficie.r
					* (1.0 - smoothstep(0.4, 1.5, length(pendenza))); // niente alone sugli spigoli`
			)
			.replace(
				'#include <aomap_fragment>',
				/* glsl */ `{
					float occ = mix(0.12, 1.0, smoothstep(0.0, 0.75, vOcclusione));
					// il bordo di una fettuccia fa ombra sulla stoffa accanto
					float qui = spessore(vTessuto), attorno = 0.0;
					for (int k = 0; k < 8; k++) {
						float an = float(k) * PI / 4.0;
						attorno += max(0.0, spessore(vTessuto + vec2(cos(an), sin(an) * 2.0) * 2.2 / uLarghezza) - qui);
					}
					occ *= 1.0 - min(0.45, attorno * 0.095);
					reflectedLight.indirectDiffuse *= occ;
					reflectedLight.indirectSpecular *= occ;
					reflectedLight.directDiffuse *= mix(1.0, occ, 0.45);
					reflectedLight.directSpecular *= mix(1.0, occ, 0.6);
				}`
			);
	};

	const libera = () => {
		materiale.map?.dispose();
		mappe?.dispose();
	};
	return {
		materiale,
		veste(colori, m) {
			libera();
			mappe = m;
			const { width, height } = m.spessore.image as HTMLCanvasElement;
			materiale.map = colori;
			materiale.displacementMap = m.spessore;
			materiale.roughnessMap = m.superficie;
			materiale.anisotropyMap = m.verso;
			u.tSpessore.value = m.spessore;
			u.tSuperficie.value = m.superficie;
			u.uLarghezza.value = m.larghezza_mm;
			u.uPasso.value.set(1 / width, 1 / height);
			u.uMorbido.value = Math.max(0, Math.log2((4 * width) / m.larghezza_mm));
			materiale.needsUpdate = true;
		},
		dispose() {
			libera();
			materiale.dispose();
		}
	};
}
