-- =====================================================================
-- chimcanhmienbac — Dữ liệu danh mục mẫu (KHÔNG tạo tin bán/đánh giá giả)
-- Chạy SAU KHI đã chạy supabase/schema_chimcanhmienbac.sql.
-- Chỉ gồm các loài chim cảnh phổ biến, nuôi cảnh/sinh sản hợp pháp tại VN.
-- =====================================================================

-- 1. Loài chim nổi bật (PRIMARY) & phụ (MORE)
insert into public.species (name, slug, emoji, group_type, is_active, sort_order) values
  ('Chào Mào', 'chao-mao', '🐦', 'PRIMARY', true, 10),
  ('Cu Gáy', 'cu-gay', '🕊️', 'PRIMARY', true, 20),
  ('Hút Mật', 'hut-mat', '🌼', 'PRIMARY', true, 30),
  ('Vẹt', 'vet', '🦜', 'PRIMARY', true, 40),
  ('Chích Choè', 'chich-choe', '🎵', 'PRIMARY', true, 50),
  ('Bồ Câu', 'bo-cau', '🕊', 'PRIMARY', true, 60),
  ('Khướu', 'khuou', '🎶', 'PRIMARY', true, 70),
  ('Vành Khuyên', 'vanh-khuyen', '🍃', 'PRIMARY', true, 80),
  ('Hoàng Yến', 'hoang-yen', '💛', 'MORE', true, 90),
  ('Yến Hót', 'yen-hot', '🎼', 'MORE', true, 100),
  ('Sáo', 'sao', '🖤', 'MORE', true, 110),
  ('Tiểu Mi', 'tieu-mi', '🪶', 'MORE', true, 120),
  ('Sơn Ca', 'son-ca', '☀️', 'MORE', true, 130),
  ('Hồng Tước', 'hong-tuoc', '🌺', 'MORE', true, 140),
  ('Bách Thanh', 'bach-thanh', '🦅', 'MORE', true, 150),
  ('Cút cảnh', 'cut-canh', '🥚', 'MORE', true, 160),
  ('Chim Biết Nói', 'chim-biet-noi', '💬', 'MORE', true, 170)
on conflict (slug) do nothing;

-- 2. Danh mục phụ kiện / sản phẩm hỗ trợ
insert into public.accessory_categories (name, slug, icon, is_active, sort_order) values
  ('Lồng chim', 'long-chim', '🪺', true, 10),
  ('Áo lồng', 'ao-long', '🧣', true, 20),
  ('Cám & Thức ăn', 'cam-thuc-an', '🌾', true, 30),
  ('Cóng & Máng', 'cong-mang', '🥣', true, 40),
  ('Cầu đứng & Đồ chơi', 'cau-dung-do-choi', '🪵', true, 50),
  ('Vitamin & Chăm sóc', 'vitamin-cham-soc', '💧', true, 60),
  ('Lồng tắm & Phụ kiện', 'long-tam-phu-kien', '🛁', true, 70),
  ('Vệ sinh chuồng lồng', 've-sinh-chuong-long', '🧹', true, 80)
on conflict (slug) do nothing;

-- 3. Khu vực Miền Bắc & Quận/Huyện Hà Nội
insert into public.locations (province, district, is_featured, sort_order) values
  ('Hà Nội', 'Q. Hoàng Mai', true, 10),
  ('Hà Nội', 'Q. Đống Đa', true, 20),
  ('Hà Nội', 'Q. Hà Đông', true, 30),
  ('Hà Nội', 'Huyện Thanh Trì', true, 40),
  ('Hà Nội', 'Q. Cầu Giấy', true, 50),
  ('Hà Nội', 'Q. Ba Đình', false, 60),
  ('Hà Nội', 'Q. Hai Bà Trưng', false, 70),
  ('Hà Nội', 'Q. Thanh Xuân', false, 80),
  ('Hà Nội', 'Q. Long Biên', false, 90),
  ('Hà Nội', 'Q. Nam Từ Liêm', false, 100),
  ('Hà Nội', 'Q. Bắc Từ Liêm', false, 110),
  ('Hà Nội', 'Huyện Hoài Đức', false, 120),
  ('Hà Nội', 'Huyện Thanh Oai', false, 130),
  ('Hà Nội', 'Huyện Quốc Oai', false, 140),
  ('Hà Nội', 'Huyện Gia Lâm', false, 150),
  ('Hà Nội', 'Huyện Đông Anh', false, 160),
  ('Hải Phòng', '', true, 200),
  ('Bắc Ninh', '', true, 210),
  ('Hưng Yên', '', true, 220),
  ('Hải Dương', '', true, 230),
  ('Quảng Ninh', '', true, 240),
  ('Nam Định', '', false, 250),
  ('Thái Bình', '', false, 260),
  ('Vĩnh Phúc', '', false, 270),
  ('Phú Thọ', '', false, 280),
  ('Thái Nguyên', '', false, 290)
on conflict (province, district) do nothing;

-- 4. Cấu hình site mặc định (tất cả link mạng xã hội để rỗng — Admin cập nhật sau)
insert into public.site_settings (key, value) values
  ('brand', jsonb_build_object(
    'name', 'chimcanhmienbac',
    'display_name', 'Chim Cảnh Miền Bắc',
    'slogan', 'Chợ mua bán chim cảnh & phụ kiện uy tín tại Hà Nội và Miền Bắc',
    'top_notice', '',
    'accent_color', '#1f5c3e',
    'banner_title', 'Mua bán & giao lưu chim cảnh Miền Bắc',
    'banner_subtitle', 'Xem chim trực tiếp, giao dịch rõ ràng, chỉ mua bán loài nuôi cảnh hợp pháp.'
  )),
  ('contact', jsonb_build_object(
    'hotline', '',
    'zalo_url', '',
    'zalo_group_url', '',
    'fanpage_url', '',
    'fb_group_url', '',
    'messenger_url', '',
    'tiktok_url', '',
    'youtube_url', '',
    'address', '',
    'working_hours', '08:00 – 21:00'
  )),
  ('posting', jsonb_build_object(
    'allow_user_posting', true,
    'require_admin_approval', true,
    'auto_publish_shop', true
  ))
on conflict (key) do nothing;
