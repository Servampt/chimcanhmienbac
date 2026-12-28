---
description: Quy tắc bất biến cho dự án chimcanhmienbac (HTML/CSS/JS thuần + Supabase + Vercel).
---

# chimcanhmienbac — Project Guardrails

## Stack & Phạm vi
- Giữ nguyên HTML/CSS/JS thuần (`defer`, không build step, không framework) + Supabase + Vercel Serverless.
- Liên hệ duy nhất: **Ms Phượng — `0985290542`** (`https://zalo.me/0985290542`, `tel:0985290542`, đọc động từ `site_settings.contact`).
  - Không ghi lại số hotline cũ ở **bất kỳ đâu**, kể cả tài liệu hay comment, để grep audit luôn trả `0` kết quả.
- Không thêm Telegram bot, webhook thanh toán hoặc tính năng ngoài luồng chốt đơn Zalo.
- Không bịa tin bán, video, sao đánh giá, lượt bán, feedback hay thời gian đọc giả. Section chưa có dữ liệu thật phải ẩn sạch hoặc hiện empty state lịch sự.

## An toàn Database & Storage
- Tuyệt đối không chạy lại, sửa phá hoặc stage/commit `supabase/schema_chimcanhmienbac.sql` hay `.env*`.
- Mọi thay đổi DB phải nằm trong `supabase/migration_*.sql` idempotent và không đụng policy bảng `comments` đã khóa ẩn danh.
- Frontend phải dùng cờ phiên bản trong `site_settings` (vd: `v3_flagship`) để có **graceful fallback** trước khi Admin chạy SQL.
- Seed bài viết (`supabase/seed_care_guides.sql`) phải dùng `on conflict (slug) do update set cover_image = excluded.cover_image where coalesce(public.care_guides.cover_image, '') = ''` để không ghi đè ảnh bìa Admin đã tự tải.
- Không fallback âm thầm sang `data:image/...` (base64) khi upload Storage lỗi.
- Khi dọn file Storage mồ côi: kiểm tra đúng origin project, chặn path traversal (`..`, `\`), bỏ qua URL ngoài (YouTube/TikTok), và không xóa file đang được tin khác tham chiếu.

## Bẫy Frontend đã gặp (tránh lặp lại)
- **Form sửa tin (`#/sua-tin/:id`):** phải có đủ option trạng thái (gồm `REJECTED`) và không bao giờ mặc định ép `status` về `APPROVED` khi sửa tin.
- **`document.startViewTransition()`:** luôn gắn `.ready?.catch(() => {})` và `.finished?.catch(() => {})` để tránh `AbortError: Transition was skipped` khi chuyển route nhanh.
- **Tràn ngang mobile (`360px` / `390px`):** các container CSS Grid & bảng (`table`) bên trong trang phụ (như `#/gioi-thieu`) phải có `min-width: 0`.
- **Ảnh bìa Cẩm nang:** mỗi slug cần 1 ảnh `16:10` riêng trong `assets/guides/` (không dùng ô trơn icon bookmark, không dùng `loading="lazy"` cho nhóm SVG nhẹ hiển thị ngay đầu trang).
- **Khôi phục sau phiên bị ngắt:** nếu `git status` có file dở dang của chặng khác, chỉ stage đúng các file đã hoàn chỉnh của chặng hiện tại — không `git add -A` đẩy route chưa hoàn tất lên `main`.
