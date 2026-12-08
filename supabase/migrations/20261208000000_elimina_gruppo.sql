-- Cancellazione dei gruppi (es. creati due volte per errore) e protezione dal doppio invio.

alter type tipo_revisione add value if not exists 'eliminazione';

-- Elimina un gruppo con i suoi fazzolettoni. Solo amministratori.
-- Lo storico resta: le revisioni sono immutabili, e se ne aggiunge una di tipo "eliminazione"
-- per il gruppo e per ogni fazzolettone, con il motivo, così la cancellazione compare tra le
-- ultime modifiche. Gli indirizzi del gruppo (anche quelli vecchi) tornano liberi.
create function elimina_gruppo(p_id uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare
	chi uuid := utente_attivo();
	g gruppi;
	f fazzolettoni;
	motivo text := nullif(trim(p_motivo), '');
begin
	if not e_amministratore() then
		raise exception 'Solo gli amministratori' using errcode = '42501';
	end if;
	select * into g from gruppi where id = p_id for update;
	if not found then raise exception 'Gruppo inesistente'; end if;

	for f in select * from fazzolettoni where gruppo_id = g.id for update loop
		insert into revisioni (entita, entita_id, dati, tipo, autore, commento, precedente)
		select 'fazzolettone', f.id, r.dati, 'eliminazione', chi, motivo, f.revisione_corrente
		from revisioni r where r.id = f.revisione_corrente;
		delete from slug_storici where entita = 'fazzolettone' and entita_id = f.id;
	end loop;

	insert into revisioni (entita, entita_id, dati, tipo, autore, commento, precedente)
	select 'gruppo', g.id, r.dati, 'eliminazione', chi, motivo, g.revisione_corrente
	from revisioni r where r.id = g.revisione_corrente;
	delete from slug_storici where entita = 'gruppo' and entita_id = g.id;

	delete from gruppi where id = g.id; -- i fazzolettoni seguono (on delete cascade)
end $$;

revoke execute on function elimina_gruppo from public, anon;
grant execute on function elimina_gruppo to authenticated;

-- Doppio invio (es. doppio tocco da telefono): se lo stesso utente ha appena creato un gruppo
-- con lo stesso nome nella stessa regione e associazione, si restituisce quello invece di
-- crearne un secondo.
create or replace function salva_gruppo(p_id uuid, p_associazione text, p_dati jsonb, p_commento text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
	u uuid := utente_attivo();
	appena_creato uuid;
begin
	if p_id is null then
		-- due invii simultanei dello stesso utente passano uno alla volta
		perform pg_advisory_xact_lock(hashtext('crea_gruppo:' || u::text));
		select g.id into appena_creato
		from gruppi g join revisioni r on r.entita = 'gruppo' and r.entita_id = g.id
		where r.tipo = 'creazione' and r.autore = u and r.creata_il > now() - interval '2 minutes'
			and g.associazione = coalesce(nullif(p_associazione, ''), p_dati ->> 'associazione')
			and g.regione_slug = slugify(p_dati ->> 'regione')
			and lower(g.nome) = lower(trim(p_dati ->> 'nome'))
		order by r.id desc limit 1;
		if appena_creato is not null then return appena_creato; end if;
	end if;
	return _applica_gruppo(p_id, p_associazione, p_dati,
		case when p_id is null then 'creazione' else 'modifica' end::tipo_revisione,
		u, null, p_commento, null);
end $$;
