-- Supabase SQL Editor: run the complete file after public.is_admin() exists.
-- The global Storage limit must allow 45 MiB (47,185,920 bytes); Free caps it at 50 MB.
-- Public reads include object listings. Keep private material in a separate bucket.
begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listings', 'listings', true, 47185920, array[
  'image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime'
])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Replace only this application's policies. Keep all other buckets intact.
drop policy if exists ccmb_listings_public_read on storage.objects;
drop policy if exists ccmb_listings_auth_insert on storage.objects;
drop policy if exists ccmb_listings_owner_update on storage.objects;
drop policy if exists ccmb_listings_owner_delete on storage.objects;
drop policy if exists ccmb_listings_insert_guard on storage.objects;
drop policy if exists ccmb_listings_update_guard on storage.objects;
drop policy if exists ccmb_listings_delete_guard on storage.objects;

create policy ccmb_listings_public_read on storage.objects
  for select to anon, authenticated using (bucket_id = 'listings');

-- A permissive grant AND the restrictive guards below must both pass.
-- The guards also constrain pre-existing, permissive dashboard policies.
create policy ccmb_listings_auth_insert on storage.objects
  for insert to authenticated with check (bucket_id = 'listings');
create policy ccmb_listings_owner_update on storage.objects
  for update to authenticated using (bucket_id = 'listings') with check (bucket_id = 'listings');
create policy ccmb_listings_owner_delete on storage.objects
  for delete to authenticated using (bucket_id = 'listings');

-- The first folder must match the complete UID, not a filename or a prefix.
-- Only admins may write outside UID folders, including feedbacks/ and species/.
create policy ccmb_listings_insert_guard on storage.objects as restrictive
  for insert to anon, authenticated with check (
    bucket_id <> 'listings' or (current_user = 'authenticated' and (
      (storage.foldername(name))[1] = (select auth.uid()::text) or (select public.is_admin())
    ))
  );
create policy ccmb_listings_update_guard on storage.objects as restrictive
  for update to anon, authenticated using (
    bucket_id <> 'listings' or (current_user = 'authenticated' and (
      (storage.foldername(name))[1] = (select auth.uid()::text) or (select public.is_admin())
    ))
  ) with check (
    bucket_id <> 'listings' or (current_user = 'authenticated' and (
      (storage.foldername(name))[1] = (select auth.uid()::text) or (select public.is_admin())
    ))
  );
create policy ccmb_listings_delete_guard on storage.objects as restrictive
  for delete to anon, authenticated using (
    bucket_id <> 'listings' or (current_user = 'authenticated' and (
      (storage.foldername(name))[1] = (select auth.uid()::text) or (select public.is_admin())
    ))
  );

commit;
