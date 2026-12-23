create table private.rapport_acces_monitoring (
    singleton boolean primary key default true check(singleton),
    cle uuid not null default gen_random_uuid()
);
revoke all on private.rapport_acces_monitoring from public, anon, authenticated;
insert into private.rapport_acces_monitoring default values;

create function private.suivi_jour(j date) returns jsonb
language sql stable set search_path='' as $$
    select jsonb_build_object('jour',j,'cellules',(select jsonb_agg(jsonb_build_object('id',c.id,'cellule',c.cellule,'nom',c.responsable,'telephone',c.telephone,'invitation',c.invitation,'champs',coalesce(r.champs,'{}'::jsonb),'arrivee',r.arrivee,'modification',r.modification) order by c.cellule) from private.rapport_cellules c left join private.rapports_journaliers r on c.id=r.cellule and r.jour=j));
$$;
revoke all on function private.suivi_jour(date) from public, anon, authenticated;

create or replace function public.rapport_suivi(identifiant text, secret text, date_rapport date default null)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
    if private.a_role(array['manager']) is not true or identifiant is distinct from 'admin' or secret is distinct from '1234' then
        raise exception 'Accès monitoring refusé';
    end if;
    return private.suivi_jour(coalesce(date_rapport,(now() at time zone 'Africa/Abidjan')::date));
end $$;

create function public.rapport_suivi_direct(identifiant text, secret text, acces uuid, date_rapport date default null)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
    if identifiant is distinct from 'admin' or secret is distinct from '1234'
       or not exists(select 1 from private.rapport_acces_monitoring where cle=acces) then
        raise exception 'Accès monitoring refusé';
    end if;
    return private.suivi_jour(coalesce(date_rapport,(now() at time zone 'Africa/Abidjan')::date));
end $$;
revoke all on function public.rapport_suivi_direct(text,text,uuid,date) from public;
grant execute on function public.rapport_suivi_direct(text,text,uuid,date) to anon,authenticated;
