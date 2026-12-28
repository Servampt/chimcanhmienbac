-- Seed 6 bài Cẩm nang chuẩn SEO Miền Bắc cho chimcanhmienbac (phiên bản mở rộng).
-- Thứ tự chạy SQL:
--   1. supabase/migration_storage_rls_fix.sql (nếu chưa chạy)
--   2. supabase/migration_v3_flagship.sql
--   3. supabase/seed_care_guides.sql (file này — idempotent, không đụng listings/comments)
-- Lưu ý: on conflict (slug) do update CHỈ điền cover_image khi còn trống (không ghi đè ảnh Admin đã tự tải),
-- và đồng bộ summary + content mới nhất cho đúng 6 slug mặc định.
begin;

insert into public.care_guides (slug, title, summary, category, cover_image, related_species_id, is_published, content)
values
(
  'cham-chao-mao-mua-lanh-mien-bac',
  'Cách chăm Chào Mào mùa lạnh gió bắc không xù lông, bền lửa',
  'Hướng dẫn chi tiết giữ ấm, chắn gió lùa, phơi nắng, tắm nước ấm và điều chỉnh mồi tươi cho Chào Mào khi Hà Nội & Miền Bắc vào đợt rét đậm.',
  'Chăm theo mùa',
  '/assets/guides/cham-chao-mao-mua-lanh-mien-bac.svg',
  (select id from public.species where slug = 'chao-mao' limit 1),
  true,
  $$## Chắn gió lùa là ưu tiên số một
Khi Hà Nội và các tỉnh Miền Bắc đón gió mùa đông bắc, nhiều anh em vội ủ lồng quá kín hoặc đặt sát thiết bị sưởi. Thực tế, **Chào Mào chịu rét khô khá tốt**, thứ khiến chim nhanh xù lông và tụt lực lại là **gió lùa trực tiếp** và sự thay đổi nhiệt độ đột ngột giữa trong nhà và ban công.

- Treo lồng ở góc kín gió, tránh hành lang thông gió hoặc sát cửa sổ hướng Bắc.
- Dùng áo lồng vải dày vừa phải; ban ngày mở chữ A để chim có ánh sáng tự nhiên, ban đêm phủ kín nhưng chừa khe thoáng nhỏ phía dưới đáy lồng.
- Tuyệt đối không đặt chim sát máy sưởi, điều hòa chiều nóng hoặc gần bếp vì dễ làm chim khô niêm mạc và sốc nhiệt.

## Lịch tắm nước và phơi nắng mùa đông
- Chỉ cho chim tắm khi trời nắng ấm, nhiệt độ thực tế **trên 20°C** (khung giờ đẹp nhất từ 10h đến 14h).
- Có thể pha nước tắm ấm nhẹ vừa tay, đặt lồng tắm nơi kín gió và che áo lồng một nửa khi chim rũ lông hong khô.
- Nếu gặp đợt mưa phùn rét kéo dài nhiều ngày, tạm nghỉ tắm nước, chỉ vệ sinh bố lồng, thay giấy lót và lau cầu đứng khô ráo.

## Dinh dưỡng giữ lửa bền trong mùa lạnh
- Giữ ổn định loại cám chim đang ăn, hạn chế đổi cám đột ngột vào mùa rét.
- Bổ sung hoa quả chín ngọt, nhiều nước và dễ tiêu: chuối sứ chín, cam ngọt, táo hoặc đu đủ chín.
- Tăng nhẹ mồi tươi (cào cào hoặc sâu quy lượng vừa phải) để chim đủ năng lượng giữ thân nhiệt, nhất là với chim đi giàn hoặc sáng treo cà phê.
- Thay nước uống sạch mỗi sáng; có thể tráng cóng bằng nước ấm để loại bỏ cặn nhờn.

## Checklist nhanh mỗi ngày
- Kiểm tra lồng không bị gió lùa từ cửa sổ hoặc khe thoáng.
- Dọn khay phân 2 ngày/lần để giảm mùi ẩm, ngừa bệnh đường hô hấp.
- Quan sát phân khô khuôn và mắt chim lanh lợi trước khi tăng mồi tươi.
- Ngưng tắm nước và treo nghỉ sớm nếu gió mùa về đột ngột buổi chiều.

> Cần tư vấn chế độ chăm hoặc chọn áo lồng, cám phù hợp cho chú Chào Mào của bạn? Nhắn Zalo Ms Phượng: **0985290542**. *chimcanhmienbac chỉ giao lưu chim cảnh sinh sản hợp pháp.*$$
),
(
  'kinh-nghiem-chon-chao-mao-moc-do',
  'Kinh nghiệm chọn Chào Mào mộc dở chuẩn dáng, tránh tật lỗi',
  'Checklist thực tế giúp anh em quan sát mắt, mào, mỏ, móng, bộ lông và nết nhảy khi chọn mua Chào Mào mộc dở qua clip hoặc xem trực tiếp tại Hà Nội.',
  'Chọn chim',
  '/assets/guides/kinh-nghiem-chon-chao-mao-moc-do.svg',
  (select id from public.species where slug = 'chao-mao' limit 1),
  true,
  $$## Vì sao người mới nên ưu tiên mộc dở thay vì bổi quá nhát?
Chào Mào **mộc dở** là chim đã qua giai đoạn ép cám ban đầu, bớt hoảng khi thấy người nhưng vẫn giữ được bản tính nhanh nhẹn. So với chim mộc mới tinh, mộc dở dễ hồi lực hơn, giảm rủi ro bỏ ăn và giúp người chơi ở Hà Nội hay các tỉnh Miền Bắc nhanh nghe được giọng thật của chim.

## Quan sát hình thể từ đầu đến chân
- **Mắt và mào:** Ưu tiên mắt lanh, tròng đen rõ, không kéo màng hay chảy nước mắt. Mào dày, gốc mào vững, đứng gọn cân đối.
- **Mỏ và yếm:** Mỏ khép khít, thẳng, không lệch hàm. Yếm đậm hay vừa tùy gu, quan trọng là cổ và ngực nở đều.
- **Chân và móng:** Chân khô sạch, không sưng khớp hay đóng vảy dày bất thường; đủ móng và bám cầu chắc chắn.
- **Bộ lông:** Lông ôm sát thân, hai cánh xếp gọn, đuôi không xòe lệch hay gãy quá nhiều do đâm lồng.

## Nhận diện tật lỗi qua clip 30–60 giây
Đừng vội chốt đơn nếu chỉ xem một tấm ảnh tĩnh. Hãy yêu cầu clip quay liên tục tối thiểu **30–60 giây**, đủ ánh sáng tự nhiên:
- Tránh chim có dấu hiệu **ngoái cổ, ngửa trời hoặc lộn cầu** lặp lại khi hoảng.
- Quan sát kỹ dáng đứng xem chim có kẹp một chân, xệ cánh hay thở gấp kéo dài không.
- Bật âm lượng rõ để nghe giọng gọi: tránh chim khàn tiếng, rít gió hoặc hụt hơi.

## Checklist trước khi đặt cọc từ xa
- Xem đủ cả mặt trước, ngang, lưng và bàn chân bám cầu trên clip mới quay.
- Hỏi rõ nguồn gốc nuôi sinh sản hợp pháp và loại cám chim đang ăn hàng ngày.
- Xác nhận rõ giá bán, tiền cọc và cách đóng lồng gửi xe khách về tỉnh.
- Yêu cầu giữ nguyên cám cũ ít nhất 7 ngày đầu sau khi nhận chim.

> Nhắn mã tin cho Ms Phượng (**0985290542**) để xin clip quay cận cảnh thực tế trước khi đặt cọc. *Chỉ giao dịch các loài chim cảnh nuôi sinh sản hợp pháp.*$$
),
(
  'phan-biet-cu-gay-trong-mai-va-chon-giong',
  'Cách chọn Cu Gáy dễ nghe, phân biệt cơ bản trống mái cho người mới',
  'Tổng hợp kinh nghiệm nhận biết Cu Gáy trống mái ở mức tham khảo, cách chọn giọng trầm ấm hợp nhà phố và chế độ hạt sạch dễ nuôi tại Miền Bắc.',
  'Chọn chim',
  '/assets/guides/phan-biet-cu-gay-trong-mai-va-chon-giong.svg',
  (select id from public.species where slug = 'cu-gay' limit 1),
  true,
  $$## Phân biệt Cu Gáy trống mái: cần nhìn tổng thể
Trong thực tế nuôi Cu Gáy, **không có một dấu hiệu đơn lẻ nào chính xác tuyệt đối 100%**. Anh em mới chơi nên kết hợp đồng thời dáng đầu, cườm cổ, ngực và hành vi thay vì chỉ dựa vào một chi tiết nhỏ.

- **Đầu và mắt:** Chim trống thường có đầu hơi đầy đặn, trán rộng, ánh mắt lanh và dáng nhìn tự tin.
- **Cườm cổ:** Cườm trống thường rõ hạt, dày và nổi bật hơn khi chim trưởng thành xong lông.
- **Ngực và dáng đứng:** Trống có xu hướng ngực nở, cổ vững, bước đi đĩnh đạc; mái thường nhỏ gọn và hiền hơn.
- **Hành vi & tiếng gáy:** Khi sung, trống hay gù, phồng diều và xoay theo nhịp gáy đều; đây vẫn là dấu hiệu đáng tin cậy nhất.

## Chọn giọng Cu Gáy hợp không gian nhà phố
Nếu bạn nuôi ở chung cư hoặc nhà phố tại Hà Nội, Hải Phòng, Bắc Ninh…, không nhất thiết phải tìm chim quá dữ. Hãy ưu tiên:
- Chim **thuần, bớt giật mình** khi có người đi lại gần lồng.
- Giọng gáy trầm ấm, tròn âm, nhịp nghỉ tự nhiên để nghe buổi sáng rất thư giãn.
- Chim ăn hạt tốt, lông mượt, đi phân khô gọn và không khò khè.

## Chế độ hạt sạch và chăm sóc cơ bản
- Hỗn hợp hạt phổ biến: thóc sạch, kê, vừng đen/vàng, đậu xanh hạt nhỏ (tất cả phải phơi khô, không ẩm mốc).
- Bổ sung khoáng sạch, sỏi nhỏ hỗ trợ tiêu hóa và thay nước sạch mỗi ngày.
- Thỉnh thoảng cho phơi nắng sáng nhẹ 20–30 phút để bộ lông bóng đẹp và hạn chế ký sinh.

## Checklist chọn mua cho người mới
- Hỏi rõ chim đã ăn hỗn hợp hạt ổn định và dạn người chưa.
- Xin clip nghe tiếng gáy thật trong không gian yên tĩnh.
- Chọn lồng đúng cỡ, cầu vừa chân và bố lót dễ tháo rửa.

> Cần lọc Cu Gáy hợp tầm giá hoặc tư vấn phối lồng? Liên hệ Zalo Ms Phượng: **0985290542**. *Chỉ giao lưu chim cảnh nuôi sinh sản hợp pháp.*$$
),
(
  'che-do-cam-va-vao-lua-cho-chim-canh',
  'Nguyên tắc đổi cám và vào lửa an toàn cho chim cảnh',
  'Lộ trình đổi cám theo tỷ lệ 70/30 trong 12 ngày giúp chim không sốc cám, giữ phân khô khuôn và vào lửa bền theo nhịp sinh hoạt ổn định.',
  'Dinh dưỡng',
  '/assets/guides/che-do-cam-va-vao-lua-cho-chim-canh.svg',
  null,
  true,
  $$## Vì sao không nên đổi cám 100% trong một ngày?
Hệ tiêu hóa của chim cảnh khá nhạy cảm với thành phần đạm, độ ẩm và mùi vị cám. Thói quen đổ bỏ cám cũ rồi thay hoàn toàn cám mới là nguyên nhân hàng đầu khiến chim **đi ngoài phân lỏng, bỏ ăn, tụt lực hoặc rớt lông trái mùa**.

## Lộ trình đổi cám an toàn trong 12 ngày
- **Ngày 1–3:** Trộn **70% cám cũ + 30% cám mới**, theo dõi lượng chim ăn mỗi ngày.
- **Ngày 4–6:** Chuyển sang **50% cám cũ + 50% cám mới**, quan sát khuôn phân buổi sáng.
- **Ngày 7–9:** Tăng lên **30% cám cũ + 70% cám mới**, giữ nguyên lịch hoa quả quen thuộc.
- **Ngày 10–12:** Chuyển dần sang **100% cám mới** khi chim ăn đều, phân khô gọn và hoạt bát.

## Vào lửa bền thay vì ép nóng
Nhiều anh em nóng ruột muốn chim căng nhanh nên tăng đột ngột cám kích hoặc quá nhiều sâu quy. Cách này dễ làm chim **bức lông, nhảy loạn hoặc suy lực** sau vài tuần. Cách bền vững hơn là:
- Dùng cám ổn định, đạm vừa phải phù hợp thời tiết Miền Bắc từng mùa.
- Giữ nhịp sinh hoạt đều: nắng sáng nhẹ, tắm nước sạch đúng lịch và trùm áo nghỉ đúng giờ mỗi tối.
- Kết hợp mồi tươi hợp lý (cào cào, dế nhỏ, trứng kiến sạch theo loài) và hoa quả tươi.
- Hạn chế kè chim lạ quá sức khi chim chưa xong lông hoàn toàn.

## Checklist theo dõi khi đổi cám
- Phân chim khô, đóng khuôn gọn là dấu hiệu thích nghi tốt.
- Nếu phân lỏng liên tục hơn 2 ngày, lùi lại tỷ lệ cám cũ và giảm mồi tươi.
- Bảo quản cám nơi khô ráo, đóng kín túi để tránh ẩm mốc đặc biệt vào mùa nồm Miền Bắc.

> Nhắn Zalo Ms Phượng (**0985290542**) để được tư vấn loại cám và lịch chăm phù hợp từng loài. *chimcanhmienbac cam kết nuôi dưỡng nhân đạo, hợp pháp.*$$
),
(
  'quy-trinh-nhan-chim-gui-xe-khach-an-toan',
  'Quy trình nhận chim gửi xe khách Miền Bắc & xử lý chim mới về',
  'Hướng dẫn từng bước kiểm tra khi nhận lồng từ nhà xe đi các tỉnh Miền Bắc, cách quay video mở lồng, bù nước điện giải và giúp chim hồi sức trong 3 ngày đầu.',
  'Gửi xe & Hồi sức',
  '/assets/guides/quy-trinh-nhan-chim-gui-xe-khach-an-toan.svg',
  null,
  true,
  $$## Bước 1: Kiểm tra ngay tại điểm nhận xe
Đa số các chuyến gửi từ Hà Nội đi Hải Phòng, Quảng Ninh, Bắc Ninh, Bắc Giang, Hải Dương, Hưng Yên, Nam Định, Ninh Bình, Thanh Hóa, Thái Nguyên, Vĩnh Phúc, Phú Thọ… đều diễn ra gọn trong ngày. Để bảo vệ quyền lợi cả hai bên:
- **Quay video liền mạch** từ lúc bắt đầu mở bao/hộp vận chuyển cho tới khi nhìn rõ tình trạng chim bên trong.
- Kiểm tra nhanh mắt, mỏ, cánh, chân, độ bám cầu và nhịp thở của chim.
- Nếu phát hiện bất thường, gửi ngay video đó qua Zalo Ms Phượng (**0985290542**) để được hỗ trợ kịp thời.

## Bước 2: Ổn định không gian 30–60 phút đầu
Sau quãng đường ngồi xe, chim thường hơi mệt và lạ môi trường. Đừng vội treo ngay ra ngoài trời hay mở tung áo lồng:
- Đặt lồng vào góc **yên tĩnh, tránh gió lùa và tránh nắng gắt**, mở hé áo lồng chữ A.
- Cho uống nước sạch (có thể pha thêm điện giải nhẹ theo liều hướng dẫn trên bao bì).
- Bỏ sẵn đúng loại cám hoặc hạt cũ mà chim đã ăn quen tại shop, kèm một lát hoa quả mềm nếu là dòng ăn trái cây.
- Tuyệt đối **không tắm nước, không phơi nắng gắt và không kè chim lạ** trong 24 giờ đầu.

## Bước 3: Theo dõi hồi sức trong 3 ngày đầu
- Quan sát lượng ăn, uống và khuôn phân mỗi sáng; chim ăn lại và đứng cầu vững là tín hiệu tốt.
- Từ ngày thứ 2–3 mới mở áo lồng rộng dần, cho phơi nắng sáng sớm nhẹ 15 phút.
- Khi chim đã ra giọng tự nhiên và quen nhà mới bắt đầu đưa vào lịch chăm, tắm và giao lưu cố định.

## Checklist nhận chim an toàn
- Có sẵn nước sạch, cám cũ và góc treo kín gió trước khi đi nhận xe.
- Lưu sẵn số điện thoại nhà xe và giờ đến thực tế xác nhận qua Zalo.
- Quay clip mở lồng liền mạch để làm cơ sở hỗ trợ sau giao dịch.

> Mọi chuyến gửi xe khách Miền Bắc và cước thực tế đều được xác nhận trực tiếp qua Zalo Ms Phượng: **0985290542**. *Chỉ giao lưu chim cảnh nguồn gốc hợp pháp.*$$
),
(
  'goi-y-loai-chim-de-nuoi-cho-nguoi-moi',
  'Gợi ý loài chim cảnh dễ nuôi, hợp nhà phố & chung cư cho người mới',
  'So sánh nhanh Vành Khuyên, Cu Gáy, Chào Mào thuần và Yến Hót dựa trên độ ồn, diện tích ban công và thời gian chăm mỗi ngày tại Hà Nội & Miền Bắc.',
  'Người mới chơi',
  '/assets/guides/goi-y-loai-chim-de-nuoi-cho-nguoi-moi.svg',
  (select id from public.species where slug = 'vanh-khuyen' limit 1),
  true,
  $$## Trả lời 3 câu hỏi trước khi chọn loài đầu tiên
Rất nhiều anh em mới chơi mua chim theo cảm hứng rồi nhanh nản vì tiếng quá lớn hoặc lịch chăm quá nặng. Trước khi chọn loài, bạn chỉ cần xác định rõ:
- **Không gian nuôi:** Ban công chung cư hay nhà ống có cần loài giọng nhỏ, êm tai không?
- **Quỹ thời gian:** Mỗi ngày bạn có 15 phút dọn nhanh hay có thể dành 45–60 phút tắm, phơi nắng?
- **Mục tiêu chơi:** Nghe hót thư giãn tại nhà, ngắm màu sắc trưng bày hay cuối tuần đi cà phê giao lưu?

## 4 loài chim dễ tiếp cận cho người mới
- **Vành Khuyên:** Thân nhỏ gọn, lồng nhẹ dễ treo ban công, ít chiếm diện tích. Chỉ cần giữ nước sạch, hoa quả và cám ổn định là chim rất lanh và vui tai.
- **Cu Gáy:** Giọng gáy trầm ấm thư giãn, ăn hạt khô sạch nên bố lồng ít bẩn hơn chim ăn cám/hoa quả. Phù hợp người bận rộn thích không gian yên bình.
- **Chào Mào (đã thuần):** Nhanh nhẹn, tương tác tốt với người, cộng đồng chơi tại Hà Nội và Miền Bắc rất đông nên dễ hỏi kinh nghiệm và tìm phụ kiện.
- **Yến Hót / Hoàng Yến:** Màu lông đẹp sáng nhà, giọng hót dịu nhẹ, rất hợp đặt nơi thoáng gió có ánh sáng tự nhiên.

## Mẹo tiết kiệm chi phí khi bắt đầu
- Ưu tiên chọn chim **đã thuần và ăn cám/hạt ổn định** thay vì chim mộc hoàn toàn.
- Đầu tư một chiếc lồng vừa cỡ, cầu đứng gỗ tự nhiên vừa chân và áo lồng thoáng dễ giặt; không cần mua nhiều phụ kiện đắt tiền ngay từ đầu.
- Tham khảo kỹ clip thực tế để chọn đúng giọng và tính nết bạn thích nghe mỗi ngày.

## Checklist cho người mới bắt đầu
- Chuẩn bị sẵn lồng, cóng nước, cóng thức ăn và áo lồng trước khi đón chim.
- Giữ thói quen vệ sinh khay phân 2–3 ngày/lần để nhà luôn sạch sẽ.
- Luôn chọn chim cảnh nuôi sinh sản có nguồn gốc hợp pháp, rõ ràng.

> Thử ngay **Trợ lý chọn chim 3 bước** trên trang chủ hoặc nhắn Zalo Ms Phượng (**0985290542**) để được lọc đúng loài hợp tầm giá và không gian của bạn.$$
)
on conflict (slug) do update set
  cover_image = case
    when coalesce(public.care_guides.cover_image, '') = '' then excluded.cover_image
    else public.care_guides.cover_image
  end,
  summary = excluded.summary,
  content = excluded.content;

commit;
