create table private.rapport_monitor_tentatives (
    singleton boolean primary key default true check (singleton),
    echecs integer not null default 0,
    bloque_jusqua timestamptz
);
revoke all on private.rapport_monitor_tentatives from public, anon, authenticated;
insert into private.rapport_monitor_tentatives default values;

create function public.rapport_monitor_connexion(identifiant text, secret text, date_rapport date default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
    compteur private.rapport_monitor_tentatives;
begin
    select * into compteur from private.rapport_monitor_tentatives where singleton for update;
    if compteur.bloque_jusqua > now() then
        return jsonb_build_object('erreur', 'Trop de tentatives. Réessayez dans 15 minutes.');
    end if;
    if compteur.bloque_jusqua is not null then
        update private.rapport_monitor_tentatives set echecs=0, bloque_jusqua=null where singleton;
        compteur.echecs := 0;
    end if;
    if identifiant is distinct from 'admin' or secret is distinct from '1234' then
        update private.rapport_monitor_tentatives
        set echecs = compteur.echecs + 1,
            bloque_jusqua = case when compteur.echecs + 1 >= 5 then now() + interval '15 minutes' else null end
        where singleton;
        return jsonb_build_object('erreur', 'Identifiant ou mot de passe incorrect.');
    end if;
    update private.rapport_monitor_tentatives set echecs=0, bloque_jusqua=null where singleton;
    return private.suivi_jour(coalesce(date_rapport,(now() at time zone 'Africa/Abidjan')::date));
end $$;

revoke all on function public.rapport_monitor_connexion(text,text,date) from public;
grant execute on function public.rapport_monitor_connexion(text,text,date) to anon, authenticated;
