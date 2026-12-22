-- Chaque nouvelle demande reçoit immédiatement sa fonction opérationnelle.
-- Le rôle administrateur reste réservé à une attribution par un administrateur.
create or replace function private.creer_compte_bureau()
returns trigger language plpgsql security definer set search_path = '' as $$
declare fonction text;
begin
  if new.raw_user_meta_data ->> 'type_compte' = 'bureau' then
    fonction := new.raw_user_meta_data ->> 'fonction';
    if fonction is null or fonction not in ('secretaire','financier','scientifique','president','manager_section') then
      raise exception 'Fonction invalide';
    end if;
    insert into public.comptes_bureau(user_id, nom, prenom, telephone, fonction_demandee, role, statut)
    values (new.id, trim(new.raw_user_meta_data ->> 'nom'), trim(new.raw_user_meta_data ->> 'prenom'), new.phone, fonction, fonction, 'actif');
  end if;
  return new;
end $$;
update public.comptes_bureau set role=fonction_demandee, statut='actif', updated_at=now()
where statut='en_attente' and fonction_demandee in ('secretaire','financier','scientifique','president','manager_section');
