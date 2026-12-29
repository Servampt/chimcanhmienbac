// Cards, media and delegated actions shared by all public views.
window.CCMB_Cards = function ({ S, LBL, esc, ic, showToast, openModal, closeModal, openAuthModal, openConfirmModal, copyText, render }) {
  const util = window.CCMBUtil;

  function buildInquiryMessage(l) {
    const st = S.getState();
    const contactName = st.settings.contact.contact_name || 'Ms Phượng';
    const url = `${location.origin}/share?id=${encodeURIComponent(l.id)}`;
    return `Chào ${contactName}, mình quan tâm tin [${l.code || l.id.slice(0, 6)}] - ${l.title} (${S.formatVND(l.price, l.price_negotiable)}) - Link: ${url}`;
  }

  function extractTraitChips(l) {
    if (l.item_type !== 'BIRD') return [];
    const chips = [];
    if (l.bird_traits) {
      String(l.bird_traits).split(/[,;•/|]+/).map((s) => s.trim()).filter(Boolean).forEach((t) => {
        if (chips.length < 2 && t.length <= 20) chips.push(t);
      });
    }
    if (chips.length < 2 && l.gender && l.gender !== 'UNKNOWN' && LBL.gender[l.gender]) {
      chips.push(LBL.gender[l.gender]);
    }
    if (chips.length < 2 && l.age_group && l.age_group !== 'NA') {
      const shortAge = { CHICK: 'Chim non', ADULT: 'Trên 3 tháng', BOI: 'Chim bổi', THUAN: 'Thuần' }[l.age_group];
      if (shortAge && !chips.some((c) => c.toLowerCase().includes(shortAge.toLowerCase()))) chips.push(shortAge);
    }
    return chips.slice(0, 2);
  }

  function renderVideoMarkup(url, autoplay = false) {
    const info = util.video(url);
    if (info?.type === 'tiktok') return `<div class="video-embed-wrap"><iframe title="Video TikTok" allowfullscreen loading="lazy" src="https://www.tiktok.com/player/v1/${esc(info.id)}"></iframe></div>`;
    if (info?.type === 'youtube') {
      return `<div class="video-embed-wrap"><iframe src="https://www.youtube.com/embed/${esc(info.id)}?rel=0${autoplay ? '&autoplay=1' : ''}" allow="autoplay; encrypted-media; fullscreen" allowfullscreen loading="lazy" title="Video chim"></iframe></div>`;
    }
    if (info?.type === 'file') {
      return `<div class="video-embed-wrap"><video src="${esc(info.url)}" controls ${autoplay ? 'autoplay' : ''} playsinline preload="metadata"></video></div>`;
    }
    const u = util.absoluteUrl(url);
    if (u) {
      return `<div class="card-panel mt-2" style="text-align:center;"><p class="text-muted mt-0 mb-2">Video đang lưu trên nền tảng ngoài (TikTok / Facebook).</p><a href="${esc(u)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary">${ic('play', 15)} Mở xem video thực tế</a></div>`;
    }
    return '';
  }

  function openQuickVideoModal(listingId) {
    const st = S.getState();
    const l = st.listings.find((x) => x.id === listingId) || st.myListings.find((x) => x.id === listingId);
    if (!l || !l.video_url) return;
    const contactName = st.settings.contact.contact_name || 'Ms Phượng';
    const zaloHref = util.zaloUrl(st.settings.contact);
    const msg = buildInquiryMessage(l);

    openModal(`
      <div class="modal-head">
        <h3 style="display:flex;align-items:center;gap:7px;">${ic('video', 18)} Video thực tế — ${esc(l.title.slice(0, 46))}</h3>
        <button class="icon-btn" type="button" data-close-modal aria-label="Đóng">${ic('x', 18)}</button>
      </div>
      ${renderVideoMarkup(l.video_url, true)}
      <div class="flex-between mt-3" style="gap:10px;">
        <div>
          <strong class="tabular" style="font-size:1.15rem;color:var(--price);">${esc(S.formatVND(l.price, l.price_negotiable))}</strong>
          <div class="text-muted" style="font-size:0.8rem;">${esc([l.district || l.province, l.code].filter(Boolean).join(' • '))}</div>
        </div>
        <div class="flex-gap">
          <a href="#/tin/${esc(l.id)}" class="btn btn-outline btn-sm" data-close-modal>Xem chi tiết</a>
          ${zaloHref ? `<a href="${esc(zaloHref)}" target="_blank" rel="noopener noreferrer" class="btn btn-zalo" id="qv-zalo-btn">${ic('zalo', 17)} Chat Zalo chốt con này</a>` : ''}
        </div>
      </div>
    `, 'modal-video');
    document.getElementById('qv-zalo-btn')?.addEventListener('click', () => {
      S.trackContactClick(l.id, 'zalo');
      copyText(msg, `Đã sao chép mã tin gửi ${contactName}!`);
    });
  }

  function renderCard(l, mode = 'grid', priority = false) {
    const st = S.getState();
    const isFav = st.favorites.has(l.id);
    const isAdminEdit = st.user?.role === 'ADMIN' && st.inlineEdit;
    const imgs = Array.isArray(l.images) ? l.images : [];
    const shop = l.seller_type === 'SHOP';
    const id = esc(l.id);
    const coverSrc = util.image(imgs[0]);
    const extraPrice = util.priceExtra(l);
    const traits = extractTraitChips(l);
    const tag = l.status === 'RESERVED' ? 'Đã cọc' : l.status === 'SOLD' ? 'Đã bán' : '';
    const area = [l.district, l.province].filter(Boolean).join(', ');
    return `<article class="lcard ${mode === 'list' ? 'list' : 'grid'}">
      <div class="lcard-media">
        <a href="#/tin/${id}" aria-label="${esc(l.title)}">
          ${coverSrc ? `<img class="img-fade" alt="${esc(l.title)}" src="${esc(coverSrc)}" decoding="async" ${priority ? 'fetchpriority="high"' : 'loading="lazy"'}/>` : `<div class="media-placeholder">${ic(l.item_type === 'ACCESSORY' ? 'cage' : 'bird',40)}</div>`}
        </a>
        ${tag ? `<span class="stock-flag ${l.status === 'SOLD' ? 'sold' : ''}">${tag}</span>` : l.is_pinned ? `<span class="stock-flag featured">${ic('star',12)} Nổi bật</span>` : ''}
        <button type="button" class="fav-btn ${isFav ? 'active' : ''}" data-fav-id="${id}" aria-label="Lưu yêu thích" aria-pressed="${isFav}">${ic(isFav ? 'heartFilled' : 'heart',18)}</button>
        ${util.absoluteUrl(l.video_url) || util.video(l.video_url) ? `<button class="video-pill-btn" data-quick-video="${id}">${ic('play',12)} Video${l.item_type==='BIRD'?' hót':''}</button>` : ''}
        ${imgs.length > 1 ? `<span class="photo-qty">${ic('camera',13)} ${imgs.length}</span>` : ''}
      </div>
      <div class="lcard-body">
        <div class="card-origin">${shop ? ic('shieldCheck',15)+' Shop chính chủ' : esc(l.profiles?.full_name || 'Thành viên')}<time>${esc(S.timeAgo(l.created_at))}</time></div>
        <a class="lcard-title" href="#/tin/${id}">${esc(l.title)}</a>
        <div class="card-cost"><div class="price-stack"><strong class="lcard-price tabular">${esc(S.formatVND(l.price, l.price_negotiable))}</strong>${extraPrice}</div>${window.CCMB_Compare.button(l)}</div>
        ${traits.length ? `<div class="trait-chips">${traits.map(t=>`<span>${esc(t)}</span>`).join('')}</div>` : ''}
        <div class="lcard-loc">${ic('mapPin',14)} <span>${esc(area || 'Miền Bắc')}</span></div>
            ${isAdminEdit ? `
              <div class="admin-inline-bar">
                <div class="admin-status-pills" role="group" aria-label="Đổi trạng thái nhanh">
                  <button type="button" class="admin-status-pill ${l.status === 'APPROVED' ? 'is-active is-ok' : ''}" data-adm-status="${esc(l.id)}" data-next-status="APPROVED" ${l.status === 'APPROVED' ? 'disabled aria-pressed="true"' : 'aria-pressed="false"'}>Còn hàng</button>
                  <button type="button" class="admin-status-pill ${l.status === 'RESERVED' ? 'is-active is-warn' : ''}" data-adm-status="${esc(l.id)}" data-next-status="RESERVED" ${l.status === 'RESERVED' ? 'disabled aria-pressed="true"' : 'aria-pressed="false"'}>Đã cọc</button>
                  <button type="button" class="admin-status-pill ${l.status === 'SOLD' ? 'is-active is-muted' : ''}" data-adm-status="${esc(l.id)}" data-next-status="SOLD" ${l.status === 'SOLD' ? 'disabled aria-pressed="true"' : 'aria-pressed="false"'}>Đã bán</button>
                </div>
                <button type="button" class="btn btn-sm btn-outline" data-adm-price="${esc(l.id)}">${ic('edit', 13)} Giá</button>
                <button type="button" class="btn btn-sm btn-outline" data-adm-slip="${esc(l.id)}">${ic('shieldCheck', 13)} Phiếu cọc</button>
                <button type="button" class="btn btn-sm btn-outline" data-adm-edit="${esc(l.id)}">${ic('edit', 13)} Sửa</button>
                <button type="button" class="btn btn-sm btn-outline" data-adm-clone="${esc(l.id)}">${ic('copy', 13)} Nhân bản</button>
                <button type="button" class="btn btn-sm btn-outline" data-adm-pin="${esc(l.id)}" data-pinned="${l.is_pinned ? '1' : '0'}">${ic('pin', 13)} ${l.is_pinned ? 'Bỏ ghim' : 'Ghim'}</button>
                <button type="button" class="btn btn-sm btn-outline" data-adm-hide="${esc(l.id)}" data-status="${esc(l.status)}">${ic(l.status === 'HIDDEN' ? 'eye' : 'eyeOff', 13)} ${l.status === 'HIDDEN' ? 'Hiện' : 'Ẩn'}</button>
                <button type="button" class="btn btn-sm btn-danger" data-adm-del="${esc(l.id)}" data-title="${esc(l.title)}">${ic('trash', 13)} Xóa</button>
              </div>
            ` : ''}
      </div>
    </article>`;
  }

  function bindImageStates(scope) {
    scope.querySelectorAll('img.img-fade').forEach(img => {
      if (img.complete && img.naturalWidth) img.classList.add('is-loaded');
      else img.addEventListener('load', () => img.classList.add('is-loaded'), { once: true });
    });
  }

  function bindCardActions(scope) {
    bindImageStates(scope);
    window.CCMBInlineEdit.bindCardAdminActions(scope, { S, openModal, closeModal, openConfirmModal, showToast, rerender: render });
  }

  // One listener also covers pagination and duplicate cards in the featured rail.
  document.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-fav-id], [data-quick-video], [data-copy-num]');
    if (!btn) return;
    if (btn.dataset.quickVideo) return openQuickVideoModal(btn.dataset.quickVideo);
    if (btn.dataset.copyNum) return copyText(btn.dataset.copyNum, 'Đã sao chép số điện thoại');
    const id = btn.dataset.favId;
    btn.disabled = true;
    const res = await S.toggleFavorite(id);
    btn.disabled = false;
    if (!res.ok) {
      showToast(res.message, 'error');
      if (res.needLogin) openAuthModal('login');
      return;
    }
    document.querySelectorAll('[data-fav-id]').forEach(other => {
      if (other.dataset.favId !== id) return;
      other.classList.toggle('active', res.added);
      other.setAttribute('aria-pressed', String(res.added));
      const caption = other.querySelector('small');
      other.innerHTML = ic(res.added ? 'heartFilled' : 'heart', caption ? 22 : 18);
      if (caption) {
        caption.textContent = res.added ? 'Đã lưu' : 'Lưu';
        other.append(caption);
      }
    });
    if (location.hash === '#/yeu-thich') render();
    showToast(res.added ? 'Đã lưu vào mục Yêu thích.' : 'Đã bỏ lưu.');
  });
  return { renderCard, bindImageStates, bindCardActions, buildInquiryMessage, renderVideoMarkup };
};
