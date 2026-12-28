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

  function loadCover(src) {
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
      emblem(ctx, x + width / 2, y + Math.min(height * .52, 790), 250, gold);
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
      window.CCMBQR.drawCanvas(qCanvas, text, { size: boxSize * 2, fg: green, bg: '#ffffff', margin: 2 });
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#d8d2bf';
      ctx.lineWidth = 2;
      ctx.fillRect(x - 6, y - 6, boxSize + 12, boxSize + 12);
      ctx.strokeRect(x - 6, y - 6, boxSize + 12, boxSize + 12);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(qCanvas, x, y, boxSize, boxSize);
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
    function label(value, x, y, size, color, max = 960, align = 'left', weight = 700) {
      ctx.font = `${weight} ${size}px ${font}`;
      ctx.textAlign = align;
      ctx.fillStyle = color;
      ctx.fillText(String(value), x, y, max);
    }
    function title(y, size, color) {
      ctx.font = `800 ${size}px ${font}`;
      const width = minimal ? 928 : 960;
      const words = data.title.trim().split(/\s+/);
      const lines = [words.shift()];
      for (const word of words) {
        const line = lines.length - 1;
        if (!line && ctx.measureText(`${lines[0]} ${word}`).width > width) lines.push(word);
        else lines[line] += ' ' + word;
      }
      lines.forEach((line, index) => {
        let text = line;
        if (ctx.measureText(text).width > width) {
          while (text && ctx.measureText(`${text}…`).width > width) text = text.slice(0, -1);
          text += '…';
        }
        const baseline = y + (index - (lines.length - 1) / 2) * size * 1.34;
        label(text, minimal ? 540 : 60, baseline, size, color, width, minimal ? 'center' : 'left', 800);
      });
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
      label([data.code, data.status, info].filter(Boolean).join('  ·  '), 540, 652, 26, '#764c08', 924, 'center');
      title(741, 38, green);
      label(data.price, 540, 850, 54, '#b92028', 920, 'center', 800);
      if (data.discount > 0 && data.originalPrice) {
        const sub = `Giá gốc ${data.originalPrice}  •  Giảm -${data.discount}%`;
        label(sub, 540, 876, 20, '#764c08', 900, 'center', 600);
      }
      ctx.fillStyle = bronze;
      ctx.fillRect(460, 884, 160, 2);
      label(data.contact, 540, 946, 35, green, 922, 'center', 800);
      label(data.link, 540, 1000, 23, '#48594f', 924, 'center', 500);
      if (showQr) drawQrOverlay(ctx, data.link, 924, 922, 106);
    } else {
      imageCover(ctx, img, 0, 0, w, story ? h : 658);
      shade(0, story ? 530 : 216, '#061b15db', '#061b1500');
      const top = story ? 212 : 86;
      emblem(ctx, 90, top - 14, 62, gold);
      label('chimcanhmienbac', 140, top, 39, '#fff', 555, 'left', 800);
      label(data.code, 1020, top - 3, 28, '#fff', 280, 'right');
      if (story) {
        shade(830, 1480, '#092c2000', '#092c20');
        ctx.fillStyle = '#092c20';
        ctx.fillRect(0, 1480, w, 440);
      } else {
        ctx.fillStyle = green;
        ctx.fillRect(0, 940, w, 140);
      }
      const row = story ? 1136 : 712;
      const badge = data.status === 'Đã cọc' ? gold : story ? ivory : green;
      ctx.fillStyle = badge;
      ctx.fillRect(60, row - 35, 202, 48);
      label(data.status, 161, row - 2, 24, badge === green ? '#fff' : green, 182, 'center');
      label(info, 286, row, story ? 32 : 27, story ? '#fff' : green, 734);
      title(story ? 1281 : 805, story ? 57 : 40, story ? '#fff' : '#182c22');
      label(data.price, 60, story ? 1452 : 909, story ? 80 : 56, story ? gold : '#b92028', 960, 'left', 800);
      if (data.discount > 0 && data.originalPrice) {
        label(`Giá gốc ${data.originalPrice}  •  -${data.discount}%`, 60, story ? 1510 : 932, story ? 30 : 21, story ? '#e5f0ea' : '#764c08', 900, 'left', 600);
      }
      label(data.contact, 60, story ? 1597 : 1003, story ? 48 : 38, story ? '#fff' : gold, 820, 'left', 800);
      label(data.link, 60, story ? 1663 : 1052, story ? 25 : 23, '#fff', 820, 'left', 500);
      if (showQr) {
        if (story) drawQrOverlay(ctx, data.link, 862, 1528, 156);
        else drawQrOverlay(ctx, data.link, 932, 954, 108);
      }
    }
    return canvas;
  }

  function png(canvas) {
    return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG')), 'image/png'));
  }

  async function openShareCardModal({ listing, S, openModal, showToast }) {
    const ic = window.CCMB_ICONS.icon;
    const contact = S.getState().settings.contact;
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
    const warning = document.getElementById('sc-warning');
    const download = document.getElementById('sc-dl-btn');
    const qrToggle = document.getElementById('sc-qr-toggle');
    const buttons = document.querySelectorAll('[data-sc-template]');
    const cover = listing.images?.[0];
    let template = 'square', image, version = 0, url;
    function release() {
      if (url) URL.revokeObjectURL(url);
      url = null;
    }
    // The shared shell clears/replaces modal contents on close or navigation.
    const observer = new MutationObserver(() => {
      if (!wrap.isConnected) { release(); observer.disconnect(); }
    });
    observer.observe(wrap.closest('.modal'), { childList: true });
    function warn(text) {
      warning.hidden = false;
      warning.textContent = text;
    }
    async function render() {
      const current = ++version;
      release();
      download.removeAttribute('href');
      download.setAttribute('aria-disabled', 'true');
      download.textContent = 'Đang tạo PNG…';
      try {
        const canvas = draw(template, data, image, Boolean(qrToggle?.checked));
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', `Ảnh xem trước: ${data.title}, ${data.price}`);
        wrap.replaceChildren(canvas);
        const blob = await png(canvas);
        if (current !== version || !wrap.isConnected) return;
        url = URL.createObjectURL(blob);
        download.href = url;
        download.download = `chimcanhmienbac-${listing.code || 'tin'}-${template}.png`;
        download.removeAttribute('aria-disabled');
        download.textContent = `Tải PNG · ${canvas.width} × ${canvas.height}`;
      } catch {
        if (current !== version || !wrap.isConnected) return;
        if (image) {
          // Never reuse a possibly tainted canvas.
          image = null;
          warn('Không thể xuất ảnh gốc (CORS). Đang dùng mẫu chữ không có ảnh.');
          return render();
        }
        wrap.textContent = 'Không tạo được ảnh xem trước.';
        download.textContent = 'Không thể tải PNG';
        warn('Trình duyệt không thể xuất PNG. Vui lòng thử lại trên trình duyệt khác.');
      }
    }
    buttons.forEach(btn => btn.addEventListener('click', () => {
      if (template === btn.dataset.scTemplate) return;
      template = btn.dataset.scTemplate;
      buttons.forEach(el => el.setAttribute('aria-pressed', String(el === btn)));
      if (image !== undefined) render();
    }));
    qrToggle?.addEventListener('change', () => { if (image !== undefined) render(); });
    download.addEventListener('click', () => { if (url) showToast('Đang tải ảnh PNG…', 'success'); });
    image = await loadCover(cover);
    if (!wrap.isConnected) return;
    if (!image) warn(cover ? 'Không tải được ảnh gốc (lỗi mạng hoặc CORS). Mẫu tải về chỉ có chữ và biểu trưng.' : 'Tin chưa có ảnh. Mẫu tải về chỉ có chữ và biểu trưng.');
    await render();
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
    const count = Math.min(4, Math.max(2, items.length));
    const padX = 48, gap = 28, topY = 204, bottomH = 152;
    const gridH = h - topY - bottomH;
    const cols = count === 2 ? 1 : 2;
    const rows = count <= 2 ? 2 : 2;
    const cardW = (w - padX * 2 - gap * (cols - 1)) / cols;
    const cardH = (gridH - gap * (rows - 1)) / rows;

    for (let i = 0; i < count; i++) {
      const it = items[i];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = padX + col * (cardW + gap);
      const y = topY + row * (cardH + gap);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#dcd7c7';
      ctx.lineWidth = 2;
      ctx.fillRect(x, y, cardW, cardH);
      ctx.strokeRect(x, y, cardW, cardH);

      const imgH = Math.round(cardH * (count === 2 ? 0.66 : 0.62));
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
      const meta = [it.species?.name || it.accessory_categories?.name || '', it.code || ''].filter(Boolean).join(' • ');
      ctx.fillStyle = '#48594f';
      ctx.font = `600 ${count === 2 ? 22 : 19}px ${font}`;
      ctx.fillText(meta || 'Tuyển chọn', x + 20, bodyY + 34, cardW - 40);

      ctx.fillStyle = '#18211c';
      ctx.font = `800 ${count === 2 ? 32 : 25}px ${font}`;
      ctx.fillText(String(it.title || '').slice(0, 44), x + 20, bodyY + (count === 2 ? 78 : 70), cardW - 40);

      ctx.fillStyle = '#b92028';
      ctx.font = `800 ${count === 2 ? 40 : 32}px ${font}`;
      ctx.fillText(it.priceLabel, x + 20, bodyY + (count === 2 ? 128 : 114), cardW - 40);

      if (disc > 0 && it.origLabel) {
        ctx.fillStyle = '#6f4906';
        ctx.font = `600 18px ${font}`;
        ctx.fillText(`Giá gốc ${it.origLabel}`, x + 20, bodyY + (count === 2 ? 156 : 142), cardW - 40);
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
    const rows = (Array.isArray(listings) ? listings : []).slice(0, 4);
    if (rows.length < 2) {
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

    const wrap = document.getElementById('sc-batch-wrap');
    const warnEl = document.getElementById('sc-batch-warn');
    const dl = document.getElementById('sc-batch-dl');
    const qrCheck = document.getElementById('sc-batch-qr');
    let url;
    const release = () => { if (url) URL.revokeObjectURL(url); url = null; };
    const observer = new MutationObserver(() => { if (!wrap.isConnected) { release(); observer.disconnect(); } });
    observer.observe(wrap.closest('.modal'), { childList: true });

    let imgs = await Promise.all(items.map((it) => loadCover(it.images?.[0])));
    if (!wrap.isConnected) return;
    if (imgs.some((im, i) => items[i].images?.[0] && !im)) {
      warnEl.hidden = false;
      warnEl.textContent = 'Một số ảnh không tải được (CORS/mạng). Các ô đó dùng nền thương hiệu.';
    }
    const renderBatch = async () => {
      release();
      try {
        const canvas = drawBatch(items, imgs, contact, Boolean(qrCheck?.checked));
        wrap.replaceChildren(canvas);
        const blob = await png(canvas);
        if (!wrap.isConnected) return;
        url = URL.createObjectURL(blob);
        dl.href = url;
        dl.download = `chimcanhmienbac-poster-lo-${items.length}-tin.png`;
        dl.removeAttribute('aria-disabled');
        dl.textContent = 'Tải PNG · 1080 × 1350';
      } catch {
        imgs = items.map(() => null);
        const canvas = drawBatch(items, imgs, contact, Boolean(qrCheck?.checked));
        wrap.replaceChildren(canvas);
        const blob = await png(canvas);
        url = URL.createObjectURL(blob);
        dl.href = url;
        dl.download = `chimcanhmienbac-poster-lo-${items.length}-tin.png`;
        dl.removeAttribute('aria-disabled');
        dl.textContent = 'Tải PNG · 1080 × 1350';
        warnEl.hidden = false;
        warnEl.textContent = 'Ảnh gốc bị chặn CORS nên đã xuất Poster nền thương hiệu.';
      }
    };
    qrCheck?.addEventListener('change', renderBatch);
    dl.addEventListener('click', () => { if (url) showToast('Đang tải Poster Lô Chim…', 'success'); });
    await renderBatch();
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
    ctx.fillText(d.species || 'Chim cảnh tuyển chọn', 354, 344, 640);
    ctx.fillStyle = '#18211c';
    ctx.font = `800 32px ${font}`;
    ctx.fillText(String(d.title || '').slice(0, 38), 354, 392, 640);
    ctx.fillStyle = '#b92028';
    ctx.font = `800 38px ${font}`;
    ctx.fillText(`Giá bán: ${d.priceText}`, 354, 454, 640);
    if (d.customerName) {
      ctx.fillStyle = green;
      ctx.font = `600 23px ${font}`;
      ctx.fillText(`Khách hàng: ${d.customerName}`, 354, 496, 640);
    }

    // Detail table
    const fmt = (n) => Number.isFinite(n) && n >= 0 ? `${Math.round(n).toLocaleString('vi-VN')} đ` : '—';
    const rows = [
      ['Tiền cọc đã nhận', fmt(d.deposit)],
      ['Số tiền còn lại khi nhận', d.remaining !== null ? fmt(d.remaining) : 'Theo thỏa thuận'],
      ['Tuyến xe / Nhà xe', d.route || 'Xác nhận trực tiếp qua Zalo'],
      ['Ngày dự kiến gửi', d.shipDate || 'Xác nhận theo chuyến'],
      ['Ghi chú đóng lồng / kiểm tra', d.note || 'Quay video liền mạch khi mở lồng']
    ];
    let y = 556;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#dcd7c7';
    ctx.lineWidth = 2;
    ctx.fillRect(76, y, w - 152, rows.length * 88);
    ctx.strokeRect(76, y, w - 152, rows.length * 88);
    rows.forEach(([k, v], i) => {
      const ry = y + i * 88;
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
      ctx.fillText(k, 102, ry + 52, 360);
      ctx.textAlign = 'right';
      ctx.fillStyle = i === 1 && d.remaining > 0 ? '#b92028' : '#18211c';
      ctx.font = `800 ${i <= 1 ? 28 : 24}px ${font}`;
      ctx.fillText(String(v), w - 102, ry + 52, 480);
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
    const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const contact = S.getState().settings.contact || {};
    const priceNum = Number(listing.price) || 0;
    const today = new Date().toISOString().slice(0, 10);
    openModal(`
      <div class="modal-head"><h3>Phiếu Xác Nhận Cọc / Gửi Chim</h3>
        <button class="icon-btn" type="button" data-close-modal aria-label="Đóng">${ic('x', 18)}</button>
      </div>
      <div class="sc-layout">
        <div id="ds-preview-wrap" aria-live="polite"><span class="text-muted">Đang dựng phiếu…</span></div>
        <form id="ds-form" class="sc-controls" style="gap:8px;">
          <div class="field"><label>Trạng thái</label>
            <select class="select" name="status">
              <option value="Đã cọc">Đã cọc</option>
              <option value="Xác nhận gửi xe">Xác nhận gửi xe</option>
              <option value="Đã giao">Đã giao</option>
            </select>
          </div>
          <div class="field"><label>Tên khách (tùy chọn — không lưu DB)</label><input class="input" name="customerName" placeholder="VD: Anh Hùng (Hải Phòng)" /></div>
          <div class="field"><label>Tiền cọc (VNĐ)</label><input class="input tabular" type="number" min="0" step="10000" name="deposit" value="${priceNum ? Math.round(priceNum * 0.3 / 10000) * 10000 : 0}" /></div>
          <div class="field"><label>Tuyến xe / Nhà xe</label><input class="input" name="route" placeholder="VD: Hà Nội → Hải Phòng (Nhà xe ...)" /></div>
          <div class="field"><label>Ngày dự kiến gửi</label><input class="input" type="date" name="shipDate" value="${today}" /></div>
          <div class="field"><label>Ghi chú đóng lồng &amp; mở kiểm tra</label><input class="input" name="note" value="Quay video liền mạch khi mở lồng" /></div>
          <a id="ds-dl-btn" class="btn btn-primary btn-lg" aria-disabled="true">Tải PNG · 1080 × 1350</a>
        </form>
      </div>`, 'modal-studio');

    const wrap = document.getElementById('ds-preview-wrap');
    const form = document.getElementById('ds-form');
    const dl = document.getElementById('ds-dl-btn');
    let url;
    const release = () => { if (url) URL.revokeObjectURL(url); url = null; };
    const obs = new MutationObserver(() => { if (!wrap.isConnected) { release(); obs.disconnect(); } });
    obs.observe(wrap.closest('.modal'), { childList: true });

    let img = await loadCover(listing.images?.[0]);
    if (!wrap.isConnected) return;

    const renderSlip = async () => {
      release();
      const fd = new FormData(form);
      const deposit = Math.max(0, Number(fd.get('deposit')) || 0);
      const remaining = priceNum > 0 ? Math.max(0, priceNum - deposit) : null;
      const data = {
        status: String(fd.get('status') || 'Đã cọc'),
        code: listing.code || listing.id?.slice(0, 6) || '',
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
      try {
        const canvas = drawDepositSlip(data, img, contact);
        wrap.replaceChildren(canvas);
        const blob = await png(canvas);
        if (!wrap.isConnected) return;
        url = URL.createObjectURL(blob);
        dl.href = url;
        dl.download = `phieu-coc-${data.code || 'tin'}.png`;
        dl.removeAttribute('aria-disabled');
      } catch {
        img = null;
        const canvas = drawDepositSlip(data, null, contact);
        wrap.replaceChildren(canvas);
        const blob = await png(canvas);
        url = URL.createObjectURL(blob);
        dl.href = url;
        dl.download = `phieu-coc-${data.code || 'tin'}.png`;
        dl.removeAttribute('aria-disabled');
      }
    };
    form.addEventListener('input', renderSlip);
    form.addEventListener('change', renderSlip);
    dl.addEventListener('click', () => { if (url) showToast('Đang tải Phiếu Xác Nhận…', 'success'); });
    await renderSlip();
  }

  window.CCMBShareCard = { openShareCardModal, openBatch, openDepositSlip };
})();
