import { MATERIALI, type Design } from './schema';

/** "Tessuto: cotone · fettucce in raso", oppure null se non si sa niente. */
export function testoMateriali(d: Design): string | null {
	const nome = (m: string) => MATERIALI[m as keyof typeof MATERIALI]?.toLowerCase();
	const fondo = d.fronte.fondo.materiale ? nome(d.fronte.fondo.materiale) : null;
	const fet = [
		...new Set(
			[d.fronte, d.retro]
				.flatMap((f) => f?.fettucce ?? [])
				.flatMap((f) => (f.materiale ? [nome(f.materiale)] : []))
		)
	].filter(Boolean);
	const parti = [
		fondo && `Tessuto: ${fondo}`,
		fet.length && `${fondo ? 'fettucce' : 'Fettucce'} in ${fet.join(' e ')}`
	].filter(Boolean);
	return parti.length ? parti.join(' · ') : null;
}

/**
 * Le note «da rivedere» ancora valide. Quella sulla fantasia senza immagine, scritta dagli
 * import, non vale più quando qualcuno ha caricato l'immagine del motivo.
 */
export function daRivedereAttuali(d: Design, note: string[] | null | undefined): string[] {
	const facce = [d.fronte, d.retro].filter((f) => f != null);
	const conImmagine = facce.some(
		(f) => f.fondo.fantasia?.asset || f.fettucce.some((x) => x.fantasia?.asset)
	);
	return (note ?? []).filter(
		(n) => !(conImmagine && /fantasia/i.test(n) && /immagine|rappresentabile/i.test(n))
	);
}
