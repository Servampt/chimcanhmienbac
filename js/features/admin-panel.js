// =========================================================
// chimcanhmienbac — Feature: Trang Quản trị toàn diện (#/admin)
// CRUD: Bài đăng & duyệt hàng loạt, Loài chim, Phụ kiện, Khu vực,
// Cấu hình website & Liên hệ, Thành viên & Thông báo, Liên hệ & Báo cáo.
// =========================================================

(function () {
  let activeTab = 'overview';
  let listingFilter = { status: '', q: '', health: '' };
  let selectedIds = new Set();

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function normalizeVi(str) {
    return String(str ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function hasWord(haystack, needle) {
    if (!haystack || !needle) return false;
    const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`).test(haystack);
  }

  function parseUnitAmount(numStr, unit) {
    const u = String(unit || '').toLowerCase();
    let raw = String(numStr || '').trim();
    if (/^\d{1,3}(?:\.\d{3})+$/.test(raw) && !u) return Number(raw.replace(/\./g, ''));
    raw = raw.replace(',', '.');
    const n = Number(raw);
    if (!Number.isFinite(n) || n <= 0) return null;
    if (/^(?:trieu|tr|cu|c)$/.test(u)) return Math.round(n * 1_000_000);
    if (/^(?:k|nghin|ngan)$/.test(u)) return Math.round(n * 1_000);
    if (n >= 10_000) return Math.round(n);
    return null;
  }

  function parseBudgetRange(text) {
    const norm = normalizeVi(text);
    if (!norm) return null;
    // Strip phone numbers (9-11 digits) so they never look like prices.
    const clean = norm.replace(/\b0\d{8,10}\b/g, ' ')
      // Expand shorthand like 1tr5 / 2tr2 / 1c5 -> 1.5tr / 2.2tr / 1.5cu
      .replace(/(\d+)\s*(tr|c)\s*(\d)\b/g, '$1.$3$2');
    const unitRe = '(?:trieu|tr|cu|nghin|ngan|k)';
    // Explicit range: "500k - 1 trieu", "1 - 2 trieu", "1.5tr den 2.5tr"
    const rangeMatch = clean.match(new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(${unitRe})?\\s*(?:-|–|—|~|den|toi)\\s*(\\d+(?:[.,]\\d+)?)\\s*(${unitRe})\\b`));
    if (rangeMatch) {
      const [, aStr, aUnitRaw, bStr, bUnit] = rangeMatch;
      let aUnit = aUnitRaw || bUnit;
      const aNum = Number(aStr.replace(',', '.'));
      // "500 - 1 trieu" => 500k to 1m
      if (!aUnitRaw && /^(?:trieu|tr|cu)$/.test(bUnit) && aNum >= 50) aUnit = 'k';
      const a = parseUnitAmount(aStr, aUnit);
      const b = parseUnitAmount(bStr, bUnit);
      if (a !== null && b !== null) return { min: Math.min(a, b), max: Math.max(a, b) };
    }
    const underMatch = clean.match(new RegExp(`(?:duoi|<=|<|khong qua|toi da)\\s*(\\d+(?:[.,]\\d+)?)\\s*(${unitRe})\\b`));
    if (underMatch) {
      const v = parseUnitAmount(underMatch[1], underMatch[2]);
      if (v !== null) return { min: 0, max: v };
    }
    const overMatch = clean.match(new RegExp(`(?:tren|>=|>|tu|toi thieu)\\s*(\\d+(?:[.,]\\d+)?)\\s*(${unitRe})\\b`));
    if (overMatch) {
      const v = parseUnitAmount(overMatch[1], overMatch[2]);
      if (v !== null) return { min: v, max: Infinity };
    }
    const approxMatch = clean.match(new RegExp(`(?:tam|khoang|quanh|gia|~)?\\s*(\\d+(?:[.,]\\d+)?)\\s*(${unitRe})\\b`));
    if (approxMatch) {
      const v = parseUnitAmount(approxMatch[1], approxMatch[2]);
      if (v !== null) return { min: Math.round(v * 0.7), max: Math.round(v * 1.35) };
    }
    const vndMatch = clean.match(/\b(\d{1,3}(?:\.\d{3}){2,}|\d{6,8})\s*(?:d|đ|vnd)?\b/);
    if (vndMatch) {
      const v = parseUnitAmount(vndMatch[1], '');
      if (v !== null && v >= 50_000 && v <= 500_000_000) {
        return { min: Math.round(v * 0.7), max: Math.round(v * 1.35) };
      }
    }
    return null;
  }

  const REQUEST_STOPWORDS = new Set([
    'chao', 'minh', 'toi', 'em', 'anh', 'chi', 'shop', 'admin', 'ms', 'phuong',
    'muon', 'tim', 'dat', 'can', 'mua', 'ban', 'con', 'chim', 'canh', 'loai',
    'tam', 'gia', 'trieu', 'cu', 'nghin', 'ngan', 'duoi', 'tren', 'den', 'toi',
    'khoang', 'quanh', 'thuong', 'luong', 'theo', 'dep', 'khu', 'vuc', 'nhan',
    'noi', 'gui', 'xe', 'khach', 'clip', 'cho', 'voi', 'nho', 'tu', 'van', 'giup',
    'yeu', 'cau', 'ghi', 'chu', 'lien', 'he', 'zalo', 'sdt', 'email', 'co', 'khong',
    'duoc', 'nhe', 'nha', 'cac', 'mot', 'hai', 'ba', 'cua', 'tai', 'va', 'hoac',
    'la', 'de', 'xin', 'hoi', 'xem', 'con', 'hang', 'san', 'ha', 'bac', 'nam',
    'mien', 'tinh', 'thanh', 'quan', 'huyen', 'phuong', 'xa', 'lo', 'moi', 've',
    'dang', 'tuy', 'chon', 'them', 'nua', 'nhieu', 'it', 'nhat', 're', 'tot', 'hay'
  ]);

  function extractRequestKeywords(text) {
    const clean = normalizeVi(text)
      .replace(/\b0\d{8,10}\b/g, ' ')
      .replace(/\d+(?:[.,]\d+)?\s*(?:trieu|tr|cu|nghin|ngan|k|d|vnd)?\b/g, ' ');
    return [...new Set(
      clean.split(/[^a-z0-9]+/).filter(w => w.length >= 2 && !REQUEST_STOPWORDS.has(w))
    )];
  }

  function matchRequestListings(contact, listings, speciesList = []) {
    const approved = (Array.isArray(listings) ? listings : []).filter(l => l && l.status === 'APPROVED');
    if (!contact || !approved.length) return [];
    const reqText = normalizeVi([contact.subject, contact.message].filter(Boolean).join(' '));
    if (!reqText) return [];

    const budget = parseBudgetRange(reqText);
    const wantsAccessory = ['long', 'cam', 'cong', 'ao long', 'cau dung', 'vitamin', 'phu kien']
      .some(term => hasWord(reqText, term));

    // Collect known species from catalog and listings (never invent species).
    const speciesNames = new Map();
    for (const sp of (Array.isArray(speciesList) ? speciesList : [])) {
      const norm = normalizeVi(sp?.name);
      if (norm && norm.length >= 2) speciesNames.set(norm, sp.name);
    }
    for (const l of approved) {
      const norm = normalizeVi(l.species?.name);
      if (norm && norm.length >= 2) speciesNames.set(norm, l.species.name);
    }
    const matchedSpecies = [...speciesNames.keys()]
      .filter(normName => hasWord(reqText, normName))
      .sort((a, b) => b.length - a.length);

    // Exclude words belonging to matched species from extra keyword tokens.
    let remainder = reqText;
    for (const sp of matchedSpecies) remainder = remainder.replaceAll(sp, ' ');
    const keywords = extractRequestKeywords(remainder);

    // If neither species, budget nor meaningful keyword exists, do not guess.
    if (!matchedSpecies.length && !budget && !keywords.length) return [];

    const scored = [];
    for (const l of approved) {
      if (matchedSpecies.length) {
        if (l.item_type !== 'BIRD') continue;
        const lSp = normalizeVi(l.species?.name);
        if (!lSp || !matchedSpecies.some(s => lSp === s || hasWord(lSp, s))) continue;
      } else if (!wantsAccessory && l.item_type !== 'BIRD') {
        continue;
      }

      const price = Number(l.price);
      if (budget) {
        if (l.price_negotiable || !Number.isFinite(price) || price <= 0) continue;
        if (price < budget.min || price > budget.max) continue;
      }

      const bp = l.bird_profile && typeof l.bird_profile === 'object' ? Object.values(l.bird_profile).join(' ') : '';
      const haystack = normalizeVi([
        l.code, l.title, l.bird_traits, l.description,
        l.species?.name, l.accessory_categories?.name,
        l.district, l.province, bp
      ].filter(Boolean).join(' '));

      let kwHits = 0;
      for (const kw of keywords) {
        if (hasWord(haystack, kw)) kwHits++;
      }

      if (!matchedSpecies.length && !budget && kwHits === 0) continue;

      const score = (matchedSpecies.length ? 10 : 0) + (budget ? 5 : 0) + kwHits * 2 + (l.is_pinned ? 1 : 0);
      scored.push({ listing: l, score, kwHits });
    }

    scored.sort((a, b) =>
      b.score - a.score ||
      b.kwHits - a.kwHits ||
      (Number(Boolean(b.listing.is_pinned)) - Number(Boolean(a.listing.is_pinned))) ||
      ((Date.parse(b.listing.created_at) || 0) - (Date.parse(a.listing.created_at) || 0))
    );
    return scored.map(x => x.listing);
  }

  function buildRequestZaloReply(contact, matched, siteContact, origin, formatPrice) {
    const shopName = siteContact?.contact_name || 'Ms Phượng';
    const hotline = siteContact?.hotline || '0985290542';
    const cust = String(contact?.name || '').trim() || 'bạn';
    const baseOrigin = String(origin || 'https://chimcanhmienbac.vercel.app').replace(/\/$/, '');
    const fmt = formatPrice || (l => {
      const p = Number(l?.price);
      if (l?.price_negotiable || !(p > 0)) return 'Thương lượng';
      return `${p.toLocaleString('vi-VN')} đ`;
    });
    if (Array.isArray(matched) && matched.length > 0) {
      const shown = matched.slice(0, 5);
      const lines = shown.map((l, i) =>
        `${i + 1}. [${l.code || String(l.id || '').slice(0, 6)}] ${l.title} — ${fmt(l)}\n   ${baseOrigin}/share?id=${encodeURIComponent(l.id)}`
      );
      if (matched.length > 5) lines.push(`… và còn ${matched.length - 5} con khác đang sẵn hàng.`);
      return [
        `Chào ${cust}, mình là ${shopName} (chimcanhmienbac).`,
        `Theo yêu cầu của bạn, bên mình đang có sẵn ${matched.length} con khớp:`,
        ...lines,
        `Bạn ưng mã nào nhắn mình gửi clip thực tế mới nhất nhé! Zalo/Hotline: ${hotline}`
      ].join('\n');
    }
    const reqSummary = [contact?.subject, contact?.message].map(v => String(v || '').trim()).filter(Boolean).join(' — ');
    return [
      `Chào ${cust}, mình là ${shopName} (chimcanhmienbac).`,
      reqSummary ? `Mình đã nhận yêu cầu: "${reqSummary.slice(0, 140)}".` : 'Mình đã nhận được yêu cầu tìm chim của bạn.',
      'Hiện đúng tiêu chí này bên mình chưa có sẵn con khớp. Bạn xác nhận giúp mình thêm: loài ưu tiên, mức độ thuần/giọng, tầm giá dự kiến và tỉnh nhận xe để khi có chim đẹp mình gửi clip riêng qua Zalo cho bạn trước nhé!',
      `Zalo/Hotline: ${hotline}`
    ].join('\n');
  }

  function inventoryCharts(rows) {
    const species = new Map();
    for (const row of rows) {
      if (row.item_type !== 'BIRD' || !['APPROVED', 'RESERVED'].includes(row.status)) continue;
      const name = row.species?.name || 'Chưa phân loại';
      species.set(name, (species.get(name) || 0) + 1);
    }
    const top = [...species].sort((a, b) => b[1] - a[1]);
    if (top.length > 6) top.push(['Khác', top.splice(6).reduce((sum, [, n]) => sum + n, 0)]);
    const count = status => rows.filter(row => row.status === status).length;
    const status = [['Còn hàng', count('APPROVED')], ['Đã cọc', count('RESERVED')], ['Đã bán', count('SOLD')], ['Chờ duyệt', count('PENDING')]];
    const sum = key => rows.length && rows.every(row => Number.isFinite(row[key]))
      ? rows.reduce((total, row) => total + row[key], 0) : null;
    const clicks = sum('contact_clicks');
    function chart(title, values, note, ratio = false) {
      const total = values.reduce((n, [, v]) => n + v, 0);
      const scale = ratio ? total : Math.max(1, ...values.map(([, n]) => n));
      return `<section class="ops-chart"><h3>${title}</h3>${!rows.length || !values.length || !scale ? '<p>Chưa có dữ liệu.</p>' : values.map(([name, n], i) => `
        <div><span>${esc(name)}</span><b>${n === null ? '—' : n.toLocaleString('vi-VN')}${ratio ? ` · ${Math.round(n / scale * 100)}%` : ''}</b></div>
        <svg aria-hidden="true" viewBox="0 0 200 6" preserveAspectRatio="none"><rect width="200" height="6" rx="3" fill="#eeeee7"/><rect width="${200 * n / scale}" height="6" rx="3" fill="${['#164733','#c98a12','#407c63'][i % 3]}"/></svg>`).join('')}
        <small>${note}</small></section>`;
    }
    return `<div class="ops-charts">${chart('Kho theo loài', top, 'Tin chim còn hàng và đã cọc.')}
      ${chart('Tỷ lệ trạng thái', status, 'Không tính tin ẩn hoặc bị từ chối.', true)}
      ${chart('Phễu quan tâm', [['Lượt xem', sum('view_count')], ['Bấm Zalo / Gọi', clicks], ['Đã cọc / Đã bán', status[1][1] + status[2][1]]],
        clicks === null ? 'Chưa đủ dữ liệu cột contact_clicks.' : 'Lượt tương tác và số tin, không phải số khách duy nhất.')}</div>`;
  }

  function cageLabel(row, S) {
    const { price, original_price: original } = row;
    const sale = price > 0 && original > price ? `<s>${S.formatVND(original)}</s> −${Math.round(100 * (1 - price / original))}%` : '';
    const url = `${location.origin}/share?id=${encodeURIComponent(row.id)}`;
    return `<article class="cage-label"><div><strong>${esc(row.code || row.id)}</strong>
      <h3>${esc(row.title)}</h3><span>${esc(row.species?.name || row.accessory_categories?.name)}</span>
      <b>${S.formatVND(price, row.price_negotiable)}</b>${sale}
      <span>${esc(window.CCMB_LABELS.status[row.status] || row.status)}</span></div>
      <div>${window.CCMBQR.toSvg(url)}<strong>${esc(S.getState().settings.contact.hotline)}</strong></div></article>`;
  }

  function backupDateStamp() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function downloadFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function csvCell(val) {
    let s = String(val ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  function buildListingsCsv(rows, originArg) {
    const headers = [
      'Mã tin', 'Tiêu đề', 'Loại', 'Loài / Danh mục', 'Giá (VNĐ)', 'Giá gốc (VNĐ)',
      'Thương lượng', 'Trạng thái', 'Khu vực', 'Lượt xem', 'Lượt bấm Zalo/Gọi',
      'Ngày đăng', 'Link chia sẻ'
    ];
    const origin = originArg || (typeof location !== 'undefined' ? location.origin : 'https://chimcanhmienbac.vercel.app');
    const statusLbl = window.CCMB_LABELS?.status || {};
    const lines = [headers.map(csvCell).join(',')];
    rows.forEach((l) => {
      const cat = l.species?.name || l.accessory_categories?.name || '';
      const area = [l.district, l.province].filter(Boolean).join(', ');
      const row = [
        l.code || l.id || '',
        l.title || '',
        l.item_type === 'ACCESSORY' ? 'Phụ kiện' : 'Chim cảnh',
        cat,
        l.price ?? '',
        l.original_price ?? '',
        l.price_negotiable ? 'Có' : 'Không',
        statusLbl[l.status] || l.status || '',
        area,
        l.view_count ?? 0,
        typeof l.contact_clicks === 'number' ? l.contact_clicks : '',
        l.created_at ? new Date(l.created_at).toLocaleString('vi-VN') : '',
        l.id ? `${origin}/share?id=${encodeURIComponent(l.id)}` : ''
      ];
      lines.push(row.map(csvCell).join(','));
    });
    return '\uFEFF' + lines.join('\r\n');
  }

  const FORBIDDEN_BACKUP_KEYS = new Set([
    'comments', 'adminComments', 'inquiries', 'contact_messages', 'adminContacts',
    'reports', 'adminReports', 'users', 'adminUsers', 'email', 'password',
    'token', 'access_token', 'refresh_token', 'secret', 'api_key', 'service_role', 'jwt'
  ]);
  function stripPrivateDeep(value) {
    if (Array.isArray(value)) return value.map(stripPrivateDeep);
    if (!value || typeof value !== 'object') return value;
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (FORBIDDEN_BACKUP_KEYS.has(k)) continue;
      out[k] = stripPrivateDeep(v);
    }
    return out;
  }
  function buildSafeBackupJson(cur) {
    const rawSettings = cur?.settings && typeof cur.settings === 'object' ? cur.settings : {};
    const safeSettings = {};
    for (const k of ['brand', 'contact', 'posting', 'shipping_policy', 'youtube_channel_id', 'v3_flagship']) {
      if (rawSettings[k] !== undefined) safeSettings[k] = stripPrivateDeep(rawSettings[k]);
    }
    return {
      exported_at: new Date().toISOString(),
      source: 'chimcanhmienbac',
      listings: stripPrivateDeep(cur?.adminListings?.length ? cur.adminListings : (cur?.listings || [])),
      species: stripPrivateDeep(cur?.species || []),
      accessory_categories: stripPrivateDeep(cur?.accessoryCategories || []),
      locations: stripPrivateDeep(cur?.locations || []),
      care_guides: stripPrivateDeep(cur?.adminGuides?.length ? cur.adminGuides : (cur?.guides || [])),
      customer_feedbacks: stripPrivateDeep(cur?.adminFeedbacks?.length ? cur.adminFeedbacks : (cur?.feedbacks || [])),
      site_settings: safeSettings
    };
  }

  const HEALTH_LABELS = {
    base64: 'Ảnh base64 cũ',
    missing_img: 'Thiếu ảnh',
    missing_video: 'Thiếu clip hót',
    no_price: 'Giá Liên hệ / chưa rõ',
    missing_profile: 'Thiếu bird_profile',
    short_desc: 'Mô tả < 30 ký tự',
    stale_pending: 'Chờ duyệt > 24h',
    stale_reserved: 'Giữ cọc > 3 ngày',
    pending: 'Đang chờ duyệt'
  };
  function computeHealthIssues(rows, nowMs = Date.now()) {
    const list = Array.isArray(rows) ? rows : [];
    const matchers = {
      missing_img: (l) => !Array.isArray(l.images) || !l.images.filter(Boolean).length,
      missing_video: (l) => l.item_type === 'BIRD' && !String(l.video_url || '').trim(),
      no_price: (l) => Boolean(l.price_negotiable) || !(Number(l.price) > 0),
      missing_profile: (l) => l.item_type === 'BIRD' && (!l.bird_profile || !Object.values(l.bird_profile).some((v) => String(v || '').trim())),
      short_desc: (l) => String(l.description || '').trim().length < 30,
      stale_pending: (l) => l.status === 'PENDING' && Number.isFinite(Date.parse(l.created_at)) && (nowMs - Date.parse(l.created_at)) > 24 * 3600_000,
      stale_reserved: (l) => l.status === 'RESERVED' && Number.isFinite(Date.parse(l.updated_at || l.created_at)) && (nowMs - Date.parse(l.updated_at || l.created_at)) > 3 * 86400_000,
      base64: (l) => Array.isArray(l.images) && l.images.some((u) => /^data:image\//i.test(String(u || ''))),
      pending: (l) => l.status === 'PENDING'
    };
    const counts = {};
    for (const [k, fn] of Object.entries(matchers)) counts[k] = list.filter(fn).length;
    return { counts, matchers };
  }

  function caption(rows, S) {
    const batch = rows.length > 1;
    const clean = value => String(value || '').replace(/\s+/g, ' ').trim();
    const { contact_name, hotline } = S.getState().settings.contact;
    const items = rows.map((row, i) => {
      const rate = window.CCMBUtil.discount(row);
      const price = S.formatVND(row.price, row.price_negotiable) + (rate ? ` (-${rate.toLocaleString('vi-VN')}%)` : '');
      const name = `[${clean(row.code || row.id)}] ${clean(row.title)}`;
      const link = `${location.origin}/share?id=${encodeURIComponent(row.id)}`;
      if (batch) return `${i + 1}. ${name} — ${price}\n${link}`;
      const bp = row.bird_profile || {};
      const profile = [row.bird_traits, bp.tameness, bp.origin, bp.plumage, bp.diet, bp.style, bp.notes].map(clean).filter(Boolean);
      return [name, [window.CCMB_LABELS.status[row.status], ...profile].filter(Boolean).join(' · '), `Giá: ${price}`, link].filter(Boolean).join('\n');
    });
    return [batch ? 'Lô chim hôm nay • Giao lưu cùng anh em miền Bắc' : 'Mời anh em giao lưu tại Hà Nội', ...items,
      `Hà Nội · Nhận gửi xe các tỉnh miền Bắc\nZalo / gọi ${contact_name} — ${hotline}`].join('\n\n');
  }

  function bindYouTube(body, rows, { S, showToast, openConfirmModal }) {
    const input = body.querySelector('#yt-channel');
    const results = body.querySelector('#yt-results');
    const sync = body.querySelector('#yt-sync');
    const save = body.querySelector('#yt-save');
    const valid = id => /^UC[a-zA-Z0-9_-]{22}$/.test(id);
    const key = 'ccmb:youtube_channel_id';
    input.value = S.getState().settings.youtube_channel_id || '';
    try {
      const local = localStorage.getItem(key);
      if (valid(local)) {
        input.value = local;
        results.textContent = 'Đang dùng ID chỉ lưu trên trình duyệt này.';
      }
    } catch { /* Browser storage may be disabled. */ }
    input.oninput = () => results.replaceChildren();
    save.onclick = async () => {
      const id = input.value.trim();
      if (!valid(id)) return showToast('ID kênh cần 24 ký tự, bắt đầu bằng UC.');
      save.disabled = input.disabled = sync.disabled = true;
      try {
        const res = await S.saveSetting('youtube_channel_id', id);
        if (!res.ok) throw new Error();
        try { localStorage.removeItem(key); } catch { /* Saved remotely. */ }
        results.textContent = 'Đã lưu ID kênh cho shop.';
      } catch {
        try {
          localStorage.setItem(key, id);
          results.textContent = 'Không lưu được lên website. ID chỉ lưu trên trình duyệt này.';
        } catch { results.textContent = 'Không lưu được ID. Bạn vẫn có thể đồng bộ ngay.'; }
      } finally { save.disabled = input.disabled = sync.disabled = false; }
    };
    sync.onclick = async () => {
      const channelId = input.value.trim();
      if (!valid(channelId)) return showToast('ID kênh cần 24 ký tự, bắt đầu bằng UC.');
      const token = S.getState().session?.access_token;
      if (!token) return showToast('Vui lòng đăng nhập lại.');
      save.disabled = input.disabled = sync.disabled = true;
      results.textContent = 'Đang đọc kênh YouTube…';
      try {
        const response = await fetch('/api/sync-youtube', {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ channelId })
        });
        const { videos, error } = await response.json();
        if (!response.ok) { results.textContent = error || 'Không đọc được kênh.'; return; }
        const clips = videos.filter(v => /^[\w-]{11}$/.test(v.videoId));
        const options = rows.map(l => `<option value="${esc(l.id)}">${esc(l.code || l.id)} · ${esc(l.title)}</option>`).join('');
        results.innerHTML = clips.map(v => `
          <div class="yt-clip">
            <img width="104" height="64" loading="lazy" alt="" src="https://i.ytimg.com/vi/${v.videoId}/default.jpg">
            <div><a href="https://www.youtube.com/watch?v=${v.videoId}" target="_blank" rel="noopener noreferrer">${esc(v.title)}</a>
              <div class="text-muted">${esc(new Date(v.published).toLocaleDateString('vi-VN'))}</div></div>
            <select class="select" aria-label="Tin gắn clip ${esc(v.title)}"><option value="">Chọn tin…</option>${options}</select>
            <button class="btn btn-sm btn-primary" type="button">Gắn vào tin</button>
          </div>`).join('') || 'Kênh chưa có clip công khai.';
        const byId = new Map(rows.map(l => [l.id, l]));
        const controls = [...results.children].map((el, i) => {
          const v = clips[i], select = el.querySelector('select'), button = el.querySelector('button');
          const matches = rows.filter(l => v.code && l.code?.toUpperCase() === v.code);
          const linked = rows.find(l => window.CCMBUtil.video(l.video_url)?.id === v.videoId);
          select.value = linked?.id || (matches.length === 1 ? matches[0].id : '');
          const refresh = () => {
            const row = byId.get(select.value);
            const same = window.CCMBUtil.video(row?.video_url)?.id === v.videoId;
            button.disabled = !row || same;
            button.textContent = same ? 'Đã gắn' : 'Gắn vào tin';
          };
          select.onchange = refresh;
          refresh();
          button.onclick = () => {
            const row = byId.get(select.value);
            if (!row) return;
            const previous = row.video_url;
            openConfirmModal({
              title: previous ? 'Thay video hiện có?' : 'Gắn clip YouTube?',
              message: `“${v.title}” → [${row.code || row.id}] ${row.title}.${previous ? ' Video đang có sẽ bị thay thế.' : ''}`,
              confirmLabel: previous ? 'Thay video' : 'Gắn vào tin', danger: Boolean(previous),
              onConfirm: async () => {
                const ok = await S.attachYouTube(row.id, previous, v.videoId).catch(() => false);
                if (!ok) return showToast('Không thể gắn. Hãy tải lại để kiểm tra tin và quyền cập nhật.');
                controls.forEach(update => update());
                showToast('Đã gắn clip vào tin.');
              }
            });
          };
          return refresh;
        });
      } catch { results.textContent = 'Không thể đồng bộ. Kiểm tra kết nối và thử lại.'; }
      finally { save.disabled = input.disabled = sync.disabled = false; }
    };
  }

  function render(ui) {
    const { appEl, S, showToast, openModal, closeModal, openConfirmModal, openAuthModal } = ui;
    const st = S.getState();
    if (!st.user?.id || st.user.role !== 'ADMIN') {
      appEl.innerHTML = `
        <section class="section"><div class="container" style="max-width:580px;">
          <div class="empty-state">
            <div class="emoji">🔐</div>
            <h3>Khu vực Quản trị viên (ADMIN)</h3>
            <p>${st.user?.id ? 'Tài khoản hiện tại chưa được cấp quyền ADMIN.' : 'Vui lòng đăng nhập bằng tài khoản ADMIN để quản trị chimcanhmienbac.'}</p>
            ${!st.user?.id ? `<button class="btn btn-primary mt-2" type="button" id="adm-login-btn">Đăng nhập Admin</button>` : `<a href="#/" class="btn btn-outline mt-2">Về trang chủ</a>`}
          </div>
        </div></section>
      `;
      document.getElementById('adm-login-btn')?.addEventListener('click', () => openAuthModal('login'));
      return;
    }

    if (activeTab === 'users' && !st.adminUsersLoaded) {
      S.fetchAdminUsers().then(() => {
        if (st.adminUsersLoaded && location.hash.startsWith('#/admin') && activeTab === 'users') {
          render(ui);
        }
      });
    }

    const rerender = () => {
      if (location.hash.split('?')[0] === '#/admin') render(ui);
    };
    const allListings = st.adminListings.length ? st.adminListings : st.listings;
    const countPending = allListings.filter((l) => l.status === 'PENDING').length;
    const countActive = allListings.filter((l) => l.status === 'APPROVED').length;
    const countSold = allListings.filter((l) => l.status === 'SOLD').length;
    const countNewCt = st.adminContacts.filter((c) => c.status === 'NEW').length;
    const countOpenRp = st.adminReports.filter((r) => r.status === 'OPEN').length;

    appEl.innerHTML = `
      <section class="section">
        <div class="container">
          <div class="section-head">
            <div>
              <h2>Quản trị Chim Cảnh Miền Bắc</h2>
              <p>Quản lý toàn bộ tin đăng, loài chim, phụ kiện, khu vực, liên hệ &amp; giao diện</p>
            </div>
            <div class="flex-gap">
              <button class="btn ${st.inlineEdit ? 'btn-accent' : 'btn-outline'} btn-sm" type="button" id="adm-toggle-inline">
                ${st.inlineEdit ? '✓ Đang bật Sửa trực tiếp' : '✎ Bật Sửa trực tiếp'}
              </button>
              <a href="#/dang-tin" class="btn btn-primary btn-sm">+ Đăng tin Shop</a>
            </div>
          </div>

          <div class="tabs">
            <button class="tab-btn ${activeTab === 'overview' ? 'active' : ''}" data-atab="overview">Tổng quan</button>
            <button class="tab-btn ${activeTab === 'listings' ? 'active' : ''}" data-atab="listings">Bài đăng ${countPending ? `<span class="badge badge-danger">${countPending}</span>` : ''}</button>
            <button class="tab-btn ${activeTab === 'species' ? 'active' : ''}" data-atab="species">Loài chim (${st.species.length})</button>
            <button class="tab-btn ${activeTab === 'accessories' ? 'active' : ''}" data-atab="accessories">Phụ kiện (${st.accessoryCategories.length})</button>
            <button class="tab-btn ${activeTab === 'locations' ? 'active' : ''}" data-atab="locations">Khu vực (${st.locations.length})</button>
            <button class="tab-btn ${activeTab === 'settings' ? 'active' : ''}" data-atab="settings">Cấu hình &amp; Liên hệ</button>
            <button class="tab-btn ${activeTab === 'users' ? 'active' : ''}" data-atab="users">Thành viên</button>
            <button class="tab-btn ${activeTab === 'comments' ? 'active' : ''}" data-atab="comments">Bình luận (${st.adminComments.length})</button>
            <button class="tab-btn ${activeTab === 'feedbacks' ? 'active' : ''}" data-atab="feedbacks">Feedback (${st.adminFeedbacks.length})</button>
            <button class="tab-btn ${activeTab === 'guides' ? 'active' : ''}" data-atab="guides">Cẩm nang (${st.adminGuides.length})</button>
            <button class="tab-btn ${activeTab === 'inbox' ? 'active' : ''}" data-atab="inbox">Liên hệ &amp; Báo cáo ${(countNewCt + countOpenRp) ? `<span class="badge badge-danger">${countNewCt + countOpenRp}</span>` : ''}</button>
          </div>

          <div id="adm-tab-body"></div>
        </div>
      </section>
    `;

    document.getElementById('adm-toggle-inline').addEventListener('click', () => {
      const on = S.toggleInlineEdit();
      showToast(on ? 'Đã bật chế độ Chỉnh sửa trực tiếp — về Trang chủ để sửa ngay trên thẻ!' : 'Đã tắt Chỉnh sửa trực tiếp.');
      rerender();
    });
    appEl.querySelectorAll('[data-atab]').forEach((b) => {
      b.addEventListener('click', () => { activeTab = b.getAttribute('data-atab'); rerender(); });
    });

    const body = document.getElementById('adm-tab-body');

    if (activeTab === 'overview') {
      const { counts: hc } = computeHealthIssues(allListings);
      const healthRows = [
        ['missing_img', 'Thiếu ảnh', hc.missing_img, 'Thêm ảnh thật để tăng chốt đơn'],
        ['missing_video', 'Thiếu clip hót', hc.missing_video, 'Thêm clip chim để hiện ở #/clip'],
        ['no_price', 'Giá Liên hệ / chưa rõ', hc.no_price, 'Cập nhật giá rõ ràng nếu có'],
        ['missing_profile', 'Thiếu bird_profile', hc.missing_profile, 'Bổ sung độ thuần, cám, vùng miền'],
        ['short_desc', 'Mô tả ngắn (< 30 ký tự)', hc.short_desc, 'Ghi thêm nguồn gốc, giọng, sức khỏe'],
        ['stale_pending', 'PENDING chờ duyệt > 24h', hc.stale_pending, 'Cần kiểm tra & duyệt / từ chối'],
        ['stale_reserved', 'RESERVED giữ cọc > 3 ngày', hc.stale_reserved, 'Nhắc khách lịch gửi xe / tất toán'],
        ['base64', 'Còn ảnh base64 cũ', hc.base64, 'Nên thay bằng ảnh Storage']
      ];
      body.innerHTML = `
        ${inventoryCharts(allListings)}
        <div class="stats-grid">
          <div class="stat-card"><div class="stat-icon green">🟢</div><div><div class="val tabular">${countActive}</div><div class="lbl">Tin đang bán</div></div></div>
          <div class="stat-card"><div class="stat-icon amber">⏳</div><div><div class="val tabular">${countPending}</div><div class="lbl">Chờ duyệt</div></div></div>
          <div class="stat-card"><div class="stat-icon red">🏷</div><div><div class="val tabular">${countSold}</div><div class="lbl">Đã bán</div></div></div>
          <div class="stat-card"><div class="stat-icon green">📩</div><div><div class="val tabular">${countNewCt}</div><div class="lbl">Liên hệ mới</div></div></div>
          <div class="stat-card"><div class="stat-icon amber">🚩</div><div><div class="val tabular">${countOpenRp}</div><div class="lbl">Báo cáo vi phạm</div></div></div>
          <div class="stat-card"><div class="stat-icon green">🐦</div><div><div class="val tabular">${st.species.length}</div><div class="lbl">Loài chim</div></div></div>
        </div>
        <div class="card-panel mt-3">
          <h3>Trung tâm Kiểm tra Chất lượng Tin (Read-Only)</h3>
          <p class="text-muted mt-1 mb-2">Quét trực tiếp ${allListings.length} tin thật đang có. Bấm vào từng thẻ để lọc thẳng tới nhóm tin cần bổ sung.</p>
          <div class="health-grid">
            ${healthRows.map(([key, label, count, hint]) => `
              <button type="button" class="health-card health-btn ${count ? 'has-items' : ''}" data-health="${esc(key)}">
                <div><strong class="tabular">${count}</strong> <span>${esc(label)}</span><small class="text-muted">${esc(hint)}</small></div>
                <span class="health-go">Lọc →</span>
              </button>
            `).join('')}
          </div>
        </div>
        <div class="card-panel mt-3">
          <h3>Hiệu quả chốt đơn Zalo (số liệu thật)</h3>
          ${(() => {
            const hasClicks = allListings.some((l) => typeof l.contact_clicks === 'number');
            const totalViews = allListings.reduce((sum, l) => sum + (Number(l.view_count) || 0), 0);
            if (!hasClicks) {
              return `<p class="text-muted mt-1 mb-0">Tổng lượt xem hiện tại: <strong class="tabular">${totalViews.toLocaleString('vi-VN')}</strong>. Chưa có số liệu lượt liên hệ. Xem Trạng thái hệ thống bên dưới.</p>`;
            }
            const totalClicks = allListings.reduce((sum, l) => sum + (Number(l.contact_clicks) || 0), 0);
            const ctr = totalViews > 0 ? ((totalClicks / totalViews) * 100).toFixed(1) : '0.0';
            const top = [...allListings]
              .filter((l) => (Number(l.contact_clicks) || 0) > 0)
              .sort((a, b) => (Number(b.contact_clicks) || 0) - (Number(a.contact_clicks) || 0))
              .slice(0, 5);
            return `
              <div class="stats-grid mt-2 mb-2">
                <div class="stat-card"><div class="stat-icon green">👁</div><div><div class="val tabular">${totalViews.toLocaleString('vi-VN')}</div><div class="lbl">Tổng lượt xem</div></div></div>
                <div class="stat-card"><div class="stat-icon amber">💬</div><div><div class="val tabular">${totalClicks.toLocaleString('vi-VN')}</div><div class="lbl">Tổng bấm Zalo / Gọi</div></div></div>
                <div class="stat-card"><div class="stat-icon green">📈</div><div><div class="val tabular">${ctr}%</div><div class="lbl">Tỉ lệ bấm liên hệ</div></div></div>
              </div>
              ${top.length ? `<div class="table-wrap"><table><thead><tr><th>Top tin quan tâm</th><th>Lượt xem</th><th>Bấm LH</th><th>Thao tác</th></tr></thead><tbody>
                ${top.map((l) => `<tr><td><strong>${esc(l.title)}</strong><div class="text-muted" style="font-size:0.76rem;">${esc(l.code || '')} • ${esc(window.CCMB_LABELS.status[l.status] || l.status)}</div></td><td class="tabular">${Number(l.view_count) || 0}</td><td class="tabular"><strong>${Number(l.contact_clicks) || 0}</strong></td><td><a class="btn btn-sm btn-outline" href="#/tin/${esc(l.id)}">Xem</a></td></tr>`).join('')}
              </tbody></table></div>` : `<p class="text-muted mb-0">Chưa có tin nào phát sinh lượt bấm Zalo/Gọi.</p>`}
            `;
          })()}
        </div>
        <div class="card-panel mt-3">
          <h3>Dọn file Storage mồ côi (Xem trước an toàn)</h3>
          <p class="text-muted mt-1 mb-2">Đối chiếu trực tiếp với tin đăng, feedback, cẩm nang, loài chim, ảnh đại diện và toàn bộ cấu hình. Chỉ xóa sau khi bạn chọn, xác nhận và hệ thống kiểm tra lại.</p>
          <button type="button" class="btn btn-outline btn-sm" id="adm-scan-orphan">Quét file mồ côi (dry-run)</button>
          <div id="adm-orphan-result" class="mt-2" aria-live="polite"></div>
        </div>
        <div class="card-panel mt-3">
          <h3>Xuất sao lưu an toàn (Read-Only)</h3>
          <p class="text-muted mt-1 mb-2">
            CSV kèm UTF-8 BOM mở tiếng Việt chuẩn trên Excel &amp; chống Formula Injection. JSON sao lưu cấu hình, danh sách tin &amp; Cẩm nang — loại trừ hoàn toàn bình luận, liên hệ khách, email, token và khóa bí mật.
          </p>
          <div class="flex-gap" style="flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="adm-export-csv">Xuất CSV kho chim (${allListings.length} tin)</button>
            <button type="button" class="btn btn-outline btn-sm" id="adm-export-json">Sao lưu cấu hình &amp; Cẩm nang (JSON)</button>
          </div>
        </div>
        <div class="card-panel mt-3">
          <h3>Mẹo quản trị nhanh</h3>
          <p class="text-muted mt-1" style="margin-bottom:0;">
            Bật <strong>Sửa trực tiếp</strong> ở góc trên để sửa tiêu đề, slogan, thông báo đỉnh, thêm loài chim hoặc đổi trạng thái / sửa giá / ghim / xóa tin ngay trên Trang chủ.
          </p>
        </div>
      `;
      window.CCMBSystemStatus?.mount(body, S);
      body.querySelectorAll('[data-health]').forEach((btn) => btn.addEventListener('click', () => {
        listingFilter.health = btn.dataset.health || '';
        listingFilter.status = listingFilter.health === 'pending' ? 'PENDING' : '';
        activeTab = 'listings';
        rerender();
      }));
      document.getElementById('adm-scan-orphan')?.addEventListener('click', async (ev) => {
        if (S.getState().user?.role !== 'ADMIN') return;
        const btn = ev.currentTarget;
        const box = document.getElementById('adm-orphan-result');
        const admin = S.getState().user;
        const current = () => box.isConnected && admin === S.getState().user && admin.role === 'ADMIN';
        btn.disabled = true;
        btn.textContent = 'Đang quét…';
        box.textContent = 'Đang đọc dữ liệu và kiểm tra quyền truy cập…';
        try {
          const res = await S.scanOrphanStorage();
          if (!current()) return;
          if (!res?.ok) {
            box.textContent = res?.message || 'Không quét được Storage.';
            return;
          }
          const complete = res.completeScan === true;
          const locked = complete ? '' : 'disabled';
          const warning = complete ? '' : `<div class="setup-banner mb-2" role="alert"><span><strong>Quét chưa đầy đủ — chỉ xem, đã khóa xóa.</strong> ${esc(res.warnings?.join(' ') || 'Chưa xác minh được toàn bộ dữ liệu.')} Hãy kiểm tra và quét lại.</span></div>`;
          if (!res.orphans.length) {
            box.innerHTML = warning + `<p class="text-muted">Đã quét ${esc(res.totalScanned)} file. ${complete ? 'Không phát hiện file mồ côi.' : 'Chưa thể kết luận.'}</p>`;
            return;
          }
          const mb = (res.totalBytes / (1024 * 1024)).toFixed(2);
          box.innerHTML = warning + `
            <p class="text-muted mb-2">Có <strong>${res.orphans.length}</strong> file ${complete ? 'không có tham chiếu' : 'cần kiểm tra thêm'} (~${mb} MB) trong ${esc(res.totalScanned)} file đã quét.</p>
            <div class="table-wrap mb-2" style="max-height:260px;overflow-y:auto;">
              <table><thead><tr><th><input type="checkbox" id="orph-all" aria-label="Chọn tất cả file" ${locked} /></th><th>Nhóm</th><th>Đường dẫn</th><th>Kích thước</th></tr></thead><tbody>
                ${res.orphans.map((f) => `<tr><td><input type="checkbox" data-orph="${esc(f.path)}" aria-label="Chọn ${esc(f.path)}" ${locked} /></td><td>${esc(f.group)}</td><td style="font-size:0.76rem;overflow-wrap:anywhere;">${esc(f.path)}</td><td class="tabular">${f.size ? `${(f.size / 1024).toFixed(0)} KB` : '—'}</td></tr>`).join('')}
              </tbody></table>
            </div>
            <button type="button" class="btn btn-danger btn-sm" id="orph-del-btn" disabled>Xóa các file đã chọn</button>
          `;
          if (!complete) return;
          const all = box.querySelector('#orph-all');
          const del = box.querySelector('#orph-del-btn');
          const rows = [...box.querySelectorAll('[data-orph]')];
          const selected = () => rows.filter(cb => cb.checked).map(cb => cb.dataset.orph);
          const sync = () => {
            const count = selected().length;
            all.checked = count === rows.length;
            all.indeterminate = count > 0 && !all.checked;
            del.disabled = !count;
          };
          all.addEventListener('change', () => {
            rows.forEach(cb => { cb.checked = all.checked; });
            sync();
          });
          box.querySelector('tbody').addEventListener('change', sync);
          del.addEventListener('click', () => {
            const paths = selected();
            if (!paths.length || !current()) return;
            openConfirmModal({
              title: `Xóa ${paths.length} file Storage mồ côi?`,
              message: 'Các file này sẽ bị xóa vĩnh viễn khỏi bucket listings. Hành động không thể hoàn tác.',
              confirmLabel: 'Xóa vĩnh viễn',
              danger: true,
              onConfirm: async () => {
                if (!current() || !del.isConnected || btn.disabled) return;
                btn.disabled = true;
                box.textContent = 'Đang kiểm tra lại trước khi xóa…';
                try {
                  const result = await S.deleteOrphanStoragePaths(paths);
                  if (!current()) return;
                  showToast(result.message, result.ok ? 'success' : 'error');
                  box.textContent = result.message + ' Hãy quét lại để kiểm tra.';
                } catch {
                  box.textContent = 'Chưa xác minh được kết quả. Vui lòng quét lại.';
                } finally { btn.disabled = false; }
              }
            });
          });
        } catch {
          box.textContent = 'Không quét được Storage. Kiểm tra kết nối và thử lại.';
        } finally {
          btn.disabled = false;
          btn.textContent = 'Quét file mồ côi (dry-run)';
        }
      });
      document.getElementById('adm-export-json')?.addEventListener('click', () => {
        if (S.getState().user?.role !== 'ADMIN') return;
        const payload = buildSafeBackupJson(S.getState());
        const filename = `chimcanhmienbac-backup-${backupDateStamp()}.json`;
        downloadFile(JSON.stringify(payload, null, 2), filename, 'application/json;charset=utf-8');
        showToast(`Đã tải ${filename}`, 'success');
      });
      document.getElementById('adm-export-csv')?.addEventListener('click', () => {
        if (S.getState().user?.role !== 'ADMIN') return;
        const cur = S.getState();
        const rows = cur.adminListings.length ? cur.adminListings : cur.listings;
        const filename = `chimcanhmienbac-listings-${backupDateStamp()}.csv`;
        downloadFile(buildListingsCsv(rows), filename, 'text/csv;charset=utf-8');
        showToast(`Đã tải ${filename}`, 'success');
      });
    } else if (activeTab === 'listings') {
      const { matchers: healthMatchers } = computeHealthIssues(allListings);
      const filtered = allListings.filter((l) => {
        if (listingFilter.status && l.status !== listingFilter.status) return false;
        if (listingFilter.health && healthMatchers[listingFilter.health] && !healthMatchers[listingFilter.health](l)) return false;
        if (listingFilter.q) {
          const q = listingFilter.q.toLowerCase();
          if (![l.code, l.title, l.province, l.district, l.profiles?.full_name].some((v) => String(v || '').toLowerCase().includes(q))) return false;
        }
        return true;
      });
      body.innerHTML = `
        <details class="card-panel mb-2 yt-panel">
          <summary><strong>Đồng bộ clip YouTube</strong></summary>
          <p class="text-muted mt-1">Thêm [MÃ-TIN] vào tiêu đề clip để gợi ý đúng tin. Chỉ gắn sau khi bạn xác nhận.</p>
          <label for="yt-channel">YouTube Channel ID (UC...)</label>
          <div class="admin-toolbar mt-1">
            <input class="input" id="yt-channel" placeholder="UC…" autocomplete="off" spellcheck="false">
            <button type="button" class="btn btn-outline btn-sm" id="yt-save">Lưu ID</button>
            <button type="button" class="btn btn-primary btn-sm" id="yt-sync">Đồng bộ clip mới</button>
          </div>
          <div id="yt-results" aria-live="polite"></div>
        </details>
        <div class="admin-toolbar">
          <button type="button" class="btn btn-outline btn-sm" id="adm-showroom-btn">Xem dạng trình chiếu</button>
          <button type="button" class="btn btn-outline btn-sm" data-caption-batch>Copy bài lô chim hôm nay</button>
          <input class="input" id="adm-lq" placeholder="Tìm mã tin, tiêu đề, khu vực..." value="${esc(listingFilter.q)}" />
          <select class="select" id="adm-ls">
            <option value="">Tất cả trạng thái</option>
            <option value="PENDING" ${listingFilter.status === 'PENDING' ? 'selected' : ''}>Chờ duyệt</option>
            <option value="APPROVED" ${listingFilter.status === 'APPROVED' ? 'selected' : ''}>Đang bán</option>
            <option value="RESERVED" ${listingFilter.status === 'RESERVED' ? 'selected' : ''}>Đã cọc / Đang giữ</option>
            <option value="SOLD" ${listingFilter.status === 'SOLD' ? 'selected' : ''}>Đã bán</option>
            <option value="REJECTED" ${listingFilter.status === 'REJECTED' ? 'selected' : ''}>Từ chối</option>
            <option value="HIDDEN" ${listingFilter.status === 'HIDDEN' ? 'selected' : ''}>Đang ẩn</option>
          </select>
          ${listingFilter.health ? `<button type="button" class="btn btn-sm btn-outline" id="adm-clear-health">Bỏ lọc: ${esc(HEALTH_LABELS[listingFilter.health] || listingFilter.health)} ×</button>` : ''}
        </div>
        <div class="admin-bulk-bar" id="adm-bulk-bar" ${selectedIds.size ? '' : 'hidden'}>
          <strong class="tabular">Đã chọn ${selectedIds.size} tin</strong>
          <div class="flex-gap" style="flex-wrap:wrap;gap:6px;">
            <button class="btn btn-accent btn-sm" id="adm-bulk-print" ${selectedIds.size > 8 ? 'hidden' : ''}>In tem lồng A4</button>
            <button class="btn btn-outline btn-sm" id="adm-bulk-discount">Giảm giá -X%</button>
            <button class="btn btn-outline btn-sm" id="adm-bulk-restore">Khôi phục giá gốc</button>
            <button type="button" class="btn btn-primary btn-sm" id="adm-bulk-approve">Còn hàng / Duyệt</button>
            <button type="button" class="btn btn-outline btn-sm" id="adm-bulk-reserved">Đã cọc</button>
            <button type="button" class="btn btn-outline btn-sm" id="adm-bulk-sold">Đã bán</button>
            <button type="button" class="btn btn-outline btn-sm" id="adm-bulk-pin">Ghim</button>
            <button type="button" class="btn btn-outline btn-sm" id="adm-bulk-unpin">Bỏ ghim</button>
            <button type="button" class="btn btn-outline btn-sm" id="adm-bulk-lock">Khóa BL</button>
            <button type="button" class="btn btn-outline btn-sm" id="adm-bulk-unlock">Mở BL</button>
            <button type="button" class="btn btn-outline btn-sm" data-caption-batch>Copy bài lô chim hôm nay</button>
            <button type="button" class="btn btn-accent btn-sm" data-bulk-poster id="adm-bulk-poster">Poster Lô Chim (2–4)</button>
            <button type="button" class="btn btn-danger btn-sm" id="adm-bulk-reject">Từ chối</button>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th><input type="checkbox" id="adm-sel-all" ${filtered.length && filtered.every(l => selectedIds.has(l.id)) ? 'checked' : ''} /></th><th>Tin đăng</th><th>Loại</th><th>Giá</th><th>Lượt bấm LH</th><th>Khu vực</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
            <tbody>
              ${filtered.length ? filtered.map((l) => `
                <tr>
                  <td><input type="checkbox" data-sel="${esc(l.id)}" ${selectedIds.has(l.id) ? 'checked' : ''} /></td>
                  <td style="max-width:260px;">
                    <strong>${esc(l.title)}</strong>
                    <div class="text-muted" style="font-size:0.78rem;">${esc(l.code || '')} • ${l.seller_type === 'SHOP' ? 'Shop chính chủ' : esc(l.profiles?.full_name || 'Cá nhân')}${l.is_pinned ? ' • 📌 Ghim' : ''}${l.comments_locked ? ' • 🔒 Khóa BL' : ''}</div>
                    ${l.admin_note ? `<div class="admin-note-inline" title="${esc(l.admin_note)}">📝 ${esc(l.admin_note)}</div>` : ''}
                  </td>
                  <td>${l.item_type === 'BIRD' ? 'Chim' : 'Phụ kiện'}</td>
                  <td class="tabular"><strong>${esc(S.formatVND(l.price, l.price_negotiable))}</strong></td>
                  <td class="tabular" style="text-align:center;">${typeof l.contact_clicks === 'number' ? l.contact_clicks : '—'}</td>
                  <td>${esc(l.district || l.province)}</td>
                  <td><span class="badge ${l.status === 'APPROVED' ? 'badge-ok' : (l.status === 'PENDING' || l.status === 'RESERVED') ? 'badge-warn' : 'badge-muted'}">${esc(window.CCMB_LABELS.status[l.status] || l.status)}</span></td>
                  <td>
                    <div class="flex-gap" style="gap:4px;">
                      ${l.status === 'PENDING' ? `<button class="btn btn-sm btn-primary" data-ok="${esc(l.id)}">Duyệt</button>` : ''}
                      <button class="btn btn-sm btn-outline" data-caption="${esc(l.id)}">Copy bài rao</button>
                      <button class="btn btn-sm btn-outline" data-pin="${esc(l.id)}" data-pinned="${l.is_pinned ? '1' : '0'}">${l.is_pinned ? 'Bỏ ghim' : 'Ghim'}</button>
                      <button class="btn btn-sm btn-outline" data-cmlock="${esc(l.id)}" data-locked="${l.comments_locked ? '1' : '0'}">${l.comments_locked ? 'Mở BL' : 'Khóa BL'}</button>
                      <button class="btn btn-sm btn-outline" data-sold="${esc(l.id)}" data-st="${esc(l.status)}">${l.status === 'SOLD' ? 'Mở bán' : 'Đã bán'}</button>
                      <a class="btn btn-sm btn-outline" href="#/sua-tin/${esc(l.id)}">Sửa</a>
                      <button class="btn btn-sm btn-outline" data-note="${esc(l.id)}">Ghi chú</button>
                      <button class="btn btn-sm btn-outline" data-slip="${esc(l.id)}">Phiếu cọc</button>
                      ${l.item_type === 'BIRD' ? `<button class="btn btn-sm btn-outline" data-care="${esc(l.id)}">Thẻ chăm chim</button>` : ''}
                      <button class="btn btn-sm btn-outline" data-clone="${esc(l.id)}">Nhân bản</button>
                      <button class="btn btn-sm btn-danger" data-del="${esc(l.id)}">Xóa</button>
                    </div>
                  </td>
                </tr>
              `).join('') : `<tr><td colspan="8" class="text-muted" style="text-align:center;">Không có tin đăng phù hợp.</td></tr>`}
            </tbody>
          </table>
        </div>
      `;
      bindYouTube(body, allListings, ui);
      document.getElementById('adm-showroom-btn')?.addEventListener('click', () => {
        const approved = filtered.filter((l) => l.status === 'APPROVED');
        ui.openShowroom?.(approved);
      });
      body.querySelectorAll('[data-caption]').forEach(btn => btn.onclick = () => {
        const row = allListings.find(l => l.id === btn.dataset.caption);
        if (row) ui.copyText(caption([row], S), 'Đã sao chép bài rao.');
      });
      body.querySelectorAll('[data-caption-batch]').forEach(btn => btn.onclick = () => {
        const birds = allListings.filter(l => l.status === 'APPROVED' && l.item_type === 'BIRD');
        const rows = selectedIds.size ? birds.filter(l => selectedIds.has(l.id))
          : birds.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 6);
        if (rows.length < 2 || rows.length > 6 || (selectedIds.size && rows.length !== selectedIds.size)) {
          return showToast('Cần 2–6 tin chim đang bán. Bỏ chọn để dùng các tin mới nhất.');
        }
        ui.copyText(caption(rows, S), 'Đã sao chép bài lô chim.');
      });
      document.getElementById('adm-clear-health')?.addEventListener('click', () => { listingFilter.health = ''; rerender(); });
      document.getElementById('adm-lq').addEventListener('change', (e) => { listingFilter.q = e.target.value; rerender(); });
      document.getElementById('adm-ls').addEventListener('change', (e) => { listingFilter.status = e.target.value; rerender(); });
      document.getElementById('adm-sel-all').addEventListener('change', (e) => {
        selectedIds = e.target.checked ? new Set(filtered.map((x) => x.id)) : new Set();
        rerender();
      });
      const syncBulkBar = () => {
        const bar = document.getElementById('adm-bulk-bar');
        if (!bar) return;
        document.getElementById('adm-sel-all').checked = filtered.length > 0 && filtered.every(l => selectedIds.has(l.id));
        bar.hidden = !selectedIds.size;
        bar.querySelector('#adm-bulk-print').hidden = selectedIds.size > 8;
        const lbl = bar.querySelector('strong');
        if (lbl) lbl.textContent = `Đã chọn ${selectedIds.size} tin`;
      };
      body.querySelectorAll('[data-sel]').forEach((cb) => {
        cb.addEventListener('change', () => {
          const id = cb.getAttribute('data-sel');
          if (cb.checked) selectedIds.add(id); else selectedIds.delete(id);
          syncBulkBar();
        });
      });
      body.querySelectorAll('[data-care]').forEach(b => b.addEventListener('click', () => {
        const listing = allListings.find(row => row.id === b.dataset.care);
        if (listing) window.CCMBShareCard?.openCareCard?.({ listing, S, openModal, closeModal, showToast });
      }));
      const selection = () => allListings.filter(row => selectedIds.has(row.id));
      document.getElementById('adm-bulk-print').onclick = () => {
        const rows = selection();
        if (!rows.length || rows.length > 8) return showToast('Chọn từ 1 đến 8 tin để in.', 'error');
        openModal(`<div class="modal-head"><h3>Tem lồng A4</h3><button class="btn btn-outline" data-close-modal>Đóng</button></div>
          <div class="cage-sheet">${rows.map(row => cageLabel(row, S)).join('')}</div>
          <button class="btn btn-primary" id="cage-print">In tem lồng A4</button>`, 'cage-modal');
        document.getElementById('cage-print').onclick = () => window.print();
      };
      function previewPrices(restore) {
        const rows = selection().map(row => ({ ...row }));
        if (!st.v3Ready || rows.some(row => row.original_price === undefined)) {
          return showToast('Chưa có cột original_price. Không thể đổi giá hàng loạt.', 'error');
        }
        openModal(`<div class="modal-head"><h3>${restore ? 'Khôi phục giá gốc' : 'Giảm giá hàng loạt'}</h3>
          <button class="btn btn-outline" data-close-modal>Đóng</button></div>
          ${restore ? '' : '<label>Giảm 5–50% · Làm tròn đến 1.000 đ<input id="discount-percent" class="input" type="number" min="5" max="50" required value="10"></label>'}
          <div id="price-preview" aria-live="polite"></div><button class="btn btn-primary" id="price-confirm">Xác nhận lưu</button>`);
        const input = document.getElementById('discount-percent');
        const confirm = document.getElementById('price-confirm');
        const preview = document.getElementById('price-preview');
        function update() {
          const percent = restore ? null : input.valueAsNumber;
          const changes = rows.filter(row => S.priceChange(row, percent));
          confirm.disabled = !changes.length;
          preview.innerHTML = input && !input.validity.valid ? '<p>Nhập số nguyên từ 5 đến 50.</p>' : `
            <p>${changes.length} tin thay đổi · Bỏ qua ${rows.length - changes.length} tin đã bán hoặc không đủ điều kiện.</p>
            ${changes.map(row => `<p><strong>${esc(row.title)}</strong><br>${S.formatVND(row.price)} → ${S.formatVND(S.priceChange(row, percent).price)}</p>`).join('')}`;
          confirm.onclick = async () => {
            confirm.disabled = true;
            if (input) input.disabled = true;
            confirm.textContent = 'Đang lưu…';
            try {
              const result = await S.savePrices(changes, percent);
              showToast(result.message, result.ok ? 'success' : 'error');
            } catch {
              showToast('Kết nối gián đoạn. Tải lại để kiểm tra giá trước khi thử lại.', 'error');
            }
            if (confirm.isConnected) closeModal();
            selectedIds.clear();
            rerender();
          };
        }
        input?.addEventListener('input', update);
        update();
      }
      document.getElementById('adm-bulk-discount').onclick = () => previewPrices(false);
      document.getElementById('adm-bulk-restore').onclick = () => previewPrices(true);
      const runBulk = async (patch, msg) => {
        if (!selectedIds.size) return showToast('Chưa chọn tin nào.');
        const res = S.bulkPatchListings ? await S.bulkPatchListings([...selectedIds], patch) : { ok: false, message: 'Chưa sẵn sàng.' };
        if (!res.ok) return showToast(res.message, 'error');
        selectedIds.clear();
        showToast(msg || res.message, 'success');
        rerender();
      };
      document.getElementById('adm-bulk-approve')?.addEventListener('click', () => runBulk({ status: 'APPROVED' }, 'Đã chuyển sang Còn hàng / Duyệt!'));
      document.getElementById('adm-bulk-reserved')?.addEventListener('click', () => runBulk({ status: 'RESERVED' }, 'Đã chuyển sang Đã cọc!'));
      document.getElementById('adm-bulk-sold')?.addEventListener('click', () => runBulk({ status: 'SOLD' }, 'Đã chuyển sang Đã bán!'));
      document.getElementById('adm-bulk-pin')?.addEventListener('click', () => runBulk({ is_pinned: true }, 'Đã ghim các tin đã chọn!'));
      document.getElementById('adm-bulk-unpin')?.addEventListener('click', () => runBulk({ is_pinned: false }, 'Đã bỏ ghim các tin đã chọn!'));
      document.getElementById('adm-bulk-lock')?.addEventListener('click', () => runBulk({ comments_locked: true }, 'Đã khóa bình luận!'));
      document.getElementById('adm-bulk-unlock')?.addEventListener('click', () => runBulk({ comments_locked: false }, 'Đã mở bình luận!'));
      document.getElementById('adm-bulk-reject')?.addEventListener('click', () => runBulk({ status: 'REJECTED' }, 'Đã từ chối các tin đã chọn.'));
      document.getElementById('adm-bulk-poster')?.addEventListener('click', () => {
        const picked = allListings.filter((l) => selectedIds.has(l.id));
        if (picked.length < 2 || picked.length > 4) {
          return showToast('Vui lòng tick chọn từ 2 đến 4 tin để tạo Poster Lô Chim.', 'error');
        }
        window.CCMBShareCard?.openBatch?.({ listings: picked, S, openModal, closeModal, showToast });
      });
      body.querySelectorAll('[data-ok]').forEach((b) => b.addEventListener('click', async () => {
        await S.patchListing(b.getAttribute('data-ok'), { status: 'APPROVED' });
        showToast('Đã duyệt tin!', 'success'); rerender();
      }));
      body.querySelectorAll('[data-pin]').forEach((b) => b.addEventListener('click', async () => {
        await S.patchListing(b.getAttribute('data-pin'), { is_pinned: b.getAttribute('data-pinned') !== '1' });
        rerender();
      }));
      body.querySelectorAll('[data-cmlock]').forEach((b) => b.addEventListener('click', async () => {
        const nextLocked = b.getAttribute('data-locked') !== '1';
        const res = await S.patchListing(b.getAttribute('data-cmlock'), { comments_locked: nextLocked });
        if (!res.ok) return showToast('Cần chạy supabase/migration_final_polish.sql trước khi khóa bình luận.', 'error');
        showToast(nextLocked ? 'Đã khóa bình luận cho tin này.' : 'Đã mở lại bình luận.', 'success');
        rerender();
      }));
      body.querySelectorAll('[data-sold]').forEach((b) => b.addEventListener('click', async () => {
        const next = b.getAttribute('data-st') === 'SOLD' ? 'APPROVED' : 'SOLD';
        await S.patchListing(b.getAttribute('data-sold'), { status: next });
        rerender();
      }));
      body.querySelectorAll('[data-note]').forEach((b) => b.addEventListener('click', () => {
        const id = b.getAttribute('data-note');
        const src = allListings.find((x) => x.id === id);
        if (!src) return;
        openModal(`
          <div class="modal-head"><h3>Ghi chú nội bộ: ${esc(src.code || '')}</h3><button class="icon-btn" type="button" data-close-modal>✕</button></div>
          <p class="text-muted" style="margin-top:0;font-size:0.84rem;">Chỉ Admin mới xem được (VD: giá nhập, khách đang giữ cọc, ngày gửi xe).</p>
          <form id="adm-note-form">
            <textarea class="textarea mb-3" name="admin_note" rows="4" placeholder="Nhập ghi chú nội bộ...">${esc(src.admin_note || '')}</textarea>
            <button type="submit" class="btn btn-primary" style="width:100%;">Lưu ghi chú</button>
          </form>
        `);
        document.getElementById('adm-note-form').addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const note = String(new FormData(ev.target).get('admin_note') || '').trim();
          const res = await S.patchListing(id, { admin_note: note });
          if (!res.ok) return showToast(res.message || 'Không lưu được ghi chú.', 'error');
          closeModal();
          showToast('Đã lưu ghi chú nội bộ!', 'success');
          rerender();
        });
      }));
      body.querySelectorAll('[data-slip]').forEach((b) => b.addEventListener('click', () => {
        const listing = allListings.find((x) => x.id === b.dataset.slip);
        if (listing) window.CCMBShareCard?.openDepositSlip?.({ listing, S, openModal, closeModal, showToast });
      }));
      body.querySelectorAll('[data-clone]').forEach((b) => b.addEventListener('click', () => {
        const id = b.getAttribute('data-clone');
        const src = allListings.find((x) => x.id === id);
        if (!src) return;
        S.setCloneDraft(src);
        showToast('Đã sao chép sang form đăng tin mới (chưa tự đăng).', 'info');
        location.hash = '#/dang-tin';
      }));
      body.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
        const id = b.getAttribute('data-del');
        openConfirmModal({
          title: 'Xóa tin đăng?',
          message: 'Tin sẽ bị xóa vĩnh viễn khỏi cơ sở dữ liệu.',
          confirmLabel: 'Xóa vĩnh viễn',
          danger: true,
          onConfirm: async () => {
            const res = await S.deleteListing(id);
            if (!res.ok) return showToast(res.message, 'error');
            selectedIds.delete(id);
            showToast('Đã xóa tin.'); rerender();
          }
        });
      }));
    } else if (activeTab === 'species') {
      body.innerHTML = `
        <div class="mb-2 flex-between">
          <p class="text-muted" style="margin:0;">Thêm/sửa loài chim hiển thị ở thanh tìm kiếm, dải icon trang chủ &amp; form đăng tin.</p>
          <button class="btn btn-primary btn-sm" id="adm-add-sp">+ Thêm loài chim</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Loài</th><th>Nhóm</th><th>Thứ tự</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
            <tbody>
              ${st.species.map((s) => `
                <tr>
                  <td><strong>${esc(s.emoji || '🐦')} ${esc(s.name)}</strong></td>
                  <td>${s.group_type === 'PRIMARY' ? 'Icon chính' : 'Tag phụ'}</td>
                  <td class="tabular">${esc(s.sort_order)}</td>
                  <td>${s.is_active !== false ? '<span class="badge badge-ok">Hiện</span>' : '<span class="badge badge-muted">Ẩn</span>'}</td>
                  <td><button class="btn btn-sm btn-outline" data-ed-sp="${esc(s.id)}">Sửa</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
      document.getElementById('adm-add-sp').addEventListener('click', () => window.CCMBInlineEdit.openSpeciesQuickModal({ S, openModal, closeModal, showToast, rerender }));
      body.querySelectorAll('[data-ed-sp]').forEach((b) => b.addEventListener('click', () => {
        const it = st.species.find((x) => x.id === b.getAttribute('data-ed-sp'));
        window.CCMBInlineEdit.openSpeciesQuickModal({ S, openModal, closeModal, showToast, rerender, item: it });
      }));
    } else if (activeTab === 'accessories') {
      body.innerHTML = `
        <div class="mb-2 flex-between">
          <p class="text-muted" style="margin:0;">Danh mục phụ kiện / sản phẩm hỗ trợ nuôi chim.</p>
          <button class="btn btn-primary btn-sm" id="adm-add-ac">+ Thêm danh mục</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Tên danh mục</th><th>Thứ tự</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
            <tbody>
              ${st.accessoryCategories.map((c) => `
                <tr>
                  <td><strong>${esc(c.icon || '🧺')} ${esc(c.name)}</strong></td>
                  <td class="tabular">${esc(c.sort_order)}</td>
                  <td>${c.is_active !== false ? '<span class="badge badge-ok">Hiện</span>' : '<span class="badge badge-muted">Ẩn</span>'}</td>
                  <td>
                    <button class="btn btn-sm btn-outline" data-ed-ac="${esc(c.id)}">Sửa</button>
                    ${!String(c.id).startsWith('ac-') ? `<button class="btn btn-sm btn-danger" data-del-ac="${esc(c.id)}">Xóa</button>` : ''}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
      const openAcModal = (item = null) => {
        openModal(`
          <div class="modal-head"><h3>${item ? 'Sửa danh mục' : 'Thêm danh mục phụ kiện'}</h3><button class="icon-btn" data-close-modal>✕</button></div>
          <form id="ac-form">
            <div class="form-grid-2 mb-2">
              <div class="field"><label>Tên</label><input class="input" name="name" value="${esc(item?.name || '')}" required /></div>
              <div class="field"><label>Icon emoji</label><input class="input" name="icon" value="${esc(item?.icon || '🧺')}" /></div>
            </div>
            <div class="field mb-2"><label>Thứ tự</label><input type="number" class="input" name="sort_order" value="${esc(item?.sort_order ?? 100)}" /></div>
            <label class="checkbox-row mb-3"><input type="checkbox" name="is_active" ${item?.is_active !== false ? 'checked' : ''} /> Hiển thị công khai</label>
            <button type="submit" class="btn btn-primary" style="width:100%;">Lưu</button>
          </form>
        `);
        document.getElementById('ac-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(e.target).entries());
          fd.is_active = e.target.querySelector('[name="is_active"]').checked;
          if (item) fd.id = item.id;
          const res = await S.saveAccessoryCategory(fd);
          if (!res.ok) return showToast(res.message, 'error');
          closeModal(); showToast('Đã lưu danh mục!', 'success'); rerender();
        });
      };
      document.getElementById('adm-add-ac').addEventListener('click', () => openAcModal(null));
      body.querySelectorAll('[data-ed-ac]').forEach((b) => b.addEventListener('click', () => openAcModal(st.accessoryCategories.find((x) => x.id === b.getAttribute('data-ed-ac')))));
      body.querySelectorAll('[data-del-ac]').forEach((b) => b.addEventListener('click', async () => {
        await S.deleteAccessoryCategory(b.getAttribute('data-del-ac'));
        showToast('Đã xóa danh mục.'); rerender();
      }));
    } else if (activeTab === 'locations') {
      body.innerHTML = `
        <div class="mb-2 flex-between">
          <p class="text-muted" style="margin:0;">Tỉnh/Thành Miền Bắc &amp; Quận/Huyện hiển thị trên thanh lọc nhanh.</p>
          <button class="btn btn-primary btn-sm" id="adm-add-loc">+ Thêm khu vực</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Tỉnh / Thành</th><th>Quận / Huyện</th><th>Nổi bật</th><th>Thứ tự</th><th>Thao tác</th></tr></thead>
            <tbody>
              ${st.locations.map((l) => `
                <tr>
                  <td><strong>${esc(l.province)}</strong></td>
                  <td>${esc(l.district || '—')}</td>
                  <td>${l.is_featured ? '⭐ Có' : '—'}</td>
                  <td class="tabular">${esc(l.sort_order)}</td>
                  <td>
                    <button class="btn btn-sm btn-outline" data-ed-loc="${esc(l.id)}">Sửa</button>
                    ${!String(l.id).startsWith('loc-') ? `<button class="btn btn-sm btn-danger" data-del-loc="${esc(l.id)}">Xóa</button>` : ''}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
      const openLocModal = (item = null) => {
        openModal(`
          <div class="modal-head"><h3>${item ? 'Sửa khu vực' : 'Thêm khu vực'}</h3><button class="icon-btn" data-close-modal>✕</button></div>
          <form id="loc-form">
            <div class="form-grid-2 mb-2">
              <div class="field"><label>Tỉnh / Thành</label><input class="input" name="province" value="${esc(item?.province || 'Hà Nội')}" required /></div>
              <div class="field"><label>Quận / Huyện</label><input class="input" name="district" value="${esc(item?.district || '')}" placeholder="Để trống nếu cả tỉnh" /></div>
            </div>
            <div class="field mb-2"><label>Thứ tự</label><input type="number" class="input" name="sort_order" value="${esc(item?.sort_order ?? 100)}" /></div>
            <label class="checkbox-row mb-3"><input type="checkbox" name="is_featured" ${item?.is_featured ? 'checked' : ''} /> Hiển thị chip nổi bật</label>
            <button type="submit" class="btn btn-primary" style="width:100%;">Lưu khu vực</button>
          </form>
        `);
        document.getElementById('loc-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(e.target).entries());
          fd.is_featured = e.target.querySelector('[name="is_featured"]').checked;
          if (item) fd.id = item.id;
          const res = await S.saveLocation(fd);
          if (!res.ok) return showToast(res.message, 'error');
          closeModal(); showToast('Đã lưu khu vực!', 'success'); rerender();
        });
      };
      document.getElementById('adm-add-loc').addEventListener('click', () => openLocModal(null));
      body.querySelectorAll('[data-ed-loc]').forEach((b) => b.addEventListener('click', () => openLocModal(st.locations.find((x) => x.id === b.getAttribute('data-ed-loc')))));
      body.querySelectorAll('[data-del-loc]').forEach((b) => b.addEventListener('click', async () => {
        await S.deleteLocation(b.getAttribute('data-del-loc'));
        showToast('Đã xóa khu vực.'); rerender();
      }));
    } else if (activeTab === 'settings') {
      const b = st.settings.brand || {};
      const c = st.settings.contact || {};
      const p = st.settings.posting || {};
      const pol = st.settings.shipping_policy || window.CCMB_DEFAULTS?.shipping_policy || {};
      const polLines = Array.isArray(pol.items) ? pol.items.join('\n') : '';
      body.innerHTML = `
        <div class="two-col">
          <form class="card-panel" id="adm-brand-form">
            <h3 class="mb-2">Thương hiệu &amp; Giao diện</h3>
            <div class="field mb-2"><label>Tên logo</label><input class="input" name="name" value="${esc(b.name || '')}" /></div>
            <div class="field mb-2"><label>Tên đầy đủ</label><input class="input" name="display_name" value="${esc(b.display_name || '')}" /></div>
            <div class="field mb-2"><label>Tiêu đề trang chủ</label><input class="input" name="banner_title" value="${esc(b.banner_title || '')}" /></div>
            <div class="field mb-2"><label>Phụ đề Hero Banner</label><input class="input" name="banner_subtitle" value="${esc(b.banner_subtitle || '')}" /></div>
            <div class="field mb-2"><label>Ảnh bìa Hero Banner (URL, tùy chọn)</label><input class="input" name="banner_image_url" value="${esc(b.banner_image_url || '')}" placeholder="https://..." /></div>
            <div class="field mb-2"><label>Slogan / Mô tả ngắn footer</label><input class="input" name="slogan" value="${esc(b.slogan || '')}" /></div>
            <div class="field mb-2"><label>Thông báo đỉnh trang</label><input class="input" name="top_notice" value="${esc(b.top_notice || '')}" /></div>
            <div class="field mb-3"><label>Màu nhấn chính</label><input type="color" class="input" name="accent_color" value="${esc(b.accent_color || '#1a4f35')}" style="height:44px;padding:4px;" /></div>
            <button type="submit" class="btn btn-primary" style="width:100%;">Lưu thương hiệu</button>
          </form>

          <form class="card-panel" id="adm-contact-form">
            <h3 class="mb-2">Link Facebook, Zalo &amp; Liên hệ thật</h3>
            <div class="form-grid-2 mb-2">
              <div class="field"><label>Tên người phụ trách</label><input class="input" name="contact_name" value="${esc(c.contact_name || 'Ms Phượng')}" placeholder="Ms Phượng" /></div>
              <div class="field"><label>Giờ hỗ trợ</label><input class="input" name="working_hours" value="${esc(c.working_hours || '')}" /></div>
            </div>
            <div class="field mb-2"><label>Hotline / Số điện thoại Zalo</label><input class="input tabular" name="hotline" value="${esc(c.hotline || '')}" placeholder="0985290542" /></div>
            <div class="field mb-2"><label>Link Zalo cá nhân / OA</label><input class="input" name="zalo_url" value="${esc(c.zalo_url || '')}" placeholder="https://zalo.me/0985290542" /></div>
            <div class="field mb-2"><label>Link Nhóm Zalo</label><input class="input" name="zalo_group_url" value="${esc(c.zalo_group_url || '')}" /></div>
            <div class="field mb-2"><label>Link Fanpage Facebook</label><input class="input" name="fanpage_url" value="${esc(c.fanpage_url || '')}" /></div>
            <div class="field mb-2"><label>Link Messenger</label><input class="input" name="messenger_url" value="${esc(c.messenger_url || '')}" /></div>
            <div class="field mb-2"><label>Link Group Facebook</label><input class="input" name="fb_group_url" value="${esc(c.fb_group_url || '')}" /></div>
            <div class="field mb-2"><label>Địa chỉ xem chim</label><input class="input" name="address" value="${esc(c.address || '')}" /></div>
            <button type="submit" class="btn btn-primary" style="width:100%;">Lưu liên hệ</button>
          </form>
        </div>

        <form class="card-panel mt-3" id="adm-posting-form" style="max-width:560px;">
          <h3 class="mb-2">Cấu hình kiểm duyệt đăng tin</h3>
          <label class="checkbox-row mb-2"><input type="checkbox" name="allow_user_posting" ${p.allow_user_posting !== false ? 'checked' : ''} /> Cho phép thành viên thường đăng tin</label>
          <label class="checkbox-row mb-2"><input type="checkbox" name="require_admin_approval" ${p.require_admin_approval !== false ? 'checked' : ''} /> Bắt buộc Admin duyệt tin thành viên trước khi hiện</label>
          <label class="checkbox-row mb-2"><input type="checkbox" name="auto_publish_shop" ${p.auto_publish_shop !== false ? 'checked' : ''} /> Tự động công khai tin Shop chính chủ của Admin</label>
          <label class="checkbox-row mb-3"><input type="checkbox" name="allow_anonymous_comments" ${p.allow_anonymous_comments !== false ? 'checked' : ''} /> Cho phép khách chưa đăng nhập bình luận ẩn danh</label>
          <button type="submit" class="btn btn-secondary">Lưu cấu hình đăng tin</button>
        </form>

        <form class="card-panel mt-3" id="adm-policy-form" style="max-width:720px;">
          <h3 class="mb-2">Chính sách giao dịch &amp; gửi xe Miền Bắc (hiện trên #/tin/:id)</h3>
          <div class="field mb-2">
            <label>Tiêu đề hộp chính sách</label>
            <input class="input" name="title" value="${esc(pol.title || 'Chính sách giao dịch & gửi xe Miền Bắc')}" required />
          </div>
          <div class="field mb-3">
            <label>Nội dung từng ý (mỗi dòng 1 ý ngắn gọn)</label>
            <textarea class="textarea" name="items_text" rows="5" required>${esc(polLines)}</textarea>
          </div>
          <button type="submit" class="btn btn-primary">Lưu chính sách gửi xe</button>
        </form>
      `;
      document.getElementById('adm-brand-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const res = await S.saveSetting('brand', Object.assign({}, b, Object.fromEntries(new FormData(e.target).entries())));
        showToast(res.ok ? 'Đã lưu thương hiệu!' : res.message, res.ok ? 'success' : 'error');
        if (res.ok) rerender();
      });
      document.getElementById('adm-contact-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const res = await S.saveSetting('contact', Object.assign({}, c, Object.fromEntries(new FormData(e.target).entries())));
        showToast(res.ok ? 'Đã lưu thông tin liên hệ!' : res.message, res.ok ? 'success' : 'error');
        window.CCMBSocial?.renderFloatingMenu?.(S);
      });
      document.getElementById('adm-posting-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const form = e.target;
        const res = await S.saveSetting('posting', {
          allow_user_posting: Boolean(form.querySelector('[name="allow_user_posting"]')?.checked),
          require_admin_approval: Boolean(form.querySelector('[name="require_admin_approval"]')?.checked),
          auto_publish_shop: Boolean(form.querySelector('[name="auto_publish_shop"]')?.checked),
          allow_anonymous_comments: Boolean(form.querySelector('[name="allow_anonymous_comments"]')?.checked)
        });
        showToast(res.ok ? 'Đã lưu cấu hình kiểm duyệt!' : res.message, res.ok ? 'success' : 'error');
      });
      document.getElementById('adm-policy-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const items = String(fd.get('items_text') || '').split('\n').map((s) => s.trim()).filter(Boolean);
        const res = await S.saveSetting('shipping_policy', { title: String(fd.get('title') || '').trim(), items });
        showToast(res.ok ? 'Đã lưu chính sách giao dịch!' : res.message, res.ok ? 'success' : 'error');
      });
    } else if (activeTab === 'guides') {
      const guides = Array.isArray(st.adminGuides) ? st.adminGuides : [];
      const openGuideModal = (item = null) => {
        const isEdit = Boolean(item?.id);
        const guideDraftKey = `ccmb:draft:guide:${st.user.id}:${isEdit ? item.id : 'new'}`;
        let guideDraftTimer = null;
        let pendingGuideDraft = null;
        const fmtTime = (ts) => {
          const d = new Date(Number(ts) || Date.now());
          return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        };
        try {
          const raw = localStorage.getItem(guideDraftKey);
          const parsed = raw ? JSON.parse(raw) : null;
          if (parsed?.values && typeof parsed.values === 'object') {
            pendingGuideDraft = { savedAt: parsed.savedAt || Date.now(), values: parsed.values };
          }
        } catch {}
        openModal(`
          <div class="modal-head"><h3>${isEdit ? 'Sửa bài Cẩm nang' : '+ Thêm bài Cẩm nang'}</h3><button class="icon-btn" type="button" data-close-modal>✕</button></div>
          <form id="gd-form">
            <div id="gd-draft" class="draft-banner mb-2" role="status" aria-live="polite" ${pendingGuideDraft ? '' : 'hidden'}>
              <span id="gd-draft-text">${pendingGuideDraft ? `Phát hiện bản nháp lúc ${fmtTime(pendingGuideDraft.savedAt)}.` : ''}</span>
              <div class="flex-gap">
                <button class="btn btn-sm btn-primary" id="gd-restore-draft" type="button">Khôi phục</button>
                <button class="btn btn-sm btn-outline" id="gd-clear-draft" type="button">Bỏ qua</button>
              </div>
            </div>
            <div class="field mb-2"><label>Tiêu đề <span class="req">*</span></label><input class="input" name="title" value="${esc(item?.title || '')}" required placeholder="VD: Cách vào cám cho Chào Mào mộc" /></div>
            <div class="form-grid-2 mb-2">
              <div class="field"><label>Slug URL (tùy chọn)</label><input class="input" name="slug" value="${esc(item?.slug || '')}" placeholder="cach-vao-cam-chao-mao" /></div>
              <div class="field"><label>Danh mục</label><input class="input" name="category" value="${esc(item?.category || '')}" placeholder="Dinh dưỡng / Chăm lông" /></div>
            </div>
            <div class="field mb-2">
              <label>Loài chim liên quan (tự gợi ý chim đang bán)</label>
              <select class="select" name="related_species_id">
                <option value="">— Không gắn riêng loài —</option>
                ${st.species.map((s) => `<option value="${esc(s.id)}" ${item?.related_species_id === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
              </select>
            </div>
            <div class="field mb-2">
              <label>Ảnh bìa (tải lên Storage &lt;uid&gt;/guides/ có watermark hoặc dán URL)</label>
              <input type="file" class="input" id="gd-file" accept="image/*" style="padding:7px 10px;" />
              <input class="input mt-1" id="gd-cover" name="cover_image" value="${esc(item?.cover_image || '')}" placeholder="https://..." />
            </div>
            <div class="field mb-2"><label>Tóm tắt ngắn</label><input class="input" name="summary" value="${esc(item?.summary || '')}" placeholder="Hiển thị trên thẻ bài và SEO Google" /></div>
            <div class="field mb-2"><label>Nội dung (hỗ trợ Markdown: ## Tiêu đề, **đậm**, - danh sách)</label><textarea class="textarea" name="content" rows="7" placeholder="## Chuẩn bị...">${esc(item?.content || '')}</textarea></div>
            <label class="checkbox-row mb-3"><input type="checkbox" name="is_published" ${item?.is_published ? 'checked' : ''} /> Xuất bản công khai (hiện ở #/cam-nang &amp; sitemap)</label>
            <button type="submit" class="btn btn-primary" style="width:100%;" id="gd-submit-btn">${isEdit ? 'Lưu bài viết' : 'Tạo bài viết'}</button>
          </form>
        `);
        const gdForm = document.getElementById('gd-form');
        const gdFields = ['title', 'slug', 'category', 'related_species_id', 'cover_image', 'summary', 'content', 'is_published'];
        const saveGuideDraft = () => {
          clearTimeout(guideDraftTimer);
          if (!gdForm.isConnected) return;
          const values = {};
          for (const k of gdFields) {
            const el = gdForm.elements.namedItem(k);
            if (!el) continue;
            values[k] = el.type === 'checkbox' ? el.checked : el.value;
          }
          if (typeof values.cover_image === 'string' && /^data:/i.test(values.cover_image.trim())) delete values.cover_image;
          try { localStorage.setItem(guideDraftKey, JSON.stringify({ savedAt: Date.now(), values })); } catch {}
        };
        const queueGuideDraft = () => {
          clearTimeout(guideDraftTimer);
          guideDraftTimer = setTimeout(saveGuideDraft, 1000);
        };
        gdForm.addEventListener('input', (ev) => { if (ev.target?.type !== 'file') queueGuideDraft(); });
        gdForm.addEventListener('change', (ev) => { if (ev.target?.type !== 'file') queueGuideDraft(); });
        document.getElementById('gd-restore-draft')?.addEventListener('click', () => {
          if (!pendingGuideDraft) return;
          for (const k of gdFields) {
            const el = gdForm.elements.namedItem(k);
            if (!el || pendingGuideDraft.values[k] === undefined) continue;
            if (el.type === 'checkbox') el.checked = pendingGuideDraft.values[k] === true;
            else if (typeof pendingGuideDraft.values[k] === 'string' && (!el.options || [...el.options].some(o => o.value === pendingGuideDraft.values[k]))) {
              el.value = pendingGuideDraft.values[k];
            }
          }
          pendingGuideDraft = null;
          document.getElementById('gd-draft').hidden = true;
          showToast('Đã khôi phục bản nháp bài viết.', 'success');
        });
        document.getElementById('gd-clear-draft')?.addEventListener('click', () => {
          clearTimeout(guideDraftTimer);
          pendingGuideDraft = null;
          try { localStorage.removeItem(guideDraftKey); } catch {}
          document.getElementById('gd-draft').hidden = true;
          showToast('Đã bỏ qua bản nháp.');
        });
        gdForm.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const btn = document.getElementById('gd-submit-btn');
          btn.disabled = true;
          btn.textContent = 'Đang lưu...';
          try {
            let coverUrl = document.getElementById('gd-cover').value.trim();
            const file = document.getElementById('gd-file').files?.[0];
            if (file) {
              const img = await new Promise((res, rej) => {
                const r = new FileReader();
                r.onerror = () => rej(new Error('Không đọc được ảnh.'));
                r.onload = () => {
                  const im = new Image();
                  im.onerror = () => rej(new Error('Ảnh không hợp lệ.'));
                  im.onload = () => res(im);
                  im.src = r.result;
                };
                r.readAsDataURL(file);
              });
              const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
              const canvas = document.createElement('canvas');
              canvas.width = Math.round(img.width * scale);
              canvas.height = Math.round(img.height * scale);
              canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
              S.drawPhotoWatermark?.(canvas);
              const out = await S.canvasToBestBlob(canvas, 0.8);
              const up = await S.uploadGuideImage(out.blob);
              if (!up.ok) throw new Error(up.message || 'Không tải được ảnh bìa.');
              coverUrl = up.url;
            }
            const fd = Object.fromEntries(new FormData(ev.target).entries());
            if (coverUrl && !window.CCMBUtil.safeUrl(coverUrl)) throw new Error('URL ảnh bìa không hợp lệ.');
            const res = await S.saveGuide({
              id: isEdit ? item.id : undefined,
              title: fd.title,
              slug: fd.slug,
              category: fd.category,
              related_species_id: fd.related_species_id || null,
              cover_image: coverUrl,
              summary: fd.summary,
              content: fd.content,
              is_published: Boolean(ev.target.querySelector('[name="is_published"]').checked)
            });
            if (!res.ok) throw new Error(res.message);
            clearTimeout(guideDraftTimer);
            try { localStorage.removeItem(guideDraftKey); } catch {}
            closeModal();
            showToast(isEdit ? 'Đã cập nhật bài viết!' : 'Đã tạo bài cẩm nang!', 'success');
            rerender();
          } catch (err) {
            btn.disabled = false;
            btn.textContent = isEdit ? 'Lưu bài viết' : 'Tạo bài viết';
            showToast(err.message || 'Lỗi lưu bài viết.', 'error');
          }
        });
      };
      body.innerHTML = `
        <div class="mb-2 flex-between">
          <p class="text-muted" style="margin:0;">Quản lý bài viết SEO tại <code>#/cam-nang</code> (tự thêm vào <code>sitemap.xml</code> khi xuất bản).</p>
          <button class="btn btn-primary btn-sm" id="adm-add-guide" ${!st.v3Ready ? 'disabled' : ''}>+ Viết bài mới</button>
        </div>
        ${!st.v3Ready ? `<div class="setup-banner mb-2"><span>Cần chạy file <code>supabase/migration_v3_flagship.sql</code> trên Supabase để tạo bảng <code>care_guides</code>.</span></div>` : ''}
        <div class="table-wrap">
          <table>
            <thead><tr><th>Tiêu đề</th><th>Danh mục</th><th>Trạng thái</th><th>Cập nhật</th><th>Thao tác</th></tr></thead>
            <tbody>
              ${guides.length ? guides.map((g) => `
                <tr>
                  <td><strong>${esc(g.title)}</strong><div class="text-muted" style="font-size:0.78rem;">/cam-nang/${esc(g.slug)}</div></td>
                  <td>${esc(g.category || '—')}</td>
                  <td>${g.is_published ? '<span class="badge badge-ok">Đã xuất bản</span>' : '<span class="badge badge-muted">Bản nháp</span>'}</td>
                  <td>${g.updated_at ? esc(new Date(g.updated_at).toLocaleDateString('vi-VN')) : '—'}</td>
                  <td>
                    <div class="flex-gap" style="gap:4px;">
                      <button class="btn btn-sm btn-outline" data-gd-edit="${esc(g.id)}">Sửa</button>
                      <button class="btn btn-sm btn-danger" data-gd-del="${esc(g.id)}">Xóa</button>
                    </div>
                  </td>
                </tr>
              `).join('') : `<tr><td colspan="5" class="text-muted" style="text-align:center;">Chưa có bài viết cẩm nang.</td></tr>`}
            </tbody>
          </table>
        </div>
      `;
      document.getElementById('adm-add-guide')?.addEventListener('click', () => openGuideModal());
      body.querySelectorAll('[data-gd-edit]').forEach((b) => b.addEventListener('click', () => {
        openGuideModal(guides.find((g) => g.id === b.dataset.gdEdit));
      }));
      body.querySelectorAll('[data-gd-del]').forEach((b) => b.addEventListener('click', () => {
        openConfirmModal({
          title: 'Xóa bài cẩm nang?',
          message: 'Bài viết sẽ bị xóa vĩnh viễn. Chỉ dọn ảnh bìa nếu xác minh được ảnh không còn sử dụng.',
          confirmLabel: 'Xóa ngay',
          danger: true,
          onConfirm: async () => {
            const res = await S.deleteGuide(b.dataset.gdDel);
            showToast(res.ok ? 'Đã xóa bài viết.' : res.message, res.ok ? 'success' : 'error');
            if (res.ok) rerender();
          }
        });
      }));
    } else if (activeTab === 'feedbacks') {
      const compressFb = (file, watermark = true) => new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Không đọc được ảnh.'));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error('File ảnh không hợp lệ.'));
          img.onload = () => {
            const scale = Math.min(1, 1080 / Math.max(img.width, img.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
            if (watermark && S.drawPhotoWatermark) S.drawPhotoWatermark(canvas);
            if (S.canvasToBestBlob) {
              S.canvasToBestBlob(canvas, 0.8).then(resolve, reject);
              return;
            }
            canvas.toBlob((blob) => blob ? resolve({ blob, ext: 'jpg' }) : reject(new Error('Không nén được ảnh.')), 'image/jpeg', 0.78);
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      });

      body.innerHTML = `
        <div class="mb-2 flex-between">
          <p class="text-muted" style="margin:0;">Ảnh thật "Khách đã nhận chim" hiển thị ở Trang chủ (chỉ hiện khi có ít nhất 1 mục đang bật).</p>
          <button class="btn btn-primary btn-sm" id="adm-add-fb">+ Thêm feedback</button>
        </div>
        ${!st.feedbacksReady ? `<div class="setup-banner mb-2"><span>Chưa chạy file <code>supabase/migration_zalo_conversion.sql</code> trên Supabase để tạo bảng <code>customer_feedbacks</code>.</span></div>` : ''}
        <div class="table-wrap">
          <table>
            <thead><tr><th>Ảnh</th><th>Chú thích</th><th>Khu vực / Loài</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
            <tbody>
              ${st.adminFeedbacks.length ? st.adminFeedbacks.map((fb) => `
                <tr>
                  <td>${window.CCMBUtil.image(fb.image_url) ? `<img src="${esc(window.CCMBUtil.image(fb.image_url))}" alt="" width="68" height="52" style="object-fit:cover;border-radius:8px;border:1px solid var(--border);" />` : '—'}</td>
                  <td style="max-width:260px;">${esc(fb.caption || '—')}</td>
                  <td>${esc([fb.species_name, fb.customer_area].filter(Boolean).join(' • ') || '—')}${fb.delivered_at ? `<div class="text-muted" style="font-size:0.78rem;">${esc(new Date(fb.delivered_at).toLocaleDateString('vi-VN'))}</div>` : ''}</td>
                  <td>${fb.is_visible ? '<span class="badge badge-ok">Đang hiện</span>' : '<span class="badge badge-muted">Đang ẩn</span>'}</td>
                  <td>
                    <div class="flex-gap" style="gap:4px;">
                      <button class="btn btn-sm btn-outline" data-fb-tg="${esc(fb.id)}" data-v="${fb.is_visible ? '0' : '1'}">${fb.is_visible ? 'Ẩn' : 'Hiện'}</button>
                      <button class="btn btn-sm btn-danger" data-fb-del="${esc(fb.id)}">Xóa</button>
                    </div>
                  </td>
                </tr>
              `).join('') : `<tr><td colspan="5" class="text-muted" style="text-align:center;">Chưa có ảnh feedback khách đã nhận chim.</td></tr>`}
            </tbody>
          </table>
        </div>
      `;
      document.getElementById('adm-add-fb').addEventListener('click', () => {
        openModal(`
          <div class="modal-head"><h3>+ Thêm ảnh Khách đã nhận chim</h3><button class="icon-btn" type="button" data-close-modal>✕</button></div>
          <form id="fb-form">
            <div class="field mb-2">
              <label>Chọn ảnh từ máy (tự nén JPEG vào Storage listings/feedbacks/)</label>
              <input type="file" class="input" id="fb-file" accept="image/*" style="padding:7px 10px;" />
              <label class="checkbox-row mt-1" style="font-size:0.84rem;"><input type="checkbox" id="fb-watermark" checked /> Đóng dấu ảnh (watermark)</label>
            </div>
            <div class="field mb-2">
              <label>Hoặc dán URL ảnh trực tiếp</label>
              <input class="input" id="fb-url" name="image_url" placeholder="https://..." />
            </div>
            <div class="field mb-2"><label>Chú thích ngắn</label><input class="input" name="caption" placeholder="VD: Anh Hưng nhận Chào mào khỏe, gửi xe an toàn" /></div>
            <div class="form-grid-2 mb-2">
              <div class="field"><label>Loài chim</label><input class="input" name="species_name" placeholder="VD: Chào Mào" /></div>
              <div class="field"><label>Khu vực khách</label><input class="input" name="customer_area" placeholder="VD: Hải Phòng" /></div>
            </div>
            <div class="form-grid-2 mb-3">
              <div class="field"><label>Ngày giao</label><input type="date" class="input" name="delivered_at" /></div>
              <div class="field" style="justify-content:flex-end;"><label class="checkbox-row" style="height:42px;"><input type="checkbox" name="is_visible" checked /> Hiển thị công khai</label></div>
            </div>
            <button type="submit" class="btn btn-primary" style="width:100%;" id="fb-submit-btn">Lưu feedback</button>
          </form>
        `);
        document.getElementById('fb-form').addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const btn = document.getElementById('fb-submit-btn');
          btn.disabled = true;
          btn.textContent = 'Đang lưu...';
          try {
            let imgUrl = document.getElementById('fb-url').value.trim();
            const file = document.getElementById('fb-file').files?.[0];
            if (file) {
              const useWm = Boolean(document.getElementById('fb-watermark')?.checked);
              const out = await compressFb(file, useWm);
              const up = await S.uploadFeedbackImage(out.blob || out, out.ext || 'jpg');
              if (!up.ok) throw new Error(up.message || 'Không tải được ảnh feedback.');
              imgUrl = up.url;
            }
            if (!window.CCMBUtil.safeUrl(imgUrl)) throw new Error('Vui lòng chọn file ảnh hoặc dán URL ảnh hợp lệ.');
            const fd = Object.fromEntries(new FormData(ev.target).entries());
            const res = await S.saveFeedback({
              image_url: imgUrl,
              caption: fd.caption,
              species_name: fd.species_name,
              customer_area: fd.customer_area,
              delivered_at: fd.delivered_at || null,
              is_visible: Boolean(ev.target.querySelector('[name="is_visible"]').checked)
            });
            if (!res.ok) throw new Error(res.message);
            clearTimeout(guideDraftTimer);
            try { localStorage.removeItem(guideDraftKey); } catch {}
            closeModal();
            showToast('Đã thêm ảnh khách đã nhận chim!', 'success');
            rerender();
          } catch (err) {
            btn.disabled = false;
            btn.textContent = 'Lưu feedback';
            showToast(err.message || 'Lỗi lưu feedback.', 'error');
          }
        });
      });
      body.querySelectorAll('[data-fb-tg]').forEach((b) => b.addEventListener('click', async () => {
        const id = b.getAttribute('data-fb-tg');
        const row = st.adminFeedbacks.find((x) => x.id === id);
        if (!row) return;
        const res = await S.saveFeedback(Object.assign({}, row, { is_visible: b.getAttribute('data-v') === '1' }));
        showToast(res.ok ? 'Đã cập nhật hiển thị.' : res.message, res.ok ? 'success' : 'error');
        if (res.ok) rerender();
      }));
      body.querySelectorAll('[data-fb-del]').forEach((b) => b.addEventListener('click', () => {
        const id = b.getAttribute('data-fb-del');
        openConfirmModal({
          title: 'Xóa ảnh feedback?',
          message: 'Ảnh sẽ bị xóa khỏi danh sách Khách đã nhận chim.',
          confirmLabel: 'Xóa ngay',
          danger: true,
          onConfirm: async () => {
            const res = await S.deleteFeedback(id);
            showToast(res.ok ? 'Đã xóa feedback.' : res.message, res.ok ? 'success' : 'error');
            if (res.ok) rerender();
          }
        });
      }));
    } else if (activeTab === 'comments') {
      body.innerHTML = `
        <div class="mb-2 flex-between">
          <p class="text-muted" style="margin:0;">Kiểm duyệt bình luận gần đây. Xóa nhanh spam hoặc ghim phản hồi Shop chính chủ.</p>
          <button class="btn btn-outline btn-sm" id="adm-refresh-cm">↻ Tải lại</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Tin đăng</th><th>Người gửi</th><th>Nội dung</th><th>Thời gian</th><th>Thao tác</th></tr></thead>
            <tbody>
              ${st.adminComments.length ? st.adminComments.map((cm) => {
                const isAnon = Boolean(cm.is_anonymous || !cm.user_id);
                const who = isAnon ? (cm.guest_label || 'Ẩn danh') : (cm.profiles?.full_name || cm.profiles?.email || 'Thành viên');
                return `
                  <tr>
                    <td><a href="#/tin/${esc(cm.listing_id)}"><strong>${esc(cm.listings?.code || 'TIN')}</strong><div class="text-muted" style="font-size:0.78rem;max-width:170px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(cm.listings?.title || '')}</div></a></td>
                    <td><strong>${esc(who)}</strong> ${isAnon ? '<span class="badge badge-warn">Ẩn danh</span>' : (cm.profiles?.role === 'ADMIN' ? '<span class="badge badge-shop">Admin</span>' : '')}</td>
                    <td style="max-width:300px;">${cm.is_pinned ? '<span class="badge badge-ok">Ghim</span> ' : ''}${esc(cm.content)}</td>
                    <td class="text-muted" style="white-space:nowrap;">${esc(S.timeAgo(cm.created_at))}</td>
                    <td>
                      <div class="flex-gap" style="gap:4px;">
                        <button class="btn btn-sm btn-outline" data-cm-pin="${esc(cm.id)}" data-p="${cm.is_pinned ? '1' : '0'}">${cm.is_pinned ? 'Bỏ ghim' : 'Ghim'}</button>
                        <button class="btn btn-sm btn-danger" data-cm-del="${esc(cm.id)}">Xóa</button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('') : `<tr><td colspan="5" class="text-muted" style="text-align:center;">Chưa có bình luận nào.</td></tr>`}
            </tbody>
          </table>
        </div>
      `;
      document.getElementById('adm-refresh-cm').addEventListener('click', async () => {
        await S.fetchAdminComments();
        rerender();
      });
      body.querySelectorAll('[data-cm-pin]').forEach((b) => b.addEventListener('click', async () => {
        const res = await S.pinComment(b.getAttribute('data-cm-pin'), b.getAttribute('data-p') !== '1');
        showToast(res.ok ? 'Đã cập nhật ghim bình luận.' : res.message, res.ok ? 'success' : 'error');
        if (res.ok) rerender();
      }));
      body.querySelectorAll('[data-cm-del]').forEach((b) => b.addEventListener('click', () => {
        const id = b.getAttribute('data-cm-del');
        openConfirmModal({
          title: 'Xóa bình luận này?',
          message: 'Bình luận sẽ bị xóa vĩnh viễn khỏi bài đăng.',
          confirmLabel: 'Xóa ngay',
          danger: true,
          onConfirm: async () => {
            const res = await S.deleteComment(id);
            showToast(res.ok ? 'Đã xóa bình luận.' : res.message, res.ok ? 'success' : 'error');
            if (res.ok) rerender();
          }
        });
      }));
    } else if (activeTab === 'users') {
      body.innerHTML = `
        <div class="mb-2 flex-between">
          <p class="text-muted" style="margin:0;">Quản lý thành viên, tích uy tín, khóa tài khoản &amp; gửi thông báo toàn web.</p>
          <button class="btn btn-primary btn-sm" id="adm-broadcast-btn">📢 Gửi thông báo toàn web</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Thành viên</th><th>Quyền</th><th>Uy tín</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
            <tbody>
              ${st.adminUsers.length ? st.adminUsers.map((u) => `
                <tr>
                  <td><strong>${esc(u.full_name || '—')}</strong><div class="text-muted" style="font-size:0.78rem;">${esc(u.email)}</div></td>
                  <td>${u.role === 'ADMIN' ? '<span class="badge badge-warn">ADMIN</span>' : '<span class="badge badge-muted">USER</span>'}</td>
                  <td>${u.is_verified_seller ? '✅ Uy tín' : '—'}</td>
                  <td>${u.is_banned ? '<span class="badge badge-danger">Đã khóa</span>' : '<span class="badge badge-ok">Hoạt động</span>'}</td>
                  <td>
                    <div class="flex-gap" style="gap:4px;">
                      <button class="btn btn-sm btn-outline" data-ver="${esc(u.id)}" data-v="${u.is_verified_seller ? '0' : '1'}">${u.is_verified_seller ? 'Gỡ tích' : 'Cấp tích'}</button>
                      ${u.id !== st.user.id ? `<button class="btn btn-sm btn-outline" data-ban="${esc(u.id)}" data-b="${u.is_banned ? '0' : '1'}">${u.is_banned ? 'Mở khóa' : 'Khóa'}</button>` : ''}
                      ${u.id !== st.user.id ? `<button class="btn btn-sm btn-outline" data-role="${esc(u.id)}" data-r="${u.role === 'ADMIN' ? 'USER' : 'ADMIN'}">${u.role === 'ADMIN' ? 'Hạ USER' : 'Đặt ADMIN'}</button>` : ''}
                    </div>
                  </td>
                </tr>
              `).join('') : `<tr><td colspan="5" class="text-muted" style="text-align:center;">${st.adminUsersLoaded ? 'Chưa có thành viên.' : 'Đang tải danh sách thành viên...'}</td></tr>`}
            </tbody>
          </table>
        </div>
      `;
      document.getElementById('adm-broadcast-btn').addEventListener('click', () => {
        openModal(`
          <div class="modal-head"><h3>📢 Gửi thông báo toàn web</h3><button class="icon-btn" data-close-modal>✕</button></div>
          <form id="bc-form">
            <div class="field mb-2"><label>Tiêu đề</label><input class="input" name="title" required placeholder="VD: Về lô Chào mào đẹp cuối tuần!" /></div>
            <div class="field mb-2"><label>Nội dung</label><textarea class="textarea" name="body" rows="3"></textarea></div>
            <div class="field mb-3"><label>Link khi bấm vào</label><input class="input" name="link" value="#/" /></div>
            <button type="submit" class="btn btn-primary" style="width:100%;">Gửi thông báo</button>
          </form>
        `);
        document.getElementById('bc-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(e.target).entries());
          const res = await S.adminSendNotification(Object.assign({ broadcast: true }, fd));
          if (!res.ok) return showToast(res.message, 'error');
          closeModal(); showToast(`Đã gửi tới ${res.sent || 0} thành viên!`, 'success');
        });
      });
      body.querySelectorAll('[data-ver]').forEach((b) => b.addEventListener('click', async () => {
        const res = await S.adminSetVerified(b.getAttribute('data-ver'), b.getAttribute('data-v') === '1');
        showToast(res.ok ? 'Đã cập nhật tích uy tín.' : res.message, res.ok ? 'success' : 'error');
        if (res.ok) { await S.fetchAdminUsers(); rerender(); }
      }));
      body.querySelectorAll('[data-ban]').forEach((b) => b.addEventListener('click', async () => {
        const res = await S.adminSetBanned(b.getAttribute('data-ban'), b.getAttribute('data-b') === '1');
        showToast(res.ok ? 'Đã cập nhật trạng thái khóa.' : res.message, res.ok ? 'success' : 'error');
        if (res.ok) { await S.fetchAdminUsers(); rerender(); }
      }));
      body.querySelectorAll('[data-role]').forEach((b) => b.addEventListener('click', () => {
        const uid = b.getAttribute('data-role');
        const nextRole = b.getAttribute('data-r');
        openConfirmModal({
          title: `Đổi quyền sang ${nextRole}?`,
          message: 'Hãy chắc chắn bạn tin tưởng tài khoản này trước khi cấp quyền ADMIN.',
          confirmLabel: 'Xác nhận',
          danger: nextRole === 'ADMIN',
          onConfirm: async () => {
            const res = await S.adminSetRole(uid, nextRole);
            showToast(res.ok ? 'Đã đổi quyền.' : res.message, res.ok ? 'success' : 'error');
            if (res.ok) { await S.fetchAdminUsers(); rerender(); }
          }
        });
      }));
    } else if (activeTab === 'inbox') {
      const contactMatches = new Map(
        st.adminContacts.map(c => [c.id, matchRequestListings(c, allListings, st.species)])
      );
      body.innerHTML = `
        <h3 class="mb-2">Tin nhắn liên hệ &amp; Đặt tìm chim (${st.adminContacts.length})</h3>
        <div class="table-wrap mb-4">
          <table>
            <thead><tr><th>Người gửi</th><th>Chủ đề / Nội dung</th><th>Ghép kèo sẵn</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
            <tbody>
              ${st.adminContacts.length ? st.adminContacts.map((c) => {
                const matched = contactMatches.get(c.id) || [];
                const topCodes = matched.slice(0, 3).map(l => l.code || String(l.id || '').slice(0, 6)).filter(Boolean).join(', ');
                return `
                <tr>
                  <td><strong>${esc(c.name)}</strong><div class="text-muted" style="font-size:0.78rem;">${esc(c.phone_or_zalo || c.email || '')}</div></td>
                  <td><strong>${esc(c.subject || 'Liên hệ')}</strong><div class="text-muted" style="font-size:0.84rem;">${esc(c.message)}</div></td>
                  <td>
                    <span class="badge ${matched.length ? 'badge-ok' : 'badge-muted'}">${matched.length} con khớp sẵn</span>
                    ${topCodes ? `<div class="text-muted" style="font-size:0.75rem;margin-top:3px;">${esc(topCodes)}${matched.length > 3 ? ` +${matched.length - 3}` : ''}</div>` : ''}
                  </td>
                  <td><span class="badge ${c.status === 'NEW' ? 'badge-warn' : 'badge-ok'}">${esc(c.status)}</span></td>
                  <td>
                    <div class="flex-gap" style="gap:4px;flex-wrap:wrap;">
                      <button class="btn btn-sm ${matched.length ? 'btn-zalo' : 'btn-outline'}" type="button" data-ct-reply="${esc(c.id)}">${matched.length ? 'Copy Zalo kèm con khớp' : 'Copy Zalo xác nhận'}</button>
                      ${c.status === 'NEW' ? `<button class="btn btn-sm btn-primary" type="button" data-ct-done="${esc(c.id)}">Đã xử lý</button>` : ''}
                    </div>
                  </td>
                </tr>`;
              }).join('') : `<tr><td colspan="5" class="text-muted" style="text-align:center;">Chưa có liên hệ nào.</td></tr>`}
            </tbody>
          </table>
        </div>
        <h3 class="mb-2">Báo cáo tin vi phạm (${st.adminReports.length})</h3>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Tin bị báo cáo</th><th>Lý do</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
            <tbody>
              ${st.adminReports.length ? st.adminReports.map((r) => `
                <tr>
                  <td><a href="#/tin/${esc(r.listing_id)}"><strong>${esc(r.listings?.title || r.listing_id)}</strong></a></td>
                  <td>${esc(r.reason)} ${r.details ? `<div class="text-muted" style="font-size:0.8rem;">${esc(r.details)}</div>` : ''}</td>
                  <td><span class="badge ${r.status === 'OPEN' ? 'badge-danger' : 'badge-ok'}">${esc(r.status)}</span></td>
                  <td>${r.status === 'OPEN' ? `<button class="btn btn-sm btn-outline" data-rp-done="${esc(r.id)}">Đóng báo cáo</button>` : '—'}</td>
                </tr>
              `).join('') : `<tr><td colspan="4" class="text-muted" style="text-align:center;">Không có báo cáo vi phạm nào.</td></tr>`}
            </tbody>
          </table>
        </div>
      `;
      body.querySelectorAll('[data-ct-reply]').forEach((b) => b.addEventListener('click', () => {
        const c = st.adminContacts.find((x) => x.id === b.dataset.ctReply);
        if (!c) return;
        const matched = contactMatches.get(c.id) || [];
        const reply = buildRequestZaloReply(c, matched, st.settings.contact, location.origin, l => S.formatVND(l.price, l.price_negotiable));
        ui.copyText(reply, matched.length ? `Đã copy lời nhắn Zalo kèm ${matched.length} con khớp!` : 'Đã copy câu hỏi xác nhận nhu cầu!');
      }));
      body.querySelectorAll('[data-ct-done]').forEach((b) => b.addEventListener('click', async () => {
        await S.updateContactMessage(b.getAttribute('data-ct-done'), 'REPLIED', 'Đã xử lý');
        showToast('Đã đánh dấu đã xử lý.'); rerender();
      }));
      body.querySelectorAll('[data-rp-done]').forEach((b) => b.addEventListener('click', async () => {
        await S.updateReport(b.getAttribute('data-rp-done'), 'RESOLVED', 'Đã kiểm tra');
        showToast('Đã đóng báo cáo.'); rerender();
      }));
    }
  }

  window.CCMBAdmin = { render, matchRequestListings, parseBudgetRange, buildRequestZaloReply, computeHealthIssues, csvCell, buildListingsCsv, buildSafeBackupJson };
})();
