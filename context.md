# chimcanhmienbac · V9 · Light Atelier

Boutique chim cảnh và phụ kiện tại Hà Nội & miền Bắc. Live: https://chimcanhmienbac.vercel.app
- Repo: https://github.com/Servampt/chimcanhmienbac · `main`, Vercel, không build step.
- Liên hệ duy nhất: Ms Phượng · 0985290542 · https://zalo.me/0985290542 · tel:0985290542.
- Đọc `site_settings.contact`; giá trị trống hoặc không khớp dùng thông tin chính thức trong `js/config.js`.
- Chỉ giao dịch chim nuôi sinh sản hợp pháp. Không tạo tin, đánh giá, doanh số hay feedback giả.

## V9 · Instant SWR Speed, Smart Search, Showroom & Admin Ops Safety
- SWR public cache (`js/store.js`): `localStorage` (`ccmb_public_swr_v1`, `schemaVersion: 1`, TTL 30 phút, giới hạn 1.5 MB), chỉ cache `listings`, `species`, `accessoryCategories`, `locations`, `site_settings`, `care_guides` công khai (loại trừ `admin_note`, email, user/JWT/`comments`/liên hệ khách), tự invalidate sau thao tác Admin.
- Tìm kiếm tiếng Việt thông minh (`CCMBSearch` trong `js/views/feed.js` & `#/phu-kien`): không dấu, viết tắt phổ biến (`cugay`, `chaomao`, `khuyen`, `choe than`), hiểu tầm giá tự nhiên (`duoi 1tr5`, `500k-1tr`, `tam 2 trieu`), chip gợi ý áp dụng nhanh, lọc `Mới về 7 ngày` & `Đang giảm giá`.
- Ghi chú cá nhân (`CCMBNotes` trong `js/util.js`, tối đa 120 ký tự, `localStorage`, escape HTML) ở `#/tin/:id` & `#/yeu-thich` (tùy chọn đính kèm khi Copy báo giá).
- Showroom Mode (`js/features/showroom.js`): trình chiếu toàn màn hình tin `APPROVED` (preload ảnh kế, mũi tên/phím/vuốt, QR offline `/share?id=...`, focus trap, `Esc` đóng) mở từ Trang chủ & `#/admin`.
- Cẩm nang tạp chí (`js/views/guides.js`): thanh tiến độ đọc `#c98a12`, mục lục tự động khi `>= 3` heading `h2/h3`, ước tính `~200 từ/phút`, khối `Chim liên quan đang sẵn hàng` khớp slug/tiêu đề với tin `APPROVED`.
- Quản trị an toàn: tự lưu nháp debounce `1s` (không lưu file ảnh/video nhị phân) ở `#/dang-tin`, `#/sua-tin/:id` & trình soạn Cẩm nang; Listing Health Checker 8 nhóm bấm lọc thẳng; xuất CSV UTF-8 BOM chống formula injection & JSON sao lưu chỉ dữ liệu cấu hình/cẩm nang/tin.

## V8 · Conversion Polish, Proof Gallery & Asset Integrity
- So sánh (`Compare`): xuất ảnh PNG `1080×1350` song song 2–3 tin (CORS fallback, `bird_profile`, QR cùng loài `/share?species=...` hoặc trang chủ, footer Ms Phượng `0985290542`).
- `#/admin` → Liên hệ & Báo cáo: ghép kèo chỉ đọc đối chiếu yêu cầu Đặt tìm chim với tin `APPROVED` (loài, khoảng giá, từ khóa) + nút `Copy Zalo kèm con khớp` (dùng `copyTextSafe`).
- `#/yeu-thich`: nút `Copy báo giá danh sách` kèm tổng tạm tính chỉ cho các tin có giá cố định.
- Feedback thật: Lightbox có chú thích + `Xem tất cả` mở lưới khi > 4 ảnh thật (giữ ẩn sạch khi DB trống).
- `#/tin/:id`: nút `In / Lưu PDF hồ sơ` + bản in A4 1 trang gọn (ảnh chính + tối đa 2 ảnh phụ, thông số `bird_profile`, QR `/share?id=...`, hotline Ms Phượng).
- Mobile `360–400px`: ẩn nút nổi khi có `.setup-banner` / `.mf-empty`, tăng đệm đáy footer. Kiểm toán tài nguyên `assets/` trong `scripts/verify.mjs` và nén lossless 4 OG PNG > 200 KB.

## V7 · Vận hành và theo dõi trên thiết bị
- ADMIN → Bài đăng: thẻ chăm chim PNG 1080×1350, chọn 1–8 tin để in tem A4 (2×4), xem trước giảm 5–50% hoặc khôi phục giá. Không lưu ghi chú thẻ vào DB. Tổng quan dùng SVG từ dữ liệu đã tải, không suy diễn số lượt liên hệ.
- Trang chủ: lưu tối đa 5 bộ lọc trên trình duyệt; chỉ báo tin APPROVED mới hơn lần đánh dấu đã xem khi quay lại, không gửi push. Bảng giá gọn dùng được cả ở Phụ kiện. Gợi ý cài app tùy trình duyệt.
- SEO: BreadcrumbList trên ba loại trang chia sẻ; FAQPage và nội dung FAQ dùng chung dữ liệu tại Giới thiệu. Lightbox tải trước ảnh kề, vuốt xuống đóng ở 1×.
- V7 không yêu cầu SQL mới. Kiểm tra tem bằng PDF A4 trong Chrome; kiểm tra QR thẻ bằng jsQR trên fixture cục bộ.

## Frontend · HTML/CSS/JS thuần
- `index.html`: khung tĩnh, metadata, JSON-LD `PetStore`/`LocalBusiness`, header/footer, modal, lightbox zoom `2.5x`, bottom nav.
- `styles.css`: light mode, `@layer tokens, base, layout, components, views, utilities`, `content-visibility: auto`.
- `assets/atelier.webp`, `species.webp`, `bamboo.svg`: minh họa thương hiệu, không phải ảnh tin rao.
- `manifest.webmanifest`: standalone, icon PNG 192/512. Cache version: `20261230-ccmb30`.
- `js/util.js`: sanitize URL/ảnh/video, tính giảm giá `original_price` (`-X%`).
- `js/icons.js`, `js/config.js`, `js/supabase-client.js`, `js/store.js`: icons, cấu hình, Supabase JS v2, state/Auth/CRUD/Storage/cleanup/guides/bulk.
- `js/app.js`: hash router, `startViewTransition`, prefetch route công khai (`#/clip`, `#/cam-nang`), lightbox zoom/pan, guard, tìm kiếm IME.

## View và tính năng
- `js/views/home.js` · `#/`: hero, discover strip (Matcher, Clip hót, Cẩm nang, Tuyến gửi xe), tin nổi bật, loài, feedback, đặt tìm chim.
- `js/views/feed.js`: lọc, chip, sắp xếp, lưới/danh sách, 20 tin/trang; ≤640px dùng bottom sheet.
- `js/views/reels.js` · `#/clip`: rạp lướt video chim hót dọc `100dvh`, scroll-snap, `IntersectionObserver`, lọc loài, mute/play-pause, empty state.
- `js/views/guides.js` · `#/cam-nang` & `#/cam-nang/:slug`: hub SEO, lọc danh mục/loài, Markdown an toàn chống XSS, mục lục tự động, tin liên quan.
- `js/views/detail.js` · `#/tin/:id`: gallery ảnh/video, giá gốc gạch ngang `-X%`, Hồ sơ cá thể (`bird_profile`), chính sách, bình luận, mua nhanh.
- `js/views/pages.js`: phụ kiện, `#/gioi-thieu` (quy trình 4 bước + tuyến gửi xe Miền Bắc), kinh nghiệm, hồ sơ, yêu thích (gửi cả danh sách qua Zalo), thông báo, liên hệ.
- `js/features/matcher.js`: trợ lý chọn chim 3 bước (không gọi API AI), lọc trực tiếp từ dữ liệu thật + mở Zalo.
- `js/features/cards.js`, `compare.js`, `inline-edit.js`, `social.js`, `listing.js`: thẻ tin, so sánh 3 tin, sửa giá gốc nhanh, menu Zalo nổi, form đăng/sửa (giữ đúng `REJECTED`, hồ sơ nghệ nhân, `original_price`).
- `js/features/qr.js`: tạo mã QR offline chuẩn ISO (zero external API), dùng cho Studio, `#/gioi-thieu` và `#/tin/:id`.
- `js/features/share-card.js`: Canvas PNG 3 mẫu đơn (kèm `-X%` + QR), **Poster Lô Chim (2–4 tin)** và **Phiếu Xác Nhận Cọc / Gửi Chim** `1080×1350` (cục bộ, không lưu SĐT/địa chỉ khách).
- `js/features/admin-panel.js`: lazy-load sau xác thực ADMIN ở `#/admin`; Sức khỏe dữ liệu (`base64`, thiếu ảnh/video/profile), Bulk Actions, tab Cẩm nang CRUD.

- `js/features/system-status.js`: Tổng quan ADMIN chỉ đọc trạng thái migration; Storage dựa trên lịch sử tải thật, không thử ghi.
- Bài đăng: copy bài rao/lô 2–6 tin chim đang bán; lưu `site_settings.youtube_channel_id` (nếu không lưu được, dùng localStorage trên trình duyệt hiện tại). Gợi ý theo `[MÃ-TIN]`, xác nhận trước khi thay URL.

## Backend, SQL và an toàn
- `api/sync-youtube.js`: POST ADMIN `{ channelId }`, đọc tối đa 15 clip RSS YouTube, không API key hay tải video lên Storage.
- `vercel.json`: rewrite `/share` → `/api/share`, `/sitemap.xml` → `/api/sitemap`. `robots.txt` mở index & trỏ sitemap.
- `api/_public.js`: helper canonical origin & đọc công khai có timeout.
- `api/share.js`: OG + JSON-LD (`Product`/`Offer` cho tin đang bán/cọc, `Article` cho guide), escape chống `</script>`.
- `api/sitemap.js`: động gồm trang chủ, tin `APPROVED`/`RESERVED` và bài `care_guides` đã xuất bản.
- `api/public-config.js`, `api/admin.js`: config công khai và thao tác ADMIN có kiểm tra JWT/role/ban.
- Thứ tự SQL production: `migration_storage_rls_fix.sql` (nếu chưa chạy) → `migration_v3_flagship.sql` → `seed_care_guides.sql` (6 bài SEO idempotent).
- `migration_v3_flagship.sql`: idempotent, **không đụng** policy `comments` ẩn danh; thêm `original_price`, `bird_profile`, bảng `care_guides` + RLS, guard `<uid>/guides/`, cờ `site_settings.v3_flagship = true`.
- Xóa/thay ảnh dọn media Storage an toàn (check origin, path traversal, không xóa file đang dùng chung). Không fallback base64 ngầm.

## Kiểm tra trước phát hành
- Sau deploy: `node scripts/verify.mjs --live` kiểm tra phiên bản, header và HTML chia sẻ trước chuyển hướng.
- Node ≥22, Chrome. Cài công cụ cục bộ một lần: `npm install --no-save --no-package-lock playwright-core axe-core jsqr @fontsource/be-vietnam-pro`. Chạy `node scripts/verify.mjs` (cú pháp toàn bộ JS/MJS, cache-busting, manifest, robots, headers, secret, unit test API/Storage/DOM/Filter/V9 và Chrome Headless 5 viewport).
- Không còn số hotline cũ trong repo (chỉ Ms Phượng `0985290542`); không stage `supabase/schema_chimcanhmienbac.sql` hay `.env*`.
