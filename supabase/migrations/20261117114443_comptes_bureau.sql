-- Comptes de bureau : le rôle demandé ne devient effectif qu’après validation.
create schema if not exists private;
revoke all on schema private from public;
create table public.comptes_bureau (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nom text not null check (length(trim(nom)) between 1 and 100),
  prenom text not null check (length(trim(prenom)) between 1 and 150),
  telephone text not null,
  fonction_demandee text not null check (fonction_demandee in ('secretaire','financier','scientifique','president','manager')),
  role text check (role in ('secretaire','financier','scientifique','president','manager')),
  statut text not null default 'en_attente' check (statut in ('en_attente','actif','desactive','refuse')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.comptes_bureau enable row level security;
revoke all on public.comptes_bureau from anon, authenticated;
grant select on public.comptes_bureau to authenticated;
create function private.session_valide() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.sessions where id::text = (select auth.jwt()->>'session_id') and user_id = (select auth.uid()) and (not_after is null or not_after > now()));
$$;
revoke all on function private.session_valide() from public;
grant execute on function private.session_valide() to authenticated;
create function private.est_manager() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.comptes_bureau where user_id = (select auth.uid()) and role = 'manager' and statut = 'actif' and (select private.session_valide()));
$$;
revoke all on function private.est_manager() from public;
grant usage on schema private to authenticated;
grant execute on function private.est_manager() to authenticated;
create policy comptes_lecture on public.comptes_bureau for select to authenticated
  using (((select private.session_valide()) and user_id = (select auth.uid())) or (select private.est_manager()));
create function private.creer_compte_bureau() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.raw_user_meta_data ->> 'type_compte' = 'bureau' then
    insert into public.comptes_bureau(user_id, nom, prenom, telephone, fonction_demandee)
    values (new.id, trim(new.raw_user_meta_data ->> 'nom'), trim(new.raw_user_meta_data ->> 'prenom'), new.phone, new.raw_user_meta_data ->> 'fonction');
  end if;
  return new;
end $$;
create trigger creer_compte_bureau after insert on auth.users for each row execute function private.creer_compte_bureau();
create function public.gerer_compte_bureau(cible uuid, nouveau_statut text, nouveau_role text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.est_manager() then raise exception 'Accès refusé'; end if;
  if cible = (select auth.uid()) then raise exception 'Vous ne pouvez pas modifier votre propre compte'; end if;
  if nouveau_statut not in ('actif','desactive','refuse') then raise exception 'Statut invalide'; end if;
  if nouveau_statut = 'actif' and (nouveau_role is null or nouveau_role not in ('secretaire','financier','scientifique','president')) then raise exception 'Fonction invalide'; end if;
  update public.comptes_bureau set statut = nouveau_statut, role = case when nouveau_statut = 'actif' then nouveau_role else role end, updated_at = now() where user_id = cible and role is distinct from 'manager';
  if not found then raise exception 'Compte introuvable ou protégé'; end if;
  if nouveau_statut <> 'actif' then delete from auth.sessions where user_id = cible; end if;
end $$;
revoke all on function public.gerer_compte_bureau(uuid,text,text) from public, anon;
grant execute on function public.gerer_compte_bureau(uuid,text,text) to authenticated;

-- Révoque les sessions après une réinitialisation de mot de passe côté serveur.
create function public.revoquer_sessions_bureau(cible uuid) returns void language sql security definer set search_path = '' as $$
  delete from auth.sessions where user_id = cible;
$$;
revoke all on function public.revoquer_sessions_bureau(uuid) from public, anon, authenticated;
grant execute on function public.revoquer_sessions_bureau(uuid) to service_role;
