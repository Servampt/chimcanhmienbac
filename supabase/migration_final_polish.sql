-- =====================================================================
-- chimcanhmienbac — Final Polish Migration
-- 1. Cột comments_locked & contact_clicks trên public.listings
-- 2. Bảo vệ bình luận ẩn danh: khóa bình luận theo từng tin + rate-limit nhẹ
-- 3. RPC track_listing_contact (chỉ đếm zalo | call, không lưu dữ liệu cá nhân)
-- An toàn khi chạy lại (IF NOT EXISTS / CREATE OR REPLACE).
-- Chạy 1 lần trong Supabase -> SQL Editor -> Run.
-- =====================================================================

-- 1. Mở rộng bảng listings
alter table public.listings add column if not exists comments_locked boolean not null default false;
alter table public.listings add column if not exists contact_clicks integer not null default 0;

-- 2. Ràng buộc độ dài bình luận & index hỗ trợ rate-limit nhẹ
alter table public.comments drop constraint if exists comments_content_check;
alter table public.comments add constraint comments_content_check
  check (char_length(trim(content)) >= 3 and char_length(content) <= 500);

create index if not exists idx_comments_listing_created
  on public.comments (listing_id, created_at desc);

-- 3. Cập nhật RPC post_comment: kiểm tra comments_locked + rate-limit ẩn danh
create or replace function public.post_comment(
  p_listing_id uuid,
  p_content text,
  p_is_anonymous boolean default false,
  p_guest_label text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_text text := trim(coalesce(p_content, ''));
  v_anon boolean := coalesce(p_is_anonymous, false);
  v_allow_guest boolean := true;
  v_posting jsonb;
  v_label text := '';
  v_last timestamptz;
  v_recent_anon int := 0;
  v_locked boolean := false;
  v_row public.comments;
begin
  if char_length(v_text) < 3 or char_length(v_text) > 500 then
    raise exception 'Bình luận cần từ 3 đến 500 ký tự.';
  end if;

  select l.comments_locked into v_locked
  from public.listings l
  where l.id = p_listing_id
    and (l.status in ('APPROVED', 'RESERVED', 'SOLD') or public.is_admin());

  if not found then
    raise exception 'Tin đăng không tồn tại hoặc chưa được công khai.';
  end if;

  if coalesce(v_locked, false) and not public.is_admin() then
    raise exception 'Bình luận cho tin đăng này hiện đang bị khóa.';
  end if;

  select coalesce(value, '{}'::jsonb) into v_posting
  from public.site_settings where key = 'posting';
  v_allow_guest := coalesce((v_posting->>'allow_anonymous_comments')::boolean, true);

  if v_uid is null then
    if not v_allow_guest then
      raise exception 'Vui lòng đăng nhập để bình luận.';
    end if;
    v_anon := true;
    v_label := 'Khách ẩn danh';

    -- Chống spam tool: tối đa 3 bình luận khách ẩn danh / phút / tin
    select count(*) into v_recent_anon
    from public.comments
    where listing_id = p_listing_id
      and user_id is null
      and created_at >= now() - interval '60 seconds';
    if v_recent_anon >= 3 then
      raise exception 'Tin này vừa nhận nhiều bình luận ẩn danh. Vui lòng thử lại sau 1 phút.';
    end if;
  else
    if exists (select 1 from public.profiles where id = v_uid and is_banned = true) then
      raise exception 'Tài khoản của bạn đang bị tạm khóa.';
    end if;
    -- Chống spam: cooldown 20 giây cho thành viên (trừ Admin)
    if not public.is_admin() then
      select max(created_at) into v_last from public.comments where user_id = v_uid;
      if v_last is not null and now() - v_last < interval '20 seconds' then
        raise exception 'Bạn thao tác hơi nhanh. Vui lòng đợi 20 giây trước khi bình luận tiếp.';
      end if;
    end if;
    if v_anon then
      v_label := 'Thành viên ẩn danh';
    end if;
  end if;

  insert into public.comments (listing_id, user_id, content, is_anonymous, guest_label, is_pinned)
  values (p_listing_id, v_uid, v_text, v_anon, v_label, false)
  returning * into v_row;

  return jsonb_build_object(
    'id', v_row.id,
    'listing_id', v_row.listing_id,
    'content', v_row.content,
    'is_anonymous', v_row.is_anonymous,
    'is_pinned', v_row.is_pinned,
    'created_at', v_row.created_at
  );
end;
$$;

grant execute on function public.post_comment(uuid, text, boolean, text) to anon, authenticated;

-- 4. RPC đếm nhẹ lượt bấm liên hệ (chỉ nhận 'zalo' | 'call', không lưu PII)
create or replace function public.track_listing_contact(
  p_listing_id uuid,
  p_channel text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ch text := lower(trim(coalesce(p_channel, '')));
begin
  if v_ch not in ('zalo', 'call') then
    return;
  end if;
  update public.listings
  set contact_clicks = coalesce(contact_clicks, 0) + 1
  where id = p_listing_id
    and status in ('APPROVED', 'RESERVED', 'SOLD');
end;
$$;

grant execute on function public.track_listing_contact(uuid, text) to anon, authenticated;
