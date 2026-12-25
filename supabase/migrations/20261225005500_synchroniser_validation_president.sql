create table private.correction_validation_president_20261225 (
    inscription_id uuid primary key,
    ancien_statut text not null,
    ancien_workflow text not null,
    ancien_updated_at timestamptz,
    corrige_le timestamptz not null default now()
);
revoke all on private.correction_validation_president_20261225 from public, anon, authenticated;

insert into private.correction_validation_president_20261225
    (inscription_id, ancien_statut, ancien_workflow, ancien_updated_at)
select id, statut::text, workflow_status, updated_at
from public.inscriptions
where created_by = 'president' and statut = 'valide' and workflow_status = 'pending_secretariat';

update public.inscriptions
set workflow_status = 'completed'
where id in (select inscription_id from private.correction_validation_president_20261225)
  and created_by = 'president' and statut = 'valide' and workflow_status = 'pending_secretariat';

create function private.synchroniser_validation_president()
returns trigger language plpgsql set search_path = '' as $$
begin
    if new.created_by = 'president' and new.statut = 'valide'
       and old.statut is distinct from new.statut then
        if old.workflow_status is distinct from 'pending_secretariat' and old.workflow_status is distinct from 'completed' then
            raise exception 'Le dossier doit être validé par la finance avant sa validation par le secrétariat.';
        end if;
        if new.dossier_complet is false then
            raise exception 'Complétez le dossier avant de le valider.';
        end if;
        if old.workflow_status = 'pending_secretariat' and new.workflow_status = 'pending_secretariat' then
            new.workflow_status := 'completed';
            new.valide_par_secretariat := coalesce(new.valide_par_secretariat, auth.uid());
            new.date_validation_secretariat := coalesce(new.date_validation_secretariat, now());
        end if;
    end if;
    return new;
end $$;
revoke all on function private.synchroniser_validation_president() from public, anon, authenticated;
create trigger synchroniser_validation_president
before update of statut on public.inscriptions
for each row execute function private.synchroniser_validation_president();
