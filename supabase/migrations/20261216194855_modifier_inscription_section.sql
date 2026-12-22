create function private.modifier_inscription_section(p_id uuid, p_changements jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  section uuid := private.section_id();
  dossier public.inscriptions%rowtype;
  correction public.inscriptions%rowtype;
begin
  if section is null then raise exception 'Lien de section invalide.' using errcode = '42501'; end if;
  select * into dossier from public.inscriptions
  where id = p_id and chef_quartier_id = section and created_by = 'president'
  for update;
  if not found then raise exception 'Cette inscription est introuvable dans votre section.'; end if;

  if jsonb_typeof(p_changements) is distinct from 'object' or p_changements = '{}'::jsonb
    or p_changements - array['nom','prenom','age','nom_parent','numero_parent','sexe',
      'niveau_etude','telephone','ecole','prenom_parent','lieu_habitation',
      'numero_urgence','nombre_participations','photo_url'] <> '{}'::jsonb then
    raise exception 'Informations de modification invalides.';
  end if;
  correction := jsonb_populate_record(dossier, p_changements);
  if (p_changements ? 'nom' and length(trim(coalesce(correction.nom,''))) < 2)
    or (p_changements ? 'prenom' and length(trim(coalesce(correction.prenom,''))) < 2)
    or (p_changements ? 'age' and coalesce(correction.age,0) not between 1 and 120)
    or (p_changements ? 'nom_parent' and length(trim(coalesce(correction.nom_parent,''))) < 2)
    or (p_changements ? 'numero_parent' and length(trim(coalesce(correction.numero_parent,''))) < 8)
    or coalesce(correction.nombre_participations,0) < 0 and p_changements ? 'nombre_participations' then
    raise exception 'Vérifiez les informations saisies.';
  end if;
  if p_changements ? 'photo_url' and coalesce(correction.photo_url,'') !~
    '^https://ajtdfnplpbzansdkduvg[.]supabase[.]co/storage/v1/object/public/photos-participants/president_[0-9]+_[a-z0-9]+[.](jpg|jpeg|png|webp|heic|heif)$' then
    raise exception 'Photo invalide.';
  end if;

  update public.inscriptions set
    nom = correction.nom, prenom = correction.prenom, age = correction.age,
    nom_parent = correction.nom_parent, numero_parent = correction.numero_parent,
    sexe = correction.sexe, niveau_etude = correction.niveau_etude, telephone = correction.telephone,
    ecole = correction.ecole, prenom_parent = correction.prenom_parent,
    lieu_habitation = correction.lieu_habitation, numero_urgence = correction.numero_urgence,
    nombre_participations = correction.nombre_participations, photo_url = correction.photo_url
  where id = dossier.id;
end $$;

revoke all on function private.modifier_inscription_section(uuid,jsonb) from public;
grant execute on function private.modifier_inscription_section(uuid,jsonb) to anon, authenticated;
create function public.modifier_inscription_section(p_id uuid, p_changements jsonb)
returns void language sql security invoker set search_path = '' as $$
  select private.modifier_inscription_section(p_id, p_changements);
$$;
revoke all on function public.modifier_inscription_section(uuid,jsonb) from public;
grant execute on function public.modifier_inscription_section(uuid,jsonb) to anon, authenticated;
