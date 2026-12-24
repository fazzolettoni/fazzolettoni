import type { RequestHandler } from './$types';
import { notificaCreazione } from '#lib/server/notifica.ts';

/**
 * I fazzolettoni si salvano dal browser: dopo una creazione l'editor chiama qui. L'id è
 * controllato sul database, quindi si notificano solo creazioni proprie e recenti.
 */
export const POST: RequestHandler = async (event) => {
	const id = await event.request.text();
	if (/^[0-9a-f-]{36}$/i.test(id)) await notificaCreazione(event, 'fazzolettone', id);
	return new Response(null, { status: 204 });
};
