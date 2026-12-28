-- Chim Cảnh Miền Bắc • V3 Flagship
-- Chạy sau migration_storage_rls_fix.sql trong Supabase SQL Editor.
-- Có thể chạy lại toàn bộ tệp; chỉ bật V3 khi giao dịch thành công.
begin;

-- Giá tính theo đồng, cùng kiểu với listings.price. Bằng giá bán không phải giảm giá.
alter table public.listings
  add column if not exists original_price bigint
    constraint listings_original_price_check check (
      original_price is null or (original_price > 0 and (price is null or original_price >= price))
    ),
  add column if not exists bird_profile jsonb default '{}'::jsonb
    constraint listings_bird_profile_check check (
      bird_profile is null or (
        jsonb_typeof(bird_profile) = 'object'
        and octet_length(bird_profile::text) <= 16384
        and bird_profile - array['tameness','origin','plumage','diet','style','notes'] = '{}'::jsonb
        and not jsonb_path_exists(bird_profile, '$.* ? (@.type() != "string")')
      )
    );

create table if not exists public.care_guides (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug collate "C" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (title ~ '[^[:space:]]'),
  summary text default '',
  content text not null default '',
  -- Ảnh bìa chỉ lưu đường dẫn hoặc URL web, không nhúng dữ liệu ảnh.
  cover_image text default '' check (
    cover_image !~ '[[:cntrl:]]' and strpos(cover_image, chr(92)) = 0
    and (cover_image = '' or cover_image ~* '^https?://[^/[:space:]]'
         or (cover_image !~ '^[^/?#]*:' and cover_image !~ '^[[:space:]]|^//'))
  ),
  category text default '',
  related_species_id uuid references public.species(id) on delete set null,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint care_guides_published_content_check check (not is_published or content ~ '[^[:space:]]')
);

create index if not exists idx_care_guides_published_created
  on public.care_guides (created_at desc) where is_published;
create index if not exists idx_care_guides_species on public.care_guides (related_species_id);

drop trigger if exists trg_care_guides_updated_at on public.care_guides;
create trigger trg_care_guides_updated_at before update on public.care_guides
  for each row execute function public.set_updated_at();

alter table public.care_guides enable row level security;
revoke all on public.care_guides from public, anon, authenticated;
grant select on public.care_guides to anon, authenticated;
grant insert, update, delete on public.care_guides to authenticated;

drop policy if exists care_guides_published_read on public.care_guides;
create policy care_guides_published_read on public.care_guides
  for select to anon, authenticated using (is_published);
drop policy if exists care_guides_admin_all on public.care_guides;
create policy care_guides_admin_all on public.care_guides
  for all to authenticated using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- Bucket listings vẫn công khai. Bổ sung chốt AND riêng để các quyền ghi
-- trong thư mục UID cũ không cho phép thành viên sửa <uid>/guides/.
-- Kiểm tra cả nguồn và đích khi đổi tên; không cấp quyền mới ở bucket khác.
drop policy if exists ccmb_guides_insert_guard on storage.objects;
create policy ccmb_guides_insert_guard on storage.objects as restrictive
  for insert to anon, authenticated with check (
    bucket_id <> 'listings' or name !~ '(^|/)guides/'
    or (current_user = 'authenticated' and (select public.is_admin()))
  );
drop policy if exists ccmb_guides_update_guard on storage.objects;
create policy ccmb_guides_update_guard on storage.objects as restrictive
  for update to anon, authenticated using (
    bucket_id <> 'listings' or name !~ '(^|/)guides/'
    or (current_user = 'authenticated' and (select public.is_admin()))
  ) with check (
    bucket_id <> 'listings' or name !~ '(^|/)guides/'
    or (current_user = 'authenticated' and (select public.is_admin()))
  );
drop policy if exists ccmb_guides_delete_guard on storage.objects;
create policy ccmb_guides_delete_guard on storage.objects as restrictive
  for delete to anon, authenticated using (
    bucket_id <> 'listings' or name !~ '(^|/)guides/'
    or (current_user = 'authenticated' and (select public.is_admin()))
  );

insert into public.site_settings (key, value) values ('v3_flagship', 'true'::jsonb)
on conflict (key) do update set value = excluded.value
where public.site_settings.value is distinct from excluded.value;
notify pgrst, 'reload schema';
commit;
