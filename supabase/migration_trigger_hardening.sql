-- =====================================================================
-- chimcanhmienbac — Trigger Hardening Migration
-- Sửa lỗ hổng SECURITY DEFINER trên 2 trigger bảo vệ quyền:
--   1. public.protect_profile_fields()  -> SECURITY INVOKER
--   2. public.enforce_listing_rules()   -> SECURITY INVOKER + khóa admin_note
-- Lý do: Trong hàm SECURITY DEFINER, current_user là chủ hàm (postgres)
-- nên nhánh bypass `if current_user in ('postgres', 'service_role')`
-- luôn đúng và vô hiệu hóa toàn bộ kiểm tra chống leo quyền.
--
-- An toàn khi chạy lại (CREATE OR REPLACE / DROP TRIGGER IF EXISTS).
-- KHÔNG đụng tới bảng comments, policy comments_read_all hay RPC ẩn danh.
-- Chạy 1 lần trong Supabase -> SQL Editor -> Run.
-- =====================================================================

-- 1. Bảo vệ các cột nhạy cảm trên public.profiles khỏi tự nâng quyền
-- current_user phải phản ánh role gọi lệnh thực tế, không phải chủ hàm.
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
security invoker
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

-- 2. Áp dụng quy tắc kiểm duyệt & khóa admin_note trên public.listings
-- current_user phải phản ánh role gọi lệnh thực tế, không phải chủ hàm.
create or replace function public.enforce_listing_rules()
returns trigger
language plpgsql
security invoker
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

  -- Kiểm tra người dùng thường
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
    new.admin_note := '';
    new.is_pinned := false;
    new.status := case when v_require_approval then 'PENDING' else 'APPROVED' end;
    new.view_count := 0;
    new.favorite_count := 0;
  elsif tg_op = 'UPDATE' then
    new.user_id := old.user_id;
    new.seller_type := old.seller_type;
    new.admin_note := old.admin_note;
    new.is_pinned := old.is_pinned;
    new.view_count := old.view_count;
    new.favorite_count := old.favorite_count;
    -- Thành viên chỉ được chuyển tin của mình sang SOLD / HIDDEN / PENDING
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
