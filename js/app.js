// =========================================================
// chimcanhmienbac — Main Application & Hash Router
// Modern Heritage Bird Marketplace • SVG Icons • Quick Video
// Mobile Sticky Buy Bar • Inline Admin CMS • 60fps
// =========================================================

(function () {
  const S = window.CCMBStore;
  const LBL = window.CCMB_LABELS;

  function ic(name, size = 16, cls = '') {
    return window.CCMB_ICONS ? window.CCMB_ICONS.icon(name, size, cls) : '';
  }

  const appEl = document.getElementById('app');
  const modalBackdrop = document.getElementById('modal-backdrop');
  const modalBox = document.getElementById('modal-box');
  const lightboxBackdrop = document.getElementById('lightbox-backdrop');
  const lightboxImg = document.getElementById('lightbox-img');
  const toastContainer = document.getElementById('toast-container');
  const mobileBuyBar = document.getElementById('mobile-buy-bar');
  const scrollTopBtn = document.getElementById('scroll-top-btn');
  const siteHeader = document.getElementById('site-header');

  let feed = {
    q: '',
    item_type: '',
    species_id: '',
    accessory_category_id: '',
    district: '',
    priceRange: '',
    age_group: '',
    gender: '',
    seller_type: '',
    onlyAvailable: false,
    hasVideo: false,
    sort: 'newest',
    viewMode: localStorage.getItem('ccmb_view_mode') || 'list',
    showAllDistricts: false
  };
  const FEED_PAGE_SIZE = 20;
  let feedVisibleCount = FEED_PAGE_SIZE;
  let profileTab = 'my_listings';
  let isComposing = false;
  let searchTimer = null;
  let commentCooldownTimer = null;
  let commentCooldownUntil = Number(localStorage.getItem('ccmb_cm_cd_until') || 0);
  // Lightbox / gallery state
  let lbImages = [];
  let lbIndex = 0;
  let lbTouchX = 0;

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function showToast(msg, type = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    toastContainer.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      setTimeout(() => el.remove(), 220);
    }, 3000);
  }

  function openModal(html, extraClass = '') {
    modalBox.className = extraClass ? `modal ${extraClass}` : 'modal';
    modalBox.innerHTML = html;
    modalBackdrop.classList.add('open');
    document.body.classList.add('no-scroll');
    modalBox.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));
  }

  function closeModal() {
    modalBackdrop.classList.remove('open');
    if (!lightboxBackdrop.classList.contains('open')) document.body.classList.remove('no-scroll');
    setTimeout(() => {
      if (!modalBackdrop.classList.contains('open')) {
        modalBox.innerHTML = '';
        modalBox.className = 'modal';
      }
    }, 160);
  }

  function openConfirmModal({ title, message, confirmLabel = 'Xác nhận', danger = true, onConfirm }) {
    openModal(`
      <div class="modal-head"><h3>${esc(title)}</h3><button class="icon-btn" type="button" data-close-modal aria-label="Đóng">${ic('x', 18)}</button></div>
      <p class="text-muted" style="margin-top:0;">${esc(message)}</p>
      <div class="flex-gap mt-3" style="justify-content:flex-end;">
        <button class="btn btn-outline" type="button" data-close-modal>Hủy</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" type="button" id="ccmb-confirm-ok">${esc(confirmLabel)}</button>
      </div>
    `);
    document.getElementById('ccmb-confirm-ok').addEventListener('click', async (e) => {
      e.currentTarget.disabled = true;
      await onConfirm();
      closeModal();
    });
  }

  function updateLightboxView() {
    if (!lbImages.length) return;
    lightboxImg.src = lbImages[lbIndex];
    const ctr = document.getElementById('lb-counter');
    if (ctr) ctr.textContent = `${lbIndex + 1} / ${lbImages.length}`;
    const prev = document.getElementById('lb-prev');
    const next = document.getElementById('lb-next');
    const showNav = lbImages.length > 1;
    if (prev) prev.style.display = showNav ? 'grid' : 'none';
    if (next) next.style.display = showNav ? 'grid' : 'none';
  }
  function openLightbox(imagesOrSrc, startIdx = 0) {
    lbImages = Array.isArray(imagesOrSrc) ? imagesOrSrc.filter(Boolean) : [imagesOrSrc].filter(Boolean);
    if (!lbImages.length) return;
    lbIndex = Math.max(0, Math.min(startIdx, lbImages.length - 1));
    updateLightboxView();
    lightboxBackdrop.classList.add('open');
    document.body.classList.add('no-scroll');
  }
  function stepLightbox(delta) {
    if (lbImages.length < 2) return;
    lbIndex = (lbIndex + delta + lbImages.length) % lbImages.length;
    updateLightboxView();
  }
  function closeLightbox() {
    lightboxBackdrop.classList.remove('open');
    if (!modalBackdrop.classList.contains('open')) document.body.classList.remove('no-scroll');
  }

  modalBackdrop.addEventListener('click', (e) => { if (e.target === modalBackdrop) closeModal(); });
  lightboxBackdrop.addEventListener('click', (e) => { if (e.target === lightboxBackdrop) closeLightbox(); });
  document.getElementById('lb-close')?.addEventListener('click', (e) => { e.stopPropagation(); closeLightbox(); });
  document.getElementById('lb-prev')?.addEventListener('click', (e) => { e.stopPropagation(); stepLightbox(-1); });
  document.getElementById('lb-next')?.addEventListener('click', (e) => { e.stopPropagation(); stepLightbox(1); });
  lightboxBackdrop.addEventListener('touchstart', (e) => { lbTouchX = e.touches[0]?.clientX || 0; }, { passive: true });
  lightboxBackdrop.addEventListener('touchend', (e) => {
    const dx = (e.changedTouches[0]?.clientX || 0) - lbTouchX;
    if (Math.abs(dx) > 45) stepLightbox(dx < 0 ? 1 : -1);
  }, { passive: true });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeModal(); closeLightbox(); }
    if (lightboxBackdrop.classList.contains('open')) {
      if (e.key === 'ArrowLeft') stepLightbox(-1);
      if (e.key === 'ArrowRight') stepLightbox(1);
    }
  });

  async function copyText(text, label = 'Đã sao chép') {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        showToast(label, 'success');
        return true;
      }
    } catch {}
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      if (ok) { showToast(label, 'success'); return true; }
    } catch {}
    showToast('Không thể sao chép tự động.', 'error');
    return false;
  }

  function syncHeaderHeight() {
    if (!siteHeader) return;
    const h = Math.round(siteHeader.getBoundingClientRect().height);
    if (h > 40) document.documentElement.style.setProperty('--header-h', `${h}px`);
  }
  if (window.ResizeObserver && siteHeader) {
    new ResizeObserver(syncHeaderHeight).observe(siteHeader);
  }
  window.addEventListener('resize', syncHeaderHeight, { passive: true });

  window.addEventListener('scroll', () => {
    if (!scrollTopBtn) return;
    scrollTopBtn.classList.toggle('show', window.scrollY > 500);
  }, { passive: true });
  scrollTopBtn?.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

  function getRoute() {
    const raw = (location.hash || '#/').slice(1);
    const [pathPart, queryPart] = raw.split('?');
    return { path: pathPart || '/', params: new URLSearchParams(queryPart || '') };
  }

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
    const u = String(url || '').trim();
    if (!u) return '';
    const ytMatch = u.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{6,})/);
    if (ytMatch) {
      return `<div class="video-embed-wrap"><iframe src="https://www.youtube.com/embed/${ytMatch[1]}?rel=0${autoplay ? '&autoplay=1' : ''}" allow="autoplay; encrypted-media; fullscreen" allowfullscreen loading="lazy" title="Video chim"></iframe></div>`;
    }
    if (/\.(mp4|webm|mov)(\?|$)/i.test(u)) {
      return `<div class="video-embed-wrap"><video src="${esc(u)}" controls ${autoplay ? 'autoplay' : ''} playsinline preload="metadata"></video></div>`;
    }
    if (/^https?:\/\//i.test(u)) {
      return `<div class="card-panel mt-2" style="text-align:center;"><p class="text-muted mt-0 mb-2">Video đang lưu trên nền tảng ngoài (TikTok / Facebook).</p><a href="${esc(u)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary">${ic('play', 15)} Mở xem video thực tế</a></div>`;
    }
    return '';
  }

  function openQuickVideoModal(listingId) {
    const st = S.getState();
    const l = st.listings.find((x) => x.id === listingId) || st.myListings.find((x) => x.id === listingId);
    if (!l || !l.video_url) return;
    const contactName = st.settings.contact.contact_name || 'Ms Phượng';
    const phone = l.contact_phone || l.profiles?.phone || st.settings.contact.hotline || '0985290542';
    const zaloHref = window.CCMBSocial ? window.CCMBSocial.safeUrl(l.contact_zalo || l.profiles?.zalo || st.settings.contact.zalo_url || phone) : '';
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
    document.getElementById('qv-zalo-btn')?.addEventListener('click', () => copyText(msg, `Đã copy sẵn mã tin gửi ${contactName}!`));
  }

  function wireScrollRail(wrapEl) {
    if (!wrapEl) return;
    const scroller = wrapEl.querySelector('[data-rail-scroll]');
    const prevBtn = wrapEl.querySelector('.rail-arrow.prev');
    const nextBtn = wrapEl.querySelector('.rail-arrow.next');
    if (!scroller) return;

    const update = () => {
      const maxLeft = scroller.scrollWidth - scroller.clientWidth;
      wrapEl.classList.toggle('can-left', scroller.scrollLeft > 6);
      wrapEl.classList.toggle('can-right', maxLeft > 6 && scroller.scrollLeft < maxLeft - 6);
    };
    prevBtn?.addEventListener('click', () => scroller.scrollBy({ left: -240, behavior: 'smooth' }));
    nextBtn?.addEventListener('click', () => scroller.scrollBy({ left: 240, behavior: 'smooth' }));
    scroller.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    requestAnimationFrame(update);
  }

  function updateChrome() {
    const st = S.getState();
    const b = st.settings.brand || {};

    const noticeBar = document.getElementById('top-notice-bar');
    if (b.top_notice) {
      noticeBar.style.display = 'block';
      noticeBar.textContent = b.top_notice;
    } else {
      noticeBar.style.display = 'none';
    }

    document.getElementById('brand-name-el').textContent = b.name || 'chimcanhmienbac';
    document.getElementById('footer-brand-name').textContent = b.name || 'chimcanhmienbac';
    document.getElementById('footer-copy-brand').textContent = b.name || 'chimcanhmienbac';
    document.getElementById('footer-brand-slogan').textContent = b.slogan || '';
    document.getElementById('header-loc-text').textContent = st.selectedProvince || 'Hà Nội';

    const favBadge = document.getElementById('header-fav-badge');
    const favCount = st.favorites.size;
    favBadge.style.display = favCount ? 'grid' : 'none';
    favBadge.textContent = favCount;

    const notiBadge = document.getElementById('header-noti-badge');
    const unread = st.notifications.filter((n) => !n.is_read).length;
    notiBadge.style.display = unread ? 'grid' : 'none';
    notiBadge.textContent = unread;

    const isAdmin = st.user?.role === 'ADMIN';
    document.getElementById('header-admin-link').style.display = isAdmin ? '' : 'none';
    const footerAdminLi = document.getElementById('footer-admin-li');
    if (footerAdminLi) footerAdminLi.style.display = isAdmin ? '' : 'none';

    const inlineBtn = document.getElementById('header-inline-btn');
    inlineBtn.style.display = isAdmin ? '' : 'none';
    inlineBtn.classList.toggle('active', Boolean(isAdmin && st.inlineEdit));

    const authBtn = document.getElementById('header-auth-btn');
    authBtn.textContent = st.user?.id ? (st.user.full_name || 'Tài khoản').slice(0, 14) : 'Đăng nhập';

    const spList = document.getElementById('footer-species-links');
    spList.innerHTML = st.species.filter((s) => s.is_active !== false && s.group_type === 'PRIMARY').slice(0, 6)
      .map((s) => `<li><a href="#/?species=${encodeURIComponent(s.id)}">${esc(s.name)}</a></li>`).join('');

    const cLinks = window.CCMBSocial ? window.CCMBSocial.getContactLinks(st.settings.contact) : [];
    document.getElementById('footer-contact-links').innerHTML = [
      ...cLinks.map((it) => `<a href="${esc(it.href)}" ${it.external ? 'target="_blank" rel="noopener noreferrer"' : ''}>${ic(it.iconName, 15)} ${esc(it.label)}</a>`),
      `<a href="#/lien-he">${ic('mail', 15)} Gửi tin nhắn Admin</a>`
    ].join('');

    const curPath = getRoute().path;
    document.body.classList.toggle('is-detail-page', curPath.startsWith('/tin/'));
    if (!curPath.startsWith('/tin/') && mobileBuyBar) mobileBuyBar.innerHTML = '';

    document.querySelectorAll('.bottom-nav-item').forEach((a) => {
      const r = a.getAttribute('data-route');
      a.classList.toggle('active', r === '/' ? curPath === '/' : curPath.startsWith(r));
    });

    window.CCMBSocial?.renderFloatingMenu?.(S);
    syncHeaderHeight();
  }

  function renderSetupNotice() {
    const st = S.getState();
    if (!st.ready) return '';
    if (!st.live) {
      return `
        <div class="setup-banner mb-2">
          <span class="inline-icon-btn">${ic('alert', 16)} <span>Chưa kết nối project Supabase MỚI của <strong>chimcanhmienbac</strong>. Danh mục hiển thị là khung mẫu — không có tin bán giả.</span></span>
          <button type="button" class="btn btn-sm btn-outline" id="open-sb-setup-btn">Kết nối nhanh</button>
        </div>
      `;
    }
    if (st.error) {
      return `
        <div class="error-banner mb-2">
          <span class="inline-icon-btn">${ic('alert', 16)} <span>${esc(st.error)}</span></span>
          <button type="button" class="btn btn-sm btn-outline" data-retry-load>Thử lại</button>
        </div>
      `;
    }
    return '';
  }

  function openSupabaseConnectModal() {
    const cfg = window.CCMB_SUPABASE_CONFIG || {};
    openModal(`
      <div class="modal-head"><h3>Kết nối project Supabase mới</h3><button class="icon-btn" type="button" data-close-modal aria-label="Đóng">${ic('x', 18)}</button></div>
      <p class="text-muted" style="margin-top:0;font-size:0.86rem;">
        Nhập <strong>Project URL</strong> và <strong>Anon / Publishable Key</strong> từ project Supabase MỚI (tuyệt đối không nhập service_role key).
      </p>
      <form id="sb-cfg-form">
        <div class="field mb-2"><label>SUPABASE_URL</label><input class="input" name="url" value="${esc(cfg.url || '')}" placeholder="https://xxxx.supabase.co" required /></div>
        <div class="field mb-3"><label>SUPABASE_ANON_KEY</label><input class="input" name="key" value="${esc(cfg.key || '')}" placeholder="eyJ... hoặc sb_publishable_..." required /></div>
        <div class="flex-gap">
          <button type="submit" class="btn btn-primary" style="flex:1;">Lưu &amp; tải lại</button>
          <button type="button" class="btn btn-outline" id="sb-clear-btn">Xóa cấu hình</button>
        </div>
      </form>
    `);
    document.getElementById('sb-cfg-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      localStorage.setItem('ccmb_supabase_cfg', JSON.stringify({ url: fd.url.trim(), key: fd.key.trim() }));
      location.reload();
    });
    document.getElementById('sb-clear-btn').addEventListener('click', () => {
      localStorage.removeItem('ccmb_supabase_cfg');
      location.reload();
    });
  }

  function openLocationPicker() {
    const st = S.getState();
    const provinces = [...new Set(st.locations.map((l) => l.province).filter(Boolean))];
    openModal(`
      <div class="modal-head"><h3>Chọn khu vực Miền Bắc</h3><button class="icon-btn" type="button" data-close-modal aria-label="Đóng">${ic('x', 18)}</button></div>
      <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
        <button type="button" class="btn ${st.selectedProvince === 'Tất cả' ? 'btn-primary' : 'btn-outline'}" data-pick-prov="Tất cả">Tất cả Miền Bắc</button>
        ${provinces.map((p) => `<button type="button" class="btn ${st.selectedProvince === p ? 'btn-primary' : 'btn-outline'}" data-pick-prov="${esc(p)}">${esc(p)}</button>`).join('')}
      </div>
    `);
    modalBox.querySelectorAll('[data-pick-prov]').forEach((btn) => {
      btn.addEventListener('click', () => {
        S.setProvince(btn.getAttribute('data-pick-prov'));
        feed.district = '';
        closeModal();
        render();
      });
    });
  }

  function openAuthModal(mode = 'login') {
    const isLogin = mode === 'login';
    openModal(`
      <div class="modal-head">
        <h3>${isLogin ? 'Đăng nhập chimcanhmienbac' : 'Tạo tài khoản mới'}</h3>
        <button class="icon-btn" type="button" data-close-modal aria-label="Đóng">${ic('x', 18)}</button>
      </div>
      <form id="ccmb-auth-form">
        ${!isLogin ? `<div class="field mb-2"><label>Tên hiển thị</label><input class="input" name="fullName" required placeholder="VD: Nguyễn Minh" /></div>` : ''}
        <div class="field mb-2"><label>Email</label><input type="email" class="input" name="email" required placeholder="ban@example.com" /></div>
        <div class="field mb-3"><label>Mật khẩu</label><input type="password" class="input" name="password" minlength="6" required placeholder="Ít nhất 6 ký tự" /></div>
        <button type="submit" class="btn btn-primary" style="width:100%;">${isLogin ? 'Đăng nhập' : 'Đăng ký'}</button>
      </form>
      <div class="mt-3" style="text-align:center;font-size:0.86rem;">
        ${isLogin
          ? 'Chưa có tài khoản? <button type="button" class="link-btn" id="sw-auth">Đăng ký ngay</button>'
          : 'Đã có tài khoản? <button type="button" class="link-btn" id="sw-auth">Đăng nhập</button>'}
      </div>
    `);
    document.getElementById('sw-auth').addEventListener('click', () => openAuthModal(isLogin ? 'signup' : 'login'));
    document.getElementById('ccmb-auth-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('button[type="submit"]');
      btn.disabled = true;
      const fd = new FormData(e.target);
      const res = isLogin
        ? await S.signIn(fd.get('email'), fd.get('password'))
        : await S.signUp(fd.get('email'), fd.get('password'), fd.get('fullName'));
      btn.disabled = false;
      showToast(res.message, res.ok ? 'success' : 'error');
      if (res.ok) { closeModal(); render(); }
    });
  }

  // ---------- Rich Listing Card ----------
  function renderCard(l, mode = 'list') {
    const st = S.getState();
    const isFav = st.favorites.has(l.id);
    const imgs = Array.isArray(l.images) ? l.images : [];
    const cover = imgs[0] || '';
    const isAdminEdit = st.user?.role === 'ADMIN' && st.inlineEdit;
    const spName = l.species?.name || l.accessory_categories?.name || (l.item_type === 'ACCESSORY' ? 'Phụ kiện' : 'Chim cảnh');
    const locStr = [l.district || l.province, l.ward ? `(${l.ward})` : ''].filter(Boolean).join(' ');
    const seller = l.profiles || {};
    const sellerName = l.seller_type === 'SHOP' ? (st.settings.brand.display_name || 'Shop chính chủ') : (seller.full_name || 'Thành viên');
    const avatarLetter = sellerName.slice(0, 1).toUpperCase();
    const traitChips = extractTraitChips(l);

    return `
      <article class="lcard ${mode} ${l.is_pinned ? 'is-pinned' : ''}">
        <div class="lcard-media" data-open-listing="${esc(l.id)}">
          ${cover
            ? `<img src="${esc(cover)}" alt="${esc(l.title)}" class="img-fade" loading="lazy" decoding="async" />`
            : `<div class="media-placeholder">${ic(l.item_type === 'ACCESSORY' ? 'cage' : 'bird', 40)}</div>`}
          <div class="media-badges-top">
            ${l.is_pinned ? `<span class="pin-tag">${ic('star', 11)} Nổi bật</span>` : ''}
            ${l.video_url ? `<button type="button" class="video-pill-btn" data-quick-video="${esc(l.id)}" aria-label="Xem nhanh video">${ic('play', 10)} Video hót</button>` : ''}
          </div>
          ${l.status === 'SOLD' ? '<div class="sold-overlay">ĐÃ BÁN</div>' : l.status === 'RESERVED' ? '<div class="reserved-overlay">ĐÃ CỌC / ĐANG GIỮ</div>' : ''}
          <div class="media-badges-bottom">
            <span class="pill-dark">${esc(S.timeAgo(l.created_at))}</span>
            <span class="pill-dark">${ic('camera', 11)} ${imgs.length || 0}</span>
          </div>
        </div>
        <div class="lcard-body">
          <div>
            <div class="lcard-title" data-open-listing="${esc(l.id)}">${esc(l.title)}</div>
            <div class="lcard-meta">${esc(spName)}</div>
            ${traitChips.length ? `<div class="trait-chips">${traitChips.map((t) => `<span class="trait-chip">${esc(t)}</span>`).join('')}</div>` : ''}
            <div class="lcard-price tabular">${esc(S.formatVND(l.price, l.price_negotiable))}</div>
            <div class="lcard-loc">${ic('mapPin', 13)} ${esc(locStr || 'Miền Bắc')}</div>
          </div>
          <div>
            <div class="lcard-footer">
              <div class="seller-row">
                <span class="seller-avatar">${seller.avatar_url ? `<img src="${esc(seller.avatar_url)}" alt="" />` : esc(avatarLetter)}</span>
                <span class="seller-name">${esc(sellerName)}</span>
                ${l.seller_type === 'SHOP' ? `<span class="badge badge-shop">${ic('shieldCheck', 11)} Shop chính chủ</span>` : seller.is_verified_seller ? `<span class="badge badge-ok">${ic('check', 11)} Uy tín</span>` : ''}
                ${Number(seller.rating_count) > 0 ? `<span class="tabular inline-icon-btn"><strong>${Number(seller.rating_avg).toFixed(1)}</strong> ${ic('star', 11)}</span>` : ''}
                ${Number(seller.sold_count) > 0 ? `<span class="tabular">${seller.sold_count} đã bán</span>` : ''}
              </div>
              <button type="button" class="fav-btn ${isFav ? 'active' : ''}" data-fav-id="${esc(l.id)}" aria-label="Lưu yêu thích">${ic(isFav ? 'heartFilled' : 'heart', 19)}</button>
            </div>
            ${isAdminEdit ? `
              <div class="admin-inline-bar">
                <button type="button" class="btn btn-sm btn-outline" data-adm-edit="${esc(l.id)}">${ic('edit', 13)} Sửa</button>
                <button type="button" class="btn btn-sm btn-outline" data-adm-clone="${esc(l.id)}">${ic('copy', 13)} Nhân bản</button>
                <button type="button" class="btn btn-sm btn-outline" data-adm-pin="${esc(l.id)}" data-pinned="${l.is_pinned ? '1' : '0'}">${ic('pin', 13)} ${l.is_pinned ? 'Bỏ ghim' : 'Ghim'}</button>
                <button type="button" class="btn btn-sm btn-outline" data-adm-reserve="${esc(l.id)}" data-status="${esc(l.status)}">${l.status === 'RESERVED' ? 'Hủy cọc' : 'Đã cọc'}</button>
                <button type="button" class="btn btn-sm btn-outline" data-adm-sold="${esc(l.id)}" data-status="${esc(l.status)}">${l.status === 'SOLD' ? 'Mở bán' : 'Đã bán'}</button>
                <button type="button" class="btn btn-sm btn-outline" data-adm-hide="${esc(l.id)}" data-status="${esc(l.status)}">${ic(l.status === 'HIDDEN' ? 'eye' : 'eyeOff', 13)} ${l.status === 'HIDDEN' ? 'Hiện' : 'Ẩn'}</button>
                <button type="button" class="btn btn-sm btn-danger" data-adm-del="${esc(l.id)}" data-title="${esc(l.title)}">${ic('trash', 13)} Xóa</button>
              </div>
            ` : ''}
          </div>
        </div>
      </article>
    `;
  }

  function getFilteredListings() {
    const st = S.getState();
    return st.listings.filter((l) => {
      if (st.selectedProvince && st.selectedProvince !== 'Tất cả' && l.province !== st.selectedProvince) return false;
      if (feed.item_type && l.item_type !== feed.item_type) return false;
      if (feed.species_id && l.species_id !== feed.species_id) return false;
      if (feed.accessory_category_id && l.accessory_category_id !== feed.accessory_category_id) return false;
      if (feed.district && l.district !== feed.district) return false;
      if (feed.age_group && l.age_group !== feed.age_group) return false;
      if (feed.gender && l.gender !== feed.gender) return false;
      if (feed.seller_type && l.seller_type !== feed.seller_type) return false;
      if (feed.onlyAvailable && l.status === 'SOLD') return false;
      if (feed.hasVideo && !l.video_url) return false;
      if (feed.priceRange) {
        const p = Number(l.price || 0);
        if (feed.priceRange === 'under500' && (!p || p >= 500000)) return false;
        if (feed.priceRange === '500to2m' && (p < 500000 || p > 2000000)) return false;
        if (feed.priceRange === '2mto5m' && (p < 2000000 || p > 5000000)) return false;
        if (feed.priceRange === 'over5m' && p <= 5000000) return false;
        if (feed.priceRange === 'over2m' && p <= 2000000) return false;
      }
      if (feed.q) {
        const q = feed.q.toLowerCase();
        const hay = [l.code, l.title, l.description, l.bird_traits, l.province, l.district, l.species?.name, l.accessory_categories?.name].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => {
      if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
      if (feed.sort === 'price_asc') return (Number(a.price) || 999999999) - (Number(b.price) || 999999999);
      if (feed.sort === 'price_desc') return (Number(b.price) || 0) - (Number(a.price) || 0);
      if (feed.sort === 'views') return (Number(b.view_count) || 0) - (Number(a.view_count) || 0);
      return new Date(b.created_at || 0) - new Date(a.created_at || 0);
    });
  }

  function bindImageStates(scope) {
    if (!scope) return;
    scope.querySelectorAll('img.img-fade').forEach((img) => {
      if (img.complete) {
        if (img.naturalWidth > 0) img.classList.add('is-loaded');
        else img.classList.add('is-broken');
      } else {
        img.addEventListener('load', () => img.classList.add('is-loaded'), { once: true });
        img.addEventListener('error', () => {
          img.classList.add('is-broken');
          const parent = img.parentElement;
          if (parent && !parent.querySelector('.media-placeholder')) {
            const ph = document.createElement('div');
            ph.className = 'media-placeholder';
            ph.innerHTML = ic('bird', 36);
            parent.insertBefore(ph, img);
          }
        }, { once: true });
      }
    });
  }

  function bindCardActions(scope) {
    bindImageStates(scope);
    scope.querySelectorAll('[data-open-listing]').forEach((el) => {
      el.addEventListener('click', () => { location.hash = `#/tin/${el.getAttribute('data-open-listing')}`; });
    });
    scope.querySelectorAll('[data-quick-video]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openQuickVideoModal(btn.getAttribute('data-quick-video'));
      });
    });
    scope.querySelectorAll('[data-fav-id]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const res = await S.toggleFavorite(btn.getAttribute('data-fav-id'));
        if (!res.ok) {
          showToast(res.message, 'error');
          if (res.needLogin) openAuthModal('login');
          return;
        }
        btn.classList.toggle('active', res.added);
        btn.innerHTML = ic(res.added ? 'heartFilled' : 'heart', 19);
        showToast(res.added ? 'Đã lưu vào mục Yêu thích.' : 'Đã bỏ lưu.');
      });
    });
    scope.querySelectorAll('[data-copy-num]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const num = btn.getAttribute('data-copy-num');
        copyText(num, `Đã copy số ${num}!`);
      });
    });
    scope.querySelectorAll('[data-retry-load]').forEach((b) => b.addEventListener('click', () => S.refresh()));
    document.getElementById('open-sb-setup-btn')?.addEventListener('click', openSupabaseConnectModal);
    window.CCMBInlineEdit?.bindCardAdminActions?.(scope, { S, openConfirmModal, showToast, rerender: render });
  }

  function renderRecentSection() {
    const recents = S.getRecentListings();
    if (recents.length < 2) return '';
    return `
      <section class="recent-section">
        <div class="section-head" style="margin-bottom:8px;">
          <h3 style="margin:0;font-size:1.05rem;">Đã xem gần đây (${recents.length})</h3>
        </div>
        <div class="recent-scroll">
          ${recents.map((r) => `
            <a href="#/tin/${esc(r.id)}" class="recent-mini">
              <div class="recent-mini-img">
                ${r.images?.[0] ? `<img src="${esc(r.images[0])}" alt="${esc(r.title)}" loading="lazy" />` : ic(r.item_type === 'ACCESSORY' ? 'cage' : 'bird', 28)}
              </div>
              <div class="recent-mini-body">
                <strong>${esc(r.title)}</strong>
                <span class="tabular">${esc(S.formatVND(r.price, r.price_negotiable))}</span>
              </div>
            </a>
          `).join('')}
        </div>
      </section>
    `;
  }

  function updateFeedListOnly() {
    const st = S.getState();
    const wrap = document.getElementById('feed-results-wrap');
    const countEl = document.getElementById('feed-count-text');
    if (!wrap || !countEl) return;

    const list = getFilteredListings();
    const placeLabel = st.selectedProvince === 'Tất cả' ? 'Miền Bắc' : st.selectedProvince;
    const typeLabel = feed.item_type === 'ACCESSORY' ? 'Phụ kiện' : 'Chim cảnh & phụ kiện';
    countEl.textContent = `${typeLabel} tại ${feed.district || placeLabel}`;

    if (st.loading || !st.ready) {
      countEl.textContent = `Đang tải danh sách tại ${feed.district || placeLabel}...`;
      wrap.innerHTML = `<div class="listing-list">${Array.from({ length: 4 }).map(() => `<div class="card-panel"><div class="skeleton" style="height:104px;"></div></div>`).join('')}</div>`;
      return;
    }

    if (!list.length) {
      wrap.innerHTML = `
        <div class="empty-state mt-2 fade-in">
          <div class="emoji">${ic('bird', 28)}</div>
          <h3>${st.listings.length ? 'Không tìm thấy tin phù hợp bộ lọc' : 'Chợ đang chờ tin đăng đầu tiên'}</h3>
          <p>${st.listings.length
            ? 'Hãy thử xóa bớt bộ lọc hoặc lưu tìm kiếm để nhận thông báo khi có chim mới.'
            : 'Bạn là Admin? Hãy đăng tin Shop chính chủ đầu tiên để khách bắt đầu xem chim.'}</p>
          <div class="flex-gap mt-2" style="justify-content:center;">
            ${st.listings.length ? `<button type="button" class="btn btn-outline" id="empty-clear-filter">Xóa bộ lọc</button>` : ''}
            <button type="button" class="btn btn-zalo" id="empty-find-zalo-btn">${ic('zalo', 16)} Chưa thấy con ưng ý? Nhắn ${esc(st.settings.contact.contact_name || 'Ms Phượng')} tìm giúp</button>
            <a href="#/dang-tin" class="btn btn-primary">${ic('plus', 16)} Đăng tin ngay</a>
          </div>
        </div>
        ${renderRecentSection()}
      `;
      document.getElementById('empty-clear-filter')?.addEventListener('click', resetFeedFilters);
      document.getElementById('empty-find-zalo-btn')?.addEventListener('click', () => {
        document.getElementById('bird-finder-section')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
      return;
    }

    const visibleList = list.slice(0, feedVisibleCount);
    const remainCount = Math.max(0, list.length - visibleList.length);
    const firstBatch = visibleList.slice(0, 6);
    const restBatch = visibleList.slice(6);
    const cls = feed.viewMode === 'grid' ? 'listing-grid' : 'listing-list';
    const primarySpecies = st.species.filter((s) => s.is_active !== false && s.group_type === 'PRIMARY');

    wrap.innerHTML = `
      <div class="${cls} fade-in">${firstBatch.map((l) => renderCard(l, feed.viewMode)).join('')}</div>
      ${primarySpecies.length ? `
        <div class="mid-feed-box">
          <h3>Bạn cần tìm loài chim nào?</h3>
          <div class="rail-wrap" id="mid-sp-rail">
            <button type="button" class="rail-arrow prev" aria-label="Cuộn trái">${ic('chevronLeft', 16)}</button>
            <div class="species-strip" data-rail-scroll>
              ${primarySpecies.map((s) => {
                const cnt = S.countBySpecies(s.id);
                return `
                  <button type="button" class="species-tile ${feed.species_id === s.id ? 'active' : ''}" data-pick-sp="${esc(s.id)}">
                    ${cnt > 0 ? `<span class="sp-count tabular">${cnt}</span>` : ''}
                    <div class="species-icon">${s.image_url ? `<img src="${esc(s.image_url)}" alt="${esc(s.name)}" loading="lazy" />` : esc(s.emoji || '')}</div>
                    <span>${esc(s.name)}</span>
                  </button>
                `;
              }).join('')}
            </div>
            <button type="button" class="rail-arrow next" aria-label="Cuộn phải">${ic('chevronRight', 16)}</button>
          </div>
        </div>
      ` : ''}
      ${restBatch.length ? `<div class="${cls}">${restBatch.map((l) => renderCard(l, feed.viewMode)).join('')}</div>` : ''}
      ${remainCount > 0 ? `
        <div class="load-more-wrap">
          <button type="button" class="btn btn-outline btn-lg" id="feed-load-more-btn">
            Xem thêm ${Math.min(FEED_PAGE_SIZE, remainCount)} tin (còn ${remainCount} tin)
          </button>
        </div>
      ` : ''}
      ${renderRecentSection()}
    `;

    bindCardActions(wrap);
    document.getElementById('feed-load-more-btn')?.addEventListener('click', () => {
      feedVisibleCount += FEED_PAGE_SIZE;
      updateFeedListOnly();
    });
    wireScrollRail(document.getElementById('mid-sp-rail'));
    wrap.querySelectorAll('[data-pick-sp]').forEach((b) => b.addEventListener('click', () => {
      feed.item_type = 'BIRD';
      feed.species_id = feed.species_id === b.getAttribute('data-pick-sp') ? '' : b.getAttribute('data-pick-sp');
      renderHome();
    }));
  }

  function resetFeedFilters() {
    feed.q = ''; feed.item_type = ''; feed.species_id = ''; feed.accessory_category_id = '';
    feed.district = ''; feed.priceRange = ''; feed.age_group = ''; feed.gender = '';
    feed.seller_type = ''; feed.onlyAvailable = false; feed.hasVideo = false; feed.sort = 'newest';
    document.getElementById('header-search-input').value = '';
    renderHome();
  }

  function renderDeliveryFeedbacksSection() {
    const st = S.getState();
    if (!st.feedbacksReady || !Array.isArray(st.feedbacks) || !st.feedbacks.length) return '';
    return `
      <section class="feedback-strip-section mt-4" id="customer-feedbacks-section">
        <div class="section-head" style="margin-bottom:10px;">
          <div>
            <h2 style="font-size:1.18rem;">Khách đã nhận chim (${st.feedbacks.length})</h2>
            <p>Hình ảnh giao chim thực tế tới tay anh em Miền Bắc</p>
          </div>
        </div>
        <div class="feedback-grid">
          ${st.feedbacks.map((fb, idx) => `
            <article class="fb-card" data-fb-idx="${idx}" tabindex="0" role="button" aria-label="Xem ảnh feedback ${esc(fb.species_name || fb.caption || '')}">
              <div class="fb-img-wrap">
                <img src="${esc(fb.image_url)}" alt="${esc(fb.caption || fb.species_name || 'Khách đã nhận chim')}" loading="lazy" decoding="async" />
              </div>
              ${(fb.caption || fb.species_name || fb.customer_area) ? `
                <div class="fb-body">
                  ${fb.caption ? `<p>${esc(fb.caption)}</p>` : ''}
                  <small class="text-muted">${esc([fb.species_name, fb.customer_area, fb.delivered_at ? new Date(fb.delivered_at).toLocaleDateString('vi-VN') : ''].filter(Boolean).join(' • '))}</small>
                </div>
              ` : ''}
            </article>
          `).join('')}
        </div>
      </section>
    `;
  }

  function renderBirdFinderSection() {
    const st = S.getState();
    const c = st.settings.contact || {};
    const contactName = c.contact_name || 'Ms Phượng';
    const hotline = String(c.hotline || '0985290542').trim();
    const speciesOpts = st.species.filter((s) => s.is_active !== false);
    const provinces = [...new Set(st.locations.map((l) => l.province).filter(Boolean))];
    return `
      <section class="finder-section mt-4" id="bird-finder-section">
        <div class="finder-box">
          <div class="finder-head">
            <div>
              <span class="finder-pill">${ic('zalo', 13)} Không cần đăng nhập</span>
              <h2>Đặt tìm chim theo yêu cầu</h2>
              <p>Chưa thấy con ưng ý? Để lại nhu cầu để <strong>${esc(contactName)}</strong> lọc &amp; gửi clip thực tế qua Zalo cho bạn.</p>
            </div>
          </div>
          <form id="bird-finder-form" class="finder-form">
            <div class="form-grid-3">
              <div class="field">
                <label for="bf-species">Loài chim muốn tìm</label>
                <input class="input" id="bf-species" list="bf-species-list" placeholder="VD: Chào Mào, Cu Gáy..." required />
                <datalist id="bf-species-list">
                  ${speciesOpts.map((s) => `<option value="${esc(s.name)}"></option>`).join('')}
                </datalist>
              </div>
              <div class="field">
                <label for="bf-budget">Tầm giá</label>
                <select class="select" id="bf-budget">
                  <option value="Dưới 500k">Dưới 500k</option>
                  <option value="500k – 1 triệu" selected>500k – 1 triệu</option>
                  <option value="1 – 2 triệu">1 – 2 triệu</option>
                  <option value="2 – 5 triệu">2 – 5 triệu</option>
                  <option value="Trên 5 triệu">Trên 5 triệu</option>
                  <option value="Thương lượng theo con đẹp">Thương lượng theo con đẹp</option>
                </select>
              </div>
              <div class="field">
                <label for="bf-area">Khu vực nhận chim</label>
                <input class="input" id="bf-area" list="bf-area-list" value="${esc(st.selectedProvince && st.selectedProvince !== 'Tất cả' ? st.selectedProvince : 'Hà Nội')}" placeholder="VD: Hà Nội, Hải Phòng..." />
                <datalist id="bf-area-list">
                  ${provinces.map((p) => `<option value="${esc(p)}"></option>`).join('')}
                </datalist>
              </div>
            </div>
            <div class="field mt-2">
              <label for="bf-note">Ghi chú yêu cầu (tuỳ chọn)</label>
              <input class="input" id="bf-note" maxlength="240" placeholder="VD: Thuần, mộc dở, bao trống, cần clip hót..." />
            </div>
            <div class="finder-actions mt-3">
              <button type="submit" class="btn btn-zalo btn-lg">${ic('zalo', 18)} Gửi yêu cầu qua Zalo</button>
              ${hotline ? `<a class="btn btn-outline btn-lg" href="tel:${esc(hotline.replace(/\s+/g, ''))}">${ic('phone', 16)} Gọi ${esc(hotline)}</a>` : ''}
            </div>
          </form>
        </div>
      </section>
    `;
  }

  function wireHomeExtras() {
    const st = S.getState();
    const fbWrap = document.getElementById('customer-feedbacks-section');
    if (fbWrap && Array.isArray(st.feedbacks) && st.feedbacks.length) {
      const fbImgs = st.feedbacks.map((x) => x.image_url).filter(Boolean);
      fbWrap.querySelectorAll('[data-fb-idx]').forEach((card) => {
        const open = () => openLightbox(fbImgs, Number(card.getAttribute('data-fb-idx')) || 0);
        card.addEventListener('click', open);
        card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
      });
    }

    document.getElementById('bird-finder-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const sp = document.getElementById('bf-species').value.trim();
      const budget = document.getElementById('bf-budget').value;
      const area = document.getElementById('bf-area').value.trim() || 'Miền Bắc';
      const note = document.getElementById('bf-note').value.trim();
      if (!sp) return showToast('Vui lòng nhập hoặc chọn loài chim muốn tìm.', 'error');

      const c = S.getState().settings.contact || {};
      const contactName = c.contact_name || 'Ms Phượng';
      const zaloHref = window.CCMBSocial?.safeUrl(c.zalo_url || c.hotline || '0985290542') || 'https://zalo.me/0985290542';
      const msg = [
        `Chào ${contactName}, mình muốn đặt tìm chim:`,
        `- Loài: ${sp}`,
        `- Tầm giá: ${budget}`,
        `- Khu vực: ${area}`,
        note ? `- Yêu cầu: ${note}` : ''
      ].filter(Boolean).join('\n');

      await copyText(msg, `Đã sao chép yêu cầu — mở Zalo ${contactName} để dán gửi!`);
      window.open(zaloHref, '_blank', 'noopener,noreferrer');
    });
  }

  // ---------- View 1: Home ----------
  function renderHome() {
    const st = S.getState();
    const isAdminEdit = st.user?.role === 'ADMIN' && st.inlineEdit;
    const primarySp = st.species.filter((s) => (s.is_active !== false || isAdminEdit) && s.group_type === 'PRIMARY');
    const moreSp = st.species.filter((s) => (s.is_active !== false || isAdminEdit) && s.group_type === 'MORE');
    const districts = st.locations.filter((l) => l.province === st.selectedProvince && l.district);
    const shownDistricts = feed.showAllDistricts ? districts : districts.slice(0, 5);
    const b = st.settings.brand || {};

    appEl.innerHTML = `
      <section class="section fade-in">
        <div class="container">
          ${renderSetupNotice()}
          ${window.CCMBSocial?.renderHotContactBanner ? window.CCMBSocial.renderHotContactBanner(st.settings.contact, b, isAdminEdit) : ''}

          <div class="market-box">
            <div class="breadcrumb">
              <a href="#/">${esc(b.name || 'chimcanhmienbac')}</a>
              <span>/</span>
              <span>Chim &amp; Phụ kiện</span>
              <span>/</span>
              <strong>${esc(st.selectedProvince)}</strong>
            </div>

            <div class="market-title-row">
              <h1 id="feed-count-text" class="tabular">Đang tải...</h1>
              <button type="button" class="btn btn-sm btn-outline" id="save-search-btn">${ic('bookmark', 14)} Lưu tìm kiếm</button>
              ${isAdminEdit ? `<button type="button" class="btn btn-sm btn-accent" id="ie-edit-brand-btn">${ic('edit', 14)} Sửa tiêu đề &amp; banner</button>` : ''}
            </div>
            <p class="market-slogan">${esc(b.banner_title || b.slogan || '')}</p>

            <div class="rail-wrap" id="filter-chips-rail">
              <button type="button" class="rail-arrow prev" aria-label="Cuộn trái">${ic('chevronLeft', 15)}</button>
              <div class="filter-chips-row" data-rail-scroll>
                <button type="button" class="fchip ${(!feed.item_type && !feed.onlyAvailable && !feed.hasVideo && feed.seller_type !== 'SHOP') ? 'active' : ''}" id="fc-all-btn">Tất cả</button>
                <button type="button" class="fchip ${feed.onlyAvailable ? 'active' : ''}" id="fc-avail-btn">${ic('checkCircle', 14)} Còn hàng</button>
                <button type="button" class="fchip ${feed.hasVideo ? 'active' : ''}" id="fc-video-chip">${ic('video', 14)} Có video</button>
                <button type="button" class="fchip ${feed.seller_type === 'SHOP' ? 'active' : ''}" id="fc-shop-chip">${ic('shieldCheck', 14)} Shop chính chủ</button>
                <button type="button" class="fchip ${feed.item_type === 'BIRD' ? 'active' : ''}" data-ftype="BIRD">${ic('bird', 15)} Chim</button>
                <button type="button" class="fchip ${feed.item_type === 'ACCESSORY' ? 'active' : ''}" data-ftype="ACCESSORY">${ic('cage', 15)} Phụ kiện</button>
                <div class="fchip ${feed.priceRange ? 'active' : ''}">
                  <select id="fc-price" aria-label="Khoảng giá">
                    <option value="">Khoảng giá</option>
                    <option value="under500" ${feed.priceRange === 'under500' ? 'selected' : ''}>Dưới 500k</option>
                    <option value="500to2m" ${feed.priceRange === '500to2m' ? 'selected' : ''}>500k – 2tr</option>
                    <option value="2mto5m" ${feed.priceRange === '2mto5m' ? 'selected' : ''}>2tr – 5tr</option>
                    <option value="over5m" ${feed.priceRange === 'over5m' ? 'selected' : ''}>Trên 5tr</option>
                  </select>
                </div>
                <div class="fchip ${feed.species_id ? 'active' : ''}">
                  <select id="fc-species" aria-label="Loài chim">
                    <option value="">Loài chim</option>
                    ${st.species.filter((s) => s.is_active !== false).map((s) => `<option value="${esc(s.id)}" ${feed.species_id === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
                  </select>
                </div>
                <div class="fchip ${feed.age_group ? 'active' : ''}">
                  <select id="fc-age" aria-label="Độ tuổi">
                    <option value="">Độ tuổi</option>
                    <option value="CHICK" ${feed.age_group === 'CHICK' ? 'selected' : ''}>Chim non (&lt; 3 tháng)</option>
                    <option value="ADULT" ${feed.age_group === 'ADULT' ? 'selected' : ''}>Chim lớn (từ 3 tháng)</option>
                    <option value="BOI" ${feed.age_group === 'BOI' ? 'selected' : ''}>Chim bổi</option>
                    <option value="THUAN" ${feed.age_group === 'THUAN' ? 'selected' : ''}>Chim thuần</option>
                  </select>
                </div>
                <div class="fchip ${feed.gender ? 'active' : ''}">
                  <select id="fc-gender" aria-label="Giới tính">
                    <option value="">Giới tính</option>
                    <option value="MALE" ${feed.gender === 'MALE' ? 'selected' : ''}>Trống</option>
                    <option value="FEMALE" ${feed.gender === 'FEMALE' ? 'selected' : ''}>Mái</option>
                    <option value="PAIR" ${feed.gender === 'PAIR' ? 'selected' : ''}>Đôi / Cặp</option>
                  </select>
                </div>
                <button type="button" class="clear-filter-btn" id="fc-clear-btn">Xoá lọc</button>
              </div>
              <button type="button" class="rail-arrow next" aria-label="Cuộn phải">${ic('chevronRight', 15)}</button>
            </div>

            ${districts.length ? `
              <div class="district-row">
                <span class="district-label">Quận huyện:</span>
                ${shownDistricts.map((d) => `
                  <button type="button" class="dchip ${feed.district === d.district ? 'active' : ''}" data-dist="${esc(d.district)}">${esc(d.district)}</button>
                `).join('')}
                ${districts.length > 5 ? `<button type="button" class="dchip" id="toggle-more-dist">${feed.showAllDistricts ? 'Thu gọn' : 'Xem thêm'}</button>` : ''}
              </div>
            ` : ''}

            <div class="rail-wrap" id="primary-sp-rail">
              <button type="button" class="rail-arrow prev" aria-label="Cuộn trái">${ic('chevronLeft', 16)}</button>
              <div class="species-strip" data-rail-scroll>
                ${primarySp.map((s) => {
                  const cnt = S.countBySpecies(s.id);
                  return `
                    <div class="species-tile ${feed.species_id === s.id ? 'active' : ''}" data-pick-sp="${esc(s.id)}">
                      ${cnt > 0 ? `<span class="sp-count tabular">${cnt}</span>` : ''}
                      ${isAdminEdit ? `<button type="button" class="inline-mini-edit" data-ie-sp="${esc(s.id)}" title="Sửa loài">${ic('edit', 12)}</button>` : ''}
                      <div class="species-icon">${s.image_url ? `<img src="${esc(s.image_url)}" alt="${esc(s.name)}" loading="lazy" />` : esc(s.emoji || '')}</div>
                      <span>${esc(s.name)}</span>
                    </div>
                  `;
                }).join('')}
                ${isAdminEdit ? `
                  <div class="species-tile" id="ie-add-sp-tile">
                    <div class="species-icon" style="border-style:dashed;color:var(--primary);">${ic('plus', 24)}</div>
                    <span>Thêm loài</span>
                  </div>
                ` : ''}
              </div>
              <button type="button" class="rail-arrow next" aria-label="Cuộn phải">${ic('chevronRight', 16)}</button>
            </div>
          </div>

          ${moreSp.length ? `
            <div class="rail-wrap species-tags-rail" id="more-sp-rail">
              <button type="button" class="rail-arrow prev" aria-label="Cuộn trái">${ic('chevronLeft', 15)}</button>
              <div class="species-tags-scroll" data-rail-scroll>
                ${moreSp.map((s) => {
                  const cnt = S.countBySpecies(s.id);
                  return `
                    <button type="button" class="stag ${feed.species_id === s.id ? 'active' : ''}" data-pick-sp="${esc(s.id)}">
                      <span>${esc(s.name)}</span>
                      ${cnt > 0 ? `<span class="stag-cnt tabular">${cnt}</span>` : ''}
                    </button>
                  `;
                }).join('')}
              </div>
              <button type="button" class="rail-arrow next" aria-label="Cuộn phải">${ic('chevronRight', 15)}</button>
            </div>
          ` : ''}

          <div class="feed-controls">
            <div class="feed-tabs">
              <button type="button" class="feed-tab ${feed.seller_type === '' ? 'active' : ''}" data-seller="">Tất cả</button>
              <button type="button" class="feed-tab ${feed.seller_type === 'SHOP' ? 'active' : ''}" data-seller="SHOP">Shop chính chủ</button>
              <button type="button" class="feed-tab ${feed.seller_type === 'PERSONAL' ? 'active' : ''}" data-seller="PERSONAL">Cá nhân</button>
            </div>
            <div class="feed-right">
              <label class="switch-label">
                <input type="checkbox" id="fc-video" ${feed.hasVideo ? 'checked' : ''} /> Tin có video
              </label>
              <select class="feed-sort" id="fc-sort" aria-label="Sắp xếp">
                <option value="newest" ${feed.sort === 'newest' ? 'selected' : ''}>Tin mới nhất</option>
                <option value="price_asc" ${feed.sort === 'price_asc' ? 'selected' : ''}>Giá thấp → cao</option>
                <option value="price_desc" ${feed.sort === 'price_desc' ? 'selected' : ''}>Giá cao → thấp</option>
                <option value="views" ${feed.sort === 'views' ? 'selected' : ''}>Xem nhiều nhất</option>
              </select>
              <div class="view-toggle">
                <button type="button" class="${feed.viewMode === 'list' ? 'active' : ''}" data-vmode="list" title="Dạng danh sách" aria-label="Dạng danh sách">${ic('list', 16)}</button>
                <button type="button" class="${feed.viewMode === 'grid' ? 'active' : ''}" data-vmode="grid" title="Dạng lưới" aria-label="Dạng lưới">${ic('grid', 16)}</button>
              </div>
            </div>
          </div>

          <div id="feed-results-wrap"></div>
          ${renderDeliveryFeedbacksSection()}
          ${renderBirdFinderSection()}
        </div>
      </section>
    `;

    updateFeedListOnly();
    wireHomeExtras();
    wireScrollRail(document.getElementById('filter-chips-rail'));
    wireScrollRail(document.getElementById('primary-sp-rail'));
    wireScrollRail(document.getElementById('more-sp-rail'));

    appEl.querySelectorAll('[data-copy-num]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const num = btn.getAttribute('data-copy-num');
        copyText(num, `Đã copy số ${num}!`);
      });
    });
    const openBrandEdit = () => window.CCMBInlineEdit.openBrandQuickEdit({ S, openModal, closeModal, showToast, rerender: renderHome });
    document.getElementById('ie-edit-brand-btn')?.addEventListener('click', openBrandEdit);
    document.getElementById('hero-inline-edit-btn')?.addEventListener('click', openBrandEdit);

    document.getElementById('fc-clear-btn').addEventListener('click', resetFeedFilters);
    document.getElementById('fc-all-btn')?.addEventListener('click', () => {
      feed.item_type = ''; feed.onlyAvailable = false; feed.hasVideo = false; feed.seller_type = '';
      renderHome();
    });
    document.getElementById('fc-avail-btn')?.addEventListener('click', () => { feed.onlyAvailable = !feed.onlyAvailable; renderHome(); });
    document.getElementById('fc-video-chip')?.addEventListener('click', () => { feed.hasVideo = !feed.hasVideo; renderHome(); });
    document.getElementById('fc-shop-chip')?.addEventListener('click', () => { feed.seller_type = feed.seller_type === 'SHOP' ? '' : 'SHOP'; renderHome(); });
    document.getElementById('save-search-btn').addEventListener('click', async () => {
      const res = await S.saveSearch(feed.q, { species_id: feed.species_id, province: st.selectedProvince === 'Tất cả' ? '' : st.selectedProvince });
      if (!res.ok) { showToast(res.message, 'error'); if (res.needLogin) openAuthModal('login'); return; }
      showToast('Đã lưu tìm kiếm! Bạn sẽ nhận thông báo khi có chim mới phù hợp.', 'success');
    });
    document.getElementById('ie-add-sp-tile')?.addEventListener('click', () => {
      window.CCMBInlineEdit.openSpeciesQuickModal({ S, openModal, closeModal, showToast, rerender: renderHome });
    });
    appEl.querySelectorAll('[data-ie-sp]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      const it = st.species.find((x) => x.id === b.getAttribute('data-ie-sp'));
      window.CCMBInlineEdit.openSpeciesQuickModal({ S, openModal, closeModal, showToast, rerender: renderHome, item: it });
    }));
    appEl.querySelectorAll('[data-ftype]').forEach((b) => b.addEventListener('click', () => {
      const t = b.getAttribute('data-ftype');
      feed.item_type = feed.item_type === t ? '' : t;
      renderHome();
    }));
    appEl.querySelectorAll('[data-dist]').forEach((b) => b.addEventListener('click', () => {
      const d = b.getAttribute('data-dist');
      feed.district = feed.district === d ? '' : d;
      renderHome();
    }));
    document.getElementById('toggle-more-dist')?.addEventListener('click', () => { feed.showAllDistricts = !feed.showAllDistricts; renderHome(); });
    appEl.querySelectorAll('[data-pick-sp]').forEach((b) => b.addEventListener('click', () => {
      const sp = b.getAttribute('data-pick-sp');
      feed.item_type = 'BIRD';
      feed.species_id = feed.species_id === sp ? '' : sp;
      renderHome();
    }));
    document.getElementById('fc-price').addEventListener('change', (e) => { feed.priceRange = e.target.value; updateFeedListOnly(); });
    document.getElementById('fc-species').addEventListener('change', (e) => { feed.species_id = e.target.value; feed.item_type = e.target.value ? 'BIRD' : feed.item_type; updateFeedListOnly(); });
    document.getElementById('fc-age').addEventListener('change', (e) => { feed.age_group = e.target.value; updateFeedListOnly(); });
    document.getElementById('fc-gender').addEventListener('change', (e) => { feed.gender = e.target.value; updateFeedListOnly(); });
    document.getElementById('fc-video').addEventListener('change', (e) => { feed.hasVideo = e.target.checked; updateFeedListOnly(); });
    document.getElementById('fc-sort').addEventListener('change', (e) => { feed.sort = e.target.value; updateFeedListOnly(); });
    appEl.querySelectorAll('[data-seller]').forEach((b) => b.addEventListener('click', () => {
      feed.seller_type = b.getAttribute('data-seller');
      renderHome();
    }));
    appEl.querySelectorAll('[data-vmode]').forEach((b) => b.addEventListener('click', () => {
      feed.viewMode = b.getAttribute('data-vmode');
      localStorage.setItem('ccmb_view_mode', feed.viewMode);
      renderHome();
    }));
  }

  // ---------- View 2: Accessories Page ----------
  function renderAccessories() {
    const st = S.getState();
    const cats = st.accessoryCategories.filter((c) => c.is_active !== false);
    const items = st.listings.filter((l) => l.item_type === 'ACCESSORY' && (!feed.accessory_category_id || l.accessory_category_id === feed.accessory_category_id));
    appEl.innerHTML = `
      <section class="section fade-in">
        <div class="container">
          ${renderSetupNotice()}
          <div class="section-head">
            <div>
              <h2>Phụ kiện &amp; Sản phẩm hỗ trợ nuôi chim</h2>
              <p>Lồng chim, áo lồng, cám, cóng, cầu đứng, vitamin &amp; dụng cụ chăm sóc</p>
            </div>
            <a href="#/dang-tin" class="btn btn-accent btn-sm">${ic('plus', 15)} Đăng bán phụ kiện</a>
          </div>
          <div class="tabs">
            <button class="tab-btn ${!feed.accessory_category_id ? 'active' : ''}" data-acat="">Tất cả (${st.listings.filter((l) => l.item_type === 'ACCESSORY').length})</button>
            ${cats.map((c) => `<button class="tab-btn ${feed.accessory_category_id === c.id ? 'active' : ''}" data-acat="${esc(c.id)}">${esc(c.name)}</button>`).join('')}
          </div>
          ${items.length
            ? `<div class="listing-grid">${items.map((l) => renderCard(l, 'grid')).join('')}</div>`
            : `<div class="empty-state"><div class="emoji">${ic('cage', 30)}</div><h3>Chưa có phụ kiện nào trong mục này</h3><p>Hãy là người đầu tiên đăng bán hoặc quay lại sau nhé.</p></div>`}
        </div>
      </section>
    `;
    appEl.querySelectorAll('[data-acat]').forEach((b) => b.addEventListener('click', () => {
      feed.accessory_category_id = b.getAttribute('data-acat');
      renderAccessories();
    }));
    bindCardActions(appEl);
  }

  // ---------- View 3: Listing Detail (+ Sticky Mobile Buy Bar + Cross-sell) ----------
  function renderDetail(id) {
    const st = S.getState();
    const l = st.listings.find((x) => x.id === id) || st.myListings.find((x) => x.id === id) || st.adminListings.find((x) => x.id === id);
    if (!l) {
      if (mobileBuyBar) mobileBuyBar.innerHTML = '';
      appEl.innerHTML = `<section class="section"><div class="container"><div class="empty-state"><div class="emoji">${ic('bird', 30)}</div><h3>Không tìm thấy tin đăng</h3><a href="#/" class="btn btn-primary mt-2">Về trang chủ</a></div></div></section>`;
      return;
    }
    S.incrementView(l.id);
    S.pushRecent(l.id);

    const imgs = Array.isArray(l.images) && l.images.length ? l.images : [];
    let curImgIdx = 0;
    const seller = l.profiles || {};
    const sellerName = l.seller_type === 'SHOP' ? (st.settings.brand.display_name || 'Shop chính chủ') : (seller.full_name || 'Thành viên');
    const isFav = st.favorites.has(l.id);
    const phone = l.contact_phone || seller.phone || st.settings.contact.hotline || '0985290542';
    const contactName = st.settings.contact.contact_name || 'Ms Phượng';
    const zaloRaw = l.contact_zalo || seller.zalo || st.settings.contact.zalo_url || phone;
    const zaloHref = window.CCMBSocial ? window.CCMBSocial.safeUrl(zaloRaw) : '';
    const msgHref = l.seller_type === 'SHOP' && window.CCMBSocial ? window.CCMBSocial.safeUrl(st.settings.contact.messenger_url) : '';
    const canEdit = st.user?.id && (st.user.id === l.user_id || st.user.role === 'ADMIN');
    const isAdmin = st.user?.role === 'ADMIN';
    const allowGuestComment = st.settings.posting?.allow_anonymous_comments !== false;
    const related = st.listings.filter((x) => x.id !== l.id && ((l.species_id && x.species_id === l.species_id) || x.province === l.province)).slice(0, 4);
    const crossAccessories = l.item_type === 'BIRD'
      ? st.listings.filter((x) => x.item_type === 'ACCESSORY' && x.status === 'APPROVED').slice(0, 4)
      : [];
    const sharePayload = buildInquiryMessage(l);

    appEl.innerHTML = `
      <section class="section fade-in">
        <div class="container">
          <div class="breadcrumb mb-2">
            <a href="#/">Trang chủ</a><span>/</span>
            <a href="${l.item_type === 'ACCESSORY' ? '#/phu-kien' : '#/'}">${l.item_type === 'ACCESSORY' ? 'Phụ kiện' : 'Chim cảnh'}</a><span>/</span>
            <strong>${esc(l.code || l.title.slice(0, 24))}</strong>
          </div>

          <div class="detail-layout">
            <div>
              <div class="gallery-main" id="dt-main">
                ${imgs[0] ? `<img id="dt-main-img" src="${esc(imgs[0])}" alt="${esc(l.title)}" />` : `<div class="media-placeholder">${ic(l.item_type === 'ACCESSORY' ? 'cage' : 'bird', 58)}</div>`}
                ${imgs.length > 1 ? `
                  <button type="button" class="gal-nav prev" id="gal-prev" aria-label="Ảnh trước">‹</button>
                  <button type="button" class="gal-nav next" id="gal-next" aria-label="Ảnh sau">›</button>
                  <span class="gal-counter tabular" id="gal-counter">1 / ${imgs.length}</span>
                ` : ''}
              </div>
              ${imgs.length > 1 ? `<div class="gallery-thumbs">${imgs.map((u, i) => `<button type="button" class="gthumb ${i === 0 ? 'active' : ''}" data-gthumb="${i}"><img src="${esc(u)}" alt="Ảnh ${i + 1}" /></button>`).join('')}</div>` : ''}
              ${renderVideoMarkup(l.video_url, false)}

              <div class="card-panel mt-3">
                <h3 style="margin:0 0 8px;">Mô tả chi tiết</h3>
                <p style="margin:0;white-space:pre-line;">${esc(l.description || 'Người đăng chưa thêm mô tả chi tiết.')}</p>
              </div>

              <div class="card-panel mt-3">
                <div class="flex-between mb-2">
                  <h3 style="margin:0;">Hỏi đáp / Bình luận</h3>
                  <span class="text-muted" style="font-size:0.78rem;">${l.comments_locked ? 'Đang khóa bình luận' : 'Hỗ trợ bình luận ẩn danh'}</span>
                </div>
                ${(l.comments_locked && st.user?.role !== 'ADMIN') ? `
                  <div class="empty-inline mb-2">Bình luận cho tin đăng này hiện đã được khóa. Vui lòng nhắn Zalo hoặc gọi trực tiếp <strong>${esc(phone)}</strong> để hỏi thêm.</div>
                ` : (st.user?.id || allowGuestComment) ? `
                  ${l.comments_locked ? `<div class="empty-inline mb-2">Đang khóa bình luận với khách (bạn vẫn gửi được với quyền Admin).</div>` : ''}
                  <form id="dt-comment-form" class="comment-form mb-3">
                    <input type="text" name="website" id="dt-cm-hp" class="hp-field" tabindex="-1" autocomplete="off" aria-hidden="true" />
                    <textarea class="textarea comment-textarea" id="dt-comment-input" minlength="3" maxlength="500" rows="2" placeholder="Hỏi tình trạng chim, giọng hót, xem trực tiếp... (3–500 ký tự)" required></textarea>
                    <div class="comment-form-foot">
                      <div>
                        ${st.user?.id
                          ? `<label class="checkbox-row" style="font-size:0.83rem;"><input type="checkbox" id="dt-cm-anon" /> Bình luận ẩn danh (giấu tên &amp; tài khoản)</label>`
                          : `<span class="anon-note">${ic('shieldCheck', 14)} Bạn đang gửi dưới tên <strong>Khách ẩn danh</strong> (không cần đăng nhập).</span>`}
                      </div>
                      <button type="submit" class="btn btn-primary btn-sm" id="dt-cm-submit">${ic('send', 14)} Gửi bình luận</button>
                    </div>
                  </form>
                ` : `
                  <div class="empty-inline mb-2">Admin tạm tắt bình luận khách ẩn danh. <button type="button" class="link-btn" id="dt-cm-login">Đăng nhập để bình luận</button>.</div>
                `}
                <div id="dt-comments-wrap"><p class="text-muted" style="margin:0;font-size:0.86rem;">Đang tải bình luận...</p></div>
              </div>
            </div>

            <div class="card-panel">
              <div class="flex-between mb-1">
                <div class="flex-gap">
                  <span class="badge ${l.status === 'APPROVED' ? 'badge-ok' : l.status === 'RESERVED' ? 'badge-warn' : 'badge-muted'}">${esc(LBL.status[l.status] || l.status)}</span>
                  ${l.seller_type === 'SHOP' ? `<span class="badge badge-shop">${ic('shieldCheck', 11)} Shop chính chủ</span>` : ''}
                  ${l.is_pinned ? `<span class="badge badge-warn">${ic('star', 11)} Nổi bật</span>` : ''}
                </div>
                <button type="button" class="fav-btn ${isFav ? 'active' : ''}" id="dt-fav-btn" aria-label="Lưu yêu thích">${ic(isFav ? 'heartFilled' : 'heart', 20)}</button>
              </div>

              <h1 style="margin:6px 0;font-size:1.32rem;line-height:1.35;">${esc(l.title)}</h1>
              <div class="lcard-price tabular" style="font-size:1.48rem;">${esc(S.formatVND(l.price, l.price_negotiable))}</div>
              <div class="commit-chips">
                <span class="commit-chip">${ic('play', 11)} Quay clip trước khi gửi</span>
                <span class="commit-chip">${ic('truck', 12)} Hỗ trợ xe khách Miền Bắc</span>
              </div>
              <div class="text-muted mt-1 inline-icon-btn" style="font-size:0.82rem;flex-wrap:wrap;">
                ${ic('mapPin', 14)} ${esc([l.ward, l.district, l.province].filter(Boolean).join(', '))} • ${esc(S.timeAgo(l.created_at))} • <span class="tabular">${l.view_count || 0}</span> lượt xem
              </div>
              ${(st.user?.role === 'ADMIN' && l.admin_note) ? `
                <div class="admin-note-box mt-2">
                  <strong>Ghi chú nội bộ (chỉ Admin thấy):</strong>
                  <div style="white-space:pre-line;margin-top:2px;">${esc(l.admin_note)}</div>
                </div>
              ` : ''}

              <div class="spec-grid">
                ${l.item_type === 'BIRD' ? `
                  <div class="spec-item"><small>Loài chim</small><strong>${esc(l.species?.name || '—')}</strong></div>
                  <div class="spec-item"><small>Độ tuổi</small><strong>${esc(LBL.ageGroup[l.age_group] || '—')}</strong></div>
                  <div class="spec-item"><small>Giới tính</small><strong>${esc(LBL.gender[l.gender] || '—')}</strong></div>
                  <div class="spec-item"><small>Đặc điểm</small><strong>${esc(l.bird_traits || 'Xem mô tả')}</strong></div>
                ` : `
                  <div class="spec-item"><small>Danh mục</small><strong>${esc(l.accessory_categories?.name || 'Phụ kiện')}</strong></div>
                  <div class="spec-item"><small>Tồn kho</small><strong class="tabular">${l.stock_qty ?? 1}</strong></div>
                `}
              </div>

              <div class="mt-3" style="padding-top:12px;border-top:1px solid var(--border);">
                <div class="seller-row">
                  <span class="seller-avatar" style="width:38px;height:38px;font-size:0.98rem;">${esc(sellerName.slice(0, 1).toUpperCase())}</span>
                  <div>
                    <strong style="display:block;color:var(--text);">${esc(sellerName)}</strong>
                    <small class="text-muted">${Number(seller.rating_count) > 0 ? `${Number(seller.rating_avg).toFixed(1)} ★ (${seller.rating_count} đánh giá) • ` : ''}${Number(seller.sold_count) > 0 ? `${seller.sold_count} đã bán` : 'Người bán tại chimcanhmienbac'}</small>
                  </div>
                </div>
              </div>

              <div class="mt-3" style="display:flex;flex-direction:column;gap:8px;">
                <div class="detail-zalo-box">
                  <strong>Muốn mua liên hệ Zalo (${esc(contactName)}):</strong>
                  <div class="tabular" style="font-size:1.3rem;font-weight:800;color:var(--primary);margin-top:2px;letter-spacing:0.02em;">${esc(phone)}</div>
                </div>
                ${zaloHref ? `<a href="${esc(zaloHref)}" target="_blank" rel="noopener noreferrer" class="btn btn-zalo btn-lg" id="dt-zalo-btn">${ic('zalo', 19)} Chat Zalo ${esc(phone)} (${esc(contactName)})</a>` : ''}
                ${phone ? `<a href="tel:${esc(phone.replace(/\s+/g, ''))}" class="btn btn-primary btn-lg" id="dt-call-btn">${ic('phone', 17)} Gọi ngay: ${esc(phone)}</a>` : ''}
                ${msgHref ? `<a href="${esc(msgHref)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline">${ic('message', 16)} Nhắn Messenger</a>` : ''}
                <div class="flex-gap">
                  <button type="button" class="btn btn-outline" style="flex:1;" id="dt-share-btn">${ic('copy', 15)} Copy mã tin &amp; chia sẻ</button>
                  <button type="button" class="btn btn-outline" id="dt-report-btn">${ic('flag', 15)} Báo cáo</button>
                </div>
                ${canEdit ? `<button type="button" class="btn btn-secondary" id="dt-export-card-btn">${ic('camera', 16)} Xuất ảnh đăng Zalo / Facebook</button>` : ''}
                ${canEdit ? `<a href="#/sua-tin/${esc(l.id)}" class="btn btn-accent">${ic('edit', 15)} Chỉnh sửa tin đăng</a>` : ''}
              </div>

              ${(() => {
                const pol = st.settings.shipping_policy || window.CCMB_DEFAULTS?.shipping_policy || {};
                const items = Array.isArray(pol.items) ? pol.items.filter(Boolean) : [];
                if (!items.length) return '';
                return `
                  <div class="policy-box mt-3">
                    <h4>${ic('truck', 15)} ${esc(pol.title || 'Chính sách giao dịch & gửi xe Miền Bắc')}</h4>
                    <ul>
                      ${items.map((it) => `<li>${esc(it)}</li>`).join('')}
                    </ul>
                  </div>
                `;
              })()}
            </div>
          </div>

          ${crossAccessories.length ? `
            <div class="mt-4">
              <div class="section-head" style="margin-bottom:8px;">
                <h3 style="margin:0;">Phụ kiện gợi ý đi kèm</h3>
                <a href="#/phu-kien" class="btn btn-outline btn-sm">Xem tất cả</a>
              </div>
              <div class="listing-grid">${crossAccessories.map((x) => renderCard(x, 'grid')).join('')}</div>
            </div>
          ` : ''}

          ${related.length ? `
            <div class="mt-4">
              <h3 class="mb-2">Tin liên quan cùng loài / khu vực</h3>
              <div class="listing-grid">${related.map((x) => renderCard(x, 'grid')).join('')}</div>
            </div>
          ` : ''}
        </div>
      </section>
    `;

    // Sticky Mobile Buy Bar
    if (mobileBuyBar) {
      mobileBuyBar.innerHTML = `
        ${phone ? `<a class="btn btn-outline mb-call" id="mb-call-btn" href="tel:${esc(phone.replace(/\s+/g, ''))}" aria-label="Gọi điện">${ic('phone', 17)} Gọi</a>` : ''}
        ${zaloHref ? `<a class="btn btn-zalo mb-zalo" id="mb-zalo-btn" href="${esc(zaloHref)}" target="_blank" rel="noopener noreferrer">${ic('zalo', 18)} Nhắn Zalo ${esc(contactName)}</a>` : ''}
        <button type="button" class="fav-btn mb-fav ${isFav ? 'active' : ''}" id="mb-fav-btn" aria-label="Lưu yêu thích">${ic(isFav ? 'heartFilled' : 'heart', 20)}</button>
      `;
      document.getElementById('mb-call-btn')?.addEventListener('click', () => S.trackContactClick?.(l.id, 'call'));
      document.getElementById('mb-zalo-btn')?.addEventListener('click', () => {
        S.trackContactClick?.(l.id, 'zalo');
        copyText(sharePayload, `Đã copy sẵn tin gửi ${contactName}!`);
      });
      document.getElementById('mb-fav-btn')?.addEventListener('click', async (e) => {
        const res = await S.toggleFavorite(l.id);
        if (!res.ok) { showToast(res.message, 'error'); if (res.needLogin) openAuthModal('login'); return; }
        const h = ic(res.added ? 'heartFilled' : 'heart', 20);
        e.currentTarget.classList.toggle('active', res.added);
        e.currentTarget.innerHTML = h;
        const dtFav = document.getElementById('dt-fav-btn');
        if (dtFav) { dtFav.classList.toggle('active', res.added); dtFav.innerHTML = h; }
      });
    }

    document.getElementById('dt-share-btn').addEventListener('click', () => copyText(sharePayload, 'Đã sao chép lời nhắn & link tin đăng!'));
    document.getElementById('dt-export-card-btn')?.addEventListener('click', () => {
      window.CCMBShareCard?.openShareCardModal?.({ listing: l, S, openModal, showToast });
    });
    document.getElementById('dt-call-btn')?.addEventListener('click', () => S.trackContactClick?.(l.id, 'call'));
    document.getElementById('dt-zalo-btn')?.addEventListener('click', () => {
      S.trackContactClick?.(l.id, 'zalo');
      copyText(sharePayload, `Đã copy sẵn mã tin — dán vào Zalo ${contactName} nhé!`);
    });
    const setGalleryIdx = (nextIdx) => {
      if (!imgs.length) return;
      curImgIdx = (nextIdx + imgs.length) % imgs.length;
      const imgEl = document.getElementById('dt-main-img');
      if (imgEl) imgEl.src = imgs[curImgIdx];
      const ctr = document.getElementById('gal-counter');
      if (ctr) ctr.textContent = `${curImgIdx + 1} / ${imgs.length}`;
      appEl.querySelectorAll('[data-gthumb]').forEach((t, i) => t.classList.toggle('active', i === curImgIdx));
    };
    if (imgs[0]) {
      const mainGal = document.getElementById('dt-main');
      let galTouchX = 0;
      mainGal.addEventListener('click', () => openLightbox(imgs, curImgIdx));
      mainGal.addEventListener('touchstart', (e) => { galTouchX = e.touches[0]?.clientX || 0; }, { passive: true });
      mainGal.addEventListener('touchend', (e) => {
        const dx = (e.changedTouches[0]?.clientX || 0) - galTouchX;
        if (Math.abs(dx) > 45 && imgs.length > 1) setGalleryIdx(curImgIdx + (dx < 0 ? 1 : -1));
      }, { passive: true });
      document.getElementById('gal-prev')?.addEventListener('click', (e) => { e.stopPropagation(); setGalleryIdx(curImgIdx - 1); });
      document.getElementById('gal-next')?.addEventListener('click', (e) => { e.stopPropagation(); setGalleryIdx(curImgIdx + 1); });
    }
    appEl.querySelectorAll('[data-gthumb]').forEach((b) => b.addEventListener('click', () => {
      setGalleryIdx(Number(b.getAttribute('data-gthumb')));
    }));
    document.getElementById('dt-fav-btn').addEventListener('click', async (e) => {
      const res = await S.toggleFavorite(l.id);
      if (!res.ok) { showToast(res.message, 'error'); if (res.needLogin) openAuthModal('login'); return; }
      const h = ic(res.added ? 'heartFilled' : 'heart', 20);
      e.currentTarget.classList.toggle('active', res.added);
      e.currentTarget.innerHTML = h;
      const mbFav = document.getElementById('mb-fav-btn');
      if (mbFav) { mbFav.classList.toggle('active', res.added); mbFav.innerHTML = h; }
    });
    document.getElementById('dt-report-btn').addEventListener('click', () => {
      openModal(`
        <div class="modal-head"><h3>Báo cáo tin vi phạm</h3><button class="icon-btn" type="button" data-close-modal aria-label="Đóng">${ic('x', 18)}</button></div>
        <form id="rp-form">
          <div class="field mb-2"><label>Lý do</label><select class="select" name="reason"><option>Sai sự thật / ảnh giả</option><option>Nghi lừa đảo</option><option>Loài chim cấm nuôi nhốt</option><option>Tin trùng lặp / spam</option><option>Khác</option></select></div>
          <div class="field mb-3"><label>Chi tiết thêm</label><textarea class="textarea" name="details"></textarea></div>
          <button type="submit" class="btn btn-danger" style="width:100%;">Gửi báo cáo tới Admin</button>
        </form>
      `);
      document.getElementById('rp-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(e.target).entries());
        const res = await S.submitReport({ listing_id: l.id, reason: fd.reason, details: fd.details });
        if (!res.ok) return showToast(res.message, 'error');
        closeModal(); showToast('Đã gửi báo cáo tới Admin.', 'success');
      });
    });

    document.getElementById('dt-cm-login')?.addEventListener('click', () => openAuthModal('login'));

    const loadComments = async () => {
      const wrap = document.getElementById('dt-comments-wrap');
      if (!wrap) return;
      const rows = await S.fetchComments(l.id);
      wrap.innerHTML = rows.length ? rows.map((cm) => {
        const isAnon = Boolean(cm.is_anonymous);
        const author = isAnon ? (cm.author_name || 'Người dùng ẩn danh') : (cm.author_name || 'Thành viên');
        const showAdminBadge = !isAnon && cm.author_role === 'ADMIN';
        const showVerified = !isAnon && cm.is_verified_seller && !showAdminBadge;
        const canDelete = Boolean(isAdmin || cm.is_mine);
        return `
          <div class="comment-item ${cm.is_pinned ? 'is-pinned' : ''}">
            <div class="flex-between" style="align-items:flex-start;gap:8px;">
              <div class="comment-author">
                <span class="comment-avatar ${isAnon ? 'anon' : ''}">${(!isAnon && cm.author_avatar) ? `<img src="${esc(cm.author_avatar)}" alt="" />` : ic('user', 14)}</span>
                <div>
                  <div class="flex-gap" style="gap:5px;">
                    <strong style="font-size:0.86rem;">${esc(author)}</strong>
                    ${isAnon ? '<span class="badge badge-muted">Ẩn danh</span>' : ''}
                    ${cm.is_pinned ? `<span class="badge badge-ok">${ic('pin', 10)} Ghim</span>` : ''}
                    ${showAdminBadge ? `<span class="badge badge-shop">${ic('shieldCheck', 10)} Shop chính chủ</span>` : ''}
                    ${showVerified ? `<span class="badge badge-ok">${ic('check', 10)} Uy tín</span>` : ''}
                  </div>
                  <small class="text-muted">${esc(S.timeAgo(cm.created_at))}</small>
                </div>
              </div>
              <div class="flex-gap" style="gap:4px;">
                ${isAdmin ? `<button type="button" class="btn btn-sm btn-outline" style="min-height:28px;padding:0 8px;font-size:0.74rem;" data-dt-cm-pin="${esc(cm.id)}" data-p="${cm.is_pinned ? '1' : '0'}">${cm.is_pinned ? 'Bỏ ghim' : 'Ghim'}</button>` : ''}
                ${canDelete ? `<button type="button" class="btn btn-sm btn-danger" style="min-height:28px;padding:0 8px;font-size:0.74rem;" data-dt-cm-del="${esc(cm.id)}">Xóa</button>` : ''}
              </div>
            </div>
            <p class="comment-body">${esc(cm.content)}</p>
          </div>
        `;
      }).join('') : `<p class="text-muted" style="margin:0;font-size:0.86rem;">Chưa có bình luận nào. Hãy đặt câu hỏi đầu tiên (có thể chọn ẩn danh)!</p>`;

      wrap.querySelectorAll('[data-dt-cm-pin]').forEach((b) => b.addEventListener('click', async () => {
        const res = await S.pinComment(b.getAttribute('data-dt-cm-pin'), b.getAttribute('data-p') !== '1');
        showToast(res.ok ? 'Đã cập nhật ghim bình luận.' : res.message, res.ok ? 'success' : 'error');
        if (res.ok) loadComments();
      }));
      wrap.querySelectorAll('[data-dt-cm-del]').forEach((b) => b.addEventListener('click', () => {
        const cid = b.getAttribute('data-dt-cm-del');
        openConfirmModal({
          title: 'Xóa bình luận?',
          message: 'Bình luận này sẽ bị xóa khỏi bài đăng.',
          confirmLabel: 'Xóa ngay',
          danger: true,
          onConfirm: async () => {
            const res = await S.deleteComment(cid);
            showToast(res.ok ? 'Đã xóa bình luận.' : res.message, res.ok ? 'success' : 'error');
            if (res.ok) loadComments();
          }
        });
      }));
    };
    loadComments();

    const updateCooldownBtn = () => {
      const btn = document.getElementById('dt-cm-submit');
      if (!btn) { clearInterval(commentCooldownTimer); return; }
      const left = Math.ceil((commentCooldownUntil - Date.now()) / 1000);
      if (left > 0) {
        btn.disabled = true;
        btn.textContent = `Đợi ${left}s...`;
      } else {
        btn.disabled = false;
        btn.innerHTML = `${ic('send', 14)} Gửi bình luận`;
        clearInterval(commentCooldownTimer);
      }
    };
    if (commentCooldownUntil > Date.now()) {
      updateCooldownBtn();
      clearInterval(commentCooldownTimer);
      commentCooldownTimer = setInterval(updateCooldownBtn, 1000);
    }

    document.getElementById('dt-comment-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      // Honeypot chống bot
      if (document.getElementById('dt-cm-hp')?.value) return;
      const left = Math.ceil((commentCooldownUntil - Date.now()) / 1000);
      if (left > 0) return showToast(`Vui lòng đợi ${left} giây trước khi bình luận tiếp.`, 'error');

      const inp = document.getElementById('dt-comment-input');
      const text = inp.value.trim();
      if (text.length < 3 || text.length > 500) {
        return showToast('Bình luận cần từ 3 đến 500 ký tự.', 'error');
      }
      const isAnon = Boolean(document.getElementById('dt-cm-anon')?.checked || !S.getState().user?.id);
      const btn = document.getElementById('dt-cm-submit');
      btn.disabled = true;
      const res = await S.postComment(l.id, text, { isAnonymous: isAnon });
      if (!res.ok) {
        btn.disabled = false;
        showToast(res.message, 'error');
        if (res.needLogin) openAuthModal('login');
        return;
      }
      inp.value = '';
      if (document.getElementById('dt-cm-anon')) document.getElementById('dt-cm-anon').checked = false;
      if (!isAdmin) {
        commentCooldownUntil = Date.now() + 20000;
        localStorage.setItem('ccmb_cm_cd_until', String(commentCooldownUntil));
        updateCooldownBtn();
        clearInterval(commentCooldownTimer);
        commentCooldownTimer = setInterval(updateCooldownBtn, 1000);
      } else {
        btn.disabled = false;
      }
      showToast(isAnon ? 'Đã gửi bình luận ẩn danh!' : 'Đã đăng bình luận!', 'success');
      loadComments();
    });

    bindCardActions(appEl);
  }

  // ---------- View 4: Profile & My Listings ----------
  function renderProfile() {
    const st = S.getState();
    if (!st.user?.id) {
      appEl.innerHTML = `
        <section class="section fade-in"><div class="container" style="max-width:580px;">
          <div class="empty-state">
            <div class="emoji">${ic('user', 30)}</div>
            <h2>Tài khoản thành viên</h2>
            <p>Đăng nhập để quản lý tin đã đăng, lưu yêu thích và nhận thông báo chim mới.</p>
            <button class="btn btn-primary btn-lg mt-2" type="button" id="prof-login-btn">Đăng nhập / Đăng ký</button>
          </div>
        </div></section>
      `;
      document.getElementById('prof-login-btn').addEventListener('click', () => openAuthModal('login'));
      return;
    }

    appEl.innerHTML = `
      <section class="section fade-in">
        <div class="container">
          <div class="card-panel mb-3 flex-between">
            <div>
              <h2 style="margin:0;">${esc(st.user.full_name || st.user.email)} ${st.user.role === 'ADMIN' ? '<span class="badge badge-warn">ADMIN</span>' : ''}</h2>
              <p class="text-muted" style="margin:4px 0 0;font-size:0.88rem;">${esc(st.user.email)} • ${esc(st.user.province || 'Hà Nội')}</p>
            </div>
            <div class="flex-gap">
              ${st.user.role === 'ADMIN' ? `<a href="#/admin" class="btn btn-secondary">Vào Admin</a>` : ''}
              <a href="#/dang-tin" class="btn btn-accent">${ic('plus', 15)} Đăng tin</a>
              <button type="button" class="btn btn-outline" id="prof-logout-btn">Đăng xuất</button>
            </div>
          </div>

          <div class="tabs">
            <button class="tab-btn ${profileTab === 'my_listings' ? 'active' : ''}" data-ptab="my_listings">Tin của tôi (${st.myListings.length})</button>
            <button class="tab-btn ${profileTab === 'saved_searches' ? 'active' : ''}" data-ptab="saved_searches">Tìm kiếm đã lưu (${st.savedSearches.length})</button>
            <button class="tab-btn ${profileTab === 'info' ? 'active' : ''}" data-ptab="info">Thông tin cá nhân</button>
          </div>

          <div id="prof-tab-body"></div>
        </div>
      </section>
    `;

    document.getElementById('prof-logout-btn').addEventListener('click', async () => { await S.signOut(); showToast('Đã đăng xuất.'); render(); });
    appEl.querySelectorAll('[data-ptab]').forEach((b) => b.addEventListener('click', () => { profileTab = b.getAttribute('data-ptab'); renderProfile(); }));

    const body = document.getElementById('prof-tab-body');
    if (profileTab === 'my_listings') {
      body.innerHTML = st.myListings.length ? `
        <div class="listing-list">
          ${st.myListings.map((l) => `
            <div class="card-panel flex-between">
              <div>
                <a href="#/tin/${esc(l.id)}"><strong>${esc(l.title)}</strong></a>
                <div class="text-muted" style="font-size:0.82rem;">
                  <span class="badge ${l.status === 'APPROVED' ? 'badge-ok' : l.status === 'PENDING' ? 'badge-warn' : 'badge-muted'}">${esc(LBL.status[l.status] || l.status)}</span>
                  • <span class="tabular">${esc(S.formatVND(l.price, l.price_negotiable))}</span> • ${esc(S.timeAgo(l.created_at))}
                </div>
              </div>
              <div class="flex-gap">
                <a href="#/sua-tin/${esc(l.id)}" class="btn btn-sm btn-outline">${ic('edit', 13)} Sửa</a>
                <button class="btn btn-sm btn-outline" data-my-sold="${esc(l.id)}">${l.status === 'SOLD' ? 'Mở lại' : 'Đã bán'}</button>
                <button class="btn btn-sm btn-danger" data-my-del="${esc(l.id)}">${ic('trash', 13)} Xóa</button>
              </div>
            </div>
          `).join('')}
        </div>
      ` : `<div class="empty-state"><div class="emoji">${ic('inbox', 28)}</div><h3>Bạn chưa đăng tin nào</h3><a href="#/dang-tin" class="btn btn-primary mt-2">Đăng tin đầu tiên</a></div>`;
      body.querySelectorAll('[data-my-sold]').forEach((b) => b.addEventListener('click', async () => {
        const cur = st.myListings.find((x) => x.id === b.getAttribute('data-my-sold'));
        await S.patchListing(cur.id, { status: cur.status === 'SOLD' ? 'PENDING' : 'SOLD' });
        showToast('Đã cập nhật trạng thái tin.'); renderProfile();
      }));
      body.querySelectorAll('[data-my-del]').forEach((b) => b.addEventListener('click', () => {
        const id = b.getAttribute('data-my-del');
        openConfirmModal({ title: 'Xóa tin đăng?', message: 'Tin sẽ bị xóa khỏi tài khoản của bạn.', onConfirm: async () => { await S.deleteListing(id); renderProfile(); } });
      }));
    } else if (profileTab === 'saved_searches') {
      body.innerHTML = st.savedSearches.length ? st.savedSearches.map((ss) => `
        <div class="card-panel mb-2 flex-between">
          <div>
            <strong>${esc(ss.keyword || 'Tất cả từ khóa')}</strong>
            <div class="text-muted" style="font-size:0.82rem;">Khu vực: ${esc(ss.filters?.province || 'Tất cả Miền Bắc')}</div>
          </div>
          <div class="flex-gap">
            <label class="switch-label"><input type="checkbox" data-ss-tg="${esc(ss.id)}" ${ss.notify_enabled ? 'checked' : ''} /> Nhận TB</label>
            <button class="btn btn-sm btn-danger" data-ss-del="${esc(ss.id)}">${ic('trash', 13)} Xóa</button>
          </div>
        </div>
      `).join('') : `<div class="empty-state"><div class="emoji">${ic('bookmark', 28)}</div><h3>Chưa có tìm kiếm đã lưu</h3><p>Bấm "Lưu tìm kiếm" ở trang chủ để nhận thông báo khi có chim mới.</p></div>`;
      body.querySelectorAll('[data-ss-tg]').forEach((cb) => cb.addEventListener('change', () => S.toggleSavedSearch(cb.getAttribute('data-ss-tg'), cb.checked)));
      body.querySelectorAll('[data-ss-del]').forEach((b) => b.addEventListener('click', async () => { await S.deleteSavedSearch(b.getAttribute('data-ss-del')); renderProfile(); }));
    } else {
      body.innerHTML = `
        <form class="card-panel" id="prof-info-form" style="max-width:560px;">
          <div class="field mb-2"><label>Tên hiển thị</label><input class="input" name="full_name" value="${esc(st.user.full_name || '')}" required /></div>
          <div class="form-grid-2 mb-2">
            <div class="field"><label>Số điện thoại</label><input class="input tabular" name="phone" value="${esc(st.user.phone || '')}" /></div>
            <div class="field"><label>Zalo</label><input class="input" name="zalo" value="${esc(st.user.zalo || '')}" /></div>
          </div>
          <div class="form-grid-2 mb-3">
            <div class="field"><label>Tỉnh / Thành</label><input class="input" name="province" value="${esc(st.user.province || 'Hà Nội')}" /></div>
            <div class="field"><label>Quận / Huyện</label><input class="input" name="district" value="${esc(st.user.district || '')}" /></div>
          </div>
          <button type="submit" class="btn btn-primary">Lưu thông tin</button>
        </form>
      `;
      document.getElementById('prof-info-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const res = await S.updateProfile(Object.fromEntries(new FormData(e.target).entries()));
        showToast(res.ok ? 'Đã cập nhật hồ sơ!' : res.message, res.ok ? 'success' : 'error');
      });
    }
  }

  function renderCareGuides() {
    const guides = [
      {
        tag: 'Chăm sóc & Vào lửa',
        title: 'Cách giữ phong độ & vào lửa cho Chào Mào tại nhà',
        points: [
          'Tắm nắng nhẹ buổi sáng 20–30 phút (trước 9h30), tránh nắng gắt buổi trưa.',
          'Kết hợp cám ổn định + hoa quả tươi (chuối mốc, táo, cam) và mồi tươi vừa phải (cào cào, dế).',
          'Giữ lịch nghỉ ngơi đều: trùm áo lồng chữ A từ khoảng 17h30–18h để chim ngủ sâu, giữ lực bền.'
        ]
      },
      {
        tag: 'Chọn lồng & Phụ kiện',
        title: 'Kinh nghiệm chọn lồng & cầu đứng phù hợp từng loài',
        points: [
          'Chào mào, khướu: ưu tiên nan khít vừa phải, lồng thoáng để chim bay nhảy thoải mái, không kẹt đầu.',
          'Hút mật, vành khuyên: chọn nan mảnh khít để chim không chui thoát, kèm cóng nước sạch thay mỗi ngày.',
          'Cầu đứng nên dùng gỗ tự nhiên vừa chân (không quá trơn), vệ sinh khay phân 2–3 ngày/lần để ngừa bệnh đường hô hấp.'
        ]
      },
      {
        tag: 'Sau khi nhận chim',
        title: 'Chăm chim mới về sau khi gửi xe khách Miền Bắc',
        points: [
          'Khi nhận chim, đặt nơi yên tĩnh, mở hé áo lồng để chim làm quen ánh sáng và nhiệt độ phòng 30–60 phút.',
          'Cho uống nước sạch (có thể pha thêm điện giải nhẹ) và ăn đúng loại cám cũ chim đang quen.',
          'Chưa vội phơi nắng mạnh hoặc kè chim lạ ngay ngày đầu; quay clip báo tình trạng cho Ms Phượng nếu cần tư vấn thêm.'
        ]
      }
    ];
    appEl.innerHTML = `
      <section class="section">
        <div class="container" style="max-width:960px;">
          <div class="section-head">
            <div>
              <h2>Kinh nghiệm nuôi chim cảnh</h2>
              <p>Tổng hợp hướng dẫn cơ bản từ <strong>chimcanhmienbac</strong> giúp anh em chăm chim khỏe, ổn định và bền lửa.</p>
            </div>
            <a href="#/" class="btn btn-outline btn-sm">Quay lại chợ chim</a>
          </div>
          <div class="guide-grid">
            ${guides.map((g) => `
              <article class="card-panel guide-card">
                <span class="badge badge-shop mb-2">${esc(g.tag)}</span>
                <h3>${esc(g.title)}</h3>
                <ul>
                  ${g.points.map((pt) => `<li>${esc(pt)}</li>`).join('')}
                </ul>
              </article>
            `).join('')}
          </div>
          <div class="card-panel mt-3" style="text-align:center;">
            <p class="text-muted" style="margin:0 0 10px;">Cần tư vấn cám, lồng hoặc cách chăm riêng cho chú chim bạn đang nuôi?</p>
            <a href="https://zalo.me/0985290542" target="_blank" rel="noopener noreferrer" class="btn btn-zalo">${ic('zalo', 17)} Nhắn Zalo Ms Phượng: 0985290542</a>
          </div>
        </div>
      </section>
    `;
  }

  let adminLoadPromise = null;
  function loadAdminPanel() {
    if (window.CCMBAdmin) return Promise.resolve(window.CCMBAdmin);
    if (adminLoadPromise) return adminLoadPromise;
    adminLoadPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'js/features/admin-panel.js?v=20261228-ccmb14';
      s.onload = () => resolve(window.CCMBAdmin);
      s.onerror = () => { adminLoadPromise = null; reject(new Error('Không tải được trang quản trị.')); };
      document.head.appendChild(s);
    });
    return adminLoadPromise;
  }

  // ---------- Router ----------
  function render() {
    const { path, params } = getRoute();
    if (path === '/' && params.get('species')) {
      feed.item_type = 'BIRD';
      feed.species_id = params.get('species');
    }
    updateChrome();

    if (path === '/' || path === '') return renderHome();
    if (path === '/phu-kien') return renderAccessories();
    if (path === '/kinh-nghiem') return renderCareGuides();
    if (path.startsWith('/tin/')) return renderDetail(path.replace('/tin/', ''));
    if (path === '/dang-tin') return window.CCMBListing.renderForm({ appEl, S, showToast, openModal, closeModal, openAuthModal, editListing: S.consumeCloneDraft() });
    if (path.startsWith('/sua-tin/')) {
      const id = path.replace('/sua-tin/', '');
      const st = S.getState();
      const target = st.myListings.find((x) => x.id === id) || st.adminListings.find((x) => x.id === id) || st.listings.find((x) => x.id === id);
      return window.CCMBListing.renderForm({ appEl, S, showToast, openModal, closeModal, openAuthModal, editListing: target });
    }
    if (path === '/yeu-thich') return window.CCMBSocial.renderFavoritesView({ appEl, S, renderCard, bindCardActions });
    if (path === '/thong-bao') return window.CCMBSocial.renderNotificationsView({ appEl, S, openAuthModal });
    if (path === '/lien-he') return window.CCMBSocial.renderContactPage({ appEl, S, showToast });
    if (path === '/ho-so') return renderProfile();
    if (path === '/admin') {
      if (window.CCMBAdmin) {
        return window.CCMBAdmin.render({ appEl, S, showToast, openModal, closeModal, openConfirmModal, openAuthModal });
      }
      appEl.innerHTML = `<section class="section"><div class="container"><div class="card-panel" style="text-align:center;padding:32px;"><p class="text-muted" style="margin:0;">Đang tải bảng quản trị...</p></div></div></section>`;
      loadAdminPanel()
        .then((adm) => {
          if (getRoute().path === '/admin' && adm) {
            adm.render({ appEl, S, showToast, openModal, closeModal, openConfirmModal, openAuthModal });
          }
        })
        .catch((err) => {
          if (getRoute().path === '/admin') {
            appEl.innerHTML = `<section class="section"><div class="container"><div class="error-banner">${esc(err.message)}</div></div></section>`;
          }
        });
      return;
    }
    return renderHome();
  }

  // ---------- Global Events ----------
  document.getElementById('header-loc-btn').addEventListener('click', openLocationPicker);
  document.getElementById('header-auth-btn').addEventListener('click', () => {
    if (S.getState().user?.id) location.hash = '#/ho-so';
    else openAuthModal('login');
  });
  document.getElementById('header-inline-btn').addEventListener('click', () => {
    const on = S.toggleInlineEdit();
    showToast(on ? 'Đã bật Chỉnh sửa trực tiếp — bấm bút chì ngay trên trang để sửa!' : 'Đã tắt Chỉnh sửa trực tiếp.');
    render();
  });
  document.getElementById('footer-refresh-btn').addEventListener('click', async () => {
    await S.refresh();
    showToast('Đã làm mới dữ liệu.');
    render();
  });

  const searchForm = document.getElementById('header-search-form');
  const searchInput = document.getElementById('header-search-input');
  searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    feed.q = searchInput.value.trim();
    if (getRoute().path !== '/') location.hash = '#/';
    else updateFeedListOnly();
  });
  searchInput.addEventListener('compositionstart', () => { isComposing = true; });
  searchInput.addEventListener('compositionend', () => {
    isComposing = false;
    feed.q = searchInput.value.trim();
    if (getRoute().path === '/') updateFeedListOnly();
  });
  searchInput.addEventListener('input', () => {
    if (isComposing) return;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      feed.q = searchInput.value.trim();
      if (getRoute().path === '/') updateFeedListOnly();
    }, 180);
  });

  window.CCMBSocial?.mountFloatingContact?.(S);
  S.subscribe(() => updateChrome());
  window.addEventListener('hashchange', () => { render(); window.scrollTo({ top: 0, behavior: 'smooth' }); });

  render();
  S.init().then(() => {
    const tag = document.activeElement?.tagName;
    if (modalBackdrop.classList.contains('open') || ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
      updateChrome();
      return;
    }
    render();
  });
})();
