-- Seguire gruppi e fazzolettoni, con un riepilogo giornaliero via email di ciò che è cambiato.
-- Chi segue un gruppo segue anche i suoi fazzolettoni.

create table segue (
	utente uuid not null default auth.uid() references profili (id) on delete cascade,
	entita text not null check (entita in ('gruppo', 'fazzolettone')),
	entita_id uuid not null,
	dal timestamptz not null default now(),
	primary key (utente, entita, entita_id)
);

comment on table segue is 'Chi segue cosa. Privata: ognuno vede e modifica solo le proprie righe.';

alter table segue enable row level security;
create policy "solo le proprie" on segue for select using (utente = auth.uid());
create policy "aggiunge le proprie" on segue for insert with check (utente = auth.uid());
create policy "toglie le proprie" on segue for delete using (utente = auth.uid());
revoke all on segue from anon, authenticated;
grant select, delete on segue to authenticated;
grant insert (entita, entita_id) on segue to authenticated;
grant all on segue to service_role;

create table riepiloghi (
	utente uuid primary key references profili (id) on delete cascade,
	attivo boolean not null default true,
	-- nel link per smettere, che funziona senza accedere
	gettone uuid not null unique default gen_random_uuid(),
	-- le revisioni fino a questa sono già state mandate, o non interessano
	ultima_revisione bigint not null default 0
);

comment on table riepiloghi is 'Riepilogo via email di ogni utente: se lo vuole e fin dove è arrivato.';

alter table riepiloghi enable row level security;
create policy "solo il proprio" on riepiloghi for select using (utente = auth.uid());
revoke all on riepiloghi from anon, authenticated;
grant select (utente, attivo) on riepiloghi to authenticated;
grant all on riepiloghi to service_role;

-- ------------------------------------------------------------------ in automatico

create function crea_riepilogo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
	insert into riepiloghi (utente, ultima_revisione)
	values (new.id, coalesce((select max(id) from revisioni), 0));
	return new;
end $$;

create trigger crea_riepilogo after insert on profili
for each row execute function crea_riepilogo();

-- Chi crea una pagina la segue
create function segue_chi_crea() returns trigger
language plpgsql security definer set search_path = public as $$
begin
	insert into segue (utente, entita, entita_id) values (new.autore, new.entita, new.entita_id)
	on conflict do nothing;
	return new;
end $$;

create trigger segue_chi_crea after insert on revisioni
for each row when (new.tipo = 'creazione' and new.autore is not null)
execute function segue_chi_crea();

revoke execute on function crea_riepilogo, segue_chi_crea from public, anon, authenticated;

-- Utenti e pagine che esistono già: si parte da adesso, senza mandare il passato
insert into riepiloghi (utente, ultima_revisione)
select id, coalesce((select max(id) from revisioni), 0) from profili;

insert into segue (utente, entita, entita_id)
select r.autore, r.entita, r.entita_id from revisioni r
where r.tipo = 'creazione' and r.autore is not null
	and (exists (select 1 from gruppi g where r.entita = 'gruppo' and g.id = r.entita_id)
		or exists (select 1 from fazzolettoni f where r.entita = 'fazzolettone' and f.id = r.entita_id))
on conflict do nothing;

-- ------------------------------------------------------------------ scelta dell'utente

-- Riaccendendolo si riparte da adesso
create function imposta_riepilogo(p_attivo boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
	update riepiloghi set
		attivo = p_attivo,
		ultima_revisione = case when p_attivo and not attivo
			then coalesce((select max(id) from revisioni), 0) else ultima_revisione end
	where utente = utente_attivo();
end $$;

-- Dal link nell'email, senza accesso: vale chi ha il gettone
create function ferma_riepilogo(p_gettone uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
	update riepiloghi set attivo = false where gettone = p_gettone;
	return found;
end $$;

-- ------------------------------------------------------------------ invio (solo dal server)

-- Una riga per ogni utente che ha qualcosa da sapere. Le proprie modifiche non contano.
-- Gli ultimi minuti si lasciano al giro dopo: un salvataggio in corso non va perso.
create function riepiloghi_da_inviare()
returns table (utente uuid, email text, gettone uuid, fino bigint, modifiche jsonb)
language sql security definer set search_path = public stable as $$
	with recenti as (
		select r.*, f.gruppo_id, f.slug as f_slug, f.data_inizio, f.data_fine
		from revisioni r
		left join fazzolettoni f on r.entita = 'fazzolettone' and f.id = r.entita_id
		where r.creata_il < now() - interval '5 minutes'
			and r.id > (select min(ultima_revisione) from riepiloghi where attivo)
	)
	select s.utente, u.email::text, s.gettone, max(r.id),
		jsonb_agg(jsonb_build_object(
			'entita', r.entita,
			'entita_id', r.entita_id,
			'tipo', r.tipo,
			'autore', coalesce(a.nome, r.autore_nome),
			'commento', r.commento,
			'gruppo', coalesce(g.nome, r.dati ->> 'nome'),
			'percorso', case when g.id is not null then
				'/' || g.associazione || '/' || g.regione_slug || '/' || g.slug
				|| coalesce('/' || r.f_slug, '') end,
			'data_inizio', r.data_inizio,
			'data_fine', r.data_fine
		) order by r.id)
	from riepiloghi s
	join profili p on p.id = s.utente and not p.bannato
	join auth.users u on u.id = s.utente and u.email_confirmed_at is not null
	join recenti r on r.id > s.ultima_revisione and r.autore is distinct from s.utente
	left join gruppi g on g.id = case when r.entita = 'gruppo' then r.entita_id else r.gruppo_id end
	left join profili a on a.id = r.autore
	where s.attivo and u.email <> '' and exists (
		select 1 from segue x where x.utente = s.utente and x.dal < r.creata_il
			and ((x.entita = r.entita and x.entita_id = r.entita_id)
				or (x.entita = 'gruppo' and x.entita_id = r.gruppo_id))
	)
	group by s.utente, u.email, s.gettone
	order by max(r.id)
$$;

create function segna_riepilogo(p_utente uuid, p_fino bigint) returns void
language sql security definer set search_path = public as $$
	update riepiloghi set ultima_revisione = greatest(ultima_revisione, p_fino)
	where utente = p_utente
$$;

revoke execute on function imposta_riepilogo, ferma_riepilogo, riepiloghi_da_inviare, segna_riepilogo
	from public, anon, authenticated;
grant execute on function imposta_riepilogo to authenticated;
grant execute on function ferma_riepilogo to anon, authenticated;
grant execute on function riepiloghi_da_inviare, segna_riepilogo to service_role;
