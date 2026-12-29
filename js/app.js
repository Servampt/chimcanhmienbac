// Application shell: routing, session gates, chrome, search and shared overlays.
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

  const filters = window.CCMBFilters;
  const feed = { ...filters.defaults, province: S.getState().selectedProvince || filters.defaults.province };
  let isComposing = false;
  // Lightbox / gallery state
  let lbImages = [];
  let lbIndex = 0;
  let zoom = 1, panX = 0, panY = 0, drag, lastTap;
  const zoomLabel = document.getElementById('lb-reset');

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function showToast(msg, type = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = ic(type === 'success' ? 'checkCircle' : type === 'error' ? 'alert' : 'info', 18);
    el.append(document.createTextNode(String(msg)));
    toastContainer.replaceChildren();
    toastContainer.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      setTimeout(() => el.remove(), 220);
    }, 3000);
  }

  // Safari can scroll the document behind a sheet. Restore once, after the last overlay.
  let lockedY = null;
  function syncOverlayLock() {
    const open = modalBackdrop.classList.contains('open') || lightboxBackdrop.classList.contains('open');
    if (open === (lockedY !== null)) return;
    const y = open ? Math.max(0, window.scrollY) : lockedY;
    lockedY = open ? y : null;
    if (open) document.body.style.setProperty('--locked-top', `-${y}px`);
    document.documentElement.classList.toggle('no-scroll', open);
    document.body.classList.toggle('no-scroll', open);
    if (!open) {
      document.body.style.removeProperty('--locked-top');
      window.scrollTo({ top: y, behavior: 'instant' });
    }
  }

  // Native installation prompts are single-use. Never prompt without a click.
  const installHint = document.getElementById('install-hint');
  const install = document.getElementById('install-app');
  const iosHint = document.getElementById('install-ios');
  const dismissKey = 'ccmb.install.dismissed';
  const safari = (/iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) &&
    /Version\/.*Safari/.test(navigator.userAgent);
  let pendingInstall, dismissed = false;
  try { dismissed = localStorage.getItem(dismissKey) === '1'; } catch {}
  function refreshInstall() {
    install.hidden = !pendingInstall;
    iosHint.hidden = !!pendingInstall || !safari;
    installHint.hidden = dismissed || navigator.standalone || matchMedia('(display-mode: standalone)').matches ||
      (install.hidden && iosHint.hidden) || !['/', '/gioi-thieu', '/ho-so'].includes(getRoute().path);
  }
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    pendingInstall = event;
    refreshInstall();
  });
  window.addEventListener('hashchange', refreshInstall);
  window.addEventListener('appinstalled', () => {
    pendingInstall = null;
    dismissed = true;
    refreshInstall();
  });
  document.getElementById('install-dismiss').onclick = () => {
    dismissed = true;
    try { localStorage.setItem(dismissKey, '1'); } catch {}
    refreshInstall();
  };
  install.onclick = async () => {
    const request = pendingInstall;
    if (!request) return;
    pendingInstall = null;
    refreshInstall();
    try { await request.prompt(); } catch { showToast('Chưa thể cài app. Vui lòng thử lại sau.'); }
  };
  refreshInstall();

  const openers = new Map();
  function rememberFocus(layer) {
    if (!layer.classList.contains('open')) openers.set(layer, document.activeElement);
  }
  function restoreFocus(layer) {
    const opener = openers.get(layer);
    openers.delete(layer);
    if (opener?.isConnected && !lightboxBackdrop.classList.contains('open')) opener.focus({ preventScroll:true });
  }
  function focusTargets(layer) {
    return [...layer.querySelectorAll('button,input,select,textarea,a[href],iframe,video[controls],[tabindex],[contenteditable="true"]')]
      .filter(el => el.tabIndex >= 0 && !el.matches(':disabled') && !el.closest('[inert]') &&
        el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
  }
  document.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || e.isComposing) return;
    const layer = [lightboxBackdrop, modalBackdrop].find(el => el.classList.contains('open'));
    if (!layer) return;
    const targets = focusTargets(layer);
    const index = targets.indexOf(document.activeElement);
    if (index < 0 || index === (e.shiftKey ? 0 : targets.length - 1)) {
      e.preventDefault();
      (targets[e.shiftKey ? targets.length - 1 : 0] || layer).focus();
    }
  }, true);

  function openModal(html, extraClass = '') {
    rememberFocus(modalBackdrop);
    closePalette();
    modalBox.className = extraClass ? `modal ${extraClass}` : 'modal';
    modalBox.innerHTML = html;
    modalBackdrop.setAttribute('aria-label', modalBox.querySelector('h2,h3')?.textContent.trim() || 'Hộp thoại');
    modalBackdrop.classList.add('open');
    (focusTargets(modalBox)[0] || modalBackdrop).focus({ preventScroll:true });
    syncOverlayLock();
    modalBox.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));
  }

  function closeModal() {
    modalBackdrop.classList.remove('open');
    restoreFocus(modalBackdrop);
    syncOverlayLock();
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
    drag = lastTap = null;
    setZoom(1);
    const current = lbImages[lbIndex];
    lightboxImg.src = current.src;
    lightboxImg.alt = current.alt || current.caption || 'Xem ảnh phóng to';
    const capEl = document.getElementById('lb-caption');
    if (capEl) {
      capEl.textContent = current.caption || '';
      capEl.hidden = !current.caption;
    }
    const neighbors = new Set([-1, 1].map(delta => lbImages[(lbIndex + delta + lbImages.length) % lbImages.length].src));
    neighbors.delete(current.src);
    for (const src of neighbors) {
      const image = new Image();
      image.fetchPriority = 'low';
      image.src = src;
    }
    const ctr = document.getElementById('lb-counter');
    if (ctr) ctr.textContent = `${lbIndex + 1} / ${lbImages.length}`;
    const prev = document.getElementById('lb-prev');
    const next = document.getElementById('lb-next');
    const showNav = lbImages.length > 1;
    if (prev) prev.style.display = showNav ? 'grid' : 'none';
    if (next) next.style.display = showNav ? 'grid' : 'none';
  }
  function openLightbox(imagesOrSrc, startIdx = 0) {
    lbImages = [].concat(imagesOrSrc).map(entry => {
      const rawSrc = typeof entry === 'string' ? entry : entry?.src;
      const src = window.CCMBUtil.image(rawSrc);
      if (!src) return null;
      return {
        src,
        caption: typeof entry === 'object' && entry?.caption ? String(entry.caption).trim() : '',
        alt: typeof entry === 'object' && entry?.alt ? String(entry.alt).trim() : ''
      };
    }).filter(Boolean);
    if (!lbImages.length) return;
    rememberFocus(lightboxBackdrop);
    lbIndex = Math.max(0, Math.min(startIdx, lbImages.length - 1));
    updateLightboxView();
    lightboxBackdrop.setAttribute('aria-hidden','false');
    lightboxBackdrop.classList.add('open');
    document.getElementById('lb-close').focus({ preventScroll:true });
    document.addEventListener('keydown', lightboxKeys);
    syncOverlayLock();
  }
  function stepLightbox(delta) {
    if (lbImages.length < 2) return;
    lbIndex = (lbIndex + delta + lbImages.length) % lbImages.length;
    updateLightboxView();
  }
  function closeLightbox() {
    if (lightboxBackdrop.contains(document.activeElement)) document.activeElement.blur();
    lightboxBackdrop.setAttribute('aria-hidden','true');
    lightboxBackdrop.classList.remove('open');
    const capEl = document.getElementById('lb-caption');
    if (capEl) { capEl.textContent = ''; capEl.hidden = true; }
    restoreFocus(lightboxBackdrop);
    document.removeEventListener('keydown', lightboxKeys);
    lbImages = [];
    drag = lastTap = null;
    lightboxImg.removeAttribute('src');
    syncOverlayLock();
  }

  modalBackdrop.addEventListener('click', (e) => { if (e.target === modalBackdrop) closeModal(); });
  lightboxBackdrop.addEventListener('click', (e) => { if (e.target === lightboxBackdrop) closeLightbox(); });
  document.getElementById('lb-close')?.addEventListener('click', (e) => { e.stopPropagation(); closeLightbox(); });
  document.getElementById('lb-prev')?.addEventListener('click', (e) => { e.stopPropagation(); stepLightbox(-1); });
  document.getElementById('lb-next')?.addEventListener('click', (e) => { e.stopPropagation(); stepLightbox(1); });
  function setZoom(next, x = panX, y = panY) {
    zoom = Math.min(2.5, Math.max(1, next));
    const clamp = (value, size) => {
      const limit = size * (zoom - 1) / 2;
      return Math.min(limit, Math.max(-limit, value));
    };
    panX = clamp(x, lightboxImg.offsetWidth);
    panY = clamp(y, lightboxImg.offsetHeight);
    lightboxImg.style.transform = `translate3d(${panX}px,${panY}px,0) scale(${zoom})`;
    lightboxImg.style.cursor = zoom > 1 ? 'grab' : 'zoom-in';
    zoomLabel.textContent = zoom + '×';
  }
  const zoomIn = () => setZoom(zoom + .5);
  const zoomOut = () => setZoom(zoom - .5);
  document.getElementById('lb-plus').onclick = zoomIn;
  document.getElementById('lb-minus').onclick = zoomOut;
  zoomLabel.onclick = () => setZoom(1);
  lightboxImg.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return;
    lightboxImg.setPointerCapture(e.pointerId);
    drag = { id:e.pointerId, x:e.clientX, y:e.clientY, left:panX, top:panY };
  };
  lightboxImg.onpointermove = e => {
    if (drag?.id !== e.pointerId || zoom === 1) return;
    setZoom(zoom, drag.left + e.clientX - drag.x, drag.top + e.clientY - drag.y);
  };
  lightboxImg.onpointercancel = () => { drag = lastTap = null; };
  lightboxImg.onpointerup = e => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag = null;
    if (Math.hypot(dx,dy) > 10) {
      lastTap = null;
      if (zoom === 1 && dy > Math.max(72, Math.abs(dx) * 1.3)) return closeLightbox();
      if (zoom === 1 && Math.abs(dx) > Math.max(45, Math.abs(dy))) stepLightbox(dx < 0 ? 1 : -1);
      return;
    }
    if (lastTap && e.timeStamp - lastTap.time < 330 && Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y) < 32) {
      const rect = lightboxImg.getBoundingClientRect();
      setZoom(zoom > 1 ? 1 : 2.5, 1.5*(rect.left + rect.width/2 - e.clientX), 1.5*(rect.top + rect.height/2 - e.clientY));
      lastTap = null;
    } else lastTap = { x:e.clientX, y:e.clientY, time:e.timeStamp };
  };
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !e.isComposing && !lightboxBackdrop.classList.contains('open') && modalBackdrop.classList.contains('open')) closeModal();
  });
  function lightboxKeys(e) {
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') return closeLightbox();
    const keys = new Map([['ArrowLeft', () => stepLightbox(-1)], ['ArrowRight', () => stepLightbox(1)],
      ['+', zoomIn], ['=', zoomIn], ['-', zoomOut], ['0', () => setZoom(1)]]);
    if (keys.has(e.key)) { e.preventDefault(); keys.get(e.key)(); }
  }

  async function copyTextSafe(text, label = 'Đã sao chép') {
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
      try {
        if (document.execCommand('copy')) { showToast(label, 'success'); return true; }
      } finally { ta.remove(); }
    } catch {}
    openModal(`<h2>Sao chép thủ công</h2><p>Nhấn giữ phần đã chọn rồi chọn Sao chép.</p>
      <textarea class="manual-copy" readonly rows="5" aria-label="Nội dung cần sao chép"></textarea>
      <button class="btn btn-primary" data-close-modal>Đóng</button>`);
    const field = modalBox.querySelector('textarea');
    field.value = text;
    field.focus();
    field.select();
    field.setSelectionRange(0, field.value.length);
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
  scrollTopBtn?.addEventListener('click', () => window.scrollTo({ top: 0 }));

  function getRoute() {
    const raw = (location.hash || '#/').slice(1);
    const i = raw.indexOf('?');
    return { path: (i < 0 ? raw : raw.slice(0, i)) || '/', params: new URLSearchParams(i < 0 ? '' : raw.slice(i + 1)) };
  }

  function syncFilters() {
    if (getRoute().path !== '/') return;
    const hash = filters.hash(feed);
    if (hash !== (location.hash || '#/')) history.replaceState(history.state, '', hash);
  }

  function currentProvince(st) {
    return getRoute().path === '/' ? feed.province : st.selectedProvince;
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
    document.getElementById('header-loc-text').textContent = currentProvince(st) || 'Hà Nội';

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
    authBtn.disabled = !st.authReady;
    authBtn.textContent = st.user?.id ? (st.user.full_name || 'Tài khoản').slice(0, 12) : 'Đăng nhập';

    const spList = document.getElementById('footer-species-links');
    spList.innerHTML = st.species.filter((s) => s.is_active !== false && s.group_type === 'PRIMARY').slice(0, 6)
      .map((s) => `<li><a href="#/?species=${encodeURIComponent(s.id)}">${esc(s.name)}</a></li>`).join('');

    const cLinks = window.CCMBSocial ? window.CCMBSocial.getContactLinks(st.settings.contact) : [];
    document.getElementById('footer-contact-links').innerHTML = [
      ...cLinks.map((it) => `<a href="${esc(it.href)}" ${it.external ? 'target="_blank" rel="noopener noreferrer"' : ''}>${ic(it.iconName, 15)} ${esc(it.label)}</a>`),
      `<a href="#/lien-he">${ic('mail', 15)} Gửi tin nhắn Admin</a>`
    ].join('');

    const curPath = getRoute().path;
    document.body.classList.toggle('is-reels', curPath === '/clip');
    document.body.classList.toggle('is-authoring', curPath === '/dang-tin' || curPath.startsWith('/sua-tin/') || curPath === '/admin');
    window.CCMB_Compare.refresh();
    const c = st.settings.contact;
    const call = document.getElementById('nav-call');
    call.href = 'tel:' + c.hotline;
    call.innerHTML = ic('phone',15) + esc(c.contact_name + ' · ' + c.hotline);
    document.querySelectorAll('[data-nav]').forEach(link => link.classList.toggle('active', curPath === link.dataset.nav || (link.dataset.nav === '/cam-nang' && curPath.startsWith('/cam-nang/'))));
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
    if (st.error) {
      const contact = st.settings.contact;
      return `<div class="setup-banner mb-2" role="alert">
        <span>${esc(st.error)}</span><div class="flex-gap">
          ${!st.live && ['localhost','127.0.0.1'].includes(location.hostname) ? '<button class="btn btn-outline" id="open-sb-setup-btn">Cấu hình Supabase</button>' : ''}
          <button type="button" class="btn btn-outline" data-retry-load>Thử tải lại</button>
          <a class="btn btn-zalo" target="_blank" rel="noopener noreferrer" href="${esc(window.CCMBUtil.zaloUrl(contact))}">Nhắn Zalo ${esc(contact.contact_name)} · ${esc(contact.hotline)}</a>
        </div></div>`;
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
    const selected = currentProvince(st);
    const provinces = [...new Set(st.locations.map((l) => l.province).filter(Boolean))];
    openModal(`
      <div class="modal-head"><h3>Chọn khu vực Miền Bắc</h3><button class="icon-btn" type="button" data-close-modal aria-label="Đóng">${ic('x', 18)}</button></div>
      <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
        <button type="button" class="btn ${selected === 'Tất cả' ? 'btn-primary' : 'btn-outline'}" data-pick-prov="Tất cả">Tất cả Miền Bắc</button>
        ${provinces.map((p) => `<button type="button" class="btn ${selected === p ? 'btn-primary' : 'btn-outline'}" data-pick-prov="${esc(p)}">${esc(p)}</button>`).join('')}
      </div>
    `);
    modalBox.querySelectorAll('[data-pick-prov]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const province = btn.dataset.pickProv;
        Object.assign(feed, { province, district: '' });
        syncFilters();
        S.setProvince(province);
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
        <div class="field mb-2"><label for="auth-email">Email</label><input id="auth-email" type="email" class="input" name="email" autocomplete="username" required placeholder="ban@example.com" /></div>
        <div class="field mb-3"><label for="auth-password">Mật khẩu</label><input id="auth-password" type="password" class="input" name="password" autocomplete="${isLogin ? 'current-password' : 'new-password'}" minlength="6" required placeholder="Ít nhất 6 ký tự" /></div>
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
      try {
        const res = isLogin
          ? await S.signIn(fd.get('email'), fd.get('password'))
          : await S.signUp(fd.get('email'), fd.get('password'), fd.get('fullName'));
        showToast(res.message, res.ok ? 'success' : 'error');
        if (res.ok && btn.isConnected) closeModal();
      } catch {
        showToast('Không thể kết nối. Vui lòng thử lại.', 'error');
      } finally {
        btn.disabled = false;
      }
    });
  }

  // Share small dependencies explicitly. No ES modules or runtime loader required.
  const normalize = (value) => window.CCMBSearch
    ? window.CCMBSearch.norm(value)
    : String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().trim().replace(/\s+/g, ' ');
  function matches(l, query) {
    if (window.CCMBSearch) return window.CCMBSearch.matchesListing(l, query, S.getState().species);
    const text = normalize([l.code, l.title, l.description, l.bird_traits, l.province, l.district,
      l.species?.name, l.accessory_categories?.name].join(' '));
    return normalize(query).split(' ').every(word => text.includes(word));
  }
  const ui = { S, LBL, appEl, mobileBuyBar, feed, ic, esc, showToast, openModal, closeModal, openConfirmModal,
    openAuthModal, copyText: copyTextSafe, renderSetupNotice, openLocationPicker, openLightbox, render, normalize, matches, syncFilters };
  Object.assign(ui, window.CCMB_Cards(ui));
  window.CCMB_Compare.init(ui);
  let matcher;
  ui.openMatcher = async () => {
    const ticket = revision;
    try {
      await loadFeature('matcher');
      if (ticket !== revision) return;
      matcher ??= window.CCMB_Matcher(ui);
      matcher();
    } catch { showToast('Chưa tải được trợ lý. Vui lòng thử lại.', 'error'); }
  };
  ui.openShowroom = async (listings, startIndex = 0) => {
    const ticket = revision;
    const approved = (Array.isArray(listings) ? listings : []).filter((l) => l && l.status === 'APPROVED');
    if (!approved.length) {
      return showToast('Chưa có tin đang bán phù hợp để trình chiếu.', 'info');
    }
    try {
      await loadFeature('showroom');
      if (ticket !== revision || !window.CCMB_Showroom) return;
      window.CCMB_Showroom.open({
        listings: approved, startIndex, S, LBL, ic, esc,
        copyText: copyTextSafe, buildInquiryMessage: ui.buildInquiryMessage, showToast
      });
    } catch { showToast('Chưa tải được chế độ trình chiếu. Vui lòng thử lại.', 'error'); }
  };
  const { renderHome, updateFeedListOnly, unmount: unmountHome, renderFeedback, bindFeedback, renderRecentSection } = window.CCMB_Home(ui);
  Object.assign(ui, { renderFeedback, bindFeedback, renderRecentSection });
  let renderDetail;
  const { renderNotFound, renderAccessories, renderProfile, renderAbout, renderCareGuides, renderContactPage, renderNotificationsView, renderFavoritesView } = window.CCMB_Pages(ui);

  document.addEventListener('error', (event) => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement) || img.dataset.fallback) return;
    img.dataset.fallback = '1';
    if (img.closest('.fb-card')) {
      const wrap = img.closest('.feedback-strip-section');
      img.closest('.fb-card').remove();
      if (!wrap?.querySelector('.fb-card')) wrap?.remove();
      return;
    }
    img.classList.add('is-loaded');
    if (img.classList.contains('atelier-art')) img.src = 'assets/atelier.webp';
    else {
      img.alt = 'Ảnh chưa khả dụng';
      img.src = 'assets/photo-unavailable.svg';
    }
  }, true);
  appEl.addEventListener('click', async e => {
    if (e.target.closest('#open-sb-setup-btn')) openSupabaseConnectModal();
    const retry = e.target.closest('[data-retry-load]');
    if (!retry) return;
    if (!S.getState().live) return location.reload();
    retry.disabled = true;
    retry.textContent = 'Đang tải…';
    await S.refreshPublicData();
    if (retry.isConnected) render();
  });

  const searchForm = document.getElementById('header-search-form');
  const searchInput = document.getElementById('header-search-input');
  const palette = document.getElementById('suggestions');
  searchInput.maxLength = 200;
  let options = [], active = -1, pendingAnchor = '';

  function closePalette() {
    palette.hidden = true;
    palette.replaceChildren();
    searchInput.setAttribute('aria-expanded', 'false');
    searchInput.removeAttribute('aria-activedescendant');
    active = -1;
    options = [];
  }

  function revealHome(id) {
    if (getRoute().path !== '/') {
      pendingAnchor = id;
      location.hash = filters.hash(feed);
    } else {
      syncFilters();
      renderHome();
      document.getElementById(id)?.scrollIntoView();
    }
  }

  const historyKey = 'ccmb_search_history';
  let terms = [];
  try {
    const saved = JSON.parse(localStorage.getItem(historyKey));
    if (Array.isArray(saved)) terms = saved.filter(t => typeof t === 'string' && t.trim() && t.length <= 200).slice(0, 5);
  } catch {}

  function choose(index) {
    const item = options[index];
    closePalette();
    searchInput.blur();
    if (item?.type === 'clear') {
      terms = [];
      try { localStorage.removeItem(historyKey); } catch {}
      return;
    }
    if (item?.type === 'recent') searchInput.value = item.term;
    const term = filters.query(searchInput.value).trim();
    if (term) {
      terms = [term, ...terms.filter(t => normalize(t) !== normalize(term))].slice(0, 5);
      try { localStorage.setItem(historyKey, JSON.stringify(terms)); } catch {}
    }
    if (item?.type === 'listing') {
      location.hash = '#/tin/' + encodeURIComponent(item.row.id);
      return;
    }
    if (item?.type === 'intent') {
      const intent = item.intent;
      if (intent.species) {
        feed.item_type = 'BIRD';
        feed.species_id = intent.species.id;
        feed.accessory_category_id = '';
      }
      if (intent.price) {
        feed.priceMin = intent.price.priceMin;
        feed.priceMax = intent.price.priceMax;
      }
      feed.q = intent.remainder || '';
      searchInput.value = feed.q;
      revealHome('market-feed');
      return;
    }
    if (item?.row) {
      feed.species_id = item.type === 'species' ? item.row.id : '';
      feed.accessory_category_id = item.type === 'category' ? item.row.id : '';
      feed.item_type = item.type === 'species' ? 'BIRD' : 'ACCESSORY';
      if (item.type === 'category') feed.gender = feed.age_group = '';
      searchInput.value = '';
    }
    feed.q = filters.query(searchInput.value);
    revealHome('market-feed');
  }

  function suggest() {
    closePalette();
    const key = normalize(searchInput.value);
    if (isComposing || document.activeElement !== searchInput) return;
    if (!key) {
      if (!terms.length) return;
      options = [...terms.map(term => ({ type: 'recent', term })), { type: 'clear' }];
    } else {
      const st = S.getState();
      const intent = window.CCMBSearch ? window.CCMBSearch.parseIntent(searchInput.value, st.species) : null;
      const categories = [...st.species.map(row => ({ row, type: 'species' })),
        ...st.accessoryCategories.map(row => ({ row, type: 'category' }))];
      options = [];
      if (intent?.hasIntent && (intent.price || (intent.species && intent.tokens.length === 0))) {
        options.push({ type: 'intent', intent });
      }
      options.push(...categories.filter(({ row }) => row.is_active !== false && normalize(row.name).includes(key)).slice(0,5));
      options.push(...st.listings.filter(l => matches(l, searchInput.value)).slice(0,5).map(row => ({ row, type: 'listing' })), { type: 'all' });
    }
    palette.innerHTML = options.map(({ row, type, term, intent }, i) => {
      const photo = window.CCMBUtil.image(row?.images?.[0] || row?.image_url);
      if (type === 'intent') {
        return `<div id="suggest-${i}" role="option" aria-selected="false" data-option="${i}" class="suggest-intent">
          ${ic('sparkles', 18)}
          <span>Áp dụng nhanh: <strong>${esc(intent.summary)}</strong></span>
          ${ic('arrowRight', 15)}
        </div>`;
      }
      return `<div id="suggest-${i}" role="option" aria-selected="false" data-option="${i}">
        ${photo ? `<img decoding="async" src="${esc(photo)}" alt="">` : ic(type === 'category' ? 'cage' : ['all', 'recent', 'clear'].includes(type) ? 'search' : 'bird', 19)}
        <span>${esc(term || row?.title || row?.name || (type === 'clear' ? 'Xóa lịch sử tìm kiếm' : 'Xem tất cả kết quả'))}</span>
        ${type === 'listing' ? `<strong>${esc(S.formatVND(row.price, row.price_negotiable))}</strong>` : ic('arrowRight', 15)}
      </div>`;
    }).join('');
    palette.hidden = false;
    searchInput.setAttribute('aria-expanded', 'true');
  }

  function onSearch(e) {
    if (isComposing || e?.isComposing) return;
    const query = filters.query(searchInput.value);
    if (feed.q !== query) {
      feed.q = query;
      if (getRoute().path === '/') {
        syncFilters();
        updateFeedListOnly();
      }
    }
    suggest();
  }
  searchInput.addEventListener('compositionstart', () => { isComposing = true; closePalette(); });
  searchInput.addEventListener('compositionend', () => { isComposing = false; onSearch(); });
  searchInput.addEventListener('input', onSearch);
  searchInput.addEventListener('focus', suggest);
  searchInput.addEventListener('keydown', (e) => {
    if (isComposing || e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (palette.hidden && searchInput.value) { searchInput.value = ''; onSearch(); }
      else if (palette.hidden) searchInput.blur();
      closePalette();
      return;
    }
    if (e.key === 'Enter') { e.preventDefault(); choose(active); return; }
    if (!options.length || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    if (active !== -1) palette.children[active].setAttribute('aria-selected','false');
    active = (active + (e.key === 'ArrowDown' ? 1 : active === -1 ? 0 : -1) + options.length) % options.length;
    const option = palette.children[active];
    searchInput.setAttribute('aria-activedescendant', option.id);
    option.setAttribute('aria-selected','true');
    option.scrollIntoView({ block: 'nearest' });
  });
  searchForm.addEventListener('submit', e => { e.preventDefault(); if (!isComposing) choose(active); });
  palette.addEventListener('mousedown', e => e.preventDefault());
  palette.addEventListener('click', e => {
    const el = e.target.closest('[data-option]');
    if (el) choose(Number(el.dataset.option));
  });
  document.addEventListener('pointerdown', e => { if (!searchForm.contains(e.target)) closePalette(); });
  document.addEventListener('focusin', e => { if (!searchForm.contains(e.target)) closePalette(); });
  document.addEventListener('keydown', e => {
    if (e.key !== '/' || e.isComposing || e.metaKey || e.altKey || e.ctrlKey || document.body.classList.contains('no-scroll') ||
      e.target.closest('input,select,textarea,[contenteditable]')) return;
    e.preventDefault();
    searchInput.focus();
    searchInput.select();
  });
  document.getElementById('nav-finder').addEventListener('click', () => revealHome('bird-finder-section'));
  // Only public route chunks are speculatively fetched. Admin stays behind the role gate.
  const chunks = new Map([['/clip','reels'], ['/cam-nang','guides']]);
  const chunkUrl = name => 'js/views/' + name + '.js?v=20261230-ccmb30';
  const prefetched = new Set();
  function hint(event) {
    if (navigator.connection?.saveData) return;
    const href = event.target.closest?.('a[href]')?.getAttribute('href');
    const name = href?.startsWith('#/') && chunks.get('/' + href.split('/')[1]);
    if (!name || prefetched.has(name)) return;
    prefetched.add(name);
    const link = document.createElement('link');
    link.rel = 'prefetch'; link.as = 'script'; link.href = chunkUrl(name);
    document.head.append(link);
  }
  document.addEventListener('pointerover', hint, { passive: true });
  document.addEventListener('touchstart', hint, { passive: true });
  const loading = new Map();
  let reels, guides, revision = 0;
  function showPublicView(name, path) {
    const ticket = revision;
    function mount() {
      if (ticket !== revision || getRoute().path !== path) return;
      if (name === 'reels') {
        reels ??= window.CCMB_Reels(ui);
        return reels.render();
      }
      appEl.innerHTML = '<div class="route-loading" role="status">Đang tải cẩm nang…</div>';
      if (!S.getState().ready) return;
      return S.ensureGuides().then(() => {
        if (ticket !== revision || getRoute().path !== path) return;
        guides ??= window.CCMB_Guides(ui);
        return guides(path.slice('/cam-nang/'.length));
      });
    }
    if (name === 'reels' ? window.CCMB_Reels : window.CCMB_Guides) return mount();
    appEl.innerHTML = '<div class="route-loading" role="status">Đang tải…</div>';
    if (!loading.has(name)) loading.set(name, new Promise((resolve,reject) => {
      const script = document.createElement('script');
      script.src = chunkUrl(name);
      script.onload = resolve;
      script.onerror = () => { loading.delete(name); script.remove(); reject(); };
      document.head.append(script);
    }));
    return loading.get(name).then(mount, () => {
      if (ticket !== revision || getRoute().path !== path) return;
      appEl.innerHTML = '<div class="route-loading"><a href="#/">Về chợ chim</a><button class="btn btn-primary">Thử tải lại</button></div>';
      appEl.querySelector('button').onclick = render;
    });
  }
  // Editor and Studio code are never needed to browse listings. Only constants below
  // can select a chunk, and a failed request can be retried without reloading the SPA.
  const features = {
    matcher: 'js/features/matcher.js?v=20261230-ccmb30',
    showroom: 'js/features/showroom.js?v=20261230-ccmb30',
    detail: 'js/views/detail.js?v=20261230-ccmb30',
    systemStatus: 'js/features/system-status.js?v=20261230-ccmb30',
    admin: 'js/features/admin-panel.js?v=20261230-ccmb30',
    listing: 'js/features/listing.js?v=20261230-ccmb30',
    studio: 'js/features/share-card.js?v=20261230-ccmb30'
  };
  function loadFeature(key) {
    if (!loading.has(key)) loading.set(key, new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = features[key];
      script.onload = resolve;
      script.onerror = () => {
        loading.delete(key);
        script.remove();
        reject(new Error('Không tải được tính năng. Vui lòng thử lại.'));
      };
      document.head.append(script);
    }));
    return loading.get(key);
  }
  const loadAdminPanel = () => Promise.all([loadFeature('admin'), loadFeature('systemStatus')]).then(() => window.CCMBAdmin);
  // Keep the same API for every entry point (cards, detail and the admin panel).
  const studio = {};
  for (const method of ['openShareCardModal', 'openBatch', 'openDepositSlip', 'openCareCard', 'openCompareCard']) {
    studio[method] = async options => {
      const ticket = revision;
      try {
        await loadFeature('studio');
        if (ticket !== revision || window.CCMBShareCard === studio) return;
        await window.CCMBShareCard[method](options);
      } catch { showToast('Không mở được Studio ảnh. Vui lòng thử lại.', 'error'); }
    };
  }
  window.CCMBShareCard ??= studio;

  if ('serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
        .catch(() => console.warn('Chưa bật được trang dự phòng khi mất mạng.'));
    }, { once: true });
  }

  // ---------- Router ----------
  const memberRoutes = new Set(['/ho-so', '/yeu-thich', '/thong-bao', '/dang-tin', '/admin']);
  const needsAccount = (path) => memberRoutes.has(path) || path.startsWith('/sua-tin/');

  function renderGate(message, allowLogin = false) {
    const { authReady, authError } = S.getState();
    appEl.innerHTML = `<section class="section"><div class="container"><div class="empty-state" role="status">
      <div class="emoji">${ic('user', 30)}</div><h2>${esc(message)}</h2>
      ${allowLogin ? '<button class="btn btn-primary mt-2" id="route-login">Đăng nhập / Đăng ký</button>' : ''}
      ${authError ? '<button class="btn btn-outline mt-2" id="route-retry">Thử lại</button>' : ''}
      ${authReady ? '<a class="btn btn-outline mt-2" href="#/">Về trang chủ</a>' : ''}
    </div></div></section>`;
    document.getElementById('route-login')?.addEventListener('click', () => openAuthModal());
    document.getElementById('route-retry')?.addEventListener('click', S.revalidateSession);
  }

  function render() {
    const { path, params } = getRoute();
    revision++;
    reels?.unmount();
    guides?.unmount?.();
    window.CCMBListing?.dispose?.();
    if (path !== '/') unmountHome();
    if (path === '/') {
      const st = S.getState();
      const state = filters.read(params, st);
      if (!location.hash) {
        state.province = st.selectedProvince || filters.defaults.province;
      }
      if (!params.has('view')) state.viewMode = window.CCMBCatalog.mode();
      Object.assign(feed, state);
      if (!isComposing && searchInput.value.trim() !== feed.q) searchInput.value = feed.q;
      if (st.ready) syncFilters();
    }
    updateChrome();

    if (needsAccount(path)) {
      const { authReady, authError, user } = S.getState();
      if (!authReady) return renderGate('Đang xác minh tài khoản…');
      if (!user) return renderGate(authError || 'Đăng nhập để tiếp tục', true);
      if (path === '/admin' && user.role !== 'ADMIN') return renderGate('Chỉ quản trị viên được vào trang này.');
    }
    if (path === '/') {
      renderHome();
      if (pendingAnchor && S.getState().ready) {
        document.getElementById(pendingAnchor)?.scrollIntoView({ behavior: 'instant' });
        pendingAnchor = '';
      }
      return;
    }
    if (path === '/clip') return showPublicView('reels', path);
    if (path === '/cam-nang' || path.startsWith('/cam-nang/')) return showPublicView('guides', path);
    if (path === '/gioi-thieu') return renderAbout();
    if (path === '/phu-kien') return renderAccessories();
    if (path === '/kinh-nghiem') return renderCareGuides();
    if (path.startsWith('/tin/')) {
      if (!window.CCMB_Detail) {
        const ticket = revision;
        appEl.innerHTML = '<div class="route-loading" role="status">Đang tải tin…</div>';
        return loadFeature('detail').then(() => {
          if (ticket === revision && getRoute().path === path) render();
        }, () => {
          if (ticket !== revision) return;
          appEl.innerHTML = '<div class="route-loading"><button class="btn btn-outline">Thử tải lại</button></div>';
          appEl.querySelector('button').onclick = render;
        });
      }
      renderDetail ??= window.CCMB_Detail(ui);
      return renderDetail(path.slice(5));
    }
    if ((path === '/dang-tin' || path.startsWith('/sua-tin/')) && !window.CCMBListing) {
      const ticket = revision;
      appEl.innerHTML = '<div class="route-loading" role="status">Đang tải biểu mẫu…</div>';
      return loadFeature('listing').then(() => {
        if (ticket === revision && getRoute().path === path && window.CCMBListing) render();
      }, () => {
        if (ticket !== revision || getRoute().path !== path) return;
        appEl.innerHTML = '<div class="route-loading"><button class="btn btn-outline">Thử tải lại biểu mẫu</button></div>';
        appEl.querySelector('button').onclick = render;
      });
    }
    if (path === '/dang-tin') return window.CCMBListing.renderForm({ appEl, S, renderCard: ui.renderCard, showToast, openModal, closeModal, openAuthModal, editListing: S.consumeCloneDraft() });
    if (path.startsWith('/sua-tin/')) {
      const id = path.replace('/sua-tin/', '');
      const st = S.getState();
      const allowed = st.user.role === 'ADMIN' ? st.adminListings : st.myListings;
      const target = allowed.find((x) => x.id === id && (st.user.role === 'ADMIN' || x.user_id === st.user.id));
      if (!target) return renderGate('Tin không tồn tại hoặc bạn không có quyền chỉnh sửa.');
      return window.CCMBListing.renderForm({ appEl, S, renderCard: ui.renderCard, showToast, openModal, closeModal, openAuthModal, editListing: target });
    }
    if (path === '/yeu-thich') return renderFavoritesView();
    if (path === '/thong-bao') return renderNotificationsView();
    if (path === '/lien-he') return renderContactPage();
    if (path === '/ho-so') return renderProfile();
    if (path === '/admin') {
      if (window.CCMBAdmin && window.CCMBSystemStatus) {
        return window.CCMBAdmin.render(ui);
      }
      appEl.innerHTML = `<section class="section"><div class="container"><div class="card-panel" style="text-align:center;padding:32px;"><p class="text-muted" style="margin:0;">Đang tải bảng quản trị...</p></div></div></section>`;
      const ticket = revision;
      loadAdminPanel()
        .then((adm) => {
          if (ticket === revision && S.getState().user?.role === 'ADMIN' && getRoute().path === '/admin' && adm) {
            adm.render(ui);
          }
        })
        .catch((err) => {
          if (ticket === revision && S.getState().user?.role === 'ADMIN' && getRoute().path === '/admin') {
            appEl.innerHTML = `<section class="section"><div class="container"><div class="error-banner">${esc(err.message)}</div></div></section>`;
          }
        });
      return;
    }
    return renderNotFound();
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
    if (!S.getState().error) showToast('Đã làm mới dữ liệu.');
    render();
  });

  window.CCMBSocial?.mountFloatingContact?.(S);
  let identity = '';
  let initialized = false, initialFeedShown = false;
  S.subscribe((st, reason) => {
    const next = `${st.user?.id || ''}:${st.user?.role || ''}`;
    const changed = identity !== next;
    identity = next;
    if (!initialized) {
      if ((reason === 'feed-preview' || reason === 'swr-hydrate') && !initialFeedShown && getRoute().path === '/') {
        initialFeedShown = true;
        return render();
      }
      return updateChrome();
    }
    if (changed) {
      closeModal();
      closeLightbox();
      modalBox.replaceChildren();
    }
    if (changed || (needsAccount(getRoute().path) && !st.user)) render();
    else updateChrome();
  });
  let previousPath = getRoute().path;
  const primary = path => /^\/(?:$|tin\/|clip$|cam-nang(?:\/|$)|gioi-thieu$)/.test(path);
  let transition, navigation = 0;
  window.addEventListener('hashchange', event => {
    if (event.newURL && event.newURL !== location.href) return;
    const ticket = ++navigation;
    revision++; // Invalidate slow route chunks before waiting for the transition snapshot.
    transition?.skipTransition?.();
    transition = null;
    closePalette();
    closeModal();
    closeLightbox();
    const { path, params } = getRoute();
    const hash = location.hash;
    const animate = path !== previousPath && primary(previousPath) && primary(path) &&
      document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    previousPath = path;
    if (path !== '/') {
      pendingAnchor = '';
      Object.assign(feed, filters.defaults, { province: S.getState().selectedProvince });
      if (!isComposing) searchInput.value = '';
    } else if (!pendingAnchor && filters.hash(filters.read(params)) !== '#/') pendingAnchor = 'market-feed';
    const navigate = () => {
      if (ticket !== navigation || location.hash !== hash) return;
      const anchor = pendingAnchor;
      render();
      if (!anchor) window.scrollTo({ top: 0, behavior: 'instant' });
    };
    if (!animate) return navigate();
    const vt = document.startViewTransition(navigate);
    transition = vt;
    vt.ready?.catch(() => {});
    vt.finished?.catch(() => {});
    const release = () => { if (transition === vt) transition = null; };
    vt.finished?.then(release, release);
  });

  if (previousPath === '/' && filters.hash(filters.read(getRoute().params)) !== '#/') pendingAnchor = 'market-feed';
  S.hydratePublicCache?.();
  render();
  S.init().then(() => {
    initialized = true;
    if (document.activeElement === searchInput) suggest();
    if (needsAccount(getRoute().path)) return render();
    const tag = document.activeElement?.tagName;
    if (!appEl.querySelector('.route-loading,.dt-loading-path') && (initialFeedShown || getRoute().path !== '/') && (modalBackdrop.classList.contains('open') || ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag))) {
      updateChrome();
      return;
    }
    render();
  });
})();
