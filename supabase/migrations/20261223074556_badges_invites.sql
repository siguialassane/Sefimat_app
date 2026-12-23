create table public.invites_badges (
    id uuid primary key default gen_random_uuid(),
    nom text not null check (char_length(btrim(nom)) between 1 and 100),
    prenom text not null check (char_length(btrim(prenom)) between 1 and 150),
    telephone text not null check (char_length(btrim(telephone)) between 1 and 30),
    fonction text not null check (fonction in ('PRÉSIDENT', 'IMAM DU CAMP', 'SR', 'AMIR', 'AUTRE')),
    photo_path text not null unique check (
        photo_path ~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}[.](jpg|png|webp)$'
    ),
    created_at timestamptz not null default now()
);

alter table public.invites_badges enable row level security;
revoke all on public.invites_badges from anon, authenticated;
grant insert (nom, prenom, telephone, fonction, photo_path) on public.invites_badges to anon, authenticated;
grant select, delete on public.invites_badges to authenticated;

create policy invites_inscription on public.invites_badges
for insert to anon, authenticated with check (true);

create policy invites_lecture on public.invites_badges
for select to authenticated using (
    (select private.a_role(array['manager', 'secretaire', 'scientifique']))
);

create policy invites_suppression on public.invites_badges
for delete to authenticated using (
    (select private.a_role(array['manager', 'secretaire']))
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos-invites', 'photos-invites', false, 3145728, array['image/jpeg', 'image/png', 'image/webp']);

create policy invites_photo_depot on storage.objects
for insert to anon, authenticated with check (
    bucket_id = 'photos-invites'
    and name ~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}[.](jpg|png|webp)$'
);

create policy invites_photo_lecture on storage.objects
for select to authenticated using (
    bucket_id = 'photos-invites'
    and (select private.a_role(array['manager', 'secretaire', 'scientifique']))
);

create policy invites_photo_suppression on storage.objects
for delete to authenticated using (
    bucket_id = 'photos-invites'
    and (select private.a_role(array['manager', 'secretaire']))
);

alter publication supabase_realtime add table public.invites_badges;
