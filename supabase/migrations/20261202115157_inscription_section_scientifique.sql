-- Indicateur distinct du circuit de validation existant.
alter table public.inscriptions add column if not exists a_completer_scientifique boolean not null default false;
-- Les dossiers de section existants dont des informations manquent sont signalés.
update public.inscriptions set a_completer_scientifique = true
where created_by = 'president' and (nullif(trim(photo_url),'') is null or sexe is null or niveau_etude is null or nullif(trim(lieu_habitation),'') is null or nullif(trim(numero_urgence),'') is null);

-- La création d'un dossier de section et de son éventuel versement est atomique.
create or replace function private.inscrire_section(p_data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_section uuid := private.section_id();
  v_inscription uuid;
  v_montant integer := coalesce(nullif(p_data->>'montant_paye','')::integer, 0);
  v_result json;
  v_photo text := nullif(trim(p_data->>'photo_url'), '');
begin
  if v_section is null then raise exception 'Lien de section invalide'; end if;
  if length(trim(coalesce(p_data->>'nom',''))) < 2 or length(trim(coalesce(p_data->>'prenom',''))) < 2
     or coalesce(nullif(p_data->>'age','')::integer,0) not between 1 and 120
     or length(trim(coalesce(p_data->>'nom_parent',''))) < 2 or length(trim(coalesce(p_data->>'numero_parent',''))) < 8 then
    raise exception 'Renseignez le nom, le prénom, l’âge, le nom et le numéro du parent';
  end if;
  if v_montant < 0 or v_montant > 5000 then raise exception 'Montant invalide'; end if;
  if coalesce(p_data->>'mode_paiement','especes') not in ('especes','mobile_money','virement') then raise exception 'Mode de paiement invalide'; end if;
  if v_photo is not null and v_photo not like 'https://ajtdfnplpbzansdkduvg.supabase.co/storage/v1/object/public/photos-participants/%' then raise exception 'Photo invalide'; end if;
  insert into public.inscriptions (nom, prenom, age, sexe, niveau_etude, telephone, ecole, nom_parent, prenom_parent, numero_parent, lieu_habitation, nombre_participations, numero_urgence, chef_quartier_id, type_inscription, statut, photo_url, montant_total_paye, statut_paiement, mode_paiement, created_by, workflow_status, dossier_complet, a_completer_scientifique)
  values (trim(p_data->>'nom'), trim(p_data->>'prenom'), (p_data->>'age')::integer,
    nullif(p_data->>'sexe','')::public.sexe_enum, nullif(p_data->>'niveau_etude','')::public.niveau_etude_enum, nullif(trim(p_data->>'telephone'),''), nullif(trim(p_data->>'ecole'),''),
    trim(p_data->>'nom_parent'), nullif(trim(p_data->>'prenom_parent'),''), trim(p_data->>'numero_parent'), nullif(trim(p_data->>'lieu_habitation'),''),
    nullif(p_data->>'nombre_participations','')::integer, nullif(trim(p_data->>'numero_urgence'),''), v_section, 'en_ligne', 'en_attente', v_photo,
    0, 'non_payé', coalesce(nullif(p_data->>'mode_paiement',''),'especes'), 'president', 'pending_finance', true, true)
  returning id into v_inscription;
  if v_montant > 0 then
    v_result := private.add_payment(v_inscription, v_montant, coalesce(nullif(p_data->>'mode_paiement',''),'especes'), 'inscription', 'attente', null);
    if coalesce((v_result->>'success')::boolean,false) is not true then raise exception '%', coalesce(v_result->>'error','Échec du paiement'); end if;
  end if;
  return jsonb_build_object('id', v_inscription);
end $$;
revoke all on function private.inscrire_section(jsonb) from public;
grant execute on function private.inscrire_section(jsonb) to anon, authenticated;
create or replace function public.inscrire_section(p_data jsonb) returns jsonb language sql security invoker set search_path = '' as $$ select private.inscrire_section(p_data) $$;
revoke all on function public.inscrire_section(jsonb) from public;
grant execute on function public.inscrire_section(jsonb) to anon, authenticated;

-- La cellule scientifique ne peut modifier que les informations personnelles du dossier président.
create or replace function private.completer_dossier_scientifique(p_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_row public.inscriptions%rowtype; v_complete boolean := coalesce((p_data->>'completion_scientifique')::boolean, false);
begin
  if not private.a_role(array['scientifique']) then raise exception 'Accès refusé'; end if;
  select * into v_row from public.inscriptions where id=p_id and created_by='president' for update;
  if not found then raise exception 'Dossier introuvable'; end if;
  if length(trim(coalesce(p_data->>'nom',''))) < 2 or length(trim(coalesce(p_data->>'prenom',''))) < 2
     or coalesce(nullif(p_data->>'age','')::integer,0) not between 1 and 120
     or length(trim(coalesce(p_data->>'nom_parent',''))) < 2 or length(trim(coalesce(p_data->>'numero_parent',''))) < 8 then raise exception 'Informations obligatoires invalides'; end if;
  if nullif(p_data->>'photo_url','') is not null and p_data->>'photo_url' not like 'https://ajtdfnplpbzansdkduvg.supabase.co/storage/v1/object/public/photos-participants/%' then raise exception 'Photo invalide'; end if;
  update public.inscriptions set
    nom=trim(p_data->>'nom'), prenom=trim(p_data->>'prenom'), age=(p_data->>'age')::integer,
    sexe=nullif(p_data->>'sexe','')::public.sexe_enum, niveau_etude=nullif(p_data->>'niveau_etude','')::public.niveau_etude_enum,
    telephone=nullif(trim(p_data->>'telephone'),''), ecole=nullif(trim(p_data->>'ecole'),''),
    nom_parent=trim(p_data->>'nom_parent'), prenom_parent=nullif(trim(p_data->>'prenom_parent'),''), numero_parent=trim(p_data->>'numero_parent'),
    lieu_habitation=nullif(trim(p_data->>'lieu_habitation'),''), nombre_participations=nullif(p_data->>'nombre_participations','')::integer,
    numero_urgence=nullif(trim(p_data->>'numero_urgence'),''), photo_url=nullif(p_data->>'photo_url',''), a_completer_scientifique=not v_complete
  where id=p_id;
  return jsonb_build_object('completion_scientifique', v_complete);
end $$;
revoke all on function private.completer_dossier_scientifique(uuid,jsonb) from public, anon;
grant execute on function private.completer_dossier_scientifique(uuid,jsonb) to authenticated;
create or replace function public.completer_dossier_scientifique(p_id uuid, p_data jsonb) returns jsonb language sql security invoker set search_path = '' as $$ select private.completer_dossier_scientifique(p_id, p_data) $$;
revoke all on function public.completer_dossier_scientifique(uuid,jsonb) from public, anon;
grant execute on function public.completer_dossier_scientifique(uuid,jsonb) to authenticated;
