# chimcanhmienbac — Project Context

Website mua bán & giao lưu chim cảnh và phụ kiện tại Hà Nội & Miền Bắc (**Chim Cảnh Miền Bắc**).
- **Live URL:** `https://chimcanhmienbac.vercel.app`
- **GitHub:** `https://github.com/Servampt/chimcanhmienbac` (`main`)
- **Liên hệ chính thức:** Ms Phượng — Zalo / Hotline `0985290542` (`https://zalo.me/0985290542`)

## Stack
- Frontend thuần: HTML + CSS + JavaScript (`defer`, không build tool), icon SVG inline (`js/icons.js`).
- Backend & DB: Supabase (Auth, PostgreSQL, RLS, Storage bucket `listings`) + Vercel Serverless API (`/api/public-config`, `/api/admin`).

## Cấu trúc thư mục
- `index.html`, `styles.css`, `robots.txt`, `sitemap.xml`
- `assets/og-cover.svg`, `assets/og-cover.png` (ảnh chia sẻ 1200×630 cho Zalo/FB)
- `api/public-config.js` — trả `SUPABASE_URL` & `SUPABASE_ANON_KEY` (tuyệt đối không trả `service_role`)
- `api/admin.js` — quản trị user & thông báo toàn web (xác minh JWT + `role = 'ADMIN' && !is_banned`)
- `js/icons.js` — hệ thống SVG icon `window.CCMB_ICONS`
- `js/config.js` — cấu hình thương hiệu, liên hệ Ms Phượng `0985290542`, danh mục mặc định
- `js/supabase-client.js` — tự đọc public config từ meta/localStorage/`/api/public-config`
- `js/store.js` — state, auth, RLS fallback, upload ảnh/video, comments RPC, recently viewed
- `js/app.js` — hash router, header/mobile nav, lọc nhanh, gallery/lightbox, bình luận ẩn danh, sticky mobile buy bar
- `js/features/listing.js` — đăng/sửa tin (tối đa 10 ảnh nén JPEG, tải video ≤ 45MB + mẹo YouTube/TikTok, tự thêm loài/danh mục)
- `js/features/social.js` — Hero banner, Trust strip, floating Zalo widget, Yêu thích, Thông báo, Liên hệ
- `js/features/share-card.js` — xuất ảnh PNG vuông `1080×1080` đăng Zalo/FB
- `js/features/inline-edit.js` — chế độ Admin **Chỉnh sửa trực tiếp** trên trang chủ/thẻ tin
- `js/features/admin-panel.js` — lazy-loaded khi mở `#/admin` (8 tab + kiểm duyệt bình luận ẩn danh)
- `supabase/schema_chimcanhmienbac.sql` — schema chính (đã gồm `RESERVED` và grants)
- `supabase/seed_chimcanhmienbac.sql` — dữ liệu loài/phụ kiện/khu vực (không tạo tin giả)
- `supabase/migration_anonymous_comments.sql` — migration bình luận ẩn danh bảo mật (`get_listing_comments`, `post_comment`)

## Tính năng cốt lõi
- Trạng thái tin: `PENDING`, `APPROVED`, `RESERVED` (Đã cọc / Đang giữ), `SOLD`, `REJECTED`, `HIDDEN`.
- Bình luận ẩn danh: hỗ trợ cả thành viên lẫn khách chưa đăng nhập; che hoàn toàn `user_id`/tên/email/avatar phía PostgreSQL RPC, honeypot + cooldown 20s, công tắc `allow_anonymous_comments`.
- Admin: `#/admin` + nút `Sửa trực tiếp` (ghim, đã cọc, đã bán, ẩn/hiện, xóa, sửa loài/banner/liên hệ).

## Quy tắc bảo mật
- Không commit `.env`, `SUPABASE_SERVICE_ROLE_KEY`, hay `sb_secret_`.
- Không bịa tin bán, đánh giá hay link mạng xã hội giả.
- Chỉ giữ số liên hệ chính thức `0985290542` (Ms Phượng).
