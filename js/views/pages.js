// Secondary routes share the shell, not its global state.
window.CCMB_Pages = function ({ S, LBL, appEl, mobileBuyBar, openMatcher, buildInquiryMessage, copyText, renderFeedback, bindFeedback, esc, ic, renderSetupNotice, renderCard, bindCardActions, openConfirmModal, openAuthModal, showToast, render }) {
  const { getContactLinks } = window.CCMBSocial;
  const { zaloUrl } = window.CCMBUtil;
  let accessoryId = '';
  let accessoryQuery = '';
  let accessoryPrice = null;
  let accessoryComposing = false;
  let profileTab = 'my_listings';

  function renderNotFound(kind = 'page') {
    const { contact } = S.getState().settings;
    const listing = kind === 'listing';
    mobileBuyBar?.replaceChildren();
    appEl.innerHTML = `<section class="section fade-in not-found" aria-labelledby="not-found-title">
      <div class="container">
        <div class="about-lead two-col">
          <div>
            <span class="eyebrow">${ic('bird', 20)} 404 · Lạc đường rồi</span>
            <h1 id="not-found-title">${listing ? 'Không tìm thấy tin đăng' : 'Không tìm thấy trang'}</h1>
            <p>${listing ? 'Tin này có thể đã được gỡ hoặc mã tin chưa đúng. Bạn có thể tìm một tin tương tự hoặc nhờ shop kiểm tra lại.' : 'Đường dẫn này không còn hoạt động. Mời bạn ghé chợ chim hoặc để trợ lý gợi ý theo sở thích của bạn.'}</p>
            <div class="flex-gap">
              <a class="btn btn-primary" href="#/?type=BIRD&amp;inStock=1">Xem chim đang bán ${ic('arrowRight', 16)}</a>
              <button class="btn btn-outline" type="button" id="not-found-matcher">${ic('sparkles', 17)} Trợ lý chọn chim</button>
              <a class="btn btn-secondary" href="${esc(zaloUrl(contact))}" target="_blank" rel="noopener noreferrer">${ic('zalo', 18)} Nhắn ${esc(contact.contact_name)}</a>
            </div>
          </div>
          <img class="not-found-art" src="assets/atelier.webp" width="640" height="400" alt="" style="height:auto" decoding="async">
        </div>
      </div>
    </section>`;
    appEl.querySelector('#not-found-matcher').addEventListener('click', openMatcher);
  }
  window.renderNotFound = renderNotFound;

  // ---------- View 2: Accessories Page ----------
  function renderAccessories(mode = window.CCMBCatalog.mode()) {
    const catalog = window.CCMBCatalog;
    const st = S.getState();
    const cats = st.accessoryCategories.filter((c) => c.is_active !== false);
    const items = st.listings.filter((l) =>
      l.item_type === 'ACCESSORY' &&
      (!accessoryId || l.accessory_category_id === accessoryId) &&
      (!accessoryPrice || window.CCMBFilters.inRange(accessoryPrice, l.price)) &&
      (!accessoryQuery.trim() || window.CCMBSearch.matchesListing(l, accessoryQuery, st.species))
    );
    const accIntent = accessoryQuery.trim() ? window.CCMBSearch.parseIntent(accessoryQuery, st.species) : null;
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
            <button class="tab-btn ${!accessoryId ? 'active' : ''}" data-acat="">Tất cả (${st.listings.filter((l) => l.item_type === 'ACCESSORY').length})</button>
            ${cats.map((c) => `<button class="tab-btn ${accessoryId === c.id ? 'active' : ''}" data-acat="${esc(c.id)}">${esc(c.name)}</button>`).join('')}
          </div>
          <div class="accessory-mode accessory-tools">
            <input type="search" class="input" id="acc-search" maxlength="200" value="${esc(accessoryQuery)}" placeholder="Tìm phụ kiện không dấu, tầm giá (vd: long duoi 500k)…" aria-label="Tìm phụ kiện" />
            ${catalog.switcher(ic, mode)}
          </div>
          ${accIntent?.price ? `<div class="intent-bar mt-1" id="acc-intent-bar">
            <span class="intent-label">Áp dụng nhanh:</span>
            <button type="button" class="intent-chip is-primary" id="acc-apply-price">${esc(accIntent.price.label)}</button>
          </div>` : accessoryPrice ? `<div class="mf-chips mt-1">
            <button type="button" id="acc-clear-price">${esc(accessoryPrice.label)} ${ic('x', 13)}</button>
          </div>` : ''}
          ${items.length
            ? `<div class="${mode === 'list' ? 'listing-list' : 'listing-grid'}">${items.map(l => mode === 'list' ? catalog.row(l, { S, esc, ic, LBL }) : renderCard(l, 'grid')).join('')}</div>`
            : `<div class="empty-state"><div class="emoji">${ic('cage', 30)}</div><h3>Chưa có phụ kiện nào phù hợp</h3><p>${accessoryQuery || accessoryPrice ? 'Thử bỏ bộ lọc giá hoặc đổi từ khóa khác.' : 'Hãy là người đầu tiên đăng bán hoặc quay lại sau nhé.'}</p></div>`}
        </div>
      </section>
    `;
    const searchEl = document.getElementById('acc-search');
    const applyAccSearch = (e) => {
      if (accessoryComposing || e?.isComposing) return;
      const { selectionStart, selectionEnd } = searchEl;
      accessoryQuery = searchEl.value;
      renderAccessories(mode);
      const next = document.getElementById('acc-search');
      if (next) {
        next.focus({ preventScroll: true });
        try { next.setSelectionRange(selectionStart, selectionEnd); } catch {}
      }
    };
    searchEl?.addEventListener('compositionstart', () => { accessoryComposing = true; });
    searchEl?.addEventListener('compositionend', (e) => { accessoryComposing = false; applyAccSearch(e); });
    searchEl?.addEventListener('input', applyAccSearch);
    document.getElementById('acc-apply-price')?.addEventListener('click', () => {
      if (!accIntent?.price) return;
      accessoryPrice = accIntent.price;
      accessoryQuery = accIntent.remainder || '';
      renderAccessories(mode);
    });
    document.getElementById('acc-clear-price')?.addEventListener('click', () => {
      accessoryPrice = null;
      renderAccessories(mode);
    });
    appEl.querySelectorAll('[data-acat]').forEach((b) => b.addEventListener('click', () => {
      accessoryId = b.getAttribute('data-acat');
      renderAccessories(mode);
    }));
    appEl.querySelectorAll('[data-vmode]').forEach(b => b.addEventListener('click', () => {
      catalog.remember(b.dataset.vmode);
      renderAccessories(b.dataset.vmode);
    }));
    bindCardActions(appEl);
  }

  // ---------- View 4: Profile & My Listings ----------
  function renderProfile() {
    const st = S.getState();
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

    document.getElementById('prof-logout-btn').addEventListener('click', async () => {
      const res = await S.signOut();
      showToast(res.ok ? 'Đã đăng xuất.' : res.message, res.ok ? 'success' : 'error');
    });
    appEl.querySelectorAll('[data-ptab]').forEach((b) => b.addEventListener('click', () => { profileTab = b.getAttribute('data-ptab'); render(); }));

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
        showToast('Đã cập nhật trạng thái tin.'); render();
      }));
      body.querySelectorAll('[data-my-del]').forEach((b) => b.addEventListener('click', () => {
        const id = b.getAttribute('data-my-del');
        openConfirmModal({ title: 'Xóa tin đăng?', message: 'Tin sẽ bị xóa khỏi tài khoản của bạn.', onConfirm: async () => { await S.deleteListing(id); render(); } });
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
      body.querySelectorAll('[data-ss-del]').forEach((b) => b.addEventListener('click', async () => { await S.deleteSavedSearch(b.getAttribute('data-ss-del')); render(); }));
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
    const { contact } = S.getState().settings;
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
            <a href="${esc(zaloUrl(contact))}" target="_blank" rel="noopener noreferrer" class="btn btn-zalo">${ic('zalo', 17)} Nhắn Zalo ${esc(contact.contact_name)}: ${esc(contact.hotline)}</a>
          </div>
        </div>
      </section>
    `;
  }

  // Keep former province names available as pickup areas, not guaranteed services.
  const provinces = ['Bắc Ninh', 'Cao Bằng', 'Điện Biên', 'Hà Nội', 'Hải Phòng', 'Hưng Yên', 'Lai Châu',
    'Lạng Sơn', 'Lào Cai', 'Ninh Bình', 'Phú Thọ', 'Quảng Ninh', 'Sơn La', 'Thái Nguyên', 'Tuyên Quang'];
  const pickupAreas = ['Bắc Giang', 'Bắc Kạn', 'Hà Giang', 'Hà Nam', 'Hải Dương', 'Hòa Bình', 'Nam Định',
    'Thái Bình', 'Thanh Hóa', 'Vĩnh Phúc', 'Yên Bái'];
  function shippingTip(place) {
    if (place === 'Hà Nội') return 'Hẹn trước điểm nhận trực tiếp. Mang áo lồng thoáng, giữ lồng thẳng và tránh để chim chờ ngoài nắng.';
    if (['Hải Phòng', 'Quảng Ninh', 'Nam Định', 'Thái Bình', 'Thanh Hóa'].includes(place)) {
      return 'Nếu nhận gần biển, hẹn điểm có mái che, tránh gió lùa. Giữ áo lồng khô thoáng và kiểm tra cóng nước khi nhận.';
    }
    if (['Cao Bằng', 'Điện Biên', 'Lai Châu', 'Lạng Sơn', 'Lào Cai', 'Sơn La', 'Tuyên Quang', 'Bắc Kạn', 'Hà Giang', 'Hòa Bình', 'Yên Bái'].includes(place)) {
      return 'Nếu xe đi đường đèo, nhờ shop cố định cầu đậu, cóng nước và chốt cửa lồng. Hỏi trước điểm đón để hạn chế chuyển xe.';
    }
    return 'Thống nhất điểm nhận và xin số nhà xe trước khi đi. Nhờ shop chốt cửa lồng, chuẩn bị nước, cám và giữ lồng thông thoáng.';
  }

  function bindShipping(id, contact, selected) {
    const select = appEl.querySelector('#shipping-province');
    const note = appEl.querySelector('#shipping-tip');
    const link = appEl.querySelector('#shipping-zalo');
    const label = link.querySelector('span');
    const update = () => {
      const place = select.value;
      note.textContent = place ? shippingTip(place) : 'Chọn nơi nhận để xem lưu ý đóng lồng và đón chim.';
      label.textContent = place ? `Hỏi chuyến xe về ${place} qua Zalo` : `Nhắn Zalo ${contact.contact_name}`;
    };
    if (selected) select.value = selected;
    update();
    select.addEventListener('change', update);
    link.addEventListener('click', () => {
      // Never echo an arbitrary hash value or a private listing in a message.
      const l = id && S.getState().listings.find(row => row.id === id && ['APPROVED', 'RESERVED', 'SOLD'].includes(row.status));
      const intro = l ? buildInquiryMessage(l) : `Chào ${contact.contact_name},`;
      const destination = select.value ? ` về ${select.value}` : '';
      copyText(`${intro}\nChị cho mình hỏi chuyến xe${destination}, điểm nhận, giờ chạy và cước thực tế với ạ.`, 'Đã chép sẵn câu hỏi — dán gửi Zalo nhé');
      if (l) {
        try { S.trackContactClick?.(l.id, 'zalo')?.catch?.(() => {}); } catch { /* Optional analytics. */ }
      }
    });
    // The router resets scroll after rendering. Ignore stale frames on rapid navigation.
    if (id && !selected) requestAnimationFrame(() => {
      if (select.isConnected) select.closest('.about-routes').scrollIntoView({ block: 'center', behavior: 'instant' });
    });
  }

  function renderAbout() {
    const { contact } = S.getState().settings;
    const steps = [
      ['Xem clip', 'Nhắn mã tin để xin clip mới và hỏi kỹ về giọng, lông, cám đang ăn.'],
      ['Đặt cọc', 'Xác nhận đúng cá thể, giá bán, điểm nhận và điều kiện đặt cọc qua Zalo.'],
      ['Đóng lồng', 'Chuẩn bị lồng thoáng, nước và thức ăn phù hợp trước khi bàn giao cho nhà xe.'],
      ['Nhận chim', 'Kiểm tra ngay khi nhận. Quay clip và liên hệ shop nếu cần hỗ trợ.']
    ];
    const faq = [
      ['Làm sao xem clip đúng con chim tôi muốn mua?', 'Mở tin, sao chép mã tin rồi gửi qua Zalo để xin clip mới của đúng cá thể. Đối chiếu bộ lông, dáng và giọng hót với thông tin trong tin đăng.'],
      ['Cần xác nhận gì trước khi đặt cọc?', 'Thống nhất bằng tin nhắn Zalo về mã tin, giá bán, số tiền cọc, số tiền còn lại, điều kiện hoàn cọc và điểm nhận. Chỉ chuyển tiền khi hai bên đã xác nhận rõ các nội dung này.'],
      ['Gửi chim từ Hà Nội đi tỉnh như thế nào?', 'Chọn tỉnh hoặc thành phố ở mục Tuyến đi từ Hà Nội rồi hỏi qua Zalo về chuyến xe, cước phí và điểm đón. Khi nhận, kiểm tra lồng và tình trạng chim ngay tại điểm đón.'],
      ['Chim cảnh có nguồn gốc như thế nào?', 'Shop chỉ giao lưu chim cảnh nuôi sinh sản có nguồn gốc hợp pháp. Bạn có thể hỏi về nguồn gốc của từng cá thể trước khi đặt cọc.'],
      ['Tôi liên hệ ai để xác nhận tin và đặt cọc?', `Đầu mối duy nhất là ${contact.contact_name}, qua Zalo hoặc điện thoại ${contact.hotline}. Không chuyển cọc theo hướng dẫn từ số khác.`]
    ];
    const id = new URLSearchParams(location.hash.split('?')[1]).get('tin');
    const selected = appEl.querySelector('#shipping-province')?.value;
    const options = areas => areas.map(area => `<option value="${esc(area)}">${esc(area)}</option>`).join('');
    appEl.innerHTML = `<div class="container about-page">
      <section class="about-lead"><span class="eyebrow">${ic('leaf',16)} chimcanhmienbac</span>
        <h1>Chọn chim tại Hà Nội,<br>nhận gần nhà bạn.</h1>
        <p>Chúng tôi chỉ giao lưu chim cảnh nuôi sinh sản có nguồn gốc hợp pháp. Hãy xem hình ảnh và clip của đúng cá thể, đối chiếu thông tin chăm sóc và thống nhất giá trước khi đặt cọc.</p>
        <div class="flex-gap"><a class="btn btn-primary" href="#/clip">${ic('play',16)} Xem clip hót</a><a class="btn btn-outline" href="#/">Xem tin đang bán</a></div>
      </section>
      <h2>Từ lúc chọn đến khi nhận chim</h2>
      <ol class="about-steps">${steps.map(([title, text], i) => `<li><small>0${i+1}</small><h3>${title}</h3>${text}</li>`).join('')}</ol>
      <section class="about-routes" aria-labelledby="shipping-title">
        <div>
          <span class="eyebrow">${ic('truck',18)} Gửi xe khách</span>
          <h2 id="shipping-title" class="mt-1 mb-2">Tuyến đi từ Hà Nội</h2>
          <div class="field">
            <label for="shipping-province">Tỉnh / thành nơi nhận</label>
            <select class="select" id="shipping-province" aria-describedby="shipping-tip">
              <option value="">Chọn nơi nhận</option>
              <optgroup label="Tỉnh, thành miền Bắc">${options(provinces)}</optgroup>
              <optgroup label="Khu vực nhận khác">${options(pickupAreas)}</optgroup>
            </select>
          </div>
        </div>
        <div class="shipping-info">
          <p id="shipping-tip" role="status"></p>
          <p class="text-muted">Cước xe và giờ chạy xác nhận theo chuyến thực tế qua Zalo ${esc(contact.contact_name)}.</p>
          <a class="btn btn-zalo" id="shipping-zalo" href="${esc(zaloUrl(contact))}" target="_blank" rel="noopener noreferrer">${ic('zalo', 18)}<span></span></a>
        </div>
      </section>
      ${window.CCMBQR ? `<section class="about-qr card-panel">
        <div class="about-qr-img"><img id="shop-qr-img" width="170" height="170" src="${esc(window.CCMBQR.toDataUrl('https://chimcanhmienbac.vercel.app/', { size: 320, fg: '#164733', bg: '#ffffff', margin: 4 }))}" alt="Mã QR Shop chimcanhmienbac" /></div>
        <div>
          <span class="eyebrow">${ic('share', 15)} Mã QR Shop</span>
          <h2 style="margin:6px 0 8px;">Quét nhanh mở chợ chimcanhmienbac</h2>
          <p class="text-muted" style="margin:0 0 12px;">In dán lồng hoặc gửi khách quen quét bằng camera điện thoại &amp; Zalo — tạo trực tiếp trên trình duyệt, không qua API ngoài.</p>
          <a id="shop-qr-dl" class="btn btn-primary" href="${esc(window.CCMBQR.toDataUrl('https://chimcanhmienbac.vercel.app/', { size: 720, fg: '#164733', bg: '#ffffff', margin: 4 }))}" download="qr-chimcanhmienbac.png">Tải ảnh QR (PNG)</a>
        </div>
      </section>` : ''}
      <section class="about-faq card-panel" aria-labelledby="faq-title">
        <h2 id="faq-title">Câu hỏi thường gặp</h2>
        ${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}
      </section>
      ${renderFeedback()}</div>`;
    // Keep the schema inside the route so navigation removes it with the FAQ.
    const schema = document.createElement('script');
    schema.type = 'application/ld+json';
    schema.textContent = JSON.stringify({
      '@context': 'https://schema.org', '@type': 'FAQPage',
      mainEntity: faq.map(([name, text]) => ({
        '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text }
      }))
    }).replace(/</g, '\\u003c');
    appEl.querySelector('.about-faq').append(schema);
    bindShipping(id, contact, selected);
    bindFeedback();
    document.getElementById('shop-qr-dl')?.addEventListener('click', () => showToast?.('Đang tải mã QR Shop…', 'success'));
  }

  function renderFavoritesView() {
    const st = S.getState();
    const favList = st.listings.filter(l => st.favorites.has(l.id));
    const available = favList.filter(l => l.status === 'APPROVED' && l.stock_qty !== 0);
    const contact = st.settings.contact;
    const priced = available.filter(l => !l.price_negotiable && Number.isFinite(Number(l.price)) && Number(l.price) > 0);
    const negotiableCount = available.length - priced.length;
    const subtotal = priced.reduce((sum, l) => sum + Number(l.price), 0);
    const subtotalLine = priced.length
      ? `Tạm tính (${priced.length} tin có giá): ${subtotal.toLocaleString('vi-VN')} đ${negotiableCount ? ` (+ ${negotiableCount} tin thương lượng)` : ''}`
      : '';
    const notesMap = window.CCMBNotes?.all?.() || {};
    const hasNotes = available.some((l) => Boolean(notesMap[l.id]));
    const buildQuoteText = (includeNotes = false) => {
      const lines = available.map((l, i) => {
        const disc = window.CCMBUtil?.discount?.(l) || 0;
        const priceStr = S.formatVND(l.price, l.price_negotiable) + (disc > 0 ? ` (gốc ${S.formatVND(l.original_price)}, -${disc}%)` : '');
        const noteLine = includeNotes && notesMap[l.id] ? `\n   Ghi chú: ${notesMap[l.id]}` : '';
        return `${i + 1}. [${l.code || l.id}] ${l.title} — ${priceStr}${noteLine}\n   ${location.origin}/share?id=${encodeURIComponent(l.id)}`;
      });
      return [
        `Chào ${contact.contact_name}, mình xin báo giá danh sách quan tâm:`,
        ...lines,
        subtotalLine || 'Nhờ chị báo giá và xác nhận tình trạng từng tin giúp mình nhé.',
        `Zalo/Hotline: ${contact.hotline}`
      ].join('\n\n');
    };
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
          ${available.length ? `<div class="fav-send">
            <div class="flex-gap" style="flex-wrap:wrap;">
              <button type="button" id="favorites-copy-quote" class="btn btn-primary">${ic('copy', 16)} Copy báo giá danh sách</button>
              <a id="favorites-zalo" class="btn btn-zalo" href="${esc(zaloUrl(contact))}" target="_blank" rel="noopener noreferrer">${ic('zalo',18)} Mở Zalo gửi ${esc(contact.contact_name)}</a>
            </div>
            ${hasNotes ? `<label class="checkbox-row fav-note-opt"><input type="checkbox" id="favorites-include-notes" checked /> Đính kèm ghi chú cá nhân khi copy</label>` : ''}
            <small>${available.length} tin đang còn hàng${subtotalLine ? ` • <strong class="tabular">${esc(subtotalLine)}</strong>` : ''}</small>
          </div>` : ''}
          ${favList.length
            ? `<div class="listing-grid">${favList.map((l) => {
              const note = notesMap[l.id] || '';
              return `<div class="fav-card-wrap">${renderCard(l, 'grid')}${note ? `<p class="fav-note-chip"><strong>Ghi chú riêng:</strong> ${esc(note)}</p>` : ''}</div>`;
            }).join('')}</div>`
            : `<div class="empty-state"><div class="emoji">${ic('heart', 28)}</div><h3>Chưa có tin yêu thích</h3><p>Hãy bấm biểu tượng trái tim trên tin chim bạn ưng ý để lưu lại xem sau.</p><a href="#/" class="btn btn-primary mt-2">Về chợ chim</a></div>`}
        </div>
      </section>
    `;
    bindCardActions(appEl);
    const shouldIncludeNotes = () => Boolean(document.getElementById('favorites-include-notes')?.checked);
    document.getElementById('favorites-copy-quote')?.addEventListener('click', () => {
      copyText(buildQuoteText(shouldIncludeNotes()), `Đã sao chép báo giá ${available.length} tin — dán gửi Zalo nhé!`);
    });
    document.getElementById('favorites-zalo')?.addEventListener('click', () => {
      copyText(buildQuoteText(shouldIncludeNotes()), 'Đã sao chép báo giá danh sách. Dán vào Zalo để gửi.');
      available.forEach(l => {
        try { S.trackContactClick?.(l.id, 'zalo')?.catch?.(() => {}); } catch {}
      });
    });
  }

  function renderNotificationsView() {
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
        if (!el.isConnected) return;
        const lnk = el.getAttribute('data-noti-link');
        if (/^#?\/[a-z0-9-]/i.test(lnk) || lnk === '#/') location.hash = lnk;
      });
    });
  }

  function renderContactPage() {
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
      if (!e.target.isConnected) return;
      btn.disabled = false;
      if (!res.ok) return showToast(res.message, 'error');
      showToast('Đã gửi tin nhắn tới Admin! Chúng tôi sẽ phản hồi sớm.', 'success');
      e.target.reset();
    });
  }

  return { renderNotFound, renderAccessories, renderAbout, renderProfile, renderCareGuides, renderFavoritesView, renderNotificationsView, renderContactPage };
};
