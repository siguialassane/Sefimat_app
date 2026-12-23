create table private.rapport_cellules (
 id text primary key, cellule text not null, responsable text not null, telephone text unique not null,
 invitation uuid unique default gen_random_uuid(), mot_de_passe text,
 echecs int not null default 0, dernier_echec timestamptz
);
create table private.rapport_sessions (
 jeton uuid primary key default gen_random_uuid(), cellule text references private.rapport_cellules(id),
 expiration timestamptz not null default now() + interval '12 hours'
);
create table private.rapports_journaliers (
 cellule text references private.rapport_cellules(id), jour date not null, champs jsonb not null,
 arrivee timestamptz not null default now(), modification timestamptz not null default now(),
 revision int not null default 1, primary key(cellule,jour)
);
revoke all on private.rapport_cellules, private.rapport_sessions, private.rapports_journaliers from public,anon,authenticated;
create function public.rapport_acces(action text, numero text, secret text default '', invitation_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c private.rapport_cellules; token uuid;
begin
 select * into c from private.rapport_cellules where telephone=numero for update;
 if not found then return jsonb_build_object('erreur','Accès non reconnu.'); end if;
 if action in ('identifier','activer') then
   if invitation_id is null or c.invitation is distinct from invitation_id or c.mot_de_passe is not null then
     return jsonb_build_object('erreur','Invitation invalide ou déjà utilisée.');
   end if;
   if action='identifier' then return jsonb_build_object('nom',c.responsable,'cellule',c.cellule); end if;
   if secret is null or length(secret)<8 or octet_length(secret)>72 then return jsonb_build_object('erreur','Choisissez un mot de passe de 8 caractères minimum et de 72 octets maximum.'); end if;
   update private.rapport_cellules set mot_de_passe=extensions.crypt(secret,extensions.gen_salt('bf',10)), invitation=null where id=c.id;
 elsif action='connexion' then
   if c.echecs>=8 and c.dernier_echec>now()-interval '15 minutes' then return jsonb_build_object('erreur','Réessayez dans 15 minutes.'); end if;
   if c.mot_de_passe is null or secret is null or octet_length(secret)>72 or extensions.crypt(secret,c.mot_de_passe) is distinct from c.mot_de_passe then
     update private.rapport_cellules set echecs=case when dernier_echec>now()-interval '15 minutes' then echecs+1 else 1 end, dernier_echec=now() where id=c.id;
     return jsonb_build_object('erreur','Accès non reconnu.');
   end if;
 else raise exception 'Action inconnue'; end if;
 update private.rapport_cellules set echecs=0 where id=c.id;
 delete from private.rapport_sessions where expiration<now();
 insert into private.rapport_sessions(cellule) values(c.id) returning jeton into token;
 return jsonb_build_object('jeton',token);
end $$;

create function public.rapport_journal(action text, token uuid, date_rapport date default null, valeurs jsonb default null, version int default 0)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c private.rapport_cellules; r private.rapports_journaliers; j date:=coalesce(date_rapport,(now() at time zone 'Africa/Abidjan')::date);
begin
 select a.* into c from private.rapport_cellules a join private.rapport_sessions s on s.cellule=a.id where s.jeton=token and s.expiration>now();
 if not found then raise exception 'Session expirée'; end if;
 if action='sortir' then delete from private.rapport_sessions where jeton=token; return '{}'::jsonb; end if;
 if action='enregistrer' then
   if valeurs is null or jsonb_typeof(valeurs)<>'object' or octet_length(valeurs::text)>512000 then raise exception 'Rapport invalide ou trop long'; end if;
   if exists(select 1 from jsonb_each(valeurs) e where e.key !~ '^[0-9]+-[0-9]+$' or jsonb_typeof(e.value)<>'string') then raise exception 'Champ invalide'; end if;
   perform 1 from private.rapport_cellules where id=c.id for update;
   select * into r from private.rapports_journaliers where cellule=c.id and jour=j;
   if version is distinct from coalesce(r.revision,0) then raise exception 'Ce rapport a changé. Rechargez la page avant de modifier.'; end if;
   insert into private.rapports_journaliers(cellule,jour,champs) values(c.id,j,valeurs)
   on conflict(cellule,jour) do update set champs=excluded.champs,modification=now(),revision=private.rapports_journaliers.revision+1;
 elsif action<>'lire' then raise exception 'Action inconnue'; end if;
 select * into r from private.rapports_journaliers where cellule=c.id and jour=j;
 return jsonb_build_object('id',c.id,'nom',c.responsable,'cellule',c.cellule,'jour',j,'champs',coalesce(r.champs,'{}'::jsonb),'version',coalesce(r.revision,0),'modification',r.modification);
end $$;

create function public.rapport_suivi(identifiant text, secret text, date_rapport date default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare j date:=coalesce(date_rapport,(now() at time zone 'Africa/Abidjan')::date);
begin
 if private.a_role(array['manager']) is not true or identifiant is distinct from 'admin' or secret is distinct from '1234' then raise exception 'Accès monitoring refusé'; end if;
 return jsonb_build_object('jour',j,'cellules',(select jsonb_agg(jsonb_build_object('id',c.id,'cellule',c.cellule,'nom',c.responsable,'telephone',c.telephone,'invitation',c.invitation,'champs',coalesce(r.champs,'{}'::jsonb),'arrivee',r.arrivee,'modification',r.modification) order by c.cellule) from private.rapport_cellules c left join private.rapports_journaliers r on c.id=r.cellule and r.jour=j));
end $$;
revoke all on function public.rapport_acces(text,text,text,uuid), public.rapport_journal(text,uuid,date,jsonb,int), public.rapport_suivi(text,text,date) from public,anon,authenticated;
grant execute on function public.rapport_acces(text,text,text,uuid), public.rapport_journal(text,uuid,date,jsonb,int) to anon,authenticated;
grant execute on function public.rapport_suivi(text,text,date) to authenticated;
