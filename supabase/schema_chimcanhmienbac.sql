-- =====================================================================
-- chimcanhmienbac (Chim Cảnh Miền Bắc) — Supabase Schema
-- Chạy toàn bộ file này trong SQL Editor của project Supabase MỚI.
-- An toàn khi chạy lại (IF NOT EXISTS / CREATE OR REPLACE).
-- TUYỆT ĐỐI KHÔNG chạy đè lên database của project shopacctghv cũ.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Helper Functions ----------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- 1. profiles ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique,
  full_name text not null default '',
  phone text not null default '',
  zalo text not null default '',
  avatar_url text not null default '',
  province text not null default 'Hà Nội',
  district text not null default '',
  role text not null default 'USER' check (role in ('USER', 'ADMIN')),
  is_verified_seller boolean not null default false,
  is_banned boolean not null default false,
  sold_count integer not null default 0 check (sold_count >= 0),
  rating_avg numeric(3,2) not null default 0 check (rating_avg >= 0 and rating_avg <= 5),
  rating_count integer not null default 0 check (rating_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'ADMIN' and coalesce(is_banned, false) = false
  );
$$;

-- Auto-create profile when user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(coalesce(new.email, 'user'), '@', 1)),
    'USER'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Protect sensitive profile columns from self-escalation
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_user in ('postgres', 'service_role') or public.is_admin() then
    return new;
  end if;
  new.role = old.role;
  new.is_verified_seller = old.is_verified_seller;
  new.is_banned = old.is_banned;
  new.sold_count = old.sold_count;
  new.rating_avg = old.rating_avg;
  new.rating_count = old.rating_count;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_fields on public.profiles;
create trigger trg_protect_profile_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

-- ---------- 2. species (Loài chim) ----------
create table if not exists public.species (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  image_url text not null default '',
  emoji text not null default '🐦',
  group_type text not null default 'PRIMARY' check (group_type in ('PRIMARY', 'MORE')),
  is_active boolean not null default true,
  sort_order integer not null default 100,
  created_at timestamptz not null default now()
);

create index if not exists idx_species_active_sort on public.species (is_active, group_type, sort_order);

-- ---------- 3. accessory_categories (Danh mục phụ kiện) ----------
create table if not exists public.accessory_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  icon text not null default '🧺',
  is_active boolean not null default true,
  sort_order integer not null default 100,
  created_at timestamptz not null default now()
);

create index if not exists idx_acc_cat_active_sort on public.accessory_categories (is_active, sort_order);

-- ---------- 4. locations (Khu vực Miền Bắc) ----------
create table if not exists public.locations (
  id uuid primary key default gen_random_uuid(),
  province text not null,
  district text not null default '',
  is_featured boolean not null default false,
  sort_order integer not null default 100,
  unique (province, district)
);

create index if not exists idx_locations_province on public.locations (province, is_featured, sort_order);

-- ---------- 5. site_settings (CMS cấu hình website & liên hệ) ----------
create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_site_settings_updated_at on public.site_settings;
create trigger trg_site_settings_updated_at
  before update on public.site_settings
  for each row execute function public.set_updated_at();

-- ---------- 6. listings (Tin đăng Chim cảnh & Phụ kiện) ----------
create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  code text unique not null default ('CC-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))),
  user_id uuid not null references public.profiles(id) on delete cascade,
  item_type text not null default 'BIRD' check (item_type in ('BIRD', 'ACCESSORY')),
  species_id uuid references public.species(id) on delete set null,
  accessory_category_id uuid references public.accessory_categories(id) on delete set null,
  title text not null,
  description text not null default '',
  price bigint check (price is null or price >= 0),
  price_negotiable boolean not null default false,
  age_group text not null default 'ADULT' check (age_group in ('CHICK', 'ADULT', 'BOI', 'THUAN', 'NA')),
  gender text not null default 'UNKNOWN' check (gender in ('MALE', 'FEMALE', 'PAIR', 'UNKNOWN')),
  bird_traits text not null default '',
  stock_qty integer not null default 1 check (stock_qty >= 0),
  province text not null default 'Hà Nội',
  district text not null default '',
  ward text not null default '',
  contact_phone text not null default '',
  contact_zalo text not null default '',
  seller_type text not null default 'PERSONAL' check (seller_type in ('SHOP', 'PERSONAL')),
  status text not null default 'PENDING' check (status in ('PENDING', 'APPROVED', 'RESERVED', 'SOLD', 'REJECTED', 'HIDDEN')),
  is_pinned boolean not null default false,
  images jsonb not null default '[]'::jsonb,
  video_url text not null default '',
  view_count integer not null default 0 check (view_count >= 0),
  favorite_count integer not null default 0 check (favorite_count >= 0),
  admin_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_listings_feed on public.listings (status, is_pinned desc, created_at desc);
create index if not exists idx_listings_type_loc on public.listings (item_type, province, district, status);
create index if not exists idx_listings_species on public.listings (species_id, status);
create index if not exists idx_listings_acc_cat on public.listings (accessory_category_id, status);
create index if not exists idx_listings_user on public.listings (user_id, created_at desc);

drop trigger if exists trg_listings_updated_at on public.listings;
create trigger trg_listings_updated_at
  before update on public.listings
  for each row execute function public.set_updated_at();

-- Enforce moderation / role rules when creating or editing listings
create or replace function public.enforce_listing_rules()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_require_approval boolean := true;
  v_allow_posting boolean := true;
  v_auto_publish_shop boolean := true;
  v_is_admin boolean := public.is_admin();
  v_cfg jsonb;
begin
  if current_user in ('postgres', 'service_role') then
    return new;
  end if;

  if v_is_admin then
    select coalesce(value, '{}'::jsonb) into v_cfg from public.site_settings where key = 'posting';
    v_auto_publish_shop := coalesce((v_cfg->>'auto_publish_shop')::boolean, true);
    if tg_op = 'INSERT' and new.seller_type = 'SHOP' and v_auto_publish_shop and new.status = 'PENDING' then
      new.status := 'APPROVED';
    end if;
    return new;
  end if;

  -- Regular user checks
  if exists (select 1 from public.profiles where id = auth.uid() and is_banned = true) then
    raise exception 'Tài khoản của bạn đang bị tạm khóa.';
  end if;

  select coalesce(value, '{}'::jsonb) into v_cfg from public.site_settings where key = 'posting';
  v_allow_posting := coalesce((v_cfg->>'allow_user_posting')::boolean, true);
  v_require_approval := coalesce((v_cfg->>'require_admin_approval')::boolean, true);

  if tg_op = 'INSERT' then
    if not v_allow_posting then
      raise exception 'Hiện hệ thống đang tạm khóa chức năng thành viên đăng tin.';
    end if;
    new.user_id := auth.uid();
    new.seller_type := 'PERSONAL';
    new.is_pinned := false;
    new.status := case when v_require_approval then 'PENDING' else 'APPROVED' end;
    new.view_count := 0;
    new.favorite_count := 0;
  elsif tg_op = 'UPDATE' then
    new.user_id := old.user_id;
    new.seller_type := old.seller_type;
    new.is_pinned := old.is_pinned;
    new.view_count := old.view_count;
    new.favorite_count := old.favorite_count;
    -- User may only mark own listing as SOLD or HIDDEN; otherwise preserve or re-pending
    if new.status is distinct from old.status then
      if new.status not in ('SOLD', 'HIDDEN', 'PENDING') then
        new.status := old.status;
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_listing_rules on public.listings;
create trigger trg_enforce_listing_rules
  before insert or update on public.listings
  for each row execute function public.enforce_listing_rules();

-- ---------- 7. favorites ----------
create table if not exists public.favorites (
  user_id uuid not null references public.profiles(id) on delete cascade,
  listing_id uuid not null references public.listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);

create index if not exists idx_favorites_listing on public.favorites (listing_id);

create or replace function public.sync_favorite_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.listings set favorite_count = favorite_count + 1 where id = new.listing_id;
  elsif tg_op = 'DELETE' then
    update public.listings set favorite_count = greatest(0, favorite_count - 1) where id = old.listing_id;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_sync_favorite_count on public.favorites;
create trigger trg_sync_favorite_count
  after insert or delete on public.favorites
  for each row execute function public.sync_favorite_count();

-- ---------- 8. saved_searches ----------
create table if not exists public.saved_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  keyword text not null default '',
  filters jsonb not null default '{}'::jsonb,
  notify_enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_saved_searches_user on public.saved_searches (user_id);

-- ---------- 9. notifications ----------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text not null default '',
  link text not null default '',
  type text not null default 'SYSTEM' check (type in ('SYSTEM', 'NEW_LISTING', 'LISTING_STATUS', 'COMMENT', 'CONTACT', 'MODERATION')),
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_user_unread on public.notifications (user_id, is_read, created_at desc);

-- Notify admins when a new PENDING listing is created
-- Notify matching saved_search users when a listing becomes APPROVED
create or replace function public.notify_on_listing_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin record;
  v_ss record;
  v_kw text;
  v_sp text;
  v_prov text;
begin
  if tg_op = 'INSERT' and new.status = 'PENDING' then
    for v_admin in select id from public.profiles where role = 'ADMIN' loop
      insert into public.notifications (user_id, title, body, link, type)
      values (
        v_admin.id,
        'Tin mới chờ duyệt',
        left(new.title, 120) || ' (' || coalesce(new.province, '') || ')',
        '#/admin',
        'MODERATION'
      );
    end loop;
  end if;

  if new.status = 'APPROVED' and (tg_op = 'INSERT' or old.status is distinct from 'APPROVED') then
    if tg_op = 'UPDATE' and old.status = 'PENDING' then
      insert into public.notifications (user_id, title, body, link, type)
      values (
        new.user_id,
        'Tin đăng đã được duyệt',
        'Tin "' || left(new.title, 100) || '" đã hiển thị công khai trên chợ.',
        '#/tin/' || new.id::text,
        'LISTING_STATUS'
      );
    end if;

    for v_ss in
      select user_id, keyword, filters
      from public.saved_searches
      where notify_enabled = true and user_id <> new.user_id
    loop
      v_kw := lower(trim(coalesce(v_ss.keyword, '')));
      v_sp := coalesce(v_ss.filters->>'species_id', '');
      v_prov := coalesce(v_ss.filters->>'province', '');

      if (v_kw = '' or lower(new.title || ' ' || new.description || ' ' || new.bird_traits) like '%' || v_kw || '%')
         and (v_sp = '' or v_sp = coalesce(new.species_id::text, ''))
         and (v_prov = '' or v_prov = new.province) then
        insert into public.notifications (user_id, title, body, link, type)
        values (
          v_ss.user_id,
          'Có tin mới khớp tìm kiếm đã lưu',
          left(new.title, 110) || ' • ' || coalesce(new.district, new.province),
          '#/tin/' || new.id::text,
          'NEW_LISTING'
        );
      end if;
    end loop;
  end if;

  if tg_op = 'UPDATE' and new.status = 'REJECTED' and old.status is distinct from 'REJECTED' then
    insert into public.notifications (user_id, title, body, link, type)
    values (
      new.user_id,
      'Tin đăng chưa được duyệt',
      'Tin "' || left(new.title, 90) || '"' || case when new.admin_note <> '' then ' • Lý do: ' || new.admin_note else '' end,
      '#/ho-so',
      'LISTING_STATUS'
    );
  end if;

  return new;
end;
$$;

drop trigger if exists trg_notify_on_listing_event on public.listings;
create trigger trg_notify_on_listing_event
  after insert or update on public.listings
  for each row execute function public.notify_on_listing_event();

-- ---------- 10. comments (Hỏi đáp / trả giá dưới tin) ----------
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(trim(content)) >= 1 and char_length(content) <= 1000),
  created_at timestamptz not null default now()
);

create index if not exists idx_comments_listing on public.comments (listing_id, created_at asc);

-- ---------- 11. contact_messages (Liên hệ trực tiếp Admin) ----------
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  name text not null,
  phone_or_zalo text not null default '',
  email text not null default '',
  subject text not null default '',
  message text not null,
  status text not null default 'NEW' check (status in ('NEW', 'REPLIED', 'CLOSED')),
  admin_note text not null default '',
  created_at timestamptz not null default now()
);

create or replace function public.notify_admin_contact()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin record;
begin
  for v_admin in select id from public.profiles where role = 'ADMIN' loop
    insert into public.notifications (user_id, title, body, link, type)
    values (
      v_admin.id,
      'Liên hệ mới từ ' || left(new.name, 40),
      left(coalesce(nullif(new.subject, ''), new.message), 120),
      '#/admin',
      'CONTACT'
    );
  end loop;
  return new;
end;
$$;

drop trigger if exists trg_notify_admin_contact on public.contact_messages;
create trigger trg_notify_admin_contact
  after insert on public.contact_messages
  for each row execute function public.notify_admin_contact();

-- ---------- 12. reviews (Đánh giá người bán gắn thật) ----------
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(id) on delete cascade,
  listing_id uuid references public.listings(id) on delete set null,
  rating integer not null check (rating between 1 and 5),
  content text not null default '' check (char_length(content) <= 800),
  created_at timestamptz not null default now(),
  constraint reviews_no_self check (seller_id <> reviewer_id)
);

create index if not exists idx_reviews_seller on public.reviews (seller_id, created_at desc);

create or replace function public.sync_seller_rating()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_seller uuid := coalesce(new.seller_id, old.seller_id);
begin
  update public.profiles
  set
    rating_count = sub.cnt,
    rating_avg = coalesce(sub.avg_r, 0)
  from (
    select count(*)::int as cnt, round(avg(rating)::numeric, 2) as avg_r
    from public.reviews
    where seller_id = v_seller
  ) sub
  where id = v_seller;
  return null;
end;
$$;

drop trigger if exists trg_sync_seller_rating on public.reviews;
create trigger trg_sync_seller_rating
  after insert or update or delete on public.reviews
  for each row execute function public.sync_seller_rating();

-- ---------- 13. reports (Báo cáo tin vi phạm) ----------
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  reporter_id uuid references public.profiles(id) on delete set null,
  reason text not null,
  details text not null default '',
  status text not null default 'OPEN' check (status in ('OPEN', 'RESOLVED', 'DISMISSED')),
  admin_note text not null default '',
  created_at timestamptz not null default now()
);

-- ---------- 14. Public RPC: increment view count ----------
create or replace function public.increment_listing_view(p_listing_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.listings
  set view_count = view_count + 1
  where id = p_listing_id and status in ('APPROVED', 'SOLD');
$$;

grant execute on function public.increment_listing_view(uuid) to anon, authenticated;

-- ---------- 15. Row Level Security (RLS) ----------
alter table public.profiles enable row level security;
alter table public.species enable row level security;
alter table public.accessory_categories enable row level security;
alter table public.locations enable row level security;
alter table public.site_settings enable row level security;
alter table public.listings enable row level security;
alter table public.favorites enable row level security;
alter table public.saved_searches enable row level security;
alter table public.notifications enable row level security;
alter table public.comments enable row level security;
alter table public.contact_messages enable row level security;
alter table public.reviews enable row level security;
alter table public.reports enable row level security;

-- profiles policies
drop policy if exists "profiles_public_read" on public.profiles;
create policy "profiles_public_read" on public.profiles
  for select using (true);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id or public.is_admin())
  with check (auth.uid() = id or public.is_admin());

-- species policies
drop policy if exists "species_read_all" on public.species;
create policy "species_read_all" on public.species
  for select using (is_active = true or public.is_admin());

drop policy if exists "species_admin_all" on public.species;
create policy "species_admin_all" on public.species
  for all using (public.is_admin()) with check (public.is_admin());

-- accessory_categories policies
drop policy if exists "acc_cat_read_all" on public.accessory_categories;
create policy "acc_cat_read_all" on public.accessory_categories
  for select using (is_active = true or public.is_admin());

drop policy if exists "acc_cat_admin_all" on public.accessory_categories;
create policy "acc_cat_admin_all" on public.accessory_categories
  for all using (public.is_admin()) with check (public.is_admin());

-- locations policies
drop policy if exists "locations_read_all" on public.locations;
create policy "locations_read_all" on public.locations
  for select using (true);

drop policy if exists "locations_admin_all" on public.locations;
create policy "locations_admin_all" on public.locations
  for all using (public.is_admin()) with check (public.is_admin());

-- site_settings policies
drop policy if exists "site_settings_read_all" on public.site_settings;
create policy "site_settings_read_all" on public.site_settings
  for select using (true);

drop policy if exists "site_settings_admin_all" on public.site_settings;
create policy "site_settings_admin_all" on public.site_settings
  for all using (public.is_admin()) with check (public.is_admin());

-- listings policies
drop policy if exists "listings_read_public_or_own" on public.listings;
create policy "listings_read_public_or_own" on public.listings
  for select using (status in ('APPROVED', 'RESERVED', 'SOLD') or user_id = auth.uid() or public.is_admin());

drop policy if exists "listings_insert_auth" on public.listings;
create policy "listings_insert_auth" on public.listings
  for insert with check (auth.uid() = user_id or public.is_admin());

drop policy if exists "listings_update_own_or_admin" on public.listings;
create policy "listings_update_own_or_admin" on public.listings
  for update using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id or public.is_admin());

drop policy if exists "listings_delete_own_or_admin" on public.listings;
create policy "listings_delete_own_or_admin" on public.listings
  for delete using (auth.uid() = user_id or public.is_admin());

-- favorites policies
drop policy if exists "favorites_own_all" on public.favorites;
create policy "favorites_own_all" on public.favorites
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- saved_searches policies
drop policy if exists "saved_searches_own_all" on public.saved_searches;
create policy "saved_searches_own_all" on public.saved_searches
  for all using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id or public.is_admin());

-- notifications policies
drop policy if exists "notifications_own_read_update" on public.notifications;
create policy "notifications_own_read_update" on public.notifications
  for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists "notifications_own_update" on public.notifications;
create policy "notifications_own_update" on public.notifications
  for update using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id or public.is_admin());

drop policy if exists "notifications_admin_insert" on public.notifications;
create policy "notifications_admin_insert" on public.notifications
  for insert with check (public.is_admin());

drop policy if exists "notifications_own_delete" on public.notifications;
create policy "notifications_own_delete" on public.notifications
  for delete using (auth.uid() = user_id or public.is_admin());

-- comments policies
drop policy if exists "comments_read_all" on public.comments;
create policy "comments_read_all" on public.comments
  for select using (true);

drop policy if exists "comments_insert_auth" on public.comments;
create policy "comments_insert_auth" on public.comments
  for insert with check (auth.uid() = user_id);

drop policy if exists "comments_delete_own_or_admin" on public.comments;
create policy "comments_delete_own_or_admin" on public.comments
  for delete using (auth.uid() = user_id or public.is_admin());

-- contact_messages policies
drop policy if exists "contact_insert_any" on public.contact_messages;
create policy "contact_insert_any" on public.contact_messages
  for insert with check (true);

drop policy if exists "contact_admin_read_update" on public.contact_messages;
create policy "contact_admin_read_update" on public.contact_messages
  for all using (public.is_admin()) with check (public.is_admin());

-- reviews policies
drop policy if exists "reviews_read_all" on public.reviews;
create policy "reviews_read_all" on public.reviews
  for select using (true);

drop policy if exists "reviews_insert_auth" on public.reviews;
create policy "reviews_insert_auth" on public.reviews
  for insert with check (auth.uid() = reviewer_id and seller_id <> reviewer_id);

drop policy if exists "reviews_admin_delete" on public.reviews;
create policy "reviews_admin_delete" on public.reviews
  for delete using (public.is_admin());

-- reports policies
drop policy if exists "reports_insert_any" on public.reports;
create policy "reports_insert_any" on public.reports
  for insert with check (true);

drop policy if exists "reports_admin_all" on public.reports;
create policy "reports_admin_all" on public.reports
  for all using (public.is_admin()) with check (public.is_admin());

-- ---------- 17. Explicit Table Grants for Supabase Data API ----------
grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.species, public.accessory_categories, public.locations, public.site_settings, public.listings, public.comments, public.reviews to anon;
grant select, insert, update, delete on public.profiles, public.species, public.accessory_categories, public.locations, public.site_settings, public.listings, public.favorites, public.saved_searches, public.notifications, public.comments, public.contact_messages, public.reviews, public.reports to authenticated;
grant insert on public.contact_messages, public.reports to anon;

-- ---------- 16. Storage bucket 'listings' policies (nếu bucket đã tồn tại) ----------
-- Lưu ý: Tạo bucket public tên 'listings' trong Supabase -> Storage.
do $$
begin
  if exists (select 1 from storage.buckets where id = 'listings') then
    execute 'drop policy if exists "ccmb_listings_public_read" on storage.objects';
    execute 'create policy "ccmb_listings_public_read" on storage.objects for select using (bucket_id = ''listings'')';
    execute 'drop policy if exists "ccmb_listings_auth_insert" on storage.objects';
    execute 'create policy "ccmb_listings_auth_insert" on storage.objects for insert with check (bucket_id = ''listings'' and auth.role() = ''authenticated'')';
    execute 'drop policy if exists "ccmb_listings_owner_delete" on storage.objects';
    execute 'create policy "ccmb_listings_owner_delete" on storage.objects for delete using (bucket_id = ''listings'' and (auth.uid() = owner or public.is_admin()))';
  end if;
end $$;
