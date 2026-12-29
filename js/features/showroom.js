// Fullscreen Showroom / Slideshow mode for browsing APPROVED listings.
// Supports keyboard navigation, swipe, preload, offline QR & strict focus trap.
(function () {
  'use strict';
  let activeCleanup = null;

  function focusTargets(layer) {
    return [...layer.querySelectorAll('button,a[href],input,select,textarea,[tabindex]')]
      .filter((el) => el.tabIndex >= 0 && !el.disabled && el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
  }

  function pickHighlights(l, LBL) {
    const bp = l.bird_profile && typeof l.bird_profile === 'object' ? l.bird_profile : {};
    const out = [];
    const push = (k, v) => {
      const s = String(v || '').trim();
      if (s && out.length < 3) out.push([k, s]);
    };
    if (l.item_type === 'BIRD') {
      push('Mức độ thuần', bp.tameness);
      push('Nguồn gốc', bp.origin);
      push('Phong cách', bp.style);
      push('Tình trạng lông', bp.plumage);
      push('Chế độ cám', bp.diet);
      if (out.length < 3 && l.age_group && l.age_group !== 'NA') push('Độ tuổi', LBL.ageGroup[l.age_group]);
      if (out.length < 3 && l.gender && l.gender !== 'UNKNOWN') push('Giới tính', LBL.gender[l.gender]);
      if (out.length < 3 && l.bird_traits) push('Đặc điểm', l.bird_traits);
    } else {
      push('Danh mục', l.accessory_categories?.name);
      if (Number.isFinite(Number(l.stock_qty)) && Number(l.stock_qty) > 0) push('Tồn kho', `${l.stock_qty} sản phẩm`);
      push('Khu vực', [l.district, l.province].filter(Boolean).join(', '));
    }
    return out.slice(0, 3);
  }

  function open({ listings, startIndex = 0, S, LBL, ic, esc, copyText, buildInquiryMessage, showToast }) {
    const items = (Array.isArray(listings) ? listings : []).filter((l) => l && l.status === 'APPROVED');
    if (!items.length) {
      showToast?.('Chưa có tin đang bán phù hợp để trình chiếu.', 'info');
      return false;
    }
    activeCleanup?.();

    const util = window.CCMBUtil;
    const contact = S.getState().settings.contact || {};
    const contactName = contact.contact_name || 'Ms Phượng';
    const hotline = contact.hotline || '0985290542';
    const zalo = util.zaloUrl(contact);
    const opener = document.activeElement;
    const prevScrollY = Math.max(0, window.scrollY || 0);
    const hadNoScroll = document.body.classList.contains('no-scroll');
    let idx = Math.max(0, Math.min(startIndex, items.length - 1));
    let touchStart = null;

    const overlay = document.createElement('div');
    overlay.id = 'showroom-overlay';
    overlay.className = 'showroom-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Chế độ trình chiếu');
    overlay.tabIndex = -1;
    overlay.innerHTML = `
      <header class="sr-top">
        <div class="sr-brand"><strong>chimcanhmienbac</strong><span>Showroom</span></div>
        <div class="sr-top-actions">
          <span class="sr-counter tabular" id="sr-counter" aria-live="polite"></span>
          <button type="button" class="sr-icon-btn" id="sr-close" aria-label="Đóng trình chiếu">${ic('x', 20)}</button>
        </div>
      </header>
      <div class="sr-body">
        <div class="sr-stage" id="sr-stage">
          <button type="button" class="sr-nav prev" id="sr-prev" aria-label="Tin trước">${ic('chevronLeft', 24)}</button>
          <div class="sr-media" id="sr-media"></div>
          <button type="button" class="sr-nav next" id="sr-next" aria-label="Tin tiếp theo">${ic('chevronRight', 24)}</button>
        </div>
        <aside class="sr-info" id="sr-info"></aside>
      </div>
    `;
    document.body.appendChild(overlay);
    if (!hadNoScroll) {
      document.body.style.setProperty('--locked-top', `-${prevScrollY}px`);
      document.documentElement.classList.add('no-scroll');
      document.body.classList.add('no-scroll');
    }

    const mediaEl = overlay.querySelector('#sr-media');
    const infoEl = overlay.querySelector('#sr-info');
    const counterEl = overlay.querySelector('#sr-counter');
    const prevBtn = overlay.querySelector('#sr-prev');
    const nextBtn = overlay.querySelector('#sr-next');
    const closeBtn = overlay.querySelector('#sr-close');

    const preload = (i) => {
      if (items.length < 2) return;
      const src = util.image(items[(i + items.length) % items.length]?.images?.[0]);
      if (!src) return;
      const img = new Image();
      img.decoding = 'async';
      img.fetchPriority = 'low';
      img.src = src;
    };

    const renderSlide = () => {
      const l = items[idx];
      const imgSrc = util.image(Array.isArray(l.images) ? l.images[0] : '');
      const disc = util.discount(l);
      const speciesName = l.species?.name || l.accessory_categories?.name || '';
      const highlights = pickHighlights(l, LBL);
      const shareUrl = `${location.origin}/share?id=${encodeURIComponent(l.id)}`;
      const qrSvg = window.CCMBQR?.toSvg
        ? window.CCMBQR.toSvg(shareUrl, { size: 112, fg: '#164733', bg: '#ffffff', margin: 4 })
        : '';

      counterEl.textContent = `${idx + 1} / ${items.length}`;
      prevBtn.hidden = nextBtn.hidden = items.length < 2;
      mediaEl.innerHTML = imgSrc
        ? `<img src="${esc(imgSrc)}" alt="${esc(l.title)}" decoding="async" />`
        : `<div class="sr-placeholder">${ic(l.item_type === 'ACCESSORY' ? 'cage' : 'bird', 64)}<span>Chưa có ảnh</span></div>`;

      infoEl.innerHTML = `
        <div class="sr-meta">
          <span class="sr-code tabular">Mã: ${esc(l.code || l.id.slice(0, 6))}</span>
          ${speciesName ? `<span class="badge badge-shop">${esc(speciesName)}</span>` : ''}
          <span class="badge badge-ok">Đang bán</span>
        </div>
        <h2 class="sr-title">${esc(l.title)}</h2>
        <div class="sr-price-row">
          <strong class="sr-price tabular">${esc(S.formatVND(l.price, l.price_negotiable))}</strong>
          ${disc > 0 ? `<span class="sr-orig tabular"><s>${esc(S.formatVND(l.original_price))}</s> <b>-${disc.toLocaleString('vi-VN')}%</b></span>` : ''}
        </div>
        ${highlights.length ? `<dl class="sr-specs">${highlights.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
        <div class="sr-foot-row">
          ${qrSvg ? `<div class="sr-qr" aria-label="Mã QR mở tin trên điện thoại">${qrSvg}<small>Quét mang về ĐT</small></div>` : ''}
          <div class="sr-actions">
            <a class="btn btn-zalo btn-lg" id="sr-zalo-btn" href="${esc(zalo)}" target="_blank" rel="noopener noreferrer">${ic('zalo', 18)} Zalo ${esc(contactName)} · ${esc(hotline)}</a>
            <a class="btn btn-outline" id="sr-detail-btn" href="#/tin/${encodeURIComponent(l.id)}">Xem chi tiết tin</a>
          </div>
        </div>
      `;

      infoEl.querySelector('#sr-zalo-btn')?.addEventListener('click', () => {
        try { S.trackContactClick?.(l.id, 'zalo')?.catch?.(() => {}); } catch {}
        copyText?.(buildInquiryMessage(l), `Đã copy mã ${l.code || ''} — dán gửi Zalo ${contactName}!`);
      });
      infoEl.querySelector('#sr-detail-btn')?.addEventListener('click', () => close());

      preload(idx + 1);
      preload(idx - 1);
    };

    const step = (delta) => {
      if (items.length < 2) return;
      idx = (idx + delta + items.length) % items.length;
      renderSlide();
    };

    const onKeyDown = (e) => {
      if (e.isComposing) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); step(1); return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); return; }
      if (e.key === 'Tab') {
        const targets = focusTargets(overlay);
        if (!targets.length) { e.preventDefault(); overlay.focus(); return; }
        const cur = targets.indexOf(document.activeElement);
        if (cur < 0 || cur === (e.shiftKey ? 0 : targets.length - 1)) {
          e.preventDefault();
          targets[e.shiftKey ? targets.length - 1 : 0].focus();
        }
      }
    };

    const onHash = () => close();

    const close = () => {
      if (!overlay.isConnected) return;
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('hashchange', onHash);
      overlay.remove();
      if (!hadNoScroll && !document.getElementById('modal-backdrop')?.classList.contains('open') &&
          !document.getElementById('lightbox-backdrop')?.classList.contains('open')) {
        document.documentElement.classList.remove('no-scroll');
        document.body.classList.remove('no-scroll');
        document.body.style.removeProperty('--locked-top');
        window.scrollTo({ top: prevScrollY, behavior: 'instant' });
      }
      if (opener?.isConnected) opener.focus({ preventScroll: true });
      activeCleanup = null;
    };

    activeCleanup = close;
    closeBtn.addEventListener('click', close);
    prevBtn.addEventListener('click', () => step(-1));
    nextBtn.addEventListener('click', () => step(1));
    const stage = overlay.querySelector('#sr-stage');
    stage.addEventListener('touchstart', (e) => {
      touchStart = e.touches.length === 1 ? e.touches[0] : null;
    }, { passive: true });
    stage.addEventListener('touchend', (e) => {
      if (!touchStart) return;
      const dx = e.changedTouches[0].clientX - touchStart.clientX;
      const dy = e.changedTouches[0].clientY - touchStart.clientY;
      touchStart = null;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
    }, { passive: true });
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('hashchange', onHash);

    renderSlide();
    closeBtn.focus({ preventScroll: true });
    return true;
  }

  window.CCMB_Showroom = { open, close: () => activeCleanup?.() };
})();
