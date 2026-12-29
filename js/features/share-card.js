// Local PNG studio. Listing data stays on-device; only the original cover is requested.
(function () {
  'use strict';
  const formats = [
    ['square', 'Vuông 1:1', 'Facebook / Zalo'],
    ['story', 'Dọc 9:16', 'Story / TikTok / Trạng thái Zalo'],
    ['ivory', 'Tối giản', 'Khung ngà / Viền đồng vàng']
  ];
  const green = '#164733', ivory = '#fffdf6', gold = '#edc672', bronze = '#9d6a12';
  const font = '"Be Vietnam Pro", "Segoe UI", Arial, sans-serif';

  async function prepareFonts() {
    // Canvas-only weights and the Vietnamese subset may not have been used by the page yet.
    if (document.fonts?.load) {
      await Promise.allSettled([500, 600, 700, 800].map(weight =>
        document.fonts.load(`${weight} 32px "Be Vietnam Pro"`, 'Chim cảnh Miền Bắc • Đã cọc • Ms Phượng')));
    }
    await document.fonts?.ready;
  }

  function listingSlug(listing) {
    for (const value of [listing.code, listing.slug, listing.title, listing.id]) {
      const slug = String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd')
        .toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48).replace(/^-|-$/g, '');
      if (slug) return slug;
    }
    return 'tin';
  }

  // Prefer words, but split long unspaced tokens at grapheme boundaries so
  // Vietnamese marks and emoji stay with their base. Only the final line elides.
  let segmenter;
  function wrapTextWithEllipsis(ctx, value, width, maxLines) {
    let text = String(value ?? '').replace(/\s+/g, ' ').trim();
    // Keep measurements bounded even for pasted runs of invisible characters.
    if (text.length > 2048) text = text.slice(0, 2048).replace(/[\ud800-\udbff]$/, '') + '…';
    text = text.normalize('NFC');
    const lines = [];
    while (text && lines.length < maxLines) {
      if (ctx.measureText(text).width <= width) {
        lines.push(text);
        break;
      }
      const last = lines.length === maxLines - 1;
      const suffix = last ? '…' : '';
      if (!segmenter && typeof Intl.Segmenter === 'function') segmenter = new Intl.Segmenter('vi');
      let part = '';
      for (const unit of segmenter ? segmenter.segment(text) : text) {
        const next = part + (unit.segment ?? unit);
        if (ctx.measureText(next + suffix).width > width) break;
        part = next;
      }
      if (!part || last) {
        if (ctx.measureText('…').width <= width) lines.push(part.trimEnd() + '…');
        break;
      }
      const space = part.lastIndexOf(' ');
      if (space > 0 && text[part.length] !== ' ') part = part.slice(0, space);
      lines.push(part.trimEnd());
      text = text.slice(part.length).trimStart();
    }
    return lines;
  }

  function writeLines(ctx, value, x, baseline, width, maxLines = 1, spacing = 0) {
    const lines = wrapTextWithEllipsis(ctx, value, width, maxLines);
    lines.forEach((line, i) => ctx.fillText(line, x, Math.round(baseline + (i - (lines.length - 1) / 2) * spacing)));
  }

  function loadCover(value) {
    const src = window.CCMBUtil.image(value);
    if (!src) return Promise.resolve(null);
    return new Promise(resolve => {
      const img = new Image();
      const timeout = setTimeout(() => finish(null), 6500);
      function finish(result) {
        clearTimeout(timeout);
        img.onload = img.onerror = null;
        if (!result) img.removeAttribute('src');
        resolve(result);
      }
      img.crossOrigin = 'anonymous';
      img.onload = () => finish(img.naturalWidth && img.naturalHeight ? img : null);
      img.onerror = () => finish(null);
      img.src = src;
    });
  }

  function imageCover(ctx, img, x, y, width, height) {
    if (!img) {
      // No substitute listing or stock photograph: use a branded type-only card.
      const wash = ctx.createLinearGradient(x, y, x + width, y + height);
      wash.addColorStop(0, '#102f26');
      wash.addColorStop(1, '#347657');
      ctx.fillStyle = wash;
      ctx.fillRect(x, y, width, height);
      emblem(ctx, x + width / 2, y + Math.min(height * .52, 790), Math.min(250, height * .74), gold);
      return;
    }
    const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
    const w = width / scale, h = height / scale;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (img.naturalWidth - w) / 2, (img.naturalHeight - h) / 2, w, h, x, y, width, height);
  }

  function emblem(ctx, x, y, size, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 64, size / 64);
    ctx.lineWidth = 2;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, 31, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fill(new Path2D('M-21 19L-12 3Q-9 -5 1 -4Q3 -17 13 -14Q17 -13 18 -9L24 -7L18 -5Q16 11 0 12L-9 11ZM-13 5 Q-5 9 6 0 Q-6 6 -13 5'));
    ctx.fillStyle = green;
    ctx.beginPath();
    ctx.arc(11, -9, 1.7, 0, 2 * Math.PI);
    ctx.fill();
    ctx.restore();
  }

  function drawQrOverlay(ctx, text, x, y, boxSize) {
    if (!text || !window.CCMBQR?.drawCanvas) return;
    try {
      const qCanvas = document.createElement('canvas');
      // Center the encoder's integer-pixel modules without resampling them.
      window.CCMBQR.drawCanvas(qCanvas, text, { size: boxSize, fg: green, bg: '#ffffff', margin: 4 });
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#d8d2bf';
      ctx.lineWidth = 2;
      ctx.fillRect(x - 6, y - 6, boxSize + 12, boxSize + 12);
      ctx.strokeRect(x - 6, y - 6, boxSize + 12, boxSize + 12);
      const inset = Math.floor((boxSize - qCanvas.width) / 2);
      ctx.drawImage(qCanvas, x + inset, y + inset);
      ctx.restore();
    } catch {}
  }

  function draw(template, data, img, showQr = false) {
    const story = template === 'story', minimal = template === 'ivory';
    const canvas = document.createElement('canvas');
    const w = canvas.width = 1080, h = canvas.height = story ? 1920 : 1080;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = ivory;
    ctx.fillRect(0, 0, w, h);
    function label(value, x, y, size, color, max = 960, align = 'left', weight = 700, lines = 1) {
      ctx.font = `${weight} ${size}px ${font}`;
      ctx.textAlign = align;
      ctx.fillStyle = color;
      if (value === data.link && value && ctx.measureText(value).width > max) {
        // Keep the listing ID together on a second line instead of stranding a few digits.
        value = value.replace('?id=', '?id= ');
      }
      writeLines(ctx, value, x, y, max, lines, size * 1.38);
    }
    function title(y, size, color) {
      label(data.title, minimal ? 540 : 60, y, size, color, minimal ? 928 : 960, minimal ? 'center' : 'left', 800, 2);
    }
    function shade(from, to, start, end) {
      const gradient = ctx.createLinearGradient(0, from, 0, to);
      gradient.addColorStop(0, start);
      gradient.addColorStop(1, end);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, from, w, to - from);
    }
    const info = [data.species, data.location].filter(Boolean).join('  ·  ');
    if (minimal) {
      ctx.strokeStyle = bronze;
      ctx.lineWidth = 3;
      ctx.strokeRect(24, 24, 1032, 1032);
      ctx.lineWidth = 1;
      ctx.strokeRect(33, 33, 1014, 1014);
      label('chimcanhmienbac', 540, 99, 38, green, 720, 'center', 800);
      imageCover(ctx, img, 74, 133, 932, 462);
      label([data.code, data.status, info].filter(Boolean).join('  ·  '), 540, 643, 24, '#764c08', 924, 'center', 700, 2);
      title(747, 37, green);
      label(data.price, 540, 836, 50, '#b92028', 920, 'center', 800);
      if (data.discount > 0 && data.originalPrice) {
        const sub = `Giá gốc ${data.originalPrice}  •  Giảm -${data.discount}%`;
        label(sub, 540, 872, 20, '#764c08', 900, 'center', 600);
      }
      ctx.fillStyle = bronze;
      ctx.fillRect(460, 887, 160, 2);
      label(data.contact, 540, 937, 34, green, showQr ? 724 : 922, 'center', 800);
      label(data.link, 540, 991, 20, '#48594f', showQr ? 724 : 924, 'center', 500, 2);
      if (showQr) drawQrOverlay(ctx, data.link, 918, 914, 114);
    } else {
      imageCover(ctx, img, 0, 0, w, story ? h : 638);
      shade(0, story ? 530 : 216, '#061b15db', '#061b1500');
      const top = story ? 212 : 86;
      emblem(ctx, 90, top - 14, 62, gold);
      label('chimcanhmienbac', 140, top, 39, '#fff', 555, 'left', 800);
      label(data.code, 1020, top - 3, 28, '#fff', 280, 'right');
      if (story) {
        shade(770, 1260, '#092c2000', '#092c20');
        ctx.fillStyle = '#092c20';
        ctx.fillRect(0, 1260, w, h - 1260);
      } else {
        ctx.fillStyle = green;
        ctx.fillRect(0, 940, w, 140);
      }
      const row = story ? 1136 : 697;
      const badge = data.status === 'Đã cọc' ? gold : story ? ivory : green;
      ctx.fillStyle = badge;
      ctx.fillRect(60, row - 35, 202, 48);
      label(data.status, 161, row - 2, 24, badge === green ? '#fff' : green, 182, 'center');
      label(info, 286, row, story ? 32 : 24, story ? '#fff' : green, 734, 'left', 700, 2);
      title(story ? 1281 : 796, story ? 57 : 38, story ? '#fff' : '#182c22');
      label(data.price, 60, story ? 1452 : 892, story ? 80 : 50, story ? gold : '#b92028', 960, 'left', 800);
      if (data.discount > 0 && data.originalPrice) {
        label(`Giá gốc ${data.originalPrice}  •  -${data.discount}%`, 60, story ? 1510 : 929, story ? 30 : 21, story ? '#e5f0ea' : '#764c08', 900, 'left', 600);
      }
      label(data.contact, 60, story ? 1597 : 993, story ? 48 : 38, story ? '#fff' : gold, story && showQr ? 780 : 820, 'left', 800);
      label(data.link, 60, story ? 1663 : 1044, story ? 24 : 20, '#fff', story && showQr ? 780 : 820, 'left', 500, 2);
      if (showQr) {
        if (story) drawQrOverlay(ctx, data.link, 862, 1528, 156);
        else drawQrOverlay(ctx, data.link, 924, 953, 114);
      }
    }
    return canvas;
  }

  function png(canvas) {
    return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG')), 'image/png'));
  }

  // One owner per modal. Do not publish an older toBlob result after another
  // edit, template change or modal close, even when the browser encodes out of order.
  async function mountPreview({ wrap, download, warning, covers, paint, filename, description, bind, showToast }) {
    let images, url, timer, version = 0;
    function release() {
      clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
      url = null;
      download.removeAttribute('href');
      download.removeAttribute('download');
      download.setAttribute('aria-disabled', 'true');
    }
    function warn(message) {
      warning.textContent = message;
      warning.hidden = false;
    }
    const observer = new MutationObserver(() => {
      if (!wrap.isConnected) {
        release();
        observer.disconnect();
      }
    });
    observer.observe(wrap.closest('.modal'), { childList: true });
    async function render(current) {
      if (!wrap.isConnected || current !== version) return;
      try {
        const canvas = paint(images);
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', description);
        wrap.replaceChildren(canvas);
        const blob = await png(canvas);
        if (!wrap.isConnected || current !== version) return;
        url = URL.createObjectURL(blob);
        download.href = url;
        download.download = 'chimcanhmienbac-' + filename() + '.png';
        download.removeAttribute('aria-disabled');
        download.textContent = `Tải PNG · ${canvas.width} × ${canvas.height}`;
      } catch {
        if (!wrap.isConnected || current !== version) return;
        if (images.some(Boolean)) {
          // Never reuse a potentially tainted canvas.
          images = images.map(() => null);
          warn('Không thể xuất ảnh gốc. Mẫu tải về dùng nền thương hiệu.');
          return render(current);
        }
        wrap.textContent = 'Không tạo được ảnh xem trước.';
        download.textContent = 'Không thể tải PNG';
        warn('Trình duyệt không thể xuất PNG. Vui lòng thử lại trên trình duyệt khác.');
      }
    }
    function refresh(delay = 0) {
      if (!images) return;
      const current = ++version;
      release();
      download.textContent = 'Đang tạo PNG…';
      if (delay) timer = setTimeout(() => render(current), delay);
      else return render(current);
    }
    bind(refresh);
    download.addEventListener('click', () => { if (url) showToast('Đang tải ảnh PNG…', 'success'); });
    const [loaded] = await Promise.all([Promise.all(covers.map(loadCover)), prepareFonts()]);
    if (!wrap.isConnected) return;
    images = loaded;
    if (images.some(img => !img)) warn('Ảnh thiếu hoặc không tải được (mạng/CORS) sẽ được thay bằng biểu trưng.');
    await refresh();
  }

  async function openShareCardModal({ listing, S, openModal, showToast }) {
    const ic = window.CCMB_ICONS.icon;
    const contact = S.getState().settings.contact || {};
    const data = {
      title: listing.title || 'Chim cảnh Miền Bắc',
      status: listing.status === 'RESERVED' ? 'Đã cọc' : window.CCMB_LABELS.status[listing.status] || '',
      price: S.formatVND(listing.price, listing.price_negotiable),
      originalPrice: window.CCMBUtil?.discount(listing) > 0 ? S.formatVND(listing.original_price) : '',
      discount: window.CCMBUtil?.discount(listing) || 0,
      code: listing.code || '',
      species: listing.species?.name || listing.accessory_categories?.name || '',
      location: [listing.district, listing.province].filter(Boolean).join(', '),
      contact: `Zalo ${contact.contact_name || 'Ms Phượng'}: ${contact.hotline || '0985290542'}`,
      link: `${location.origin}/share?id=${encodeURIComponent(listing.id)}`
    };
    openModal(`
      <div class="modal-head"><h3>Studio ảnh Zalo / Facebook</h3>
        <button class="icon-btn" type="button" data-close-modal aria-label="Đóng">${ic('x', 18)}</button>
      </div>
      <div class="sc-layout">
        <div id="sc-preview-wrap" aria-live="polite"><span class="text-muted">Đang chuẩn bị ảnh…</span></div>
        <div class="sc-controls">
          <div class="sc-templates" role="group" aria-label="Chọn mẫu thiết kế">
            ${formats.map(([key, name, hint]) => `<button type="button" data-sc-template="${key}" aria-pressed="${key === 'square'}"><i aria-hidden="true"></i><span><b>${name}</b><small>${hint}</small></span></button>`).join('')}
          </div>
          <label class="checkbox-row" style="font-size:0.86rem;"><input type="checkbox" id="sc-qr-toggle" checked /> Gắn mã QR dẫn tới tin đăng</label>
          <p id="sc-warning" role="status" hidden></p>
          <a id="sc-dl-btn" class="btn btn-primary btn-lg" aria-disabled="true">Đang tạo PNG…</a>
        </div>
      </div>`, 'modal-studio');

    const wrap = document.getElementById('sc-preview-wrap');
    const qrToggle = document.getElementById('sc-qr-toggle');
    const buttons = wrap.closest('.modal').querySelectorAll('[data-sc-template]');
    let template = 'square';
    await mountPreview({
      wrap, showToast,
      download: document.getElementById('sc-dl-btn'),
      warning: document.getElementById('sc-warning'),
      covers: [listing.images?.[0]],
      paint: ([image]) => draw(template, data, image, qrToggle.checked),
      filename: () => listingSlug(listing) + '-' + template,
      description: `Ảnh xem trước: ${data.title}, ${data.price}`,
      bind(refresh) {
        buttons.forEach(btn => btn.addEventListener('click', () => {
          if (template === btn.dataset.scTemplate) return;
          template = btn.dataset.scTemplate;
          buttons.forEach(el => el.setAttribute('aria-pressed', String(el === btn)));
          refresh();
        }));
        qrToggle.addEventListener('change', () => refresh());
      }
    });
  }

  function drawBatch(items, imgs, contact, showQr = true) {
    const canvas = document.createElement('canvas');
    const w = canvas.width = 1080, h = canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = ivory;
    ctx.fillRect(0, 0, w, h);

    // Header
    ctx.fillStyle = green;
    ctx.fillRect(0, 0, w, 168);
    emblem(ctx, 88, 84, 72, gold);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 44px ${font}`;
    ctx.fillText('LÔ CHIM MỚI VỀ', 146, 80, 700);
    ctx.fillStyle = gold;
    ctx.font = `600 24px ${font}`;
    ctx.fillText('chimcanhmienbac  •  Tuyển chọn tại Hà Nội & Miền Bắc', 146, 118, 760);

    // Grid of 2–4 cards
    const count = items.length;
    const padX = 48, gap = 28, topY = 204, bottomH = 152;
    const gridH = h - topY - bottomH;
    const cols = count === 2 ? 1 : 2;
    const rows = 2;
    const cardW = (w - padX * 2 - gap * (cols - 1)) / cols;
    const cardH = (gridH - gap * (rows - 1)) / rows;

    for (let i = 0; i < count; i++) {
      const it = items[i];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = count === 3 && i === 2 ? (w - cardW) / 2 : padX + col * (cardW + gap);
      const y = topY + row * (cardH + gap);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#dcd7c7';
      ctx.lineWidth = 2;
      ctx.fillRect(x, y, cardW, cardH);
      ctx.strokeRect(x, y, cardW, cardH);

      const imgH = cardH - (count === 2 ? 222 : 198);
      imageCover(ctx, imgs[i], x, y, cardW, imgH);

      const disc = window.CCMBUtil?.discount(it) || 0;
      if (disc > 0) {
        ctx.fillStyle = '#b92028';
        ctx.fillRect(x + cardW - 108, y + 14, 94, 38);
        ctx.fillStyle = '#fff';
        ctx.font = `800 21px ${font}`;
        ctx.textAlign = 'center';
        ctx.fillText(`-${disc}%`, x + cardW - 61, y + 40);
      }

      const bodyY = y + imgH;
      ctx.textAlign = 'left';
      const meta = [it.code, it.species?.name || it.accessory_categories?.name].filter(Boolean).join(' • ');
      const wide = count === 2;
      ctx.fillStyle = '#48594f';
      ctx.font = `600 ${wide ? 21 : 18}px ${font}`;
      writeLines(ctx, meta || 'Tuyển chọn', x + 20, bodyY + 39, cardW - 40, 2, wide ? 29 : 25);

      ctx.fillStyle = '#18211c';
      ctx.font = `800 ${wide ? 29 : 24}px ${font}`;
      writeLines(ctx, it.title, x + 20, bodyY + (wide ? 114 : 101), cardW - 40, 2, wide ? 40 : 34);

      ctx.fillStyle = '#b92028';
      ctx.font = `800 ${wide ? 36 : 31}px ${font}`;
      ctx.fillText(it.priceLabel, x + 20, bodyY + (wide ? 180 : 158), cardW - 40);

      if (disc > 0 && it.origLabel) {
        ctx.fillStyle = '#6f4906';
        ctx.font = `600 18px ${font}`;
        ctx.fillText(`Giá gốc ${it.origLabel}`, x + 20, y + cardH - 12, cardW - 40);
      }
    }

    // Footer
    ctx.fillStyle = green;
    ctx.fillRect(0, h - 118, w, 118);
    ctx.textAlign = showQr ? 'left' : 'center';
    ctx.fillStyle = gold;
    ctx.font = `800 36px ${font}`;
    ctx.fillText(`Zalo ${contact.contact_name || 'Ms Phượng'}: ${contact.hotline || '0985290542'}`, showQr ? 54 : w / 2, h - 64, 820);
    ctx.fillStyle = '#ffffff';
    ctx.font = `500 22px ${font}`;
    ctx.fillText('chimcanhmienbac.vercel.app  •  Quay clip thực tế • Gửi xe toàn Miền Bắc', showQr ? 54 : w / 2, h - 26, 820);
    if (showQr) drawQrOverlay(ctx, `${location.origin}/`, 932, h - 108, 96);
    return canvas;
  }

  async function openBatch({ listings, S, openModal, showToast }) {
    const ic = window.CCMB_ICONS.icon;
    const rows = Array.isArray(listings) ? listings : [];
    if (rows.length < 2 || rows.length > 4) {
      return showToast('Chọn từ 2 đến 4 tin để tạo Poster Lô Chim.', 'error');
    }
    const contact = S.getState().settings.contact || {};
    const items = rows.map((l) => ({
      ...l,
      priceLabel: S.formatVND(l.price, l.price_negotiable),
      origLabel: window.CCMBUtil?.discount(l) > 0 ? S.formatVND(l.original_price) : ''
    }));
    openModal(`
      <div class="modal-head"><h3>Poster Lô Chim Mới Về (${items.length} tin)</h3>
        <button class="icon-btn" type="button" data-close-modal aria-label="Đóng">${ic('x', 18)}</button>
      </div>
      <div class="sc-layout">
        <div id="sc-batch-wrap" aria-live="polite"><span class="text-muted">Đang ghép ảnh…</span></div>
        <div class="sc-controls">
          <p class="text-muted" style="margin:0;">Tỷ lệ dọc <strong>1080 × 1350</strong> — tối ưu đăng Facebook &amp; Nhật ký Zalo.</p>
          <label class="checkbox-row" style="font-size:0.86rem;"><input type="checkbox" id="sc-batch-qr" checked /> Gắn mã QR dẫn tới trang chủ</label>
          <p id="sc-batch-warn" role="status" hidden></p>
          <a id="sc-batch-dl" class="btn btn-primary btn-lg" aria-disabled="true">Đang tạo PNG…</a>
        </div>
      </div>`, 'modal-studio');

    const qrCheck = document.getElementById('sc-batch-qr');
    await mountPreview({
      wrap: document.getElementById('sc-batch-wrap'), showToast,
      download: document.getElementById('sc-batch-dl'),
      warning: document.getElementById('sc-batch-warn'),
      covers: items.map(it => it.images?.[0]),
      paint: images => drawBatch(items, images, contact, qrCheck.checked),
      filename: () => items.map(listingSlug).join('-') + '-poster-lo',
      description: `Poster lô chim gồm ${items.length} tin`,
      bind: refresh => qrCheck.addEventListener('change', () => refresh())
    });
  }

  function drawDepositSlip(d, img, contact) {
    const canvas = document.createElement('canvas');
    const w = canvas.width = 1080, h = canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = ivory;
    ctx.fillRect(0, 0, w, h);

    // Double bronze frame
    ctx.strokeStyle = bronze;
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, w - 48, h - 48);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(36, 36, w - 72, h - 72);

    // Header
    ctx.fillStyle = green;
    ctx.fillRect(36, 36, w - 72, 162);
    emblem(ctx, 108, 117, 74, gold);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 38px ${font}`;
    ctx.fillText('PHIẾU XÁC NHẬN CỌC / GỬI CHIM', 170, 110, 820);
    ctx.fillStyle = gold;
    ctx.font = `600 23px ${font}`;
    ctx.fillText('chimcanhmienbac  •  Giao dịch trực tiếp & minh bạch', 170, 150, 820);

    // Status pill
    const pillColor = d.status === 'Đã giao' ? '#166534' : d.status === 'Xác nhận gửi xe' ? '#0f5c8a' : '#9a6700';
    ctx.fillStyle = pillColor;
    ctx.fillRect(76, 228, 300, 50);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 24px ${font}`;
    ctx.fillText(d.status.toUpperCase(), 226, 261, 276);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#48594f';
    ctx.font = `600 22px ${font}`;
    ctx.fillText(`Mã tin: ${d.code || '—'}`, w - 76, 261, 460);

    // Photo + summary card
    imageCover(ctx, img, 76, 304, 250, 210);
    ctx.strokeStyle = '#d8d2bf';
    ctx.lineWidth = 2;
    ctx.strokeRect(76, 304, 250, 210);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#48594f';
    ctx.font = `600 22px ${font}`;
    writeLines(ctx, d.species || 'Chim cảnh tuyển chọn', 354, 330, 640, 2, 30);
    ctx.fillStyle = '#18211c';
    ctx.font = `800 29px ${font}`;
    writeLines(ctx, d.title, 354, 405, 640, 2, 40);
    ctx.fillStyle = '#b92028';
    ctx.font = `800 34px ${font}`;
    ctx.fillText(`Giá bán: ${d.priceText}`, 354, 470, 640);
    if (d.customerName) {
      ctx.fillStyle = green;
      ctx.font = `600 23px ${font}`;
      writeLines(ctx, `Khách hàng: ${d.customerName}`, 354, 509, 640);
    }

    // Detail table
    const fmt = (n) => Number.isFinite(n) && n >= 0 ? `${Math.round(n).toLocaleString('vi-VN')} đ` : '—';
    const rows = [
      ['Tiền cọc đã nhận', fmt(d.deposit)],
      ['Số tiền còn lại khi nhận', d.remaining !== null ? fmt(d.remaining) : 'Theo thỏa thuận'],
      ['Tuyến xe / Nhà xe', d.route || 'Xác nhận trực tiếp qua Zalo', 3],
      ['Ngày dự kiến gửi', d.shipDate || 'Xác nhận theo chuyến'],
      ['Ghi chú đóng lồng / kiểm tra', d.note || 'Quay video liền mạch khi mở lồng', 3]
    ];
    let ry = 544;
    const rowHeight = lines => lines > 1 ? 118 : 72;
    const tableH = rows.reduce((total, [, , lines]) => total + rowHeight(lines), 0);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#dcd7c7';
    ctx.lineWidth = 2;
    ctx.fillRect(76, ry, w - 152, tableH);
    ctx.strokeRect(76, ry, w - 152, tableH);
    rows.forEach(([k, v, lines = 1], i) => {
      const rowH = rowHeight(lines);
      const baseline = ry + rowH / 2 + 8;
      if (i > 0) {
        ctx.strokeStyle = '#ece8da';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(96, ry);
        ctx.lineTo(w - 96, ry);
        ctx.stroke();
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = '#56645b';
      ctx.font = `600 22px ${font}`;
      ctx.fillText(k, 102, baseline, 360);
      ctx.textAlign = 'right';
      ctx.fillStyle = i === 1 && d.remaining > 0 ? '#b92028' : '#18211c';
      ctx.font = `800 ${i <= 1 ? 28 : 24}px ${font}`;
      if (lines > 1) writeLines(ctx, v, w - 102, baseline, 480, lines, 33);
      else ctx.fillText(v, w - 102, baseline, 480);
      ry += rowH;
    });

    // Unboxing warning + QR
    const boxY = 1028;
    ctx.fillStyle = '#f3f7f4';
    ctx.strokeStyle = '#c8d9ce';
    ctx.lineWidth = 2;
    ctx.fillRect(76, boxY, 720, 140);
    ctx.strokeRect(76, boxY, 720, 140);
    ctx.textAlign = 'left';
    ctx.fillStyle = green;
    ctx.font = `800 23px ${font}`;
    ctx.fillText('LƯU Ý KHI NHẬN CHIM', 102, boxY + 42, 670);
    ctx.fillStyle = '#33463c';
    ctx.font = `500 20px ${font}`;
    ctx.fillText('• Vui lòng quay video liền mạch ngay lúc mở lồng từ nhà xe.', 102, boxY + 78, 670);
    ctx.fillText('• Để chim nghỉ yên tĩnh 30–60 phút trước khi phơi nắng / tắm.', 102, boxY + 110, 670);

    drawQrOverlay(ctx, d.shareUrl, 842, boxY + 12, 118);

    // Footer
    ctx.fillStyle = green;
    ctx.fillRect(36, h - 146, w - 72, 110);
    ctx.textAlign = 'center';
    ctx.fillStyle = gold;
    ctx.font = `800 32px ${font}`;
    ctx.fillText(`Zalo duy nhất: ${contact.contact_name || 'Ms Phượng'} ${contact.hotline || '0985290542'}`, w / 2, h - 94, 920);
    ctx.fillStyle = '#ffffff';
    ctx.font = `500 20px ${font}`;
    ctx.fillText('Ảnh tạo cục bộ — không lưu SĐT / địa chỉ khách lên máy chủ công khai.', w / 2, h - 56, 920);
    return canvas;
  }

  async function openDepositSlip({ listing, S, openModal, showToast }) {
    if (!listing) return;
    const ic = window.CCMB_ICONS.icon;
    const contact = S.getState().settings.contact || {};
    const priceNum = Number(listing.price) || 0;
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
    openModal(`
      <div class="modal-head"><h3>Phiếu Xác Nhận Cọc / Gửi Chim</h3>
        <button class="icon-btn" type="button" data-close-modal aria-label="Đóng">${ic('x', 18)}</button>
      </div>
      <div class="sc-layout">
        <div id="ds-preview-wrap" aria-live="polite"><span class="text-muted">Đang dựng phiếu…</span></div>
        <form id="ds-form" autocomplete="off" class="sc-controls" style="gap:8px;">
          <div class="field"><label for="ds-status">Trạng thái</label>
            <select class="select" id="ds-status" name="status">
              <option value="Đã cọc">Đã cọc</option>
              <option value="Xác nhận gửi xe">Xác nhận gửi xe</option>
              <option value="Đã giao">Đã giao</option>
            </select>
          </div>
          <div class="field"><label for="ds-customerName">Tên khách (tùy chọn — không lưu DB)</label><input class="input" id="ds-customerName" name="customerName" placeholder="VD: Anh Hùng (Hải Phòng)" /></div>
          <div class="field"><label for="ds-deposit">Tiền cọc (VNĐ)</label><input class="input tabular" type="number" min="0" step="10000" id="ds-deposit" name="deposit" value="${priceNum ? Math.round(priceNum * 0.3 / 10000) * 10000 : 0}" /></div>
          <div class="field"><label for="ds-route">Tuyến xe / Nhà xe</label><input class="input" id="ds-route" name="route" placeholder="VD: Hà Nội → Hải Phòng (Nhà xe ...)" /></div>
          <div class="field"><label for="ds-shipDate">Ngày dự kiến gửi</label><input class="input" type="date" id="ds-shipDate" name="shipDate" value="${today}" /></div>
          <div class="field"><label for="ds-note">Ghi chú đóng lồng &amp; mở kiểm tra</label><input class="input" id="ds-note" name="note" value="Quay video liền mạch khi mở lồng" /></div>
          <p id="ds-warning" role="status" hidden></p>
          <a id="ds-dl-btn" class="btn btn-primary btn-lg" aria-disabled="true">Tải PNG · 1080 × 1350</a>
        </form>
      </div>`, 'modal-studio');

    const wrap = document.getElementById('ds-preview-wrap');
    const form = document.getElementById('ds-form');
    form.addEventListener('submit', event => event.preventDefault());
    function paint([img]) {
      const fd = new FormData(form);
      const deposit = Math.max(0, Number(fd.get('deposit')) || 0);
      const remaining = priceNum > 0 ? Math.max(0, priceNum - deposit) : null;
      const data = {
        status: String(fd.get('status') || 'Đã cọc'),
        code: listing.code || String(listing.id ?? '').slice(0, 6),
        species: listing.species?.name || listing.accessory_categories?.name || '',
        title: listing.title || 'Chim cảnh Miền Bắc',
        priceText: S.formatVND(listing.price, listing.price_negotiable),
        customerName: String(fd.get('customerName') || '').trim(),
        deposit,
        remaining,
        route: String(fd.get('route') || '').trim(),
        shipDate: String(fd.get('shipDate') || '').trim(),
        note: String(fd.get('note') || '').trim(),
        shareUrl: `${location.origin}/share?id=${encodeURIComponent(listing.id)}`
      };
      return drawDepositSlip(data, img, contact);
    }
    await mountPreview({
      wrap, paint, showToast,
      download: document.getElementById('ds-dl-btn'),
      warning: document.getElementById('ds-warning'),
      covers: [listing.images?.[0]],
      filename: () => listingSlug(listing) + '-phieu-coc',
      description: 'Phiếu xác nhận cọc / gửi chim: ' + listing.title,
      bind: refresh => form.addEventListener('input', () => refresh(120))
    });
  }

  function drawCareCard(listing, image, contact, fields) {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    function line(text, x, y, width, size, color = green, rows = 1, weight = 700) {
      ctx.font = `${weight} ${size}px ${font}`;
      ctx.fillStyle = color;
      writeLines(ctx, text, x, y, width, rows, size * 1.35);
    }
    ctx.fillStyle = ivory;
    ctx.fillRect(0, 0, 1080, 1350);
    ctx.fillStyle = green;
    ctx.fillRect(0, 0, 1080, 165);
    line('CHIM CẢNH MIỀN BẮC', 56, 55, 650, 25, gold);
    line('Phiếu chăm sóc', 56, 126, 665, 55, ivory);
    line(`Mã tin: ${listing.code || listing.id}`, 730, 108, 300, 27, gold, 2);
    imageCover(ctx, image, 56, 208, 298, 268);
    line(listing.species?.name || 'Chim cảnh', 394, 243, 630, 29, bronze);
    line(listing.title, 394, 344, 630, 41, green, 2);
    const date = fields.get('shipDate');
    if (date) line(`Ngày gửi: ${date.split('-').reverse().join('/')}`, 394, 456, 630, 28);
    ctx.fillStyle = '#f2efdf';
    ctx.fillRect(56, 514, 968, 266);
    line('CÁM ĐANG ĂN', 84, 562, 910, 23, bronze);
    line(fields.get('feed').trim() || 'Hỏi người gửi trước khi đổi cám.', 84, 623, 910, 29, green, 2, 500);
    line('GHI CHÚ RIÊNG', 84, 688, 910, 23, bronze);
    line(fields.get('note').trim() || '—', 84, 739, 910, 27, green, 2, 500);
    line('Khi nhận chim', 56, 858, 950, 40);
    const steps = [
      'Quay video liền mạch khi mở kiện, kiểm tra lồng.',
      'Đóng cửa phòng, tắt quạt trước khi mở lồng.',
      'Đặt lồng nơi yên tĩnh, thoáng, tránh gió lùa để chim nghỉ.',
      'Cho nước sạch và cám quen, theo dõi chim ăn uống.'
    ];
    steps.forEach((text, i) => {
      const y = 927 + i * 84;
      line(`0${i + 1}`, 56, y, 55, 27, bronze);
      line(text, 120, y, 620, 26, green, 2, 500);
    });
    drawQrOverlay(ctx, `${location.origin}/share?id=${encodeURIComponent(listing.id)}`, 790, 901, 216);
    ctx.textAlign = 'center';
    line('Quét để xem tin', 898, 1170, 250, 24);
    ctx.fillStyle = green;
    ctx.fillRect(0, 1230, 1080, 120);
    line(`Zalo duy nhất: ${contact.contact_name || 'Ms Phượng'} ${contact.hotline || '0985290542'}`, 540, 1303, 980, 36, gold);
    return canvas;
  }

  async function openCareCard({ listing, S, openModal, showToast }) {
    const state = S.getState();
    if (state.user?.role !== 'ADMIN' || listing?.item_type !== 'BIRD') return;
    openModal(`
      <div class="modal-head"><h3>Phiếu chăm sóc</h3>
        <button class="icon-btn" type="button" data-close-modal aria-label="Đóng">${window.CCMB_ICONS.icon('x', 18)}</button>
      </div>
      <div class="sc-layout">
        <div id="sc-preview-wrap" aria-live="polite">Đang dựng phiếu…</div>
        <form id="care-form" autocomplete="off" class="sc-controls">
          <label class="field">Cám đang ăn<input class="input" name="feed" /></label>
          <label class="field">Ngày gửi (tùy chọn)<input class="input" type="date" name="shipDate" /></label>
          <label class="field">Ghi chú riêng<textarea class="input" name="note" rows="3"></textarea></label>
          <p>Chỉ tạo ảnh trên thiết bị này. Kiểm tra nội dung trên ảnh trước khi gửi cho khách.</p>
          <p id="care-warning" role="status" hidden></p>
          <a id="care-download" class="btn btn-primary btn-lg" aria-disabled="true">Tải PNG · 1080 × 1350</a>
        </form>
      </div>`, 'modal-studio');
    const form = document.getElementById('care-form');
    form.elements.feed.value = listing.bird_profile?.feed || '';
    form.addEventListener('submit', event => event.preventDefault());
    await mountPreview({
      wrap: document.getElementById('sc-preview-wrap'), showToast,
      download: document.getElementById('care-download'),
      warning: document.getElementById('care-warning'),
      covers: [listing.images?.[0]],
      paint: ([image]) => drawCareCard(listing, image, state.settings.contact || {}, new FormData(form)),
      filename: () => listingSlug(listing) + '-phieu-cham-soc',
      description: 'Phiếu chăm sóc: ' + listing.title,
      bind: refresh => form.addEventListener('input', () => refresh(120))
    });
  }

  function compareSpecs(listing, LBL) {
    const bp = listing.bird_profile && typeof listing.bird_profile === 'object' ? listing.bird_profile : {};
    const statusText = listing.status === 'RESERVED' ? 'Đã cọc' : (LBL?.status?.[listing.status] || listing.status || '—');
    const area = [listing.district, listing.province].filter(Boolean).join(', ');
    const profilePairs = [
      ['Độ thuần', bp.tameness],
      ['Nguồn gốc', bp.origin],
      ['Chế độ cám', bp.diet],
      ['Tình trạng lông', bp.plumage],
      ['Phong cách', bp.style],
      ['Ghi chú', bp.notes]
    ].filter(([, v]) => String(v || '').trim());
    const fallbackPairs = listing.item_type === 'BIRD' ? [
      ['Độ tuổi', LBL?.ageGroup?.[listing.age_group] || ''],
      ['Giới tính', LBL?.gender?.[listing.gender] || ''],
      ['Đặc điểm', listing.bird_traits || ''],
      ['Khu vực', area]
    ] : [
      ['Danh mục', listing.accessory_categories?.name || 'Phụ kiện'],
      ['Tồn kho', listing.stock_qty ?? ''],
      ['Khu vực', area]
    ];
    const picked = [];
    for (const [label, value] of [...profilePairs, ...fallbackPairs]) {
      const clean = String(value ?? '').replace(/\s+/g, ' ').trim();
      if (!clean || picked.some(([l]) => l === label)) continue;
      picked.push([label, clean]);
      if (picked.length === 3) break;
    }
    return [['Tình trạng', statusText], ...picked];
  }

  function resolveCompareQr(items) {
    const origin = location.origin;
    const allBirds = items.every(it => it.item_type === 'BIRD' && it.species_id);
    const sameSpecies = allBirds && items.every(it => it.species_id === items[0].species_id);
    if (sameSpecies) {
      const key = items[0].species?.slug || items[0].species_id;
      const candidate = `${origin}/share?species=${encodeURIComponent(key)}`;
      if (new TextEncoder().encode(candidate).length <= 150) return candidate;
    }
    return `${origin}/`;
  }

  function drawCompare(items, imgs, contact, LBL, showQr = true) {
    const canvas = document.createElement('canvas');
    const w = canvas.width = 1080, h = canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = ivory;
    ctx.fillRect(0, 0, w, h);

    // Header
    ctx.fillStyle = green;
    ctx.fillRect(0, 0, w, 160);
    emblem(ctx, 82, 80, 68, gold);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 40px ${font}`;
    writeLines(ctx, `SO SÁNH ${items.length} TIN TUYỂN CHỌN`, 136, 72, 890, 1);
    ctx.fillStyle = gold;
    ctx.font = `600 22px ${font}`;
    writeLines(ctx, 'chimcanhmienbac  •  Đối chiếu trực quan để chọn con ưng ý', 136, 114, 890, 1);

    const count = items.length;
    const padX = 36, gap = count === 2 ? 24 : 18;
    const cardW = (w - padX * 2 - gap * (count - 1)) / count;
    const cardY = 188, cardH = 998;
    const imgH = count === 2 ? 326 : 244;
    const innerPad = count === 2 ? 22 : 16;
    const innerW = cardW - innerPad * 2;
    const footerY = 1210, footerH = 140;

    for (let i = 0; i < count; i++) {
      const it = items[i];
      const x = padX + i * (cardW + gap);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#dcd7c7';
      ctx.lineWidth = 2;
      ctx.fillRect(x, cardY, cardW, cardH);
      ctx.strokeRect(x, cardY, cardW, cardH);

      imageCover(ctx, imgs[i], x, cardY, cardW, imgH);

      const disc = Number(it.discount) || 0;
      if (disc > 0) {
        const bw = count === 2 ? 96 : 82;
        const bh = 36;
        ctx.fillStyle = '#b92028';
        ctx.fillRect(x + cardW - bw - 12, cardY + 12, bw, bh);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.font = `800 ${count === 2 ? 20 : 18}px ${font}`;
        writeLines(ctx, `-${disc}%`, x + cardW - 12 - bw / 2, cardY + 37, bw - 8, 1);
      }

      const bodyY = cardY + imgH;
      const badgeText = it.status === 'RESERVED' ? 'Đã cọc' : (LBL?.status?.[it.status] || it.status || '—');
      const badgeBg = it.status === 'RESERVED' ? gold : it.status === 'SOLD' ? '#526059' : green;
      const badgeFg = it.status === 'RESERVED' ? green : '#ffffff';
      const badgeW = count === 2 ? 118 : 100;
      ctx.fillStyle = badgeBg;
      ctx.fillRect(x + innerPad, bodyY + 16, badgeW, 34);
      ctx.textAlign = 'center';
      ctx.fillStyle = badgeFg;
      ctx.font = `700 ${count === 2 ? 17 : 15}px ${font}`;
      writeLines(ctx, badgeText, x + innerPad + badgeW / 2, bodyY + 39, badgeW - 10, 1);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#48594f';
      ctx.font = `700 ${count === 2 ? 18 : 15}px ${font}`;
      writeLines(ctx, it.code || '—', x + cardW - innerPad, bodyY + 39, innerW - badgeW - 10, 1);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#18211c';
      const titleSize = count === 2 ? 26 : 21;
      const titleLineH = count === 2 ? 35 : 29;
      ctx.font = `800 ${titleSize}px ${font}`;
      const titleLines = count === 2 ? 2 : 3;
      const titleCenter = bodyY + (count === 2 ? 102 : 108);
      writeLines(ctx, it.title, x + innerPad, titleCenter, innerW, titleLines, titleLineH);

      const spText = [it.species?.name || it.accessory_categories?.name || 'Tuyển chọn', [it.district, it.province].filter(Boolean).join(', ')].filter(Boolean).join(' · ');
      ctx.fillStyle = '#48594f';
      ctx.font = `600 ${count === 2 ? 18 : 15}px ${font}`;
      const spY = bodyY + (count === 2 ? 170 : 182);
      writeLines(ctx, spText, x + innerPad, spY, innerW, 2, count === 2 ? 24 : 21);

      const priceY = bodyY + (count === 2 ? 236 : 244);
      ctx.fillStyle = '#b92028';
      ctx.font = `800 ${count === 2 ? 36 : 27}px ${font}`;
      writeLines(ctx, it.priceLabel, x + innerPad, priceY, innerW, 1);
      if (disc > 0 && it.origLabel) {
        ctx.fillStyle = '#6f4906';
        ctx.font = `600 ${count === 2 ? 18 : 15}px ${font}`;
        writeLines(ctx, `Gốc ${it.origLabel} (-${disc}%)`, x + innerPad, priceY + (count === 2 ? 30 : 25), innerW, 1);
      }

      const divY = bodyY + (count === 2 ? 286 : 288);
      ctx.strokeStyle = '#dcd7c7';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + innerPad, divY);
      ctx.lineTo(x + cardW - innerPad, divY);
      ctx.stroke();

      const specs = compareSpecs(it, LBL);
      const specTop = divY + 12;
      const specAreaH = cardY + cardH - 14 - specTop;
      const rowH = Math.floor(specAreaH / specs.length);
      specs.forEach(([label, val], idx) => {
        const ry = specTop + idx * rowH;
        if (idx > 0) {
          ctx.strokeStyle = '#efece2';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x + innerPad, ry);
          ctx.lineTo(x + cardW - innerPad, ry);
          ctx.stroke();
        }
        ctx.textAlign = 'left';
        ctx.fillStyle = '#56645b';
        ctx.font = `600 ${count === 2 ? 16 : 14}px ${font}`;
        writeLines(ctx, label, x + innerPad, ry + (count === 2 ? 24 : 23), innerW, 1);
        ctx.fillStyle = '#18211c';
        ctx.font = `700 ${count === 2 ? 20 : 17}px ${font}`;
        writeLines(ctx, val, x + innerPad, ry + Math.round(rowH * 0.62), innerW, 2, count === 2 ? 26 : 22);
      });
    }

    // Footer
    ctx.fillStyle = green;
    ctx.fillRect(0, footerY, w, footerH);
    const contactText = `Zalo duy nhất: ${contact.contact_name || 'Ms Phượng'} ${contact.hotline || '0985290542'}`;
    const subText = `${location.host || 'chimcanhmienbac.vercel.app'}  •  Quay clip thực tế • Gửi xe toàn Miền Bắc`;
    const textMaxW = showQr ? 830 : 980;
    ctx.textAlign = showQr ? 'left' : 'center';
    ctx.fillStyle = gold;
    ctx.font = `800 34px ${font}`;
    writeLines(ctx, contactText, showQr ? 46 : w / 2, footerY + 58, textMaxW, 1);
    ctx.fillStyle = '#ffffff';
    ctx.font = `500 20px ${font}`;
    writeLines(ctx, subText, showQr ? 46 : w / 2, footerY + 100, textMaxW, 1);
    if (showQr) drawQrOverlay(ctx, resolveCompareQr(items), 926, footerY + 13, 114);
    return canvas;
  }

  async function openCompareCard({ listings, S, LBL, openModal, showToast, onBack }) {
    const ic = window.CCMB_ICONS.icon;
    const rows = Array.isArray(listings) ? listings.slice(0, 3) : [];
    if (rows.length < 2 || rows.length > 3) {
      return showToast('Chọn từ 2 đến 3 tin để xuất ảnh so sánh.', 'error');
    }
    const contact = S.getState().settings.contact || {};
    const labels = LBL || window.CCMB_LABELS || {};
    const items = rows.map(l => {
      const disc = window.CCMBUtil?.discount(l) || 0;
      return {
        ...l,
        discount: disc,
        priceLabel: S.formatVND(l.price, l.price_negotiable),
        origLabel: disc > 0 ? S.formatVND(l.original_price) : ''
      };
    });
    const qrUrl = resolveCompareQr(items);
    const isSpeciesQr = qrUrl.includes('/share?species=');
    openModal(`
      <div class="modal-head"><h3>Ảnh so sánh (${items.length} tin)</h3>
        <button class="icon-btn" type="button" data-close-modal aria-label="Đóng">${ic('x', 18)}</button>
      </div>
      <div class="sc-layout">
        <div id="sc-compare-wrap" aria-live="polite"><span class="text-muted">Đang ghép ảnh so sánh…</span></div>
        <div class="sc-controls">
          <p class="text-muted" style="margin:0;">Tỷ lệ dọc <strong>1080 × 1350</strong> — so sánh song song gửi khách qua Zalo.</p>
          <label class="checkbox-row" style="font-size:0.86rem;"><input type="checkbox" id="sc-compare-qr" checked /> Gắn mã QR (${isSpeciesQr ? 'lọc cùng loài' : 'trang chủ'})</label>
          <p id="sc-compare-warn" role="status" hidden></p>
          <a id="sc-compare-dl" class="btn btn-primary btn-lg" aria-disabled="true">Đang tạo PNG…</a>
          ${onBack ? '<button type="button" class="btn btn-outline" id="sc-compare-back">Quay lại bảng so sánh</button>' : ''}
        </div>
      </div>`, 'modal-studio');

    if (onBack) document.getElementById('sc-compare-back')?.addEventListener('click', onBack);
    const qrCheck = document.getElementById('sc-compare-qr');
    await mountPreview({
      wrap: document.getElementById('sc-compare-wrap'), showToast,
      download: document.getElementById('sc-compare-dl'),
      warning: document.getElementById('sc-compare-warn'),
      covers: items.map(it => it.images?.[0]),
      paint: images => drawCompare(items, images, contact, labels, qrCheck.checked),
      filename: () => items.map(listingSlug).join('-') + '-so-sanh',
      description: `Ảnh so sánh ${items.length} tin`,
      bind: refresh => qrCheck.addEventListener('change', () => refresh())
    });
  }

  window.CCMBShareCard = { openShareCardModal, openBatch, openDepositSlip, openCareCard, openCompareCard };
})();
