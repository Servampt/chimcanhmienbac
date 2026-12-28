---
name: ccmb-release-verify
description: >-
  Run pre-release checks for chimcanhmienbac before committing and pushing to main.
  Use whenever modifying JS, CSS, API handlers, Supabase migrations/seeds, or QR/Canvas assets.
---

# chimcanhmienbac Release Verification

Chạy đầy đủ các bước sau trước khi `git commit` & `git push origin main`:

1. **Đồng bộ cache-busting**
   - Nâng cùng một chuỗi version (vd: `YYYYMMDD-ccmbXX`) ở tất cả thẻ `<link>`/`<script>` trong `index.html` VÀ đường dẫn lazy-load (`admin-panel.js`, `reels.js`, `guides.js`) trong `js/app.js`.
   - Grep xác nhận `0` còn chuỗi version cũ.

2. **Kiểm tra cú pháp & grep audit**
   - Chạy `node --check` trên 100% file `.js` (`js/`, `js/views/`, `js/features/`, `api/`).
   - Chạy `git grep` xác nhận `0` kết quả số hotline cũ và không có secret (`SERVICE_ROLE`, token, JWT) trong diff.

3. **Kiểm tra SQL idempotent (nếu sửa `supabase/*.sql`)**
   - Dùng `@electric-sql/pglite` (cài tạm trong thư mục scratch ngoài repo) để chạy migration/seed **2 lần liên tiếp**.
   - Xác nhận constraint hợp lệ (vd: `original_price >= price`) và seed không ghi đè `cover_image` tùy chỉnh đã có.

4. **Smoke test API & QR (nếu sửa `api/` hoặc `js/features/qr.js`)**
   - Mock `fetch` chạy trực tiếp handler `api/share.js` (`?id=`, `?guide=`, XSS payload, slug lỗi → `noindex`) và `api/sitemap.js` (`<urlset>`).
   - Với QR offline: kiểm chứng ma trận giải mã khớp 100% URL gốc bằng `jsQR` (trong thư mục scratch).

5. **Chrome Headless 4 viewport**
   - Dùng `playwright-core` (thư mục scratch) + fixture offline (không ghi dữ liệu production) kiểm tra `1440×900`, `1280×720`, `390×844`, `360×740`.
   - Xác nhận: `scrollWidth <= innerWidth`, `0` lỗi console/pageerror, `0` kích hoạt XSS (`window.xss` false), và ảnh SVG bìa Cẩm nang load đủ `complete && naturalWidth > 0`.

6. **An toàn Git & Deploy**
   - Xác nhận `git diff --cached --name-only` không chứa `supabase/schema_chimcanhmienbac.sql` hoặc `.env*`.
   - Sau khi `git push origin main`, kiểm tra nhanh live endpoints (`/`, `/manifest.webmanifest`, `/sitemap.xml`, `/share?guide=khong-ton-tai`).
