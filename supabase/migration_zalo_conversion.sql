-- =====================================================================
-- chimcanhmienbac — Migration: Khách đã nhận chim & Chính sách gửi xe
-- Tương thích ngược, an toàn khi chạy lại (IF NOT EXISTS / DROP IF EXISTS).
-- Chạy 1 lần trong Supabase -> SQL Editor -> Run.
-- =====================================================================

-- 1. Bảng ảnh feedback thật "Khách đã nhận chim"
create table if not exists public.customer_feedbacks (
  id uuid primary key default gen_random_uuid(),
  image_url text not null,
  caption text not null default '',
  customer_area text not null default '',
  species_name text not null default '',
  delivered_at date,
  is_visible boolean not null default true,
  sort_order integer not null default 100,
  created_at timestamptz not null default now()
);

create index if not exists idx_feedbacks_visible_sort
  on public.customer_feedbacks (is_visible, sort_order asc, created_at desc);

alter table public.customer_feedbacks enable row level security;

drop policy if exists "feedbacks_public_read" on public.customer_feedbacks;
create policy "feedbacks_public_read" on public.customer_feedbacks
  for select using (is_visible = true or public.is_admin());

drop policy if exists "feedbacks_admin_all" on public.customer_feedbacks;
create policy "feedbacks_admin_all" on public.customer_feedbacks
  for all using (public.is_admin()) with check (public.is_admin());

grant select on public.customer_feedbacks to anon;
grant select, insert, update, delete on public.customer_feedbacks to authenticated;

-- 2. Chính sách giao dịch / gửi xe mặc định (Admin sửa được trong #/admin)
insert into public.site_settings (key, value)
values (
  'shipping_policy',
  jsonb_build_object(
    'title', 'Chính sách giao dịch & gửi xe Miền Bắc',
    'items', jsonb_build_array(
      'Quay clip chim thực tế rõ nét trước khi khách chốt đơn.',
      'Đặt cọc để giữ chim (hệ thống chuyển nhãn Đã cọc để tránh trùng đơn).',
      'Đóng lồng thoáng khí, chuẩn bị sẵn nước & thức ăn khi gửi xe khách Miền Bắc.',
      'Khách kiểm tra tình trạng chim ngay khi nhận hàng từ nhà xe.',
      'Mọi giao dịch chốt duy nhất qua Zalo / Hotline Ms Phượng: 0985290542.'
    )
  )
)
on conflict (key) do nothing;
