create function private.restaurer_annulation_finance(p_archive_id uuid, p_argent_toujours_dehors boolean)
returns json language plpgsql security definer set search_path = '' as $$
declare
  archive public.inscriptions_archive%rowtype;
  resultat json;
begin
  if not private.a_role(array['manager','secretaire']) then
    raise exception 'Restauration réservée au secrétariat et à l’administration.' using errcode = '42501';
  end if;
  if p_argent_toujours_dehors is distinct from true then
    raise exception 'Confirmez que le président détient toujours les versements.';
  end if;
  select * into archive from public.inscriptions_archive where id = p_archive_id for update;
  if not found or not archive.annulation_finance or archive.restored_at is not null then
    raise exception 'Annulation introuvable ou déjà restaurée.';
  end if;

  -- L’archive reste verrouillée. Le marqueur est rétabli dans la même
  -- transaction pour conserver la classification dans l’historique.
  update public.inscriptions_archive set annulation_finance = false where id = p_archive_id;
  resultat := private.restore_inscription(p_archive_id, auth.uid());
  if (resultat->>'success')::boolean is distinct from true then
    raise exception 'Restauration impossible : %', resultat->>'error';
  end if;
  update public.inscriptions_archive set annulation_finance = true where id = p_archive_id;
  return resultat;
end $$;

revoke all on function private.restaurer_annulation_finance(uuid,boolean) from public, anon;
grant execute on function private.restaurer_annulation_finance(uuid,boolean) to authenticated;
create function public.restaurer_annulation_finance(p_archive_id uuid, p_argent_toujours_dehors boolean)
returns json language sql security invoker set search_path = '' as $$
  select private.restaurer_annulation_finance(p_archive_id, p_argent_toujours_dehors);
$$;
revoke all on function public.restaurer_annulation_finance(uuid,boolean) from public, anon;
grant execute on function public.restaurer_annulation_finance(uuid,boolean) to authenticated;
