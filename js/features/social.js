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
    if (/^https?:\/\//i.test(val)) return window.CCMBUtil.safeUrl(val);
    if (val === 'tel:' + window.CCMB_DEFAULTS.contact.hotline) return val;
    if (val.replace(/\s+/g, '') === window.CCMB_DEFAULTS.contact.hotline) return window.CCMB_DEFAULTS.contact.zalo_url;
    return '';
  }

  function getContactLinks(contactCfg) {
    const c = contactCfg || {};
    const name = String(c.contact_name || 'Ms Phượng').trim();
    const items = [];
    const hotline = c.hotline === window.CCMB_DEFAULTS.contact.hotline ? c.hotline : window.CCMB_DEFAULTS.contact.hotline;
    const zalo = window.CCMBUtil.zaloUrl(c);

    if (zalo) items.push({ label: `Chat Zalo ${name}${hotline ? ` (${hotline})` : ''}`, href: zalo, cls: 'zalo', iconName: 'zalo', external: true });
    if (hotline) items.push({ label: `Gọi trực tiếp: ${hotline}`, href: `tel:${hotline.replace(/\s+/g, '')}`, cls: 'phone', iconName: 'phone', external: false });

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
    const primaryZalo = window.CCMBUtil.zaloUrl(c);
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

  window.CCMBSocial = { safeUrl, getContactLinks, mountFloatingContact, renderFloatingMenu };
})();
