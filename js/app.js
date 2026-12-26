// =========================================================
// chimcanhmienbac — Main Application & Hash Router
// Clean marketplace UX (Chợ Tốt inspired) • Inline Admin CMS
// =========================================================

(function () {
  const S = window.CCMBStore;
  const LBL = window.CCMB_LABELS;

  const appEl = document.getElementById('app');
  const modalBackdrop = document.getElementById('modal-backdrop');
  const modalBox = document.getElementById('modal-box');
  const lightboxBackdrop = document.getElementById('lightbox-backdrop');
  const lightboxImg = document.getElementById('lightbox-img');
  const toastContainer = document.getElementById('toast-container');

  // Feed filter state
  let feed = {
    q: '',
    item_type: '', // '' | 'BIRD' | 'ACCESSORY'
    species_id: '',
    accessory_category_id: '',
    district: '',
    priceRange: '',
    age_group: '',
    gender: '',
    seller_type: '', // '' | 'SHOP' | 'PERSONAL'
    hasVideo: false,
    sort: 'newest',
    viewMode: localStorage.getItem('ccmb_view_mode') || 'list',
    showAllDistricts: false
  };
  let profileTab = 'my_listings';
  let isComposing = false;
  let searchTimer = null;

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

  function openModal(html) {
    modalBox.innerHTML = html;
    modalBackdrop.classList.add('open');
    document.body.classList.add('no-scroll');
    modalBox.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));
  }

  function closeModal() {
    modalBackdrop.classList.remove('open');
    if (!lightboxBackdrop.classList.contains('open')) document.body.classList.remove('no-scroll');
    setTimeout(() => { if (!modalBackdrop.classList.contains('open')) modalBox.innerHTML = ''; }, 160);
  }

  function openConfirmModal({ title, message, confirmLabel = 'Xác nhận', danger = true, onConfirm }) {
    openModal(`
      <div class="modal-head"><h3>${esc(title)}</h3><button class="icon-btn" data-close-modal>✕</button></div>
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

  function openLightbox(src) {
    lightboxImg.src = src;
    lightboxBackdrop.classList.add('open');
    document.body.classList.add('no-scroll');
  }
  function closeLightbox() {
    lightboxBackdrop.classList.remove('open');
    if (!modalBackdrop.classList.contains('open')) document.body.classList.remove('no-scroll');
  }

  modalBackdrop.addEventListener('click', (e) => { if (e.target === modalBackdrop) closeModal(); });
  lightboxBackdrop.addEventListener('click', closeLightbox);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeModal(); closeLightbox(); }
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

  function getRoute() {
    const raw = (location.hash || '#/').slice(1);
    const [pathPart, queryPart] = raw.split('?');
    return { path: pathPart || '/', params: new URLSearchParams(queryPart || '') };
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
      ...cLinks.map((it) => `<a href="${esc(it.href)}" ${it.external ? 'target="_blank" rel="noopener noreferrer"' : ''}>${it.icon} ${esc(it.label)}</a>`),
      `<a href="#/lien-he">✉️ Gửi tin nhắn Admin</a>`
    ].join('');

    const curPath = getRoute().path;
    document.querySelectorAll('.bottom-nav-item').forEach((a) => {
      const r = a.getAttribute('data-route');
      a.classList.toggle('active', r === '/' ? curPath === '/' : curPath.startsWith(r));
    });

    window.CCMBSocial?.renderFloatingMenu?.(S);
  }

  function renderSetupNotice() {
    const st = S.getState();
    if (!st.live) {
      return `
        <div class="setup-banner mb-2">
          <span>⚠️ Chưa kết nối project Supabase MỚI của <strong>chimcanhmienbac</strong>. Danh mục hiển thị là khung mẫu — không có tin bán giả.</span>
          <button type="button" class="btn btn-sm btn-outline" id="open-sb-setup-btn">Kết nối nhanh</button>
        </div>
      `;
    }
    if (st.error) {
      return `
        <div class="error-banner mb-2">
          <span>${esc(st.error)}</span>
          <button type="button" class="btn btn-sm btn-outline" data-retry-load>Thử lại</button>
        </div>
      `;
    }
    return '';
  }

  function openSupabaseConnectModal() {
    const cfg = window.CCMB_SUPABASE_CONFIG || {};
    openModal(`
      <div class="modal-head"><h3>Kết nối project Supabase mới</h3><button class="icon-btn" data-close-modal>✕</button></div>
      <p class="text-muted" style="margin-top:0;font-size:0.86rem;">
        Nhập <strong>Project URL</strong> và <strong>Anon / Publishable Key</strong> từ project Supabase MỚI của <code>chimcanhmienbac</code> (tuyệt đối không nhập service_role key).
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
      <div class="modal-head"><h3>Chọn khu vực Miền Bắc</h3><button class="icon-btn" data-close-modal>✕</button></div>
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
        <button class="icon-btn" data-close-modal>✕</button>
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

  // ---------- Listing Card (List & Grid + Inline Edit) ----------
  function renderCard(l, mode = 'list') {
    const st = S.getState();
    const isFav = st.favorites.has(l.id);
    const imgs = Array.isArray(l.images) ? l.images : [];
    const cover = imgs[0] || '';
    const isAdminEdit = st.user?.role === 'ADMIN' && st.inlineEdit;
    const spName = l.species?.name || l.accessory_categories?.name || (l.item_type === 'ACCESSORY' ? 'Phụ kiện' : 'Chim cảnh');
    const ageLabel = l.item_type === 'BIRD' && l.age_group && l.age_group !== 'NA' ? (LBL.ageGroup[l.age_group] || '') : '';
    const genderLabel = l.item_type === 'BIRD' && l.gender && l.gender !== 'UNKNOWN' ? (LBL.gender[l.gender] || '') : '';
    const metaParts = [spName, ageLabel, genderLabel].filter(Boolean).join(' • ');
    const locStr = [l.district || l.province, l.ward ? `(${l.ward})` : ''].filter(Boolean).join(' ');
    const seller = l.profiles || {};
    const sellerName = l.seller_type === 'SHOP' ? (st.settings.brand.display_name || 'Shop chính chủ') : (seller.full_name || 'Thành viên');
    const avatarLetter = sellerName.slice(0, 1).toUpperCase();

    return `
      <article class="lcard ${mode} ${l.is_pinned ? 'is-pinned' : ''}">
        <div class="lcard-media" data-open-listing="${esc(l.id)}">
          ${cover ? `<img src="${esc(cover)}" alt="${esc(l.title)}" loading="lazy" decoding="async" />` : `<div class="media-placeholder">${l.item_type === 'ACCESSORY' ? '🪺' : '🐦'}</div>`}
          ${l.is_pinned ? '<span class="pin-tag">📌 Ghim</span>' : ''}
          ${l.status === 'SOLD' ? '<div class="sold-overlay">ĐÃ BÁN</div>' : ''}
          <div class="media-badges-bottom">
            <span class="pill-dark">${esc(S.timeAgo(l.created_at))}</span>
            <span class="pill-dark">${imgs.length || 0} 📷${l.video_url ? ' ▶' : ''}</span>
          </div>
        </div>
        <div class="lcard-body">
          <div>
            <div class="lcard-title" data-open-listing="${esc(l.id)}">${esc(l.title)}</div>
            <div class="lcard-meta">${esc(metaParts)}</div>
            <div class="lcard-price tabular">${esc(S.formatVND(l.price, l.price_negotiable))}</div>
            <div class="lcard-loc">📍 ${esc(locStr || 'Miền Bắc')}</div>
          </div>
          <div>
            <div class="lcard-footer">
              <div class="seller-row">
                <span class="seller-avatar">${seller.avatar_url ? `<img src="${esc(seller.avatar_url)}" alt="" />` : esc(avatarLetter)}</span>
                <span class="seller-name">${esc(sellerName)}</span>
                ${l.seller_type === 'SHOP' ? '<span class="badge badge-shop">Shop chính chủ</span>' : seller.is_verified_seller ? '<span class="badge badge-ok">Uy tín</span>' : ''}
                ${Number(seller.rating_count) > 0 ? `<span class="tabular"><strong>${Number(seller.rating_avg).toFixed(1)}</strong> ★</span>` : ''}
                ${Number(seller.sold_count) > 0 ? `<span class="tabular">${seller.sold_count} đã bán</span>` : ''}
              </div>
              <button type="button" class="fav-btn ${isFav ? 'active' : ''}" data-fav-id="${esc(l.id)}" aria-label="Lưu yêu thích">${isFav ? '♥' : '♡'}</button>
            </div>
            ${isAdminEdit ? `
              <div class="admin-inline-bar">
                <button type="button" class="btn btn-sm btn-outline" data-adm-edit="${esc(l.id)}">✎ Sửa</button>
                <button type="button" class="btn btn-sm btn-outline" data-adm-pin="${esc(l.id)}" data-pinned="${l.is_pinned ? '1' : '0'}">${l.is_pinned ? 'Bỏ ghim' : 'Ghim'}</button>
                <button type="button" class="btn btn-sm btn-outline" data-adm-sold="${esc(l.id)}" data-status="${esc(l.status)}">${l.status === 'SOLD' ? 'Mở bán' : 'Đã bán'}</button>
                <button type="button" class="btn btn-sm btn-outline" data-adm-hide="${esc(l.id)}" data-status="${esc(l.status)}">${l.status === 'HIDDEN' ? 'Hiện' : 'Ẩn'}</button>
                <button type="button" class="btn btn-sm btn-danger" data-adm-del="${esc(l.id)}" data-title="${esc(l.title)}">Xóa</button>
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
      if (feed.hasVideo && !l.video_url) return false;
      if (feed.priceRange) {
        const p = Number(l.price || 0);
        if (feed.priceRange === 'under500' && (!p || p >= 500000)) return false;
        if (feed.priceRange === '500to2m' && (p < 500000 || p > 2000000)) return false;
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

  function bindCardActions(scope) {
    scope.querySelectorAll('[data-open-listing]').forEach((el) => {
      el.addEventListener('click', () => { location.hash = `#/tin/${el.getAttribute('data-open-listing')}`; });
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
        btn.textContent = res.added ? '♥' : '♡';
        showToast(res.added ? 'Đã lưu vào mục Yêu thích.' : 'Đã bỏ lưu.');
      });
    });
    scope.querySelectorAll('[data-retry-load]').forEach((b) => b.addEventListener('click', () => S.refresh()));
    document.getElementById('open-sb-setup-btn')?.addEventListener('click', openSupabaseConnectModal);
    window.CCMBInlineEdit?.bindCardAdminActions?.(scope, { S, openConfirmModal, showToast, rerender: render });
  }

  function updateFeedListOnly() {
    const st = S.getState();
    const wrap = document.getElementById('feed-results-wrap');
    const countEl = document.getElementById('feed-count-text');
    if (!wrap || !countEl) return;

    const list = getFilteredListings();
    const placeLabel = st.selectedProvince === 'Tất cả' ? 'Miền Bắc' : st.selectedProvince;
    const typeLabel = feed.item_type === 'ACCESSORY' ? 'phụ kiện' : 'chim cảnh & phụ kiện';
    countEl.textContent = `${list.length} ${typeLabel} tại ${feed.district || placeLabel}`;

    if (st.loading) {
      wrap.innerHTML = `<div class="listing-list">${Array.from({ length: 4 }).map(() => `<div class="card-panel"><div class="skeleton" style="height:96px;"></div></div>`).join('')}</div>`;
      return;
    }

    if (!list.length) {
      wrap.innerHTML = `
        <div class="empty-state mt-2">
          <div class="emoji">🐦</div>
          <h3>${st.listings.length ? 'Không tìm thấy tin phù hợp bộ lọc' : 'Chợ đang chờ tin đăng đầu tiên'}</h3>
          <p>${st.listings.length
            ? 'Hãy thử xóa bớt bộ lọc hoặc lưu tìm kiếm để nhận thông báo khi có chim mới.'
            : 'Bạn là Admin? Hãy đăng tin Shop chính chủ đầu tiên để khách bắt đầu xem chim.'}</p>
          <div class="flex-gap mt-2" style="justify-content:center;">
            ${st.listings.length ? `<button type="button" class="btn btn-outline" id="empty-clear-filter">Xóa bộ lọc</button>` : ''}
            <a href="#/dang-tin" class="btn btn-primary">+ Đăng tin ngay</a>
          </div>
        </div>
      `;
      document.getElementById('empty-clear-filter')?.addEventListener('click', resetFeedFilters);
      return;
    }

    const firstBatch = list.slice(0, 6);
    const restBatch = list.slice(6);
    const cls = feed.viewMode === 'grid' ? 'listing-grid' : 'listing-list';
    const primarySpecies = st.species.filter((s) => s.is_active !== false && s.group_type === 'PRIMARY');

    wrap.innerHTML = `
      <div class="${cls}">${firstBatch.map((l) => renderCard(l, feed.viewMode)).join('')}</div>
      ${primarySpecies.length ? `
        <div class="mid-feed-box">
          <h3>Bạn cần tìm loài chim nào?</h3>
          <div class="species-strip">
            ${primarySpecies.map((s) => `
              <button type="button" class="species-tile ${feed.species_id === s.id ? 'active' : ''}" data-pick-sp="${esc(s.id)}">
                <div class="species-icon">${s.image_url ? `<img src="${esc(s.image_url)}" alt="${esc(s.name)}" loading="lazy" />` : esc(s.emoji || '🐦')}</div>
                <span>${esc(s.name)}</span>
              </button>
            `).join('')}
          </div>
        </div>
      ` : ''}
      ${restBatch.length ? `<div class="${cls}">${restBatch.map((l) => renderCard(l, feed.viewMode)).join('')}</div>` : ''}
    `;

    bindCardActions(wrap);
    wrap.querySelectorAll('[data-pick-sp]').forEach((b) => b.addEventListener('click', () => {
      feed.item_type = 'BIRD';
      feed.species_id = feed.species_id === b.getAttribute('data-pick-sp') ? '' : b.getAttribute('data-pick-sp');
      renderHome();
    }));
  }

  function resetFeedFilters() {
    feed.q = ''; feed.item_type = ''; feed.species_id = ''; feed.accessory_category_id = '';
    feed.district = ''; feed.priceRange = ''; feed.age_group = ''; feed.gender = '';
    feed.seller_type = ''; feed.hasVideo = false; feed.sort = 'newest';
    document.getElementById('header-search-input').value = '';
    renderHome();
  }

  // ---------- View 1: Home Marketplace ----------
  function renderHome() {
    const st = S.getState();
    const isAdminEdit = st.user?.role === 'ADMIN' && st.inlineEdit;
    const primarySp = st.species.filter((s) => (s.is_active !== false || isAdminEdit) && s.group_type === 'PRIMARY');
    const moreSp = st.species.filter((s) => (s.is_active !== false || isAdminEdit) && s.group_type === 'MORE');
    const districts = st.locations.filter((l) => l.province === st.selectedProvince && l.district);
    const shownDistricts = feed.showAllDistricts ? districts : districts.slice(0, 5);
    const b = st.settings.brand || {};

    appEl.innerHTML = `
      <section class="section">
        <div class="container">
          ${renderSetupNotice()}
          ${window.CCMBSocial?.renderHotContactBanner ? window.CCMBSocial.renderHotContactBanner(st.settings.contact) : ''}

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
              <button type="button" class="btn btn-sm btn-outline" id="save-search-btn">🔖 Lưu tìm kiếm</button>
              ${isAdminEdit ? `<button type="button" class="btn btn-sm btn-accent" id="ie-edit-brand-btn">✎ Sửa tiêu đề &amp; giao diện</button>` : ''}
            </div>
            <p class="market-slogan">${esc(b.banner_title || b.slogan || '')}</p>

            <div class="filter-chips-row">
              <button type="button" class="fchip ${feed.item_type === 'BIRD' ? 'active' : ''}" data-ftype="BIRD">🐦 Chim</button>
              <button type="button" class="fchip ${feed.item_type === 'ACCESSORY' ? 'active' : ''}" data-ftype="ACCESSORY">🪺 Phụ kiện</button>
              <div class="fchip ${feed.priceRange ? 'active' : ''}">
                <select id="fc-price" aria-label="Khoảng giá">
                  <option value="">Giá</option>
                  <option value="under500" ${feed.priceRange === 'under500' ? 'selected' : ''}>Dưới 500k</option>
                  <option value="500to2m" ${feed.priceRange === '500to2m' ? 'selected' : ''}>500k – 2 triệu</option>
                  <option value="over2m" ${feed.priceRange === 'over2m' ? 'selected' : ''}>Trên 2 triệu</option>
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

            ${districts.length ? `
              <div class="district-row">
                <span class="district-label">Quận huyện:</span>
                ${shownDistricts.map((d) => `
                  <button type="button" class="dchip ${feed.district === d.district ? 'active' : ''}" data-dist="${esc(d.district)}">${esc(d.district)}</button>
                `).join('')}
                ${districts.length > 5 ? `<button type="button" class="dchip" id="toggle-more-dist">${feed.showAllDistricts ? 'Thu gọn' : 'Xem thêm'}</button>` : ''}
              </div>
            ` : ''}

            <div class="species-strip">
              ${primarySp.map((s) => `
                <div class="species-tile ${feed.species_id === s.id ? 'active' : ''}" data-pick-sp="${esc(s.id)}">
                  ${isAdminEdit ? `<button type="button" class="inline-mini-edit" data-ie-sp="${esc(s.id)}" title="Sửa loài">✎</button>` : ''}
                  <div class="species-icon">${s.image_url ? `<img src="${esc(s.image_url)}" alt="${esc(s.name)}" loading="lazy" />` : esc(s.emoji || '🐦')}</div>
                  <span>${esc(s.name)}</span>
                </div>
              `).join('')}
              ${isAdminEdit ? `
                <div class="species-tile" id="ie-add-sp-tile">
                  <div class="species-icon" style="border-style:dashed;">＋</div>
                  <span>Thêm loài</span>
                </div>
              ` : ''}
            </div>
          </div>

          ${moreSp.length ? `
            <div class="species-tags-scroll">
              ${moreSp.map((s) => `
                <button type="button" class="stag ${feed.species_id === s.id ? 'active' : ''}" data-pick-sp="${esc(s.id)}">
                  ${esc(s.emoji || '🐦')} ${esc(s.name)}
                </button>
              `).join('')}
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
                <button type="button" class="${feed.viewMode === 'list' ? 'active' : ''}" data-vmode="list" title="Dạng danh sách">☰</button>
                <button type="button" class="${feed.viewMode === 'grid' ? 'active' : ''}" data-vmode="grid" title="Dạng lưới">⊞</button>
              </div>
            </div>
          </div>

          <div id="feed-results-wrap"></div>
        </div>
      </section>
    `;

    updateFeedListOnly();

    document.getElementById('fc-clear-btn').addEventListener('click', resetFeedFilters);
    document.getElementById('save-search-btn').addEventListener('click', async () => {
      const res = await S.saveSearch(feed.q, { species_id: feed.species_id, province: st.selectedProvince === 'Tất cả' ? '' : st.selectedProvince });
      if (!res.ok) { showToast(res.message, 'error'); if (res.needLogin) openAuthModal('login'); return; }
      showToast('Đã lưu tìm kiếm! Bạn sẽ nhận thông báo khi có chim mới phù hợp.', 'success');
    });
    document.getElementById('ie-edit-brand-btn')?.addEventListener('click', () => {
      window.CCMBInlineEdit.openBrandQuickEdit({ S, openModal, closeModal, showToast, rerender: renderHome });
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
      <section class="section">
        <div class="container">
          ${renderSetupNotice()}
          <div class="section-head">
            <div>
              <h2>Phụ kiện &amp; Sản phẩm hỗ trợ nuôi chim</h2>
              <p>Lồng chim, áo lồng, cám, cóng, cầu đứng, vitamin &amp; dụng cụ chăm sóc</p>
            </div>
            <a href="#/dang-tin" class="btn btn-accent btn-sm">+ Đăng bán phụ kiện</a>
          </div>
          <div class="tabs">
            <button class="tab-btn ${!feed.accessory_category_id ? 'active' : ''}" data-acat="">Tất cả (${st.listings.filter((l) => l.item_type === 'ACCESSORY').length})</button>
            ${cats.map((c) => `<button class="tab-btn ${feed.accessory_category_id === c.id ? 'active' : ''}" data-acat="${esc(c.id)}">${esc(c.icon || '🧺')} ${esc(c.name)}</button>`).join('')}
          </div>
          ${items.length
            ? `<div class="listing-grid">${items.map((l) => renderCard(l, 'grid')).join('')}</div>`
            : `<div class="empty-state"><div class="emoji">🪺</div><h3>Chưa có phụ kiện nào trong mục này</h3><p>Hãy là người đầu tiên đăng bán hoặc quay lại sau nhé.</p></div>`}
        </div>
      </section>
    `;
    appEl.querySelectorAll('[data-acat]').forEach((b) => b.addEventListener('click', () => {
      feed.accessory_category_id = b.getAttribute('data-acat');
      renderAccessories();
    }));
    bindCardActions(appEl);
  }

  // ---------- View 3: Listing Detail ----------
  function renderVideoEmbed(url) {
    const u = String(url || '').trim();
    if (!u) return '';
    const ytMatch = u.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{6,})/);
    if (ytMatch) return `<div class="video-embed-wrap"><iframe src="https://www.youtube.com/embed/${ytMatch[1]}" allowfullscreen loading="lazy" title="Video chim"></iframe></div>`;
    if (/\.(mp4|webm)(\?|$)/i.test(u)) return `<div class="video-embed-wrap"><video src="${esc(u)}" controls preload="metadata"></video></div>`;
    if (/^https?:\/\//i.test(u)) return `<div class="mt-2"><a href="${esc(u)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">▶ Xem video thực tế</a></div>`;
    return '';
  }

  function renderDetail(id) {
    const st = S.getState();
    const l = st.listings.find((x) => x.id === id) || st.myListings.find((x) => x.id === id) || st.adminListings.find((x) => x.id === id);
    if (!l) {
      appEl.innerHTML = `<section class="section"><div class="container"><div class="empty-state"><div class="emoji">🥀</div><h3>Không tìm thấy tin đăng</h3><a href="#/" class="btn btn-primary mt-2">Về trang chủ</a></div></div></section>`;
      return;
    }
    S.incrementView(l.id);

    const imgs = Array.isArray(l.images) && l.images.length ? l.images : [];
    const seller = l.profiles || {};
    const sellerName = l.seller_type === 'SHOP' ? (st.settings.brand.display_name || 'Shop chính chủ') : (seller.full_name || 'Thành viên');
    const isFav = st.favorites.has(l.id);
    const phone = l.contact_phone || seller.phone || st.settings.contact.hotline || '0985290542';
    const phone2 = st.settings.contact.hotline_2 || '0838390083';
    const contactName = st.settings.contact.contact_name || 'Ms Phượng';
    const zaloRaw = l.contact_zalo || seller.zalo || st.settings.contact.zalo_url || phone;
    const zaloHref = window.CCMBSocial ? window.CCMBSocial.safeUrl(zaloRaw) : '';
    const zaloHref2 = window.CCMBSocial && phone2 ? window.CCMBSocial.safeUrl(st.settings.contact.zalo_url_2 || phone2) : '';
    const msgHref = l.seller_type === 'SHOP' && window.CCMBSocial ? window.CCMBSocial.safeUrl(st.settings.contact.messenger_url) : '';
    const canEdit = st.user?.id && (st.user.id === l.user_id || st.user.role === 'ADMIN');
    const related = st.listings.filter((x) => x.id !== l.id && ((l.species_id && x.species_id === l.species_id) || x.province === l.province)).slice(0, 4);

    appEl.innerHTML = `
      <section class="section">
        <div class="container">
          <div class="breadcrumb mb-2">
            <a href="#/">Trang chủ</a><span>/</span>
            <a href="${l.item_type === 'ACCESSORY' ? '#/phu-kien' : '#/'}">${l.item_type === 'ACCESSORY' ? 'Phụ kiện' : 'Chim cảnh'}</a><span>/</span>
            <strong>${esc(l.code || l.title.slice(0, 24))}</strong>
          </div>

          <div class="detail-layout">
            <div>
              <div class="gallery-main" id="dt-main">
                ${imgs[0] ? `<img id="dt-main-img" src="${esc(imgs[0])}" alt="${esc(l.title)}" />` : `<div class="media-placeholder" style="font-size:4rem;">${l.item_type === 'ACCESSORY' ? '🪺' : '🐦'}</div>`}
              </div>
              ${imgs.length > 1 ? `<div class="gallery-thumbs">${imgs.map((u, i) => `<button type="button" class="gthumb ${i === 0 ? 'active' : ''}" data-gthumb="${i}"><img src="${esc(u)}" alt="Ảnh ${i + 1}" /></button>`).join('')}</div>` : ''}
              ${renderVideoEmbed(l.video_url)}

              <div class="card-panel mt-3">
                <h3 style="margin:0 0 8px;">Mô tả chi tiết</h3>
                <p style="margin:0;white-space:pre-line;">${esc(l.description || 'Người đăng chưa thêm mô tả chi tiết.')}</p>
              </div>

              <div class="card-panel mt-3">
                <h3 style="margin:0 0 10px;">Hỏi đáp / Bình luận</h3>
                <form id="dt-comment-form" class="flex-gap mb-2" style="flex-wrap:nowrap;">
                  <input class="input" id="dt-comment-input" placeholder="Hỏi tình trạng chim, giọng hót, xem trực tiếp..." required />
                  <button type="submit" class="btn btn-primary">Gửi</button>
                </form>
                <div id="dt-comments-wrap"><p class="text-muted" style="margin:0;font-size:0.86rem;">Đang tải bình luận...</p></div>
              </div>
            </div>

            <div class="card-panel">
              <div class="flex-between mb-1">
                <div class="flex-gap">
                  <span class="badge ${l.status === 'APPROVED' ? 'badge-ok' : 'badge-muted'}">${esc(LBL.status[l.status] || l.status)}</span>
                  ${l.seller_type === 'SHOP' ? '<span class="badge badge-shop">Shop chính chủ</span>' : ''}
                  ${l.is_pinned ? '<span class="badge badge-warn">📌 Ghim</span>' : ''}
                </div>
                <button type="button" class="fav-btn ${isFav ? 'active' : ''}" id="dt-fav-btn" aria-label="Lưu yêu thích">${isFav ? '♥' : '♡'}</button>
              </div>

              <h1 style="margin:6px 0;font-size:1.3rem;line-height:1.35;">${esc(l.title)}</h1>
              <div class="lcard-price tabular" style="font-size:1.45rem;">${esc(S.formatVND(l.price, l.price_negotiable))}</div>
              <div class="text-muted mt-1" style="font-size:0.83rem;">📍 ${esc([l.ward, l.district, l.province].filter(Boolean).join(', '))} • ${esc(S.timeAgo(l.created_at))} • <span class="tabular">${l.view_count || 0}</span> lượt xem</div>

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
                <div class="flex-between">
                  <div class="seller-row">
                    <span class="seller-avatar" style="width:36px;height:36px;font-size:0.95rem;">${esc(sellerName.slice(0, 1).toUpperCase())}</span>
                    <div>
                      <strong style="display:block;color:var(--text);">${esc(sellerName)}</strong>
                      <small class="text-muted">${Number(seller.rating_count) > 0 ? `${Number(seller.rating_avg).toFixed(1)} ★ (${seller.rating_count} đánh giá) • ` : ''}${Number(seller.sold_count) > 0 ? `${seller.sold_count} đã bán` : 'Người bán tại chimcanhmienbac'}</small>
                    </div>
                  </div>
                </div>
              </div>

              <div class="mt-3" style="display:flex;flex-direction:column;gap:8px;">
                <div class="detail-zalo-box">
                  <strong>Muốn mua liên hệ Zalo (${esc(contactName)}):</strong>
                  <div class="tabular" style="font-size:1.15rem;font-weight:800;color:var(--primary);margin-top:2px;">${esc(phone)}${phone2 ? ` / ${esc(phone2)}` : ''}</div>
                </div>
                ${zaloHref ? `<a href="${esc(zaloHref)}" target="_blank" rel="noopener noreferrer" class="btn btn-accent btn-lg" id="dt-zalo-btn">💬 Chat Zalo ${esc(phone)} (${esc(contactName)})</a>` : ''}
                ${zaloHref2 && phone2 !== phone ? `<a href="${esc(zaloHref2)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-lg">💬 Chat Zalo ${esc(phone2)} (${esc(contactName)})</a>` : ''}
                ${phone ? `<a href="tel:${esc(phone.replace(/\s+/g, ''))}" class="btn btn-primary btn-lg">📞 Gọi ngay: ${esc(phone)}</a>` : ''}
                ${msgHref ? `<a href="${esc(msgHref)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline">⚡ Nhắn Messenger</a>` : ''}
                <div class="flex-gap">
                  <button type="button" class="btn btn-outline" style="flex:1;" id="dt-share-btn">🔗 Copy link &amp; mã tin</button>
                  <button type="button" class="btn btn-outline" id="dt-report-btn">🚩 Báo cáo</button>
                </div>
                ${canEdit ? `<a href="#/sua-tin/${esc(l.id)}" class="btn btn-accent">✎ Chỉnh sửa tin đăng</a>` : ''}
              </div>
            </div>
          </div>

          ${related.length ? `
            <div class="mt-4">
              <h3 class="mb-2">Tin liên quan cùng loài / khu vực</h3>
              <div class="listing-grid">${related.map((x) => renderCard(x, 'grid')).join('')}</div>
            </div>
          ` : ''}
        </div>
      </section>
    `;

    const sharePayload = `[${l.code || ''}] ${l.title} - ${S.formatVND(l.price, l.price_negotiable)} - ${location.href}`;
    document.getElementById('dt-share-btn').addEventListener('click', () => copyText(sharePayload, 'Đã sao chép thông tin & link tin đăng!'));
    document.getElementById('dt-zalo-btn')?.addEventListener('click', () => copyText(sharePayload, 'Đã copy sẵn mã tin — dán vào Zalo nhé!'));
    if (imgs[0]) {
      document.getElementById('dt-main').addEventListener('click', () => openLightbox(document.getElementById('dt-main-img').src));
    }
    appEl.querySelectorAll('[data-gthumb]').forEach((b) => b.addEventListener('click', () => {
      const idx = Number(b.getAttribute('data-gthumb'));
      document.getElementById('dt-main-img').src = imgs[idx];
      appEl.querySelectorAll('[data-gthumb]').forEach((t, i) => t.classList.toggle('active', i === idx));
    }));
    document.getElementById('dt-fav-btn').addEventListener('click', async (e) => {
      const res = await S.toggleFavorite(l.id);
      if (!res.ok) { showToast(res.message, 'error'); if (res.needLogin) openAuthModal('login'); return; }
      e.currentTarget.classList.toggle('active', res.added);
      e.currentTarget.textContent = res.added ? '♥' : '♡';
    });
    document.getElementById('dt-report-btn').addEventListener('click', () => {
      openModal(`
        <div class="modal-head"><h3>Báo cáo tin vi phạm</h3><button class="icon-btn" data-close-modal>✕</button></div>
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

    const loadComments = async () => {
      const wrap = document.getElementById('dt-comments-wrap');
      if (!wrap) return;
      const rows = await S.fetchComments(l.id);
      wrap.innerHTML = rows.length ? rows.map((cm) => `
        <div class="comment-item">
          <div class="flex-between">
            <strong style="font-size:0.86rem;">${esc(cm.profiles?.full_name || 'Thành viên')} ${cm.profiles?.role === 'ADMIN' ? '<span class="badge badge-shop">Admin</span>' : ''}</strong>
            <small class="text-muted">${esc(S.timeAgo(cm.created_at))}</small>
          </div>
          <p style="margin:4px 0 0;font-size:0.9rem;">${esc(cm.content)}</p>
        </div>
      `).join('') : `<p class="text-muted" style="margin:0;font-size:0.86rem;">Chưa có bình luận nào. Hãy đặt câu hỏi đầu tiên!</p>`;
    };
    loadComments();

    document.getElementById('dt-comment-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const inp = document.getElementById('dt-comment-input');
      const res = await S.postComment(l.id, inp.value);
      if (!res.ok) { showToast(res.message, 'error'); if (res.needLogin) openAuthModal('login'); return; }
      inp.value = '';
      showToast('Đã đăng bình luận!', 'success');
      loadComments();
    });

    bindCardActions(appEl);
  }

  // ---------- View 4: Profile & My Listings ----------
  function renderProfile() {
    const st = S.getState();
    if (!st.user?.id) {
      appEl.innerHTML = `
        <section class="section"><div class="container" style="max-width:580px;">
          <div class="empty-state">
            <div class="emoji">👤</div>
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
      <section class="section">
        <div class="container">
          <div class="card-panel mb-3 flex-between">
            <div>
              <h2 style="margin:0;">${esc(st.user.full_name || st.user.email)} ${st.user.role === 'ADMIN' ? '<span class="badge badge-warn">ADMIN</span>' : ''}</h2>
              <p class="text-muted" style="margin:4px 0 0;font-size:0.88rem;">${esc(st.user.email)} • ${esc(st.user.province || 'Hà Nội')}</p>
            </div>
            <div class="flex-gap">
              ${st.user.role === 'ADMIN' ? `<a href="#/admin" class="btn btn-secondary">Vào Admin</a>` : ''}
              <a href="#/dang-tin" class="btn btn-accent">+ Đăng tin</a>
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
                <a href="#/sua-tin/${esc(l.id)}" class="btn btn-sm btn-outline">Sửa</a>
                <button class="btn btn-sm btn-outline" data-my-sold="${esc(l.id)}">${l.status === 'SOLD' ? 'Mở lại' : 'Đã bán'}</button>
                <button class="btn btn-sm btn-danger" data-my-del="${esc(l.id)}">Xóa</button>
              </div>
            </div>
          `).join('')}
        </div>
      ` : `<div class="empty-state"><div class="emoji">📭</div><h3>Bạn chưa đăng tin nào</h3><a href="#/dang-tin" class="btn btn-primary mt-2">Đăng tin đầu tiên</a></div>`;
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
            <button class="btn btn-sm btn-danger" data-ss-del="${esc(ss.id)}">Xóa</button>
          </div>
        </div>
      `).join('') : `<div class="empty-state"><div class="emoji">🔖</div><h3>Chưa có tìm kiếm đã lưu</h3><p>Bấm "Lưu tìm kiếm" ở trang chủ để nhận thông báo khi có chim mới.</p></div>`;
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
    if (path.startsWith('/tin/')) return renderDetail(path.replace('/tin/', ''));
    if (path === '/dang-tin') return window.CCMBListing.renderForm({ appEl, S, showToast, openModal, closeModal, openAuthModal });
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
    if (path === '/admin') return window.CCMBAdmin.render({ appEl, S, showToast, openModal, closeModal, openConfirmModal, openAuthModal });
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
    showToast(on ? 'Đã bật Chỉnh sửa trực tiếp — bấm ✎ ngay trên trang để sửa!' : 'Đã tắt Chỉnh sửa trực tiếp.');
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

  window.CCMBSocial?.mountFloatingContact?.(S, openModal);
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
