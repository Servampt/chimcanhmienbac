// =========================================================
// chimcanhmienbac — Feature: Xuất ảnh đăng Zalo / Facebook
// Vẽ trực tiếp ảnh PNG 1080×1080 trên trình duyệt (Canvas).
// Gồm: logo shop, ảnh chim, mã tin, tiêu đề, giá, khu vực,
// trạng thái và thông tin Zalo Ms Phượng (0985290542).
// =========================================================

(function () {
  function ic(name, size = 16) {
    return window.CCMB_ICONS ? window.CCMB_ICONS.icon(name, size) : '';
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function loadImage(src) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 2) {
    const words = String(text || '').split(/\s+/);
    let line = '';
    let lines = [];
    for (let i = 0; i < words.length; i++) {
      const test = line ? `${line} ${words[i]}` : words[i];
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = words[i];
        if (lines.length === maxLines - 1) break;
      } else {
        line = test;
      }
    }
    if (lines.length < maxLines && line) {
      const remaining = words.slice(lines.join(' ').split(/\s+/).filter(Boolean).length).join(' ');
      let last = remaining || line;
      while (ctx.measureText(last).width > maxWidth && last.length > 3) {
        last = last.slice(0, -1);
      }
      if (last !== remaining && remaining) last = `${last.slice(0, -2)}…`;
      lines.push(last);
    }
    lines.forEach((ln, idx) => ctx.fillText(ln, x, y + idx * lineHeight));
    return lines.length;
  }

  async function renderCardDataUrl(listing, state) {
    const W = 1080;
    const H = 1080;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Background
    ctx.fillStyle = '#f6f7f4';
    ctx.fillRect(0, 0, W, H);

    // Header bar
    const grad = ctx.createLinearGradient(0, 0, W, 118);
    grad.addColorStop(0, '#16442d');
    grad.addColorStop(1, '#246b48');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, 118);

    // Bird emblem badge
    ctx.fillStyle = '#0f3321';
    roundRect(ctx, 44, 24, 70, 70, 16);
    ctx.fill();
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.ellipse(79, 60, 20, 14, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(98, 55);
    ctx.lineTo(107, 58);
    ctx.lineTo(98, 62);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#16211b';
    ctx.beginPath();
    ctx.arc(88, 55, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Brand text
    const brandName = state.settings?.brand?.name || 'chimcanhmienbac';
    ctx.fillStyle = '#fde047';
    ctx.font = '700 20px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
    ctx.fillText('CHIM CẢNH MIỀN BẮC', 132, 50);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 34px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
    ctx.fillText(brandName, 132, 86);

    // Listing code pill
    const codeText = listing.code || 'TIN MỚI';
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    roundRect(ctx, W - 260, 34, 216, 50, 25);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.font = '700 24px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(codeText, W - 152, 68);
    ctx.textAlign = 'left';

    // Photo frame
    const imgX = 44, imgY = 144, imgW = W - 88, imgH = 520;
    ctx.save();
    roundRect(ctx, imgX, imgY, imgW, imgH, 24);
    ctx.clip();
    ctx.fillStyle = '#e6eee8';
    ctx.fillRect(imgX, imgY, imgW, imgH);

    const coverUrl = Array.isArray(listing.images) ? listing.images[0] : '';
    const img = await loadImage(coverUrl);
    if (img) {
      // Cover crop
      const scale = Math.max(imgW / img.width, imgH / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, imgX + (imgW - dw) / 2, imgY + (imgH - dh) / 2, dw, dh);
    } else {
      ctx.fillStyle = '#5f7a6b';
      ctx.font = '700 34px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Hình ảnh thực tế xem qua Zalo', W / 2, imgY + imgH / 2);
      ctx.textAlign = 'left';
    }
    ctx.restore();

    // Status pill over photo
    if (listing.status === 'RESERVED' || listing.status === 'SOLD') {
      const label = listing.status === 'SOLD' ? 'ĐÃ BÁN' : 'ĐÃ CỌC / ĐANG GIỮ';
      ctx.fillStyle = listing.status === 'SOLD' ? 'rgba(201,33,39,0.92)' : 'rgba(217,119,6,0.94)';
      roundRect(ctx, imgX + 20, imgY + 20, listing.status === 'SOLD' ? 160 : 280, 50, 25);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '800 24px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, imgX + 20 + (listing.status === 'SOLD' ? 80 : 140), imgY + 54);
      ctx.textAlign = 'left';
    } else if (listing.video_url) {
      ctx.fillStyle = 'rgba(20,26,22,0.82)';
      roundRect(ctx, imgX + 20, imgY + 20, 210, 44, 22);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '700 20px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
      ctx.fillText('▶ Có video hót thật', imgX + 38, imgY + 49);
    }

    // Info card
    ctx.fillStyle = '#ffffff';
    roundRect(ctx, 44, 686, W - 88, 212, 24);
    ctx.fill();
    ctx.strokeStyle = '#e2e7e0';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Title
    ctx.fillStyle = '#18211c';
    ctx.font = '800 34px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
    wrapText(ctx, listing.title || 'Chim cảnh Miền Bắc', 76, 738, W - 152, 42, 2);

    // Price
    const priceStr = window.CCMBStore.formatVND(listing.price, listing.price_negotiable);
    ctx.fillStyle = '#c92127';
    ctx.font = '800 44px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
    ctx.fillText(priceStr, 76, 836);

    // Meta line
    const spName = listing.species?.name || listing.accessory_categories?.name || '';
    const loc = [listing.district, listing.province].filter(Boolean).join(', ');
    const meta = [spName, listing.bird_traits, loc].filter(Boolean).join('  •  ');
    ctx.fillStyle = '#4f5e56';
    ctx.font = '600 22px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
    wrapText(ctx, meta || 'Xem chim trực tiếp hoặc gửi xe khách Miền Bắc', 76, 874, W - 152, 28, 1);

    // Footer contact CTA
    ctx.fillStyle = '#16442d';
    roundRect(ctx, 44, 922, W - 88, 118, 24);
    ctx.fill();

    const c = state.settings?.contact || {};
    const contactName = c.contact_name || 'Ms Phượng';
    const rawPhone = String(listing.contact_phone || c.hotline || '0985290542').trim();
    const cleanDigits = rawPhone.replace(/\D+/g, '');
    const displayPhone = cleanDigits.length === 10
      ? `${cleanDigits.slice(0, 4)} ${cleanDigits.slice(4, 7)} ${cleanDigits.slice(7)}`
      : rawPhone;

    ctx.fillStyle = '#fde047';
    ctx.font = '700 20px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
    ctx.fillText(`LIÊN HỆ ZALO CHỐT ĐƠN — ${contactName.toUpperCase()}`, 76, 964);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 44px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
    ctx.fillText(displayPhone, 76, 1015);

    ctx.fillStyle = '#0068ff';
    roundRect(ctx, W - 300, 950, 224, 62, 31);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 25px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Chat Zalo ngay', W - 188, 990);
    ctx.textAlign = 'left';

    try {
      return canvas.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  async function openShareCardModal({ listing, S, openModal, showToast }) {
    openModal(`
      <div class="modal-head">
        <h3 class="inline-icon-btn">${ic('camera', 18)} Xuất ảnh đăng Zalo / Facebook</h3>
        <button class="icon-btn" type="button" data-close-modal aria-label="Đóng">${ic('x', 18)}</button>
      </div>
      <div id="sc-preview-wrap" style="text-align:center;padding:18px 0;">
        <p class="text-muted">Đang tạo ảnh thẻ tin chất lượng cao (1080×1080)...</p>
      </div>
    `);
    const dataUrl = await renderCardDataUrl(listing, S.getState());
    const wrap = document.getElementById('sc-preview-wrap');
    if (!wrap) return;
    if (!dataUrl) {
      wrap.innerHTML = `<p class="text-muted">Không xuất được ảnh do ảnh gốc chặn CORS. Bạn hãy dùng ảnh tải trực tiếp lên Supabase để xuất PNG.</p>`;
      return;
    }
    const fileName = `chimcanhmienbac-${(listing.code || 'tin').toLowerCase()}.png`;
    wrap.innerHTML = `
      <img src="${dataUrl}" alt="Ảnh đăng Zalo/FB" style="width:100%;max-width:420px;margin:0 auto;border-radius:14px;border:1px solid var(--border);box-shadow:var(--shadow-card);" />
      <div class="flex-gap mt-3" style="justify-content:center;">
        <a href="${dataUrl}" download="${esc(fileName)}" class="btn btn-primary btn-lg" id="sc-dl-btn">${ic('upload', 16)} Tải ảnh PNG (1080×1080)</a>
      </div>
      <small class="text-muted" style="display:block;margin-top:8px;">Tải về xong có thể gửi thẳng vào Zalo, nhóm Facebook hoặc đăng Story.</small>
    `;
    document.getElementById('sc-dl-btn')?.addEventListener('click', () => {
      showToast('Đã tải ảnh đăng Zalo / Facebook!', 'success');
    });
  }

  window.CCMBShareCard = { openShareCardModal };
})();
