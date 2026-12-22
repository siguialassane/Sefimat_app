create policy scientifique_lecture_membres_badges on public.membres_organisation for select to authenticated
using ((select private.a_role(array['scientifique'])));
create policy scientifique_lecture_photos_badges on storage.objects for select to authenticated
using (bucket_id = 'photos-membres' and (select private.a_role(array['scientifique'])));
