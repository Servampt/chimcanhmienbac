# chimcanhmienbac · V2 Flagship

Boutique chim cảnh và phụ kiện tại Hà Nội & miền Bắc. Live: https://chimcanhmienbac.vercel.app
- Repo: https://github.com/Servampt/chimcanhmienbac · `main`, Vercel, không build step.
- Liên hệ duy nhất: Ms Phượng · 0985290542 · https://zalo.me/0985290542 · tel:0985290542.
- Đọc `site_settings.contact`; giá trị trống hoặc không khớp dùng thông tin chính thức trong `js/config.js`.
- Chỉ giao dịch chim nuôi sinh sản hợp pháp. Không tạo tin, đánh giá, doanh số hay feedback giả.

## Frontend · HTML/CSS/JS thuần
- `index.html`: khung tĩnh, metadata, JSON-LD, header/footer, modal, lightbox, điều hướng mobile.
- `styles.css`: light mode, `@layer tokens, base, layout, components, views, utilities`.
- `assets/atelier.webp`, `species.webp`, `bamboo.svg`: minh họa thương hiệu, không phải ảnh tin rao.
- `manifest.webmanifest`: standalone, icon PNG 192/512, không cache bằng service worker.
- Giữ `og-cover.png`, favicon SVG và Be Vietnam Pro. Cache version: `20261228-ccmb17`.
- Nạp script `defer` theo thứ tự trong HTML; không import ESM hoặc framework ở client.
- `js/icons.js`, `js/config.js`: biểu tượng SVG, nhãn, cấu hình mặc định và danh mục dự phòng.
- `js/supabase-client.js`: Supabase JS v2, cấu hình công khai từ meta, local hoặc API.
- `js/store.js`: state, Auth, CRUD, Storage, watermark, RPC, yêu thích, lịch sử và cache quản trị.
- `js/app.js`: khởi tạo, hash router, guard, modal, lightbox, toast, tìm kiếm IME và phím `/`.
- Các factory `window.CCMB_*` nhận dependency từ shell; không dùng biến ngầm giữa các view.

## View và tính năng
- `js/views/home.js` · `#/`: hero, hỗ trợ Zalo, tin nổi bật, loài, đã xem, feedback và đặt tìm chim.
- `js/views/feed.js`: lọc, chip, sắp xếp, lưới/danh sách, 20 tin/trang; ≤640px dùng bottom sheet.
- `js/views/detail.js` · `#/tin/:id`: gallery ảnh/video, thông số, chính sách, bình luận, mua nhanh.
- `js/views/pages.js`: phụ kiện, kinh nghiệm, hồ sơ, yêu thích, thông báo và liên hệ.
- `js/features/cards.js`: thẻ tin dùng chung, ảnh, xem video nhanh và lời nhắn kèm link.
- `js/features/compare.js`: tối đa ba ID công khai trong `ccmb_compare_ids`; luôn đọc lại dữ liệu thật.
- `js/features/share-card.js`: Canvas PNG vuông, story, tối giản; cảnh báo khi ảnh không hỗ trợ CORS.
- `js/features/social.js`: menu liên hệ và Zalo nổi. Mobile thay bottom nav bằng thanh mua ở chi tiết.
- `js/features/listing.js`: đăng/sửa, tối đa 10 ảnh WebP/JPEG, watermark, video ≤45 MB hoặc URL.
- `js/features/inline-edit.js`: sửa nhanh banner, loài, quản lý trạng thái và nhân bản tin.
- `js/features/admin-panel.js`: chỉ lazy-load sau khi xác thực ADMIN ở `#/admin`.
- Trạng thái: PENDING, APPROVED, RESERVED (Đã cọc), SOLD, REJECTED, HIDDEN.

## Backend và an toàn
- `vercel.json`: rewrite `/share?id=…` và `/sitemap.xml`; không thay đổi API khi sửa giao diện.
- `api/share.js`, `api/sitemap.js`: OG và sitemap động cho tin công khai.
- `api/public-config.js`: chỉ URL và khóa công khai. `api/admin.js`: kiểm tra JWT, ADMIN và cờ khóa.
- Đăng nhập để đăng/sửa tin, mở hồ sơ, yêu thích, thông báo; chỉ chủ tin hoặc ADMIN được sửa.
- Auth kiểm tra `getUser`, đối chiếu `profiles`, xóa cache riêng khi đổi phiên. RLS là lớp bảo vệ DB.
- `supabase/schema_chimcanhmienbac.sql` và `seed_chimcanhmienbac.sql`: dùng cho project mới.
- Không chạy lại schema gốc trên production. V2 không yêu cầu migration mới.
- `migration_anonymous_comments.sql`: dùng `get_listing_comments`/`post_comment`, không lộ danh tính.
- `migration_zalo_conversion.sql`: `shipping_policy`, `customer_feedbacks`; không ảnh thì ẩn section.
- `migration_final_polish.sql`: `comments_locked`, rate limit, `track_listing_contact` và `contact_clicks`.
- `migration_trigger_hardening.sql`: vá 2 trigger `protect_profile_fields`/`enforce_listing_rules` sang `security invoker` và khóa `admin_note` (không chạy lại nguyên `schema_chimcanhmienbac.sql` trên production).
- `supabase/migration_storage_rls_fix.sql`: bucket public `listings`, ghi theo UID; `feedbacks/` chỉ ADMIN, tối đa 45 MiB.
- Xóa tin/feedback dọn media Storage; nhân bản không dùng chung file ảnh gốc.
- Escape dữ liệu động, không commit `.env*`, token, service role hoặc dữ liệu kiểm thử.

## Kiểm tra trước phát hành
- `node --check` mọi JS, parse JSON, kiểm tra staged diff, không đưa file test tạm vào repo.
- Chrome 1440×900, 1280×720, 390×844, 360×740: tìm kiếm, lọc, so sánh, gallery, Zalo và auth.
- Không tạo giao dịch, bình luận hay lượt liên hệ trên dữ liệu thật trong kiểm thử tự động.
