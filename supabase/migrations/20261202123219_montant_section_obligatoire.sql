-- Le versement initial doit être renseigné pour toute nouvelle inscription de section.
create or replace function private.inscrire_section(p_data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_section uuid := private.section_id();
  v_inscription uuid;
  v_montant integer := nullif(p_data->>'montant_paye','')::integer;
  v_result json;
  v_photo text := nullif(trim(p_data->>'photo_url'), '');
begin
  if v_section is null then raise exception 'Lien de section invalide'; end if;
  if length(trim(coalesce(p_data->>'nom',''))) < 2 or length(trim(coalesce(p_data->>'prenom',''))) < 2
     or coalesce(nullif(p_data->>'age','')::integer,0) not between 1 and 120
     or length(trim(coalesce(p_data->>'nom_parent',''))) < 2 or length(trim(coalesce(p_data->>'numero_parent',''))) < 8 then
    raise exception 'Renseignez le nom, le prénom, l’âge, le nom et le numéro du parent';
  end if;
  if v_montant is null or v_montant < 1 or v_montant > 5000 then raise exception 'Indiquez un montant versé entre 1 et 5 000 FCFA'; end if;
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
