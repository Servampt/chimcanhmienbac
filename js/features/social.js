// =========================================================
// chimcanhmienbac — Feature: Social, Hero Banner, Trust Strip,
// Liên hệ, Thông báo & Floating Zalo Pair
// Sử dụng SVG icons từ window.CCMB_ICONS (zero emoji thô).
// =========================================================

(function () {
  function ic(name, size = 16, cls = '') {
    return window.CCMB_ICONS ? window.CCMB_ICONS.icon(name, size, cls) : '';
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function safeUrl(u) {
    const val = String(u || '').trim();
    if (!val) return '';
    if (/^https?:\/\//i.test(val) || /^tel:/i.test(val)) return val;
    if (/^0\d{8,10}$/.test(val.replace(/\s+/g, ''))) return `https://zalo.me/${val.replace(/\s+/g, '')}`;
    return '';
  }

  function getContactLinks(contactCfg) {
    const c = contactCfg || {};
    const name = String(c.contact_name || 'Ms Phượng').trim();
    const items = [];
    const hotline = String(c.hotline || '').trim();
    const hotline2 = String(c.hotline_2 || '').trim();
    const zalo = safeUrl(c.zalo_url || hotline);
    const zalo2 = safeUrl(c.zalo_url_2 || hotline2);

    if (zalo) items.push({ label: `Chat Zalo ${name} (${hotline || 'Số 1'})`, href: zalo, cls: 'zalo', iconName: 'zalo', external: true });
    if (zalo2 && zalo2 !== zalo) items.push({ label: `Chat Zalo ${name} (${hotline2 || 'Số 2'})`, href: zalo2, cls: 'zalo', iconName: 'zalo', external: true });
    if (hotline) items.push({ label: `Gọi ${hotline}`, href: `tel:${hotline.replace(/\s+/g, '')}`, cls: 'phone', iconName: 'phone', external: false });
    if (hotline2 && hotline2 !== hotline) items.push({ label: `Gọi ${hotline2}`, href: `tel:${hotline2.replace(/\s+/g, '')}`, cls: 'phone', iconName: 'phone', external: false });

    const msg = safeUrl(c.messenger_url);
    if (msg) items.push({ label: 'Nhắn Messenger', href: msg, cls: 'msg', iconName: 'message', external: true });
    const fp = safeUrl(c.fanpage_url);
    if (fp) items.push({ label: 'Fanpage Facebook', href: fp, cls: 'fb', iconName: 'facebook', external: true });
    const zg = safeUrl(c.zalo_group_url);
    if (zg) items.push({ label: 'Nhóm Zalo giao lưu', href: zg, cls: 'zalo', iconName: 'users', external: true });
    const fg = safeUrl(c.fb_group_url);
    if (fg) items.push({ label: 'Group Facebook Miền Bắc', href: fg, cls: 'fb', iconName: 'globe', external: true });
    const tt = safeUrl(c.tiktok_url);
    if (tt) items.push({ label: 'TikTok', href: tt, cls: 'dark', iconName: 'music', external: true });
    const yt = safeUrl(c.youtube_url);
    if (yt) items.push({ label: 'YouTube', href: yt, cls: 'yt', iconName: 'youtube', external: true });
    return items;
  }

  function renderHotContactBanner(contactCfg, brandCfg, isAdminEdit = false) {
    const c = contactCfg || {};
    const b = brandCfg || {};
    const name = String(c.contact_name || 'Ms Phượng').trim();
    const h1 = String(c.hotline || '0985290542').trim();
    const h2 = String(c.hotline_2 || '0838390083').trim();
    const z1 = safeUrl(c.zalo_url || h1);
    const z2 = safeUrl(c.zalo_url_2 || h2);
    const bgUrl = safeUrl(b.banner_image_url);
    const subtitle = b.banner_subtitle || b.slogan || 'Quay video thực tế, giao dịch rõ ràng, hỗ trợ gửi xe khách toàn Miền Bắc.';

    const bambooSvg = `<svg class="hero-bamboo-deco" viewBox="0 0 260 220" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <g stroke="currentColor" stroke-width="5" stroke-linecap="round">
        <path d="M165 225 C160 155 170 85 182 -5"/>
        <path d="M210 225 C206 145 218 75 232 5"/>
        <path d="M126 225 C124 175 130 130 138 92"/>
      </g>
      <g fill="currentColor">
        <path d="M170 62 C136 52 110 38 98 20 C125 28 152 40 172 58Z"/>
        <path d="M175 110 C138 102 108 90 92 74 C124 80 152 92 177 107Z"/>
        <path d="M216 82 C240 66 254 48 260 32 C240 42 222 58 214 78Z"/>
        <path d="M212 142 C178 134 150 120 138 102 C168 110 194 122 214 139Z"/>
        <path d="M134 138 C104 132 82 122 68 108 C94 114 118 124 136 135Z"/>
      </g>
    </svg>`;

    return `
      <section class="hero-banner ${bgUrl ? 'has-bg-img' : ''}" ${bgUrl ? `style="background-image:url('${esc(bgUrl)}')"` : ''}>
        ${bgUrl ? '<div class="hero-banner-scrim"></div>' : ''}
        ${bambooSvg}
        <div class="hero-banner-info">
          <div class="flex-gap" style="gap:8px;margin-bottom:2px;">
            <span class="hero-pill">${ic('zalo', 14)} Tư vấn &amp; Chốt đơn trực tiếp qua Zalo</span>
            ${isAdminEdit ? `<button type="button" class="btn btn-sm btn-accent" id="hero-inline-edit-btn">${ic('edit', 13)} Sửa banner &amp; liên hệ</button>` : ''}
          </div>
          <h2>Muốn mua tất cả liên hệ qua Zalo: <strong>${esc(name)}</strong></h2>
          <p class="hero-sub">${esc(subtitle)}</p>
          <div class="hotline-pills-row">
            ${h1 ? `
              <div class="hotline-num-chip">
                <a class="tabular" href="tel:${esc(h1.replace(/\s+/g, ''))}">${esc(h1)}</a>
                <button type="button" class="copy-num-btn" data-copy-num="${esc(h1)}" aria-label="Copy số ${esc(h1)}">${ic('copy', 12)} Copy</button>
              </div>
            ` : ''}
            ${h2 && h2 !== h1 ? `
              <div class="hotline-num-chip">
                <a class="tabular" href="tel:${esc(h2.replace(/\s+/g, ''))}">${esc(h2)}</a>
                <button type="button" class="copy-num-btn" data-copy-num="${esc(h2)}" aria-label="Copy số ${esc(h2)}">${ic('copy', 12)} Copy</button>
              </div>
            ` : ''}
          </div>
          <div class="hero-meta">
            ${c.working_hours ? `<span>${ic('clock', 13)} Giờ hỗ trợ: ${esc(c.working_hours)}</span>` : ''}
            ${c.address ? `<span>${ic('mapPin', 13)} ${esc(c.address)}</span>` : ''}
          </div>
        </div>
        <div class="hero-banner-actions">
          ${z1 ? `<a class="btn btn-zalo btn-lg" href="${esc(z1)}" target="_blank" rel="noopener noreferrer">${ic('zalo', 18)} Chat Zalo ngay</a>` : ''}
          ${h1 ? `<a class="btn btn-outline-light btn-lg" href="tel:${esc(h1.replace(/\s+/g, ''))}">${ic('phone', 17)} Gọi trực tiếp</a>` : ''}
          ${z2 && z2 !== z1 ? `<a class="btn btn-outline-light btn-sm" href="${esc(z2)}" target="_blank" rel="noopener noreferrer">${ic('zalo', 15)} Zalo phụ: ${esc(h2)}</a>` : ''}
        </div>
      </section>

      <div class="trust-strip" aria-label="Cam kết uy tín">
        <div class="trust-card">
          <span class="trust-ic">${ic('video', 19)}</span>
          <div><strong>Quay video &amp; Xem trực tiếp</strong><small>Xem chim hót thật trước khi chốt</small></div>
        </div>
        <div class="trust-card">
          <span class="trust-ic">${ic('shieldCheck', 19)}</span>
          <div><strong>Cam kết rõ, bao tật lỗi</strong><small>Mô tả trung thực đúng tình trạng</small></div>
        </div>
        <div class="trust-card">
          <span class="trust-ic">${ic('truck', 19)}</span>
          <div><strong>Hỗ trợ gửi xe khách</strong><small>Đóng lồng an toàn toàn Miền Bắc</small></div>
        </div>
        <div class="trust-card">
          <span class="trust-ic">${ic('leaf', 19)}</span>
          <div><strong>Tư vấn cám, lồng &amp; vào lửa</strong><small>Đồng hành chăm chim sau khi mua</small></div>
        </div>
      </div>
    `;
  }

  function mountFloatingContact(S) {
    let root = document.getElementById('ccmb-contact-fab');
    if (!root) {
      root = document.createElement('div');
      root.id = 'ccmb-contact-fab';
      root.className = 'contact-fab-root';
      root.innerHTML = `
        <div class="contact-fab-menu" id="ccmb-fab-menu" role="menu"></div>
        <div class="fab-pair">
          <a class="fab-zalo-btn" id="ccmb-fab-zalo" href="https://zalo.me/0985290542" target="_blank" rel="noopener noreferrer" aria-label="Chat Zalo ngay">
            ${ic('zalo', 20)} <span>Chat Zalo</span>
          </a>
          <button type="button" class="contact-fab-btn" id="ccmb-fab-toggle" aria-label="Mở menu liên hệ nhanh" aria-expanded="false">
            ${ic('phone', 19)}
          </button>
        </div>
      `;
      document.body.appendChild(root);

      const toggle = document.getElementById('ccmb-fab-toggle');
      const menu = document.getElementById('ccmb-fab-menu');
      toggle.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = menu.classList.toggle('open');
        toggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      });
      document.addEventListener('click', (e) => {
        if (!root.contains(e.target)) {
          menu.classList.remove('open');
          toggle.setAttribute('aria-expanded', 'false');
        }
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          menu.classList.remove('open');
          toggle.setAttribute('aria-expanded', 'false');
        }
      });
    }
    renderFloatingMenu(S);
  }

  function renderFloatingMenu(S) {
    const c = S.getState().settings.contact || {};
    const zaloBtn = document.getElementById('ccmb-fab-zalo');
    const primaryZalo = safeUrl(c.zalo_url || c.hotline || '0985290542');
    if (zaloBtn) {
      if (primaryZalo) {
        zaloBtn.href = primaryZalo;
        zaloBtn.style.display = 'inline-flex';
      } else {
        zaloBtn.style.display = 'none';
      }
    }
    const menu = document.getElementById('ccmb-fab-menu');
    if (!menu) return;
    const links = getContactLinks(c);
    menu.innerHTML = [
      ...links.map((it) => `
        <a class="fab-item" href="${esc(it.href)}" ${it.external ? 'target="_blank" rel="noopener noreferrer"' : ''}>
          <span style="color:${it.cls === 'zalo' ? 'var(--zalo)' : 'var(--primary)'};display:grid;">${ic(it.iconName, 17)}</span>
          <span>${esc(it.label)}</span>
        </a>
      `),
      `<a class="fab-item" href="#/lien-he"><span style="color:var(--primary);display:grid;">${ic('mail', 17)}</span><span>Gửi tin nhắn cho Admin</span></a>`
    ].join('');
  }

  function renderFavoritesView({ appEl, S, renderCard, bindCardActions }) {
    const st = S.getState();
    const favList = st.listings.filter((l) => st.favorites.has(l.id));
    appEl.innerHTML = `
      <section class="section fade-in">
        <div class="container">
          <div class="section-head">
            <div>
              <h2>Tin đã lưu yêu thích (${favList.length})</h2>
              <p>Các tin chim cảnh &amp; phụ kiện bạn đã thả tim</p>
            </div>
            <a href="#/" class="btn btn-outline btn-sm">Khám phá thêm</a>
          </div>
          ${favList.length
            ? `<div class="listing-grid">${favList.map((l) => renderCard(l, 'grid')).join('')}</div>`
            : `<div class="empty-state"><div class="emoji">${ic('heart', 28)}</div><h3>Chưa có tin yêu thích</h3><p>Hãy bấm biểu tượng trái tim trên tin chim bạn ưng ý để lưu lại xem sau.</p><a href="#/" class="btn btn-primary mt-2">Về chợ chim</a></div>`}
        </div>
      </section>
    `;
    bindCardActions(appEl);
  }

  function renderNotificationsView({ appEl, S, openAuthModal }) {
    const st = S.getState();
    if (!st.user?.id) {
      appEl.innerHTML = `
        <section class="section fade-in"><div class="container" style="max-width:600px;">
          <div class="empty-state">
            <div class="emoji">${ic('bell', 28)}</div>
            <h3>Đăng nhập để xem thông báo</h3>
            <p>Nhận thông báo khi tin được duyệt, có bình luận mới hoặc có chim mới khớp tìm kiếm đã lưu.</p>
            <button class="btn btn-primary mt-2" type="button" id="noti-login-btn">Đăng nhập</button>
          </div>
        </div></section>
      `;
      document.getElementById('noti-login-btn')?.addEventListener('click', () => openAuthModal('login'));
      return;
    }
    const unread = st.notifications.filter((n) => !n.is_read).length;
    appEl.innerHTML = `
      <section class="section fade-in">
        <div class="container" style="max-width:780px;">
          <div class="section-head">
            <div>
              <h2>Thông báo của bạn ${unread ? `<span class="badge badge-danger">${unread} mới</span>` : ''}</h2>
              <p>Cập nhật tin đăng, tìm kiếm đã lưu và tin nhắn từ Admin</p>
            </div>
            ${unread ? `<button class="btn btn-outline btn-sm" type="button" id="mark-all-read-btn">Đánh dấu đã đọc tất cả</button>` : ''}
          </div>
          <div class="noti-list">
            ${st.notifications.length ? st.notifications.map((n) => `
              <div class="noti-item ${n.is_read ? '' : 'unread'}" data-noti-id="${esc(n.id)}" data-noti-link="${esc(n.link || '')}">
                <div class="noti-dot"></div>
                <div style="flex:1;min-width:0;">
                  <strong>${esc(n.title)}</strong>
                  ${n.body ? `<p>${esc(n.body)}</p>` : ''}
                  <small class="text-muted">${esc(S.timeAgo(n.created_at))}</small>
                </div>
              </div>
            `).join('') : `<div class="empty-state"><div class="emoji">${ic('inbox', 28)}</div><h3>Chưa có thông báo nào</h3></div>`}
          </div>
        </div>
      </section>
    `;
    document.getElementById('mark-all-read-btn')?.addEventListener('click', () => S.markNotificationRead('ALL'));
    appEl.querySelectorAll('[data-noti-id]').forEach((el) => {
      el.addEventListener('click', async () => {
        await S.markNotificationRead(el.getAttribute('data-noti-id'));
        const lnk = el.getAttribute('data-noti-link');
        if (lnk) location.hash = lnk;
      });
    });
  }

  function renderContactPage({ appEl, S, showToast }) {
    const st = S.getState();
    const c = st.settings.contact || {};
    const links = getContactLinks(c);
    appEl.innerHTML = `
      <section class="section fade-in">
        <div class="container" style="max-width:980px;">
          <div class="section-head">
            <div>
              <h2>Liên hệ ${esc(st.settings.brand.display_name || 'Chim Cảnh Miền Bắc')}</h2>
              <p>Hỗ trợ đặt tìm chim theo yêu cầu, giao lưu, ký gửi bán giúp và giải đáp kỹ thuật</p>
            </div>
          </div>

          <div class="two-col">
            <div class="card-panel">
              <h3 class="mb-2">Gửi tin nhắn trực tiếp cho Admin</h3>
              <form id="contact-admin-form">
                <div class="field mb-2">
                  <label for="ct-name">Họ tên / Tên Zalo <span class="req">*</span></label>
                  <input class="input" id="ct-name" name="name" value="${esc(st.user?.full_name || '')}" required placeholder="VD: Anh Minh" />
                </div>
                <div class="form-grid-2 mb-2">
                  <div class="field">
                    <label for="ct-phone">Số điện thoại / Zalo</label>
                    <input class="input tabular" id="ct-phone" name="phone_or_zalo" value="${esc(st.user?.zalo || st.user?.phone || '')}" placeholder="09xx xxx xxx" />
                  </div>
                  <div class="field">
                    <label for="ct-email">Email (tùy chọn)</label>
                    <input type="email" class="input" id="ct-email" name="email" value="${esc(st.user?.email || '')}" />
                  </div>
                </div>
                <div class="field mb-2">
                  <label for="ct-subject">Chủ đề</label>
                  <input class="input" id="ct-subject" name="subject" placeholder="VD: Tìm Chào mào bổi thuần / Mua sỉ lồng chim" />
                </div>
                <div class="field mb-3">
                  <label for="ct-msg">Nội dung cần hỗ trợ <span class="req">*</span></label>
                  <textarea class="textarea" id="ct-msg" name="message" rows="4" required placeholder="Mô tả loài chim, tầm giá, khu vực..."></textarea>
                </div>
                <button type="submit" class="btn btn-primary btn-lg" style="width:100%;">${ic('send', 16)} Gửi liên hệ</button>
              </form>
            </div>

            <div class="card-panel">
              <h3 class="mb-2">Kênh liên hệ chính thức</h3>
              ${c.address ? `<p class="mb-1 inline-icon-btn">${ic('mapPin', 15)} <span><strong>Địa chỉ:</strong> ${esc(c.address)}</span></p>` : ''}
              ${c.working_hours ? `<p class="mb-2 inline-icon-btn">${ic('clock', 15)} <span><strong>Giờ hỗ trợ:</strong> ${esc(c.working_hours)}</span></p>` : ''}
              ${links.length ? `
                <div class="contact-links-list">
                  ${links.map((it) => `
                    <a class="contact-link-card" href="${esc(it.href)}" ${it.external ? 'target="_blank" rel="noopener noreferrer"' : ''}>
                      <span class="contact-link-icon ${it.cls === 'zalo' ? 'zalo' : ''}">${ic(it.iconName, 17)}</span>
                      <strong>${esc(it.label)}</strong>
                      <span class="text-muted">${ic('arrowRight', 15)}</span>
                    </a>
                  `).join('')}
                </div>
              ` : `
                <div class="empty-inline">
                  Admin chưa cập nhật link Zalo / Facebook / Hotline công khai. Bạn có thể gửi trực tiếp tin nhắn ở biểu mẫu bên cạnh
                  ${st.user?.role === 'ADMIN' ? ' hoặc cập nhật tại <a href="#/admin"><strong>Admin → Cấu hình &amp; Liên hệ</strong></a>.' : '.'}
                </div>
              `}
            </div>
          </div>
        </div>
      </section>
    `;

    document.getElementById('contact-admin-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('button[type="submit"]');
      btn.disabled = true;
      const fd = new FormData(e.target);
      const res = await S.submitContact(Object.fromEntries(fd.entries()));
      btn.disabled = false;
      if (!res.ok) return showToast(res.message, 'error');
      showToast('Đã gửi tin nhắn tới Admin! Chúng tôi sẽ phản hồi sớm.', 'success');
      e.target.reset();
    });
  }

  window.CCMBSocial = {
    safeUrl,
    getContactLinks,
    renderHotContactBanner,
    mountFloatingContact,
    renderFloatingMenu,
    renderFavoritesView,
    renderNotificationsView,
    renderContactPage
  };
})();
