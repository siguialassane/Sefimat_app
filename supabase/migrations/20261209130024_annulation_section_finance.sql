alter table public.inscriptions_archive
  add column annulation_finance boolean not null default false;

create function private.annuler_inscription_section(p_id uuid, p_motif text, p_montant integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  dossier public.inscriptions%rowtype;
  motif text := regexp_replace(coalesce(p_motif, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g');
  dehors bigint;
  recu boolean;
  archive json;
begin
  if not private.a_role(array['financier']) then
    raise exception 'Action réservée à la finance.' using errcode = '42501';
  end if;
  if char_length(motif) not between 1 and 1000 then
    raise exception 'Renseignez un motif de 1 à 1 000 caractères.';
  end if;

  select * into dossier from public.inscriptions where id = p_id for update;
  if not found then raise exception 'Cette inscription n’est plus active.'; end if;
  if dossier.created_by is distinct from 'president' or dossier.chef_quartier_id is null then
    raise exception 'Seules les inscriptions de section peuvent être annulées ici.';
  end if;

  -- Une réception en caisse verrouille d'abord le versement. Si elle est en
  -- cours, on libère le dossier immédiatement et on demande de réessayer.
  perform 1 from public.paiements where inscription_id = p_id for update nowait;
  select coalesce(sum(montant) filter (where statut = 'attente' or statut is null), 0),
         coalesce(bool_or(statut = 'validé'), false)
    into dehors, recu from public.paiements where inscription_id = p_id;
  if recu or coalesce(dossier.montant_valide, 0) <> 0 then
    raise exception 'Un versement est déjà reçu en caisse. Cette annulation est indisponible.';
  end if;
  if dehors <= 0 or dehors is distinct from p_montant::bigint then
    raise exception 'Le montant en attente a changé. Actualisez le dossier avant de réessayer.';
  end if;

  archive := private.archive_inscription(p_id, auth.uid(), motif);
  if (archive->>'success')::boolean is distinct from true then
    raise exception 'Archivage impossible : %', archive->>'error';
  end if;
  update public.inscriptions_archive set annulation_finance = true
  where id = (archive->>'archive_id')::uuid;
  if not found then raise exception 'Archive introuvable.'; end if;
exception when lock_not_available then
  raise exception 'Un versement de ce dossier est en cours de modification. Actualisez puis réessayez.';
end $$;

revoke all on function private.annuler_inscription_section(uuid,text,integer) from public, anon;
grant execute on function private.annuler_inscription_section(uuid,text,integer) to authenticated;
create function public.annuler_inscription_section(p_id uuid, p_motif text, p_montant integer)
returns void language sql security invoker set search_path = '' as $$
  select private.annuler_inscription_section(p_id, p_motif, p_montant);
$$;
revoke all on function public.annuler_inscription_section(uuid,text,integer) from public, anon;
grant execute on function public.annuler_inscription_section(uuid,text,integer) to authenticated;

-- La restauration standard réinjecterait aussi le versement rendu au participant.
create function private.proteger_archive_annulation_finance()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.annulation_finance and new.restored_at is distinct from old.restored_at then
    raise exception 'Une inscription annulée avec remboursement doit être créée à nouveau.';
  end if;
  return new;
end $$;
create trigger proteger_archive_annulation_finance before update of restored_at
on public.inscriptions_archive for each row execute function private.proteger_archive_annulation_finance();
