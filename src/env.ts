import { defineEnvVars } from '@sveltejs/kit/env';

const obbligatoria = (nome: string) => (v: string | undefined) => {
	if (!v) throw new Error(`Manca ${nome}: copia .env.example in .env.local (vedi README)`);
	return v;
};

export const variables = defineEnvVars({
	PUBLIC_SUPABASE_URL: {
		public: true,
		schema: obbligatoria('PUBLIC_SUPABASE_URL'),
		description: 'URL del progetto Supabase (locale: http://127.0.0.1:54321)'
	},
	PUBLIC_SUPABASE_PUBLISHABLE_KEY: {
		public: true,
		schema: obbligatoria('PUBLIC_SUPABASE_PUBLISHABLE_KEY'),
		description: 'Chiave pubblica di Supabase: i permessi li decidono le regole del database'
	},
	ALPHA_PASSWORD: {
		schema: (v) => v || undefined,
		description: 'Se impostata, tutto il sito chiede questa password (versione alpha privata)'
	},
	SUPABASE_SERVICE_ROLE_KEY: {
		schema: (v) => v || undefined,
		description: 'Chiave riservata di Supabase, solo per il riepilogo giornaliero via email'
	},
	CRON_SECRET: {
		schema: (v) => v || undefined,
		description: 'Vercel la manda quando avvia il riepilogo giornaliero. Se manca, non parte'
	},
	SMTP_HOST: {
		schema: (v) => v || undefined,
		description: 'Server di posta per le notifiche delle nuove aggiunte. Se manca, non partono'
	},
	SMTP_PORT: { schema: (v) => v || undefined, description: 'Porta SMTP (587 se manca)' },
	SMTP_USER: { schema: (v) => v || undefined, description: 'Utente SMTP' },
	SMTP_PASSWORD: { schema: (v) => v || undefined, description: 'Password o chiave SMTP' },
	SMTP_MITTENTE: {
		schema: (v) => v || undefined,
		description: 'Indirizzo da cui partono le notifiche, abilitato dal servizio di posta'
	}
});
