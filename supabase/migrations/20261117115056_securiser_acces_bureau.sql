-- Autorisations effectives : calculées à chaque requête depuis le compte validé.
create function private.a_role(roles text[]) returns boolean language sql stable security definer set search_path = '' as $$
 select exists (select 1 from public.comptes_bureau where user_id = (select auth.uid()) and statut = 'actif' and role = any(roles) and (select private.session_valide()));
$$;
create function private.section_id() returns uuid language sql stable security definer set search_path = '' as $$
 select id from public.chefs_quartier where lien_unique = nullif(current_setting('request.headers', true)::jsonb ->> 'x-section-token','') limit 1;
$$;
create function private.photo_inscription_id() returns uuid language sql stable security definer set search_path = '' as $$
 select inscription_id from public.photo_sessions where token = nullif(current_setting('request.headers',true)::jsonb ->> 'x-photo-token','') and status = 'pending' and expires_at > now() limit 1;
$$;
revoke all on function private.a_role(text[]), private.section_id(), private.photo_inscription_id() from public;
grant usage on schema private to anon, authenticated;
grant execute on function private.a_role(text[]), private.section_id(), private.photo_inscription_id() to anon, authenticated;

-- Les anciennes politiques ouvertes ne doivent pas continuer à s'appliquer.
do $$ declare t text; p record; begin
 foreach t in array array['admin_users','chefs_quartier','classes','config_capacite_classes','config_reference_id','config_seuils_niveaux','dortoirs','inscriptions','inscriptions_archive','notes_examens','paiements','photo_sessions'] loop
   execute format('alter table public.%I enable row level security', t);
   for p in select policyname from pg_policies where schemaname='public' and tablename=t loop
     execute format('drop policy %I on public.%I', p.policyname, t);
   end loop;
 end loop;
end $$;

create policy staff_read_inscriptions on public.inscriptions for select to authenticated using ((select private.a_role(array['manager','secretaire','financier','scientifique','president'])));
create policy staff_insert_inscriptions on public.inscriptions for insert to authenticated with check ((select private.a_role(array['manager','secretaire','financier','president'])));
create policy staff_update_inscriptions on public.inscriptions for update to authenticated using ((select private.a_role(array['manager','secretaire','financier','president']))) with check ((select private.a_role(array['manager','secretaire','financier','president'])));
create policy staff_delete_inscriptions on public.inscriptions for delete to authenticated using ((select private.a_role(array['manager','secretaire'])));
create policy section_read_inscriptions on public.inscriptions for select to anon using (chef_quartier_id = (select private.section_id()) or id = (select private.photo_inscription_id()));
create policy section_insert_inscriptions on public.inscriptions for insert to anon with check (chef_quartier_id = (select private.section_id()) and created_by = 'president' and workflow_status = 'pending_finance' and statut = 'en_attente');

create policy staff_read_paiements on public.paiements for select to authenticated using ((select private.a_role(array['manager','secretaire','financier','president'])));
create policy staff_insert_paiements on public.paiements for insert to authenticated with check ((select private.a_role(array['manager','secretaire','financier','president'])));
create policy staff_update_paiements on public.paiements for update to authenticated using ((select private.a_role(array['manager','financier']))) with check ((select private.a_role(array['manager','financier'])));
create policy section_read_paiements on public.paiements for select to anon using (exists(select 1 from public.inscriptions i where i.id = inscription_id and i.chef_quartier_id = (select private.section_id())));
create policy section_insert_paiements on public.paiements for insert to anon with check (statut = 'attente' and exists(select 1 from public.inscriptions i where i.id = inscription_id and i.chef_quartier_id = (select private.section_id())));

create policy staff_read_chefs on public.chefs_quartier for select to authenticated using ((select private.a_role(array['manager','secretaire','financier','scientifique','president'])));
create policy manager_write_chefs on public.chefs_quartier for all to authenticated using ((select private.a_role(array['manager']))) with check ((select private.a_role(array['manager'])));
create policy section_read_chef on public.chefs_quartier for select to anon using (id = (select private.section_id()));
create policy staff_archive on public.inscriptions_archive for select to authenticated using ((select private.a_role(array['manager','secretaire'])));

-- Tables de référence partagées par les écrans ; leur modification reste limitée aux fonctions compétentes.
do $$ declare t text; begin
 foreach t in array array['classes','config_capacite_classes','config_seuils_niveaux','dortoirs'] loop
  execute format('create policy staff_read on public.%I for select to authenticated using ((select private.a_role(array[''manager'',''secretaire'',''financier'',''scientifique'',''president''])))',t);
 end loop;
 foreach t in array array['classes','config_capacite_classes','config_seuils_niveaux','notes_examens'] loop
  execute format('create policy scientifique_write on public.%I for all to authenticated using ((select private.a_role(array[''manager'',''scientifique'']))) with check ((select private.a_role(array[''manager'',''scientifique''])))',t);
 end loop;
end $$;
create policy staff_notes_read on public.notes_examens for select to authenticated using ((select private.a_role(array['manager','scientifique','secretaire','president'])));
create policy secretariat_dortoirs on public.dortoirs for all to authenticated using ((select private.a_role(array['manager','secretaire']))) with check ((select private.a_role(array['manager','secretaire'])));
create policy staff_reference on public.config_reference_id for all to authenticated using ((select private.a_role(array['manager','secretaire','financier','president']))) with check ((select private.a_role(array['manager','secretaire','financier','president'])));

create policy staff_photo_sessions on public.photo_sessions for all to authenticated using ((select private.a_role(array['manager','secretaire']))) with check ((select private.a_role(array['manager','secretaire'])));
create policy scan_photo_read on public.photo_sessions for select to anon using (token = nullif(current_setting('request.headers',true)::jsonb ->> 'x-photo-token',''));
create policy scan_photo_update on public.photo_sessions for update to anon using (token = nullif(current_setting('request.headers',true)::jsonb ->> 'x-photo-token','') and status = 'pending' and expires_at > now()) with check (token = nullif(current_setting('request.headers',true)::jsonb ->> 'x-photo-token','') and status in ('used','expired'));
-- Un téléphone ne peut modifier que la photo et l'état de sa session.
revoke update on public.photo_sessions from anon;
grant update (photo_url,status) on public.photo_sessions to anon;

drop policy if exists "test lecture membres" on public.membres_organisation;
drop policy if exists "test suppression membres" on public.membres_organisation;
revoke select, delete on public.membres_organisation from anon;
drop policy if exists "lecture membres autorisee" on public.membres_organisation;
drop policy if exists "suppression membres autorisee" on public.membres_organisation;
create policy bureau_lecture_membres on public.membres_organisation for select to authenticated using ((select private.a_role(array['manager','secretaire'])));
create policy bureau_suppression_membres on public.membres_organisation for delete to authenticated using ((select private.a_role(array['manager','secretaire'])));
drop policy if exists "test lecture photos membres" on storage.objects;
drop policy if exists "test suppression photos membres" on storage.objects;
drop policy if exists "lecture photos membres autorisee" on storage.objects;
drop policy if exists "suppression photos membres autorisee" on storage.objects;
create policy bureau_lecture_photos_membres on storage.objects for select to authenticated using (bucket_id = 'photos-membres' and (select private.a_role(array['manager','secretaire'])));
create policy bureau_suppression_photos_membres on storage.objects for delete to authenticated using (bucket_id = 'photos-membres' and (select private.a_role(array['manager','secretaire'])));

-- Les vues doivent respecter les politiques des tables sous-jacentes.
alter view public.v_global_dashboard_stats set (security_invoker = true);
alter view public.v_president_dashboard_stats set (security_invoker = true);
alter view public.vue_statistiques_dortoirs set (security_invoker = true);
alter view public.vue_statistiques_globales set (security_invoker = true);
alter view public.vue_statistiques_niveaux_formation set (security_invoker = true);

-- Les fonctions privilégiées ne doivent pas être appelables sans contrôle.
alter function public.add_payment(uuid,integer,text,text,text,uuid) set schema private;
revoke all on function private.add_payment(uuid,integer,text,text,text,uuid) from public, anon, authenticated;
create function public.add_payment(p_inscription_id uuid, p_montant integer, p_mode_paiement text default 'especes', p_type_paiement text default 'inscription', p_statut text default 'attente', p_acteur uuid default null)
returns json language plpgsql security definer set search_path = '' as $$
begin
 if private.a_role(array['manager','secretaire','financier','president']) then
   return private.add_payment(p_inscription_id,p_montant,p_mode_paiement,p_type_paiement,p_statut,(select auth.uid()));
 end if;
 if p_statut = 'attente' and exists(select 1 from public.inscriptions where id = p_inscription_id and chef_quartier_id = private.section_id()) then
   return private.add_payment(p_inscription_id,p_montant,p_mode_paiement,p_type_paiement,'attente',null);
 end if;
 raise exception 'Accès refusé';
end $$;
revoke all on function public.add_payment(uuid,integer,text,text,text,uuid) from public;
grant execute on function public.add_payment(uuid,integer,text,text,text,uuid) to anon, authenticated;

alter function public.archive_inscription(uuid,uuid,text) set schema private;
revoke all on function private.archive_inscription(uuid,uuid,text) from public, anon, authenticated;
create function public.archive_inscription(p_inscription_id uuid,p_acteur uuid,p_motif text default null) returns json language plpgsql security definer set search_path = '' as $$
begin
 if not private.a_role(array['manager','secretaire']) then raise exception 'Accès refusé'; end if;
 return private.archive_inscription(p_inscription_id,(select auth.uid()),p_motif);
end $$;
revoke all on function public.archive_inscription(uuid,uuid,text) from public, anon;
grant execute on function public.archive_inscription(uuid,uuid,text) to authenticated;

alter function public.restore_inscription(uuid,uuid) set schema private;
revoke all on function private.restore_inscription(uuid,uuid) from public, anon, authenticated;
create function public.restore_inscription(p_archive_id uuid,p_acteur uuid) returns json language plpgsql security definer set search_path = '' as $$
begin
 if not private.a_role(array['manager','secretaire']) then raise exception 'Accès refusé'; end if;
 return private.restore_inscription(p_archive_id,(select auth.uid()));
end $$;
revoke all on function public.restore_inscription(uuid,uuid) from public, anon;
grant execute on function public.restore_inscription(uuid,uuid) to authenticated;

revoke execute on function public.sync_inscription_montant(uuid) from public, anon, authenticated;
revoke execute on function public.add_payment_section(uuid,text,uuid,integer) from public, anon, authenticated;
revoke execute on function public.get_section_inscriptions(uuid,text) from public, anon, authenticated;
revoke execute on function public.verify_section_password(uuid,text) from public, anon, authenticated;

-- TRUNCATE contourne RLS et n'est jamais nécessaire au client.
do $$ declare t record; begin
 for t in select tablename from pg_tables where schemaname='public' loop
   execute format('revoke truncate, references, trigger on table public.%I from public, anon, authenticated', t.tablename);
 end loop;
end $$;

-- Les comptes en attente ne peuvent pas supprimer les photos des participants.
drop policy if exists photos_participants_auth_delete on storage.objects;
create policy bureau_suppression_photos_participants on storage.objects for delete to authenticated using (bucket_id = 'photos-participants' and (select private.a_role(array['manager','secretaire'])));

-- Le compteur est privé ; seul le déclencheur d'inscription peut le faire avancer.
alter function public.set_reference_id() security definer;
alter function public.set_reference_id() set search_path = public, pg_temp;
revoke execute on function public.generate_reference_id() from public, anon, authenticated;
