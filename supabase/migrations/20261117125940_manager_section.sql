alter table public.comptes_bureau drop constraint comptes_bureau_fonction_demandee_check;
alter table public.comptes_bureau add constraint comptes_bureau_fonction_demandee_check check (fonction_demandee in ('secretaire','financier','scientifique','president','manager','manager_section'));
alter table public.comptes_bureau drop constraint comptes_bureau_role_check;
alter table public.comptes_bureau add constraint comptes_bureau_role_check check (role in ('secretaire','financier','scientifique','president','manager','manager_section'));
create or replace function public.gerer_compte_bureau(cible uuid, nouveau_statut text, nouveau_role text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
 if not private.est_manager() then raise exception 'Accès refusé'; end if;
 if cible = (select auth.uid()) then raise exception 'Vous ne pouvez pas modifier votre propre compte'; end if;
 if nouveau_statut not in ('actif','desactive','refuse') then raise exception 'Statut invalide'; end if;
 if nouveau_statut = 'actif' and (nouveau_role is null or nouveau_role not in ('secretaire','financier','scientifique','president','manager_section')) then raise exception 'Fonction invalide'; end if;
 update public.comptes_bureau set statut=nouveau_statut, role=case when nouveau_statut='actif' then nouveau_role else role end, updated_at=now() where user_id=cible and role is distinct from 'manager';
 if not found then raise exception 'Compte introuvable ou protégé'; end if;
 if nouveau_statut <> 'actif' then delete from auth.sessions where user_id=cible; end if;
end $$;
create policy section_manager_chefs on public.chefs_quartier for all to authenticated using ((select private.a_role(array['manager_section']))) with check ((select private.a_role(array['manager_section'])));
create policy section_manager_inscriptions on public.inscriptions for select to authenticated using ((select private.a_role(array['manager_section'])));
create policy section_manager_paiements on public.paiements for select to authenticated using ((select private.a_role(array['manager_section'])));
