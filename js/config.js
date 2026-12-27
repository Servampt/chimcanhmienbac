// =========================================================
// chimcanhmienbac — Cấu hình mặc định (Frontend Safe)
// KHÔNG bịa URL Facebook/Zalo giả, KHÔNG trỏ sang project cũ.
// Admin cập nhật trực tiếp tại #/admin → Cấu hình & Liên hệ.
// =========================================================

window.CCMB_DEFAULTS = {
  brand: {
    name: 'chimcanhmienbac',
    display_name: 'Chim Cảnh Miền Bắc',
    slogan: 'Chợ mua bán chim cảnh & phụ kiện uy tín tại Hà Nội và Miền Bắc',
    top_notice: '',
    accent_color: '#1a4f35',
    banner_title: 'Mua bán & giao lưu chim cảnh Miền Bắc',
    banner_subtitle: 'Xem chim trực tiếp, quay video rõ ràng, hỗ trợ gửi xe khách toàn Miền Bắc.',
    banner_image_url: ''
  },
  contact: {
    contact_name: 'Ms Phượng',
    hotline: '0985290542',
    zalo_url: 'https://zalo.me/0985290542',
    zalo_group_url: '',
    fanpage_url: '',
    fb_group_url: '',
    messenger_url: '',
    tiktok_url: '',
    youtube_url: '',
    address: '',
    working_hours: '08:00 – 22:00'
  },
  posting: {
    allow_user_posting: true,
    require_admin_approval: true,
    auto_publish_shop: true,
    allow_anonymous_comments: true
  },
  shipping_policy: {
    title: 'Chính sách giao dịch & gửi xe Miền Bắc',
    items: [
      'Quay clip chim thực tế rõ nét trước khi khách chốt đơn.',
      'Đặt cọc để giữ chim (hệ thống chuyển nhãn Đã cọc để tránh trùng đơn).',
      'Đóng lồng thoáng khí, chuẩn bị sẵn nước & thức ăn khi gửi xe khách Miền Bắc.',
      'Khách kiểm tra tình trạng chim ngay khi nhận hàng từ nhà xe.',
      'Mọi giao dịch chốt duy nhất qua Zalo / Hotline Ms Phượng: 0985290542.'
    ]
  },
  // Danh mục mặc định chỉ dùng hiển thị khung lọc khi chưa kết nối Supabase.
  // KHÔNG chứa bất kỳ bài bán giả, sao giả hay số lượng giả nào.
  species: [
    { id: 'sp-chao-mao', name: 'Chào Mào', slug: 'chao-mao', emoji: '🐦', group_type: 'PRIMARY', is_active: true, sort_order: 10 },
    { id: 'sp-cu-gay', name: 'Cu Gáy', slug: 'cu-gay', emoji: '🕊️', group_type: 'PRIMARY', is_active: true, sort_order: 20 },
    { id: 'sp-hut-mat', name: 'Hút Mật', slug: 'hut-mat', emoji: '🌼', group_type: 'PRIMARY', is_active: true, sort_order: 30 },
    { id: 'sp-vet', name: 'Vẹt', slug: 'vet', emoji: '🦜', group_type: 'PRIMARY', is_active: true, sort_order: 40 },
    { id: 'sp-chich-choe', name: 'Chích Choè', slug: 'chich-choe', emoji: '🎵', group_type: 'PRIMARY', is_active: true, sort_order: 50 },
    { id: 'sp-bo-cau', name: 'Bồ Câu', slug: 'bo-cau', emoji: '🕊', group_type: 'PRIMARY', is_active: true, sort_order: 60 },
    { id: 'sp-khuou', name: 'Khướu', slug: 'khuou', emoji: '🎶', group_type: 'PRIMARY', is_active: true, sort_order: 70 },
    { id: 'sp-vanh-khuyen', name: 'Vành Khuyên', slug: 'vanh-khuyen', emoji: '🍃', group_type: 'PRIMARY', is_active: true, sort_order: 80 },
    { id: 'sp-hoang-yen', name: 'Hoàng Yến', slug: 'hoang-yen', emoji: '💛', group_type: 'MORE', is_active: true, sort_order: 90 },
    { id: 'sp-yen-hot', name: 'Yến Hót', slug: 'yen-hot', emoji: '🎼', group_type: 'MORE', is_active: true, sort_order: 100 },
    { id: 'sp-sao', name: 'Sáo', slug: 'sao', emoji: '🖤', group_type: 'MORE', is_active: true, sort_order: 110 },
    { id: 'sp-tieu-mi', name: 'Tiểu Mi', slug: 'tieu-mi', emoji: '🪶', group_type: 'MORE', is_active: true, sort_order: 120 },
    { id: 'sp-son-ca', name: 'Sơn Ca', slug: 'son-ca', emoji: '☀️', group_type: 'MORE', is_active: true, sort_order: 130 },
    { id: 'sp-hong-tuoc', name: 'Hồng Tước', slug: 'hong-tuoc', emoji: '🌺', group_type: 'MORE', is_active: true, sort_order: 140 },
    { id: 'sp-bach-thanh', name: 'Bách Thanh', slug: 'bach-thanh', emoji: '🦅', group_type: 'MORE', is_active: true, sort_order: 150 },
    { id: 'sp-cut-canh', name: 'Cút cảnh', slug: 'cut-canh', emoji: '🥚', group_type: 'MORE', is_active: true, sort_order: 160 },
    { id: 'sp-biet-noi', name: 'Chim Biết Nói', slug: 'chim-biet-noi', emoji: '💬', group_type: 'MORE', is_active: true, sort_order: 170 }
  ],
  accessory_categories: [
    { id: 'ac-long', name: 'Lồng chim', slug: 'long-chim', icon: '🪺', is_active: true, sort_order: 10 },
    { id: 'ac-ao', name: 'Áo lồng', slug: 'ao-long', icon: '🧣', is_active: true, sort_order: 20 },
    { id: 'ac-cam', name: 'Cám & Thức ăn', slug: 'cam-thuc-an', icon: '🌾', is_active: true, sort_order: 30 },
    { id: 'ac-cong', name: 'Cóng & Máng', slug: 'cong-mang', icon: '🥣', is_active: true, sort_order: 40 },
    { id: 'ac-cau', name: 'Cầu đứng & Đồ chơi', slug: 'cau-dung-do-choi', icon: '🪵', is_active: true, sort_order: 50 },
    { id: 'ac-vit', name: 'Vitamin & Chăm sóc', slug: 'vitamin-cham-soc', icon: '💧', is_active: true, sort_order: 60 },
    { id: 'ac-tam', name: 'Lồng tắm & Phụ kiện', slug: 'long-tam-phu-kien', icon: '🛁', is_active: true, sort_order: 70 },
    { id: 'ac-vs', name: 'Vệ sinh chuồng lồng', slug: 've-sinh-chuong-long', icon: '🧹', is_active: true, sort_order: 80 }
  ],
  locations: [
    { id: 'loc-hm', province: 'Hà Nội', district: 'Q. Hoàng Mai', is_featured: true, sort_order: 10 },
    { id: 'loc-dd', province: 'Hà Nội', district: 'Q. Đống Đa', is_featured: true, sort_order: 20 },
    { id: 'loc-hd', province: 'Hà Nội', district: 'Q. Hà Đông', is_featured: true, sort_order: 30 },
    { id: 'loc-tt', province: 'Hà Nội', district: 'Huyện Thanh Trì', is_featured: true, sort_order: 40 },
    { id: 'loc-cg', province: 'Hà Nội', district: 'Q. Cầu Giấy', is_featured: true, sort_order: 50 },
    { id: 'loc-bd', province: 'Hà Nội', district: 'Q. Ba Đình', is_featured: false, sort_order: 60 },
    { id: 'loc-hbt', province: 'Hà Nội', district: 'Q. Hai Bà Trưng', is_featured: false, sort_order: 70 },
    { id: 'loc-tx', province: 'Hà Nội', district: 'Q. Thanh Xuân', is_featured: false, sort_order: 80 },
    { id: 'loc-hduc', province: 'Hà Nội', district: 'Huyện Hoài Đức', is_featured: false, sort_order: 90 },
    { id: 'loc-to', province: 'Hà Nội', district: 'Huyện Thanh Oai', is_featured: false, sort_order: 100 },
    { id: 'loc-qo', province: 'Hà Nội', district: 'Huyện Quốc Oai', is_featured: false, sort_order: 110 },
    { id: 'loc-hp', province: 'Hải Phòng', district: '', is_featured: true, sort_order: 200 },
    { id: 'loc-bn', province: 'Bắc Ninh', district: '', is_featured: true, sort_order: 210 },
    { id: 'loc-hy', province: 'Hưng Yên', district: '', is_featured: true, sort_order: 220 },
    { id: 'loc-hdu', province: 'Hải Dương', district: '', is_featured: true, sort_order: 230 },
    { id: 'loc-qn', province: 'Quảng Ninh', district: '', is_featured: true, sort_order: 240 },
    { id: 'loc-nd', province: 'Nam Định', district: '', is_featured: false, sort_order: 250 },
    { id: 'loc-tb', province: 'Thái Bình', district: '', is_featured: false, sort_order: 260 },
    { id: 'loc-vp', province: 'Vĩnh Phúc', district: '', is_featured: false, sort_order: 270 },
    { id: 'loc-pt', province: 'Phú Thọ', district: '', is_featured: false, sort_order: 280 },
    { id: 'loc-tn', province: 'Thái Nguyên', district: '', is_featured: false, sort_order: 290 }
  ]
};

window.CCMB_LABELS = {
  ageGroup: {
    CHICK: 'Chim non (< 3 tháng)',
    ADULT: 'Chim lớn (từ 3 tháng)',
    BOI: 'Chim bổi',
    THUAN: 'Chim thuần',
    NA: 'Không áp dụng'
  },
  gender: {
    MALE: 'Trống',
    FEMALE: 'Mái',
    PAIR: 'Đôi / Cặp',
    UNKNOWN: 'Chưa rõ'
  },
  status: {
    PENDING: 'Chờ duyệt',
    APPROVED: 'Đang bán',
    RESERVED: 'Đã cọc / Đang giữ',
    SOLD: 'Đã bán',
    REJECTED: 'Từ chối',
    HIDDEN: 'Đang ẩn'
  }
};
