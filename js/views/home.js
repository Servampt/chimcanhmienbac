// Home owns the merchandising rails. The feed owns a separate, replaceable DOM subtree.
window.CCMB_Home = function (ui) {
  const { S, appEl, feed, ic, esc, openLightbox, copyText, showToast, renderCard, bindCardActions,
    openModal, closeModal, normalize } = ui;
  const { image: safeImage, zaloUrl } = window.CCMBUtil;
  const results = window.CCMB_Feed({ ...ui, renderHome });
  const illustrations = ['chao mao','cu gay','hut mat','vet','chich choe','bo cau','khuou','vanh khuyen',
    'hoang yen','yen hot','sao','tieu mi','son ca','hong tuoc','bach thanh','cut canh'];
  let rails;
  function unmount() {
    rails?.disconnect();
    rails = null;
    results.unmount();
  }
  const go = id => document.getElementById(id)?.scrollIntoView({ block: 'start' });
  const edit = (id, label) => `<button id="${id}" type="button" class="icon-btn edit-control" aria-label="${label}">${ic('edit', 16)}</button>`;

  function hero({ brand, contact }, editing) {
    const image = safeImage(brand.banner_image_url) || 'assets/atelier.webp';
    const standard = !brand.banner_title || brand.banner_title === window.CCMB_DEFAULTS.brand.banner_title;
    const title = standard ? 'Chim cảnh <em>Miền Bắc</em>' : esc(brand.banner_title);
    const subtitle = brand.banner_subtitle || brand.slogan;
    const commitments = [['shieldCheck','Nguồn gốc hợp pháp'], ['video','Video chim thực tế'], ['truck','Gửi xe toàn miền Bắc'], ['message','Tư vấn trực tiếp']];
    return `<section class="atelier" aria-label="Chim cảnh Miền Bắc">
      <div class="atelier-story">
        <img src="${esc(image)}" class="atelier-art" width="640" height="400" alt="" fetchpriority="high" decoding="async">
        <div class="atelier-copy">
          <span class="eyebrow">${ic('leaf',16)} Mua bán &amp; giao lưu</span>
          <h1>${title}</h1>
          <p>${esc(subtitle)}</p>
          <div class="hero-actions">
            <button class="btn btn-primary" id="see-birds">Xem chim đang bán ${ic('arrowRight',16)}</button>
            <button class="btn btn-outline" id="find-bird">Đặt tìm chim</button>
          </div>
        </div>
        ${editing ? edit('hero-inline-edit-btn','Chỉnh sửa banner') : ''}
      </div>
      <aside class="concierge">
        <div class="concierge-title"><span>${ic('message',17)} Tư vấn trực tiếp</span><strong>${esc(contact.contact_name)}</strong></div>
        <div class="phone-row"><a class="tabular" href="tel:${esc(contact.hotline)}">${esc(contact.hotline)}</a>
          <button data-copy-num="${esc(contact.hotline)}" aria-label="Copy số" title="Copy số">${ic('copy',16)} <span>Copy số</span></button>
        </div>
        <div class="phone-actions">
          <a class="btn btn-zalo" href="${esc(zaloUrl(contact))}" target="_blank" rel="noopener noreferrer">${ic('zalo',19)} Chat Zalo ngay</a>
          <a class="btn btn-outline-light" href="tel:${esc(contact.hotline)}">${ic('phone',16)} Gọi trực tiếp</a>
        </div>
      </aside>
    </section>
    <div class="commitments">${commitments.map(([icon,label])=>`<span>${ic(icon,20)} ${label}</span>`).join('')}</div>`;
  }

  function rail(title, body, cls) {
    return `<section class="collection ${cls}">
      <div class="collection-head"><h2>${title}</h2>
        <div class="rail-controls"><button class="icon-btn" data-step="-1" aria-label="Cuộn trái">${ic('chevronLeft',18)}</button>
        <button class="icon-btn" data-step="1" aria-label="Cuộn phải">${ic('chevronRight',18)}</button></div>
      </div>
      <div class="rail-wrap"><div class="collection-track">${body}</div></div>
    </section>`;
  }

  function wireRail(section) {
    const track = section.querySelector('.collection-track');
    const [prev, next] = section.querySelectorAll('[data-step]');
    const update = () => {
      prev.disabled = track.scrollLeft < 2;
      next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
      prev.parentElement.hidden = prev.disabled && next.disabled;
      track.parentElement.classList.toggle('can-left', !prev.disabled);
      track.parentElement.classList.toggle('can-right', !next.disabled);
    };
    [prev, next].forEach(button => button.addEventListener('click', () => {
      const delta = track.children[1]?.offsetLeft - track.children[0]?.offsetLeft;
      track.scrollBy({ left: Number(button.dataset.step) * (delta || track.clientWidth) });
    }));
    track.addEventListener('scroll',update,{passive:true});
    rails?.observe(track);
    update();
  }

  function speciesRail(st, editing) {
    const list = st.species.filter(s=>editing || s.is_active !== false);
    if (!list.length && !editing) return '';
    const items = list.map(s => {
      const idx = illustrations.indexOf(normalize(s.name));
      const style = idx < 0 ? '' : `style="background-position:${(idx%4)*100/3}% ${Math.floor(idx/4)*100/3}%"`;
      const portrait = safeImage(s.image_url);
      const icon = portrait ? `<img loading="lazy" decoding="async" src="${esc(portrait)}" alt="">` : idx < 0 ? ic('bird',30) : '';
      return `<div class="species-cell"><button class="species-choice" data-pick-sp="${esc(s.id)}" aria-pressed="${feed.species_id === s.id}">
        <span class="species-portrait ${idx>=0 && !portrait ? 'illustrated' : ''}" ${style}>${icon}<small>${S.countBySpecies(s.id)}</small></span>
        ${esc(s.name)}
      </button>${editing ? `<button class="icon-btn edit-control" data-ie-sp="${esc(s.id)}" aria-label="Sửa ${esc(s.name)}">${ic('edit',14)}</button>` : ''}</div>`;
    });
    if (editing) items.unshift('<button class="btn btn-outline" id="ie-add-sp-tile">+ Thêm loài</button>');
    return rail('Khám phá theo loài',items.join(''),'species-rail');
  }

  function renderHome() {
    const st = S.getState();
    const editing = st.user?.role === 'ADMIN' && st.inlineEdit;
    const featured = st.error ? [] : st.listings.filter(l => l.is_pinned || (l.seller_type === 'SHOP' && l.status !== 'SOLD')).slice(0,10);
    const accessories = st.listings.filter(l=>l.item_type === 'ACCESSORY').slice(0,8);
    const pending = !st.ready;
    const cards = pending ? '<div class="lcard placeholder-card" aria-hidden="true"></div>'.repeat(4) : featured.map((l,i)=>renderCard(l,'grid',i===0)).join('');
    const speciesScroll = appEl.querySelector('.species-rail .collection-track')?.scrollLeft || 0;
    unmount();
    if (window.ResizeObserver) rails = new ResizeObserver(entries => entries.forEach(({ target }) => {
      if (target.isConnected) target.dispatchEvent(new Event('scroll'));
    }));
    appEl.innerHTML = `<div class="container home-view">
      ${hero(st.settings,editing)}
      <nav class="discover" aria-label="Khám phá">
        <button type="button" id="open-matcher">${ic('sparkles',21)} <span>Trợ lý chọn chim<small>Gợi ý theo 3 tiêu chí</small></span>${ic('arrowRight',17)}</button>
        <a href="#/clip">${ic('play',21)} <span>Clip hót<small>Nghe trước khi chọn</small></span></a>
        <a href="#/cam-nang">${ic('bookmark',21)} <span>Cẩm nang<small>Chăm chim đúng cách</small></span></a>
        <a href="#/gioi-thieu">${ic('truck',21)} <span>Tuyến gửi xe<small>Từ Hà Nội đi các tỉnh</small></span></a>
      </nav>
      ${cards ? rail(`${ic('sparkles',24)} Tin nổi bật`,cards,'featured-rail') : ''}
      ${speciesRail(st,editing)}
      <section id="market-feed"></section>
      ${renderRecentSection()}
      ${accessories.length ? rail('Phụ kiện nổi bật',accessories.map(l=>renderCard(l,'grid')).join(''),'accessory-rail') : ''}
      ${renderDeliveryFeedbacksSection()}
      ${renderBirdFinderSection()}
    </div>`;
    appEl.querySelectorAll('.collection').forEach(wireRail);
    const speciesTrack = appEl.querySelector('.species-rail .collection-track');
    if (speciesTrack) speciesTrack.scrollTo({ left: speciesScroll, behavior: 'instant' });
    bindCardActions(appEl);
    results.mount();
    document.getElementById('open-matcher').onclick = ui.openMatcher;
    bindFeedback();
    wireHomeExtras();
    document.getElementById('see-birds').onclick = () => {
      results.apply({ ...feed, item_type: 'BIRD', accessory_category_id: '', onlyAvailable: true });
      go('market-feed');
    };
    document.getElementById('find-bird').onclick = () => go('bird-finder-section');
    appEl.querySelectorAll('[data-pick-sp]').forEach(btn => btn.onclick = () => {
      const species_id = feed.species_id === btn.dataset.pickSp ? '' : btn.dataset.pickSp;
      results.apply({ ...feed, species_id, item_type: species_id ? 'BIRD' : '', accessory_category_id: '' });
      go('market-feed');
    });
    if (!editing) return;
    const params = { S, openModal, closeModal, showToast, rerender: () => {
      if (appEl.querySelector('.home-view')) renderHome();
    } };
    document.getElementById('hero-inline-edit-btn').onclick = () => window.CCMBInlineEdit.openBrandQuickEdit(params);
    document.getElementById('ie-add-sp-tile').onclick = () => window.CCMBInlineEdit.openSpeciesQuickModal(params);
    appEl.querySelectorAll('[data-ie-sp]').forEach(btn => btn.onclick = () => {
      const item = st.species.find(s=>s.id === btn.dataset.ieSp);
      window.CCMBInlineEdit.openSpeciesQuickModal({ ...params, item });
    });
  }

  function renderRecentSection(excludeId) {
    const recents = S.getRecentListings().filter(l => l.id !== excludeId);
    if (!recents.length) return '';
    return `
      <section class="recent-section">
        <div class="section-head" style="margin-bottom:8px;">
          <h3 style="margin:0;font-size:1.05rem;">Tin bạn vừa xem (${recents.length})</h3>
        </div>
        <div class="recent-scroll">
          ${recents.map((r) => `
            <a href="#/tin/${encodeURIComponent(r.id)}" class="recent-mini">
              <div class="recent-mini-img">
                ${safeImage(r.images?.[0]) ? `<img src="${esc(safeImage(r.images[0]))}" alt="${esc(r.title)}" loading="lazy" decoding="async" />` : ic(r.item_type === 'ACCESSORY' ? 'cage' : 'bird', 28)}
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

  function feedbackMeta(fb) {
    return [fb.species_name, fb.customer_area, fb.delivered_at ? new Date(fb.delivered_at).toLocaleDateString('vi-VN') : ''].filter(Boolean).join(' • ');
  }

  function feedbackCaption(fb) {
    return [fb.caption, feedbackMeta(fb)].filter(Boolean).join(' — ');
  }

  function feedbackCardMarkup(fb, idx) {
    const meta = feedbackMeta(fb);
    return `
      <article class="fb-card" data-fb-idx="${idx}" tabindex="0" role="button" aria-label="Xem ảnh feedback ${esc(fb.species_name || fb.caption || `#${idx + 1}`)}">
        <div class="fb-img-wrap">
          <img src="${esc(safeImage(fb.image_url))}" alt="${esc(fb.caption || fb.species_name || 'Khách đã nhận chim')}" loading="lazy" decoding="async" />
        </div>
        ${(fb.caption || meta) ? `
          <div class="fb-body">
            ${fb.caption ? `<p>${esc(fb.caption)}</p>` : ''}
            ${meta ? `<small class="text-muted">${esc(meta)}</small>` : ''}
          </div>
        ` : ''}
      </article>
    `;
  }

  function renderDeliveryFeedbacksSection() {
    const st = S.getState();
    const photos = st.feedbacks.filter(fb => safeImage(fb.image_url));
    if (!st.feedbacksReady || !photos.length) return '';
    const preview = photos.slice(0, 4);
    return `
      <section class="feedback-strip-section mt-4" id="customer-feedbacks-section">
        <div class="section-head" style="margin-bottom:10px;">
          <div>
            <h2 style="font-size:1.18rem;">Khách đã nhận chim (${photos.length})</h2>
            <p>Hình ảnh giao chim thực tế tới tay anh em Miền Bắc</p>
          </div>
          ${photos.length > 4 ? `<button type="button" class="btn btn-outline btn-sm" id="fb-view-all-btn">Xem tất cả (${photos.length})</button>` : ''}
        </div>
        <div class="feedback-grid">
          ${preview.map((fb, idx) => feedbackCardMarkup(fb, idx)).join('')}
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
                <input class="input" id="bf-area" list="bf-area-list" value="${esc(feed.province === 'Tất cả' ? 'Hà Nội' : feed.province)}" placeholder="VD: Hà Nội, Hải Phòng..." />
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

  function bindFeedback() {
    const st = S.getState();
    const fbWrap = document.getElementById('customer-feedbacks-section');
    if (!fbWrap || !Array.isArray(st.feedbacks) || !st.feedbacks.length) return;
    const photos = st.feedbacks.filter(fb => safeImage(fb.image_url));
    if (!photos.length) return;
    const lbItems = photos.map(fb => ({
      src: safeImage(fb.image_url),
      caption: feedbackCaption(fb),
      alt: fb.caption || fb.species_name || 'Khách đã nhận chim'
    }));
    const bindCards = scope => {
      scope.querySelectorAll('[data-fb-idx]').forEach((card) => {
        const open = () => openLightbox(lbItems, Number(card.dataset.fbIdx) || 0);
        card.addEventListener('click', open);
        card.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
        });
      });
    };
    bindCards(fbWrap);
    document.getElementById('fb-view-all-btn')?.addEventListener('click', () => {
      openModal(`
        <div class="modal-head">
          <div><h3>Khách đã nhận chim (${photos.length})</h3><small class="text-muted">Bấm vào từng ảnh để xem toàn màn hình</small></div>
          <button class="icon-btn" type="button" data-close-modal aria-label="Đóng">${ic('x', 18)}</button>
        </div>
        <div class="fb-modal-grid" id="fb-modal-grid">
          ${photos.map((fb, idx) => feedbackCardMarkup(fb, idx)).join('')}
        </div>
      `, 'modal-feedback-all');
      const grid = document.getElementById('fb-modal-grid');
      if (grid) bindCards(grid);
    });
  }

  function wireHomeExtras() {
    document.getElementById('bird-finder-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const sp = document.getElementById('bf-species').value.trim();
      const budget = document.getElementById('bf-budget').value;
      const area = document.getElementById('bf-area').value.trim() || 'Miền Bắc';
      const note = document.getElementById('bf-note').value.trim();
      if (!sp) return showToast('Vui lòng nhập hoặc chọn loài chim muốn tìm.', 'error');

      const c = S.getState().settings.contact || {};
      const contactName = c.contact_name || 'Ms Phượng';
      const zaloHref = zaloUrl(c);
      const msg = [
        `Chào ${contactName}, mình muốn đặt tìm chim:`,
        `- Loài: ${sp}`,
        `- Tầm giá: ${budget}`,
        `- Khu vực: ${area}`,
        note ? `- Yêu cầu: ${note}` : ''
      ].filter(Boolean).join('\n');

      copyText(msg, `Đã sao chép yêu cầu — mở Zalo ${contactName} để dán gửi!`);
      window.open(zaloHref, '_blank', 'noopener,noreferrer');
    });
  }
  return { renderHome, renderRecentSection, renderFeedback: renderDeliveryFeedbacksSection, bindFeedback, updateFeedListOnly: results.update, unmount };
};
