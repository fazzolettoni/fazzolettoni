-- Cancellazione di un singolo fazzolettone (es. inserito due volte). Solo amministratori.
-- Come per i gruppi, lo storico resta: si aggiunge una revisione di tipo "eliminazione" con il
-- motivo. Nei suoi dati si annota il gruppo ("gruppo": {id, nome}), perché tolta la riga del
-- fazzolettone non si saprebbe più di chi era.
create function elimina_fazzolettone(p_id uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare
	chi uuid := utente_attivo();
	f fazzolettoni;
begin
	if not e_amministratore() then
		raise exception 'Solo gli amministratori' using errcode = '42501';
	end if;
	select * into f from fazzolettoni where id = p_id for update;
	if not found then raise exception 'Fazzolettone inesistente'; end if;

	insert into revisioni (entita, entita_id, dati, tipo, autore, commento, precedente)
	select 'fazzolettone', f.id,
		r.dati || jsonb_build_object('gruppo', jsonb_build_object('id', g.id, 'nome', g.nome)),
		'eliminazione', chi, nullif(trim(p_motivo), ''), f.revisione_corrente
	from revisioni r, gruppi g where r.id = f.revisione_corrente and g.id = f.gruppo_id;
	delete from slug_storici where entita = 'fazzolettone' and entita_id = f.id;
	delete from fazzolettoni where id = f.id;
end $$;

revoke execute on function elimina_fazzolettone from public, anon;
grant execute on function elimina_fazzolettone to authenticated;

-- Il riepilogo giornaliero avvisa dell'eliminazione anche chi segue il gruppo: per i
-- fazzolettoni che non ci sono più, gruppo e date vengono dalla revisione.
create or replace function riepiloghi_da_inviare()
returns table (utente uuid, email text, gettone uuid, fino bigint, modifiche jsonb)
language sql security definer set search_path = public stable as $$
	with recenti as (
		select r.*, f.slug as f_slug,
			-- i dati li scrivono gli utenti: un id non valido non deve bloccare il riepilogo di tutti
			case
				when f.id is not null then f.gruppo_id
				when r.entita = 'fazzolettone' and r.tipo = 'eliminazione'
					and r.dati #>> '{gruppo,id}' ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
				then (r.dati #>> '{gruppo,id}')::uuid
			end as gruppo_id,
			case when f.id is null then nullif(r.dati -> 'data_inizio', 'null') else f.data_inizio end
				as data_inizio,
			case when f.id is null then nullif(r.dati -> 'data_fine', 'null') else f.data_fine end
				as data_fine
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
			'gruppo', coalesce(g.nome, r.dati ->> 'nome', r.dati #>> '{gruppo,nome}'),
			-- di un fazzolettone eliminato si dà la pagina del gruppo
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
