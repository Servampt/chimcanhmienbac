-- =====================================================================
-- chimcanhmienbac — Migration: Bình luận ẩn danh an toàn & ghim trả lời
-- An toàn khi chạy lại (IF NOT EXISTS / CREATE OR REPLACE).
-- Chạy 1 lần trong Supabase -> SQL Editor -> Run.
-- =====================================================================

-- 1. Mở rộng bảng comments (cho phép khách ẩn danh user_id = NULL)
alter table public.comments alter column user_id drop not null;
alter table public.comments add column if not exists is_anonymous boolean not null default false;
alter table public.comments add column if not exists guest_label text not null default '';
alter table public.comments add column if not exists is_pinned boolean not null default false;

-- Cập nhật ràng buộc độ dài nội dung (3..500 ký tự)
alter table public.comments drop constraint if exists comments_content_check;
alter table public.comments add constraint comments_content_check
  check (char_length(trim(content)) >= 3 and char_length(content) <= 500);

create index if not exists idx_comments_listing_pinned on public.comments (listing_id, is_pinned desc, created_at asc);

-- 2. Siết chặt RLS: KHÔNG cho đọc trực tiếp raw user_id của bình luận ẩn danh
drop policy if exists "comments_read_all" on public.comments;
drop policy if exists "comments_read_own_or_admin" on public.comments;
create policy "comments_read_own_or_admin" on public.comments
  for select using (
    public.is_admin() or (auth.uid() is not null and auth.uid() = user_id)
  );

drop policy if exists "comments_insert_auth" on public.comments;
drop policy if exists "comments_admin_update" on public.comments;
create policy "comments_admin_update" on public.comments
  for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists "comments_delete_own_or_admin" on public.comments;
create policy "comments_delete_own_or_admin" on public.comments
  for delete using (
    public.is_admin() or (auth.uid() is not null and auth.uid() = user_id)
  );

-- 3. RPC đọc bình luận công khai (che TUYỆT ĐỐI user_id, tên, email, avatar khi is_anonymous = true)
create or replace function public.get_listing_comments(p_listing_id uuid)
returns table (
  id uuid,
  listing_id uuid,
  content text,
  is_anonymous boolean,
  is_pinned boolean,
  author_name text,
  author_avatar text,
  author_role text,
  is_verified_seller boolean,
  is_mine boolean,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    c.id,
    c.listing_id,
    c.content,
    c.is_anonymous,
    c.is_pinned,
    case
      when c.is_anonymous then coalesce(nullif(c.guest_label, ''), case when c.user_id is null then 'Khách ẩn danh' else 'Thành viên ẩn danh' end)
      else coalesce(nullif(p.full_name, ''), 'Thành viên')
    end as author_name,
    case when c.is_anonymous then '' else coalesce(p.avatar_url, '') end as author_avatar,
    case when c.is_anonymous then 'USER' else coalesce(p.role, 'USER') end as author_role,
    case when c.is_anonymous then false else coalesce(p.is_verified_seller, false) end as is_verified_seller,
    (auth.uid() is not null and c.user_id = auth.uid()) as is_mine,
    c.created_at
  from public.comments c
  left join public.profiles p on p.id = c.user_id and c.is_anonymous = false
  join public.listings l on l.id = c.listing_id
  where c.listing_id = p_listing_id
    and (l.status in ('APPROVED', 'RESERVED', 'SOLD') or l.user_id = auth.uid() or public.is_admin())
  order by c.is_pinned desc, c.created_at asc;
$$;

grant execute on function public.get_listing_comments(uuid) to anon, authenticated;

-- 4. RPC gửi bình luận (hỗ trợ cả thành viên ẩn danh & khách chưa đăng nhập)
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
  v_row public.comments;
begin
  if char_length(v_text) < 3 or char_length(v_text) > 500 then
    raise exception 'Bình luận cần từ 3 đến 500 ký tự.';
  end if;

  if not exists (
    select 1 from public.listings
    where id = p_listing_id and status in ('APPROVED', 'RESERVED', 'SOLD')
  ) and not public.is_admin() then
    raise exception 'Tin đăng không tồn tại hoặc chưa được công khai.';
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

  -- Trả dữ liệu đã lọc sạch danh tính khi ẩn danh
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

-- 5. Đảm bảo mặc định site_settings.posting có allow_anonymous_comments = true
update public.site_settings
set value = jsonb_set(coalesce(value, '{}'::jsonb), '{allow_anonymous_comments}', 'true'::jsonb, true)
where key = 'posting' and not (coalesce(value, '{}'::jsonb) ? 'allow_anonymous_comments');

-- 6. Quyền bảng tối thiểu (đọc công khai qua RPC get_listing_comments, Admin vẫn đọc/xóa trực tiếp qua RLS)
grant select, insert, update, delete on public.comments to authenticated;
revoke select, insert, update, delete on public.comments from anon;
