-- Seed 6 bài Cẩm nang chuẩn SEO Miền Bắc cho chimcanhmienbac.
-- Thứ tự chạy SQL:
--   1. supabase/migration_storage_rls_fix.sql (nếu chưa chạy)
--   2. supabase/migration_v3_flagship.sql
--   3. supabase/seed_care_guides.sql (file này — idempotent, không đụng listings/comments)
begin;

insert into public.care_guides (slug, title, summary, category, cover_image, related_species_id, is_published, content)
values
(
  'cham-chao-mao-mua-lanh-mien-bac',
  'Cách chăm Chào Mào mùa lạnh gió bắc không xù lông, bền lửa',
  'Hướng dẫn giữ ấm, phơi nắng, chế độ mồi tươi và tủ áo lồng cho Chào Mào khi Hà Nội & Miền Bắc trở lạnh.',
  'Chăm theo mùa',
  '/assets/guides/cham-chao-mao-mua-lanh-mien-bac.svg',
  (select id from public.species where slug = 'chao-mao' limit 1),
  true,
  $$## Giữ ấm và chắn gió lùa
Thời tiết Miền Bắc có những đợt gió mùa đông bắc hanh khô và rét đậm. Điều quan trọng nhất không phải ủ quá nóng mà là **tránh gió lùa trực tiếp**.

- Treo chim nơi kín gió, tránh hành lang thông gió hoặc sát cửa sổ hướng Bắc.
- Dùng áo lồng vải dày vừa phải, ban đêm phủ kín 4 mặt nhưng chừa khe thoáng nhỏ phía dưới.
- Không treo chim sát máy sưởi hoặc nơi nhiệt độ thay đổi đột ngột.

## Tắm nước và phơi nắng mùa đông
- Chỉ cho tắm khi trời nắng ấm, nhiệt độ trên 20°C (thường từ 10h–14h trưa).
- Pha nước tắm ấm nhẹ vừa tay, tránh gió trong lúc chim đang rũ lông hong khô.
- Nếu trời mưa phùn rét nhiều ngày liền, tạm nghỉ tắm nước và chỉ lau cầu, dọn phân khô ráo.

## Dinh dưỡng tăng đề kháng
- Bổ sung hoa quả chín ngọt: chuối sứ chín, cam ngọt, táo.
- Duy trì cám ổn định, không đổi cám đột ngột vào mùa lạnh.
- Tăng nhẹ mồi tươi (cào cào, sâu quy vừa phải) khi thấy chim có dấu hiệu tụt lực.

> Cần tư vấn chế độ chăm riêng cho chú Chào Mào bạn đang nuôi? Nhắn Zalo Ms Phượng: **0985290542**. *Chỉ nuôi và giao lưu chim cảnh sinh sản hợp pháp.*$$
),
(
  'kinh-nghiem-chon-chao-mao-moc-do',
  'Kinh nghiệm chọn Chào Mào mộc dở chuẩn dáng, tránh tật lỗi',
  'Các tiêu chí quan sát mắt, mào, móng, bộ lông và nết nhảy khi chọn mua Chào Mào mộc dở qua clip hoặc xem trực tiếp.',
  'Chọn chim',
  '/assets/guides/kinh-nghiem-chon-chao-mao-moc-do.svg',
  (select id from public.species where slug = 'chao-mao' limit 1),
  true,
  $$## Kiểm tra hình thể tổng quát
- **Mắt và mào:** Mắt lanh, tròng đen rõ, không kéo màng; mào dày, dựng gọn, có hồn.
- **Mỏ và chân:** Mỏ khép khít, chân khô sạch, đủ móng, các ngón bám cầu chắc chắn.
- **Lông:** Lông ôm sát thân, cánh xếp gọn cân đối hai bên, không xù bụng bất thường.

## Nhận biết tật lỗi thường gặp
Khi xem clip thực tế, bạn nên quan sát liên tục ít nhất 30–60 giây:
- Tránh chim ngoái cổ, ngửa trời hoặc lộn cầu liên tục.
- Chú ý xem chim có bị kẹp chân, cụt móng hoặc xệ cánh một bên không.
- Nghe âm thanh rõ ràng xem chim có bị khàn giọng hay thở khò khè.

## Lưu ý khi chốt đơn từ xa
- Luôn yêu cầu clip quay mới, đủ sáng, rõ từ chân đến mào.
- Hỏi rõ loại cám chim đang ăn để khi nhận về giữ nguyên trong tuần đầu.

> Nhắn mã tin cho Ms Phượng (**0985290542**) để xin clip quay cận cảnh trước khi đặt cọc. *Chỉ giao lưu chim cảnh nguồn gốc hợp pháp.*$$
),
(
  'phan-biet-cu-gay-trong-mai-va-chon-giong',
  'Cách chọn Cu Gáy dễ nghe, phân biệt cơ bản trống mái cho người mới',
  'Tổng hợp kinh nghiệm nhận biết Cu Gáy trống mái ở mức tham khảo và cách chọn chim giọng trầm ấm phù hợp chơi tại nhà.',
  'Chọn chim',
  '/assets/guides/phan-biet-cu-gay-trong-mai-va-chon-giong.svg',
  (select id from public.species where slug = 'cu-gay' limit 1),
  true,
  $$## Đặc điểm nhận biết cơ bản (tham khảo)
Không có một dấu hiệu đơn lẻ nào đúng 100%, nên anh em cần kết hợp nhiều yếu tố:
- **Dáng đầu & mắt:** Chim trống thường đầu hơi to, mắt có hồn, cườm cổ rõ và dày hơn.
- **Cổ và ngực:** Ngực nở, dáng đứng đĩnh đạc, tiếng gáy vang và rõ âm.
- **Hành vi:** Chim trống khi căng thường gù, phồng diều và xoay theo nhịp.

## Chọn giọng và tính nết
- Người mới chơi ở chung cư/nhà phố nên ưu tiên chim **thuần, gáy đều nhịp**, giọng trầm ấm dễ nghe.
- Không nhất thiết phải chọn chim quá dữ ngay từ đầu; quan trọng là chim khỏe, ăn hạt tốt, lông mượt.

## Chăm sóc cơ bản cho Cu Gáy
- Cho ăn ngũ cốc sạch: thóc, kê, vừng, đậu xanh hạt nhỏ (phơi khô, không ẩm mốc).
- Bổ sung khoáng sạch và nước thay mỗi ngày.

> Cần lọc Cu Gáy hợp tầm giá? Liên hệ Zalo Ms Phượng: **0985290542**. *Chỉ giao lưu chim nuôi sinh sản hợp pháp.*$$
),
(
  'che-do-cam-va-vao-lua-cho-chim-canh',
  'Nguyên tắc đổi cám và vào lửa an toàn cho chim cảnh',
  'Cách chuyển cám theo tỷ lệ 70/30 trong 10–14 ngày giúp chim không sốc cám, không tụt lông và giữ lửa bền.',
  'Dinh dưỡng',
  '/assets/guides/che-do-cam-va-vao-lua-cho-chim-canh.svg',
  null,
  true,
  $$## Quy tắc đổi cám không gây sốc
Sai lầm phổ biến nhất của người mới là đổ bỏ cám cũ và thay 100% cám mới ngay lập tức, dễ khiến chim đi ngoài hoặc rớt lông trái mùa.

- **Ngày 1–4:** Trộn 70% cám cũ + 30% cám mới.
- **Ngày 5–8:** Trộn 50% cám cũ + 50% cám mới.
- **Ngày 9–12:** Trộn 30% cám cũ + 70% cám mới.
- **Sau ngày 12:** Chuyển sang 100% cám mới khi phân chim đã khô khuôn.

## Vào lửa bền thay vì ép nóng
- Dùng cám ổn định, đạm vừa phải phù hợp thời tiết.
- Kết hợp nhịp sinh hoạt đều: nắng sáng nhẹ, tắm định kỳ, nghỉ ngơi đúng giờ.
- Hạn chế kè chim lạ quá sức khi chim chưa xong lông hoàn toàn.

## Theo dõi sức khỏe qua phân
Phân chim khô, đóng khuôn gọn là dấu hiệu hệ tiêu hóa đang thích nghi tốt. Nếu phân lỏng kéo dài, tạm quay lại tỷ lệ cám cũ và giảm mồi tươi.

> Nhắn Zalo Ms Phượng (**0985290542**) để được tư vấn loại cám phù hợp từng loài. *Cam kết nuôi dưỡng nhân đạo, hợp pháp.*$$
),
(
  'quy-trinh-nhan-chim-gui-xe-khach-an-toan',
  'Quy trình nhận chim gửi xe khách Miền Bắc & xử lý chim mới về',
  'Từng bước kiểm tra ngay khi nhận lồng từ nhà xe, cách mở áo lồng, bù nước và giúp chim hồi sức sau hành trình.',
  'Gửi xe & Hồi sức',
  '/assets/guides/quy-trinh-nhan-chim-gui-xe-khach-an-toan.svg',
  null,
  true,
  $$## Bước 1: Kiểm tra ngay tại điểm nhận xe
- Quay video liền mạch từ lúc mở bao/hộp vận chuyển đến khi nhìn rõ tình trạng chim.
- Kiểm tra mắt, mỏ, cánh, chân và mức độ linh hoạt của chim.
- Nếu có bất thường, báo ngay qua Zalo Ms Phượng (**0985290542**) để được hỗ trợ kịp thời.

## Bước 2: Giúp chim làm quen không gian mới
- Đưa lồng vào góc **yên tĩnh, tránh gió lùa**, mở hé áo lồng trong 30–60 phút đầu.
- Cho uống nước sạch (có thể pha thêm điện giải nhẹ theo hướng dẫn) và để sẵn đúng loại thức ăn cũ chim đang quen.
- Tuyệt đối không phơi nắng gắt, tắm nước hay kè chim lạ trong 24 giờ đầu.

## Bước 3: Theo dõi 3 ngày đầu
- Quan sát lượng ăn, uống và khuôn phân mỗi sáng.
- Khi chim đã ra giọng và sinh hoạt bình thường mới bắt đầu mở áo lồng rộng dần và đưa vào lịch chăm cố định.

> Mọi chuyến gửi xe khách từ Hà Nội đi các tỉnh Miền Bắc đều được chốt giờ & xác nhận trực tiếp qua Zalo Ms Phượng: **0985290542**.$$
),
(
  'goi-y-loai-chim-de-nuoi-cho-nguoi-moi',
  'Gợi ý loài chim cảnh dễ nuôi, hợp nhà phố & chung cư cho người mới',
  'So sánh nhanh một số loài chim phổ biến ở Miền Bắc dựa trên độ ồn, diện tích lồng và công sức chăm sóc.',
  'Người mới chơi',
  '/assets/guides/goi-y-loai-chim-de-nuoi-cho-nguoi-moi.svg',
  (select id from public.species where slug = 'vanh-khuyen' limit 1),
  true,
  $$## Ưu tiên tiêu chí trước khi chọn loài
Trước khi xuống tiền, anh em nên trả lời 3 câu hỏi ngắn:
- Nhà phố/chung cư có cần chim giọng nhỏ, êm tai không?
- Mỗi ngày bạn dành được 15 phút hay 1 tiếng chăm lồng, vệ sinh?
- Bạn thích nghe hót thư giãn hay đi cà phê giao lưu cuối tuần?

## Một số gợi ý dễ tiếp cận
- **Vành Khuyên:** Nhỏ gọn, lồng nhẹ, dễ bố trí ban công; chăm kỹ nước và hoa quả là chim rất lanh.
- **Cu Gáy:** Giọng trầm thư giãn, ăn hạt sạch ít bẩn; hợp người thích không gian yên bình.
- **Chào Mào (thuần):** Giàu năng lượng, tương tác tốt, cộng đồng chơi tại Hà Nội và Miền Bắc rất đông.
- **Yến Hót / Hoàng Yến:** Màu sắc đẹp, giọng hót dịu, hợp trang trí không gian sáng thoáng.

## Mẹo tiết kiệm chi phí ban đầu
- Chọn chim **đã thuần hoặc ăn cám ổn định** thay vì chim mộc hoàn toàn.
- Dùng lồng đúng kích thước, cầu vừa chân và áo lồng thoáng.

> Thử ngay **Trợ lý chọn chim 3 bước** trên trang chủ hoặc nhắn Zalo Ms Phượng (**0985290542**) để được lọc tin phù hợp nhất. *Chỉ giao dịch chim nuôi sinh sản hợp pháp.*$$
)
on conflict (slug) do update
  set cover_image = excluded.cover_image
  where coalesce(public.care_guides.cover_image, '') = '';

commit;
