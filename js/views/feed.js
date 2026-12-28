// Home feed: the drawer edits a private draft until the visitor applies it.
window.CCMB_Feed = function ({ S, LBL, feed, esc, ic, openModal, closeModal, openAuthModal, openMatcher, showToast, copyText,
  renderCard, bindCardActions, normalize, matches, renderHome, openLocationPicker }) {
  const PAGE_SIZE = 20;
  const defaults = {
    q: '', item_type: '', species_id: '', accessory_category_id: '', priceRange: '', district: '',
    age_group: '', gender: '', seller_type: '', onlyAvailable: false, hasVideo: false
  };
  const prices = { under500: 'Dưới 500k', '500to2m': '500k – 2tr', '2mto5m': '2tr – 5tr', over5m: 'Trên 5tr' };
  const sorts = { newest: 'Tin mới nhất', price_asc: 'Giá thấp → cao', price_desc: 'Giá cao → thấp', views: 'Xem nhiều nhất' };
  const byId = id => document.getElementById(id);
  const active = f => Object.keys(defaults).filter(key => f[key]);
  let root, fields;

  function inRange(range, price) {
    const p = Number(price);
    switch (range) {
      case 'under500': return p > 0 && p < 500000;
      case '500to2m': return p >= 500000 && p <= 2000000;
      case '2mto5m': return p >= 2000000 && p <= 5000000;
      case 'over5m': return p > 5000000;
      case 'over2m': return p > 2000000;
      default: return true;
    }
  }

  function filtered(f) {
    const { listings, selectedProvince } = S.getState();
    const query = normalize(f.q);
    const exact = ['item_type', 'species_id', 'accessory_category_id', 'district', 'age_group', 'gender', 'seller_type'].filter(key => f[key]);
    return listings.filter(l => (!selectedProvince || selectedProvince === 'Tất cả' || l.province === selectedProvince)
      && exact.every(key => l[key] === f[key]) && (!f.onlyAvailable || l.status !== 'SOLD')
      && (!f.hasVideo || l.video_url) && inRange(f.priceRange, l.price) && (!query || matches(l, query)));
  }

  function compare(a, b) {
    if (!!a.is_pinned !== !!b.is_pinned) return a.is_pinned ? -1 : 1;
    switch (feed.sort) {
      case 'price_asc': return (Number(a.price) || Infinity) - (Number(b.price) || Infinity);
      case 'price_desc': return (Number(b.price) || 0) - (Number(a.price) || 0);
      case 'views': return (Number(b.view_count) || 0) - (Number(a.view_count) || 0);
      default: return new Date(b.created_at || 0) - new Date(a.created_at || 0);
    }
  }

  function catalog(st) {
    const districts = [...new Set([...st.locations, ...st.listings]
      .filter(l => st.selectedProvince === 'Tất cả' || l.province === st.selectedProvince)
      .map(l => l.district).filter(Boolean))];
    const names = rows => Object.fromEntries(rows.filter(row => row.is_active !== false).map(row => [row.id, row.name]));
    const { NA, ...ages } = LBL.ageGroup;
    const { UNKNOWN, ...genders } = LBL.gender;
    return {
      item_type: ['type', 'Loại tin', { BIRD: 'Chim cảnh', ACCESSORY: 'Phụ kiện' }],
      species_id: ['species', 'Loài chim', names(st.species)],
      accessory_category_id: ['category', 'Danh mục', names(st.accessoryCategories)],
      priceRange: ['price', 'Khoảng giá', prices],
      age_group: ['age', 'Độ tuổi', ages],
      gender: ['gender', 'Giới tính', genders],
      district: ['district', 'Quận/Huyện', Object.fromEntries(districts.map(d => [d, d]))]
    };
  }

  function options(items) {
    return Object.entries(items).map(([value, label]) => `<option value="${esc(value)}">${esc(label)}</option>`).join('');
  }

  function controls(mobile) {
    const prefix = mobile ? 'fc' : 'mf';
    const selects = Object.entries(fields).map(([key, [id, label, items]]) => `
      <label class="mf-field">
        <span>${label}</span>
        <select id="${prefix}-${id}" name="${key}" aria-label="${label}">
          <option value="">${mobile ? 'Tất cả' : label}</option>${options(items)}
        </select>${ic('chevronDown', 14)}
      </label>`).join('');
    const toggle = (key, id, text, icon, value = '') => `
      <label class="mf-toggle"><input type="checkbox" name="${key}" id="${prefix}-${id}" value="${value}">
        ${ic(icon, 15)}${text}</label>`;
    return `<div class="mf-fields">${selects}</div><div class="mf-toggles">
      ${toggle('onlyAvailable', 'available', 'Còn hàng', 'checkCircle')}
      ${toggle('hasVideo', 'video', 'Có video', 'video')}
      ${toggle('seller_type', 'shop', 'Shop chính chủ', 'shieldCheck', 'SHOP')}
      ${toggle('seller_type', 'personal', 'Cá nhân', 'user', 'PERSONAL')}
    </div>`;
  }

  function syncControls(scope, f) {
    scope.querySelectorAll('select[name], input[name]').forEach(el => {
      const key = el.name;
      if (el.type === 'checkbox') {
        el.checked = key === 'seller_type' ? f[key] === el.value : f[key];
      } else {
        el.value = f[key];
        const accessory = f.item_type === 'ACCESSORY' || f.accessory_category_id;
        el.parentElement.hidden = key === 'accessory_category_id' ? !accessory
          : (accessory && ['species_id', 'gender', 'age_group'].includes(key)) || (key === 'district' && el.length < 2);
      }
      el.parentElement.classList.toggle('is-on', el.type === 'checkbox' ? el.checked : !!f[key]);
    });
  }

  function change(f, el) {
    const key = el.name;
    if (key === 'seller_type') f[key] = el.checked ? el.value : '';
    else f[key] = el.type === 'checkbox' ? el.checked : el.value;
    if (key === 'species_id' && f.species_id) f.item_type = 'BIRD';
    if (f.item_type === 'ACCESSORY') f.species_id = f.age_group = f.gender = '';
    else if (key === 'item_type' || f.item_type === 'BIRD') f.accessory_category_id = '';
  }

  function chips(f) {
    const labels = { q: `“${f.q}”`, seller_type: f.seller_type === 'SHOP' ? 'Shop chính chủ' : 'Cá nhân',
      onlyAvailable: 'Còn hàng', hasVideo: 'Có video' };
    return active(f).map(key => {
      const label = esc(labels[key] || fields[key]?.[2][f[key]] || f[key]);
      return `<button type="button" data-mf-remove="${key}" aria-label="Gỡ ${label}"><span>${label}</span>${ic('x', 14)}</button>`;
    }).join('');
  }

  function apply(next) {
    const changedSpecies = next.species_id !== feed.species_id;
    if (next.q !== feed.q) byId('header-search-input').value = next.q;
    Object.assign(feed, next);
    if (changedSpecies) renderHome();
    else update();
  }

  function drawer() {
    const draft = { ...feed };
    openModal(`<form id="feed-filter-form">
      <div class="modal-head"><h3>${ic('sliders', 18)} Bộ lọc</h3>
        <button type="button" class="icon-btn" data-close-modal aria-label="Đóng bộ lọc">${ic('x', 18)}</button></div>
      <div class="mf-body">${controls(true)}<div class="mf-chips"></div></div>
      <div class="mf-footer">
        <button type="button" class="btn btn-outline" id="feed-filter-reset">Đặt lại</button>
        <button type="submit" class="btn btn-primary" id="feed-filter-apply" aria-live="polite"></button>
      </div></form>`, 'mf-sheet');
    const form = byId('feed-filter-form');
    function refresh() {
      syncControls(form, draft);
      form.querySelector('.mf-chips').innerHTML = chips(draft);
      byId('feed-filter-apply').textContent = `Xem ${filtered(draft).length} tin phù hợp`;
    }
    form.onchange = e => { change(draft, e.target); refresh(); };
    form.onclick = e => {
      const key = e.target.closest('[data-mf-remove]')?.dataset.mfRemove;
      if (key) draft[key] = defaults[key];
      else if (e.target.closest('#feed-filter-reset')) Object.assign(draft, defaults, { sort: 'newest' });
      else return;
      refresh();
    };
    form.onsubmit = e => { e.preventDefault(); closeModal(); apply(draft); };
    refresh();
  }

  async function saveSearch(e) {
    const button = e.currentTarget;
    const { selectedProvince } = S.getState();
    button.disabled = true;
    try {
      const result = await S.saveSearch(feed.q, { species_id: feed.species_id, province: selectedProvince === 'Tất cả' ? '' : selectedProvince });
      if (!result.ok) {
        showToast(result.message, 'error');
        if (result.needLogin) openAuthModal('login');
      } else showToast('Đã lưu tìm kiếm. Bạn sẽ nhận thông báo khi có tin mới phù hợp.', 'success');
    } catch {
      showToast('Không thể lưu tìm kiếm. Vui lòng thử lại.', 'error');
    } finally { button.disabled = false; }
  }

  function empty(st) {
    const hasListings = st.listings.length > 0;
    return `<div class="empty-state mf-empty">
      <div class="emoji">${ic(hasListings ? 'search' : 'bird', 28)}</div>
      <h3>${hasListings ? 'Chưa có tin phù hợp' : 'Chưa có tin đăng'}</h3>
      <p>${hasListings ? 'Thử đổi khu vực, bỏ bớt điều kiện hoặc nhờ tìm theo yêu cầu.' : 'Bạn có thể đặt tìm chim theo yêu cầu hoặc đăng tin đầu tiên.'}</p>
      <div class="flex-gap">
        ${active(feed).length ? '<button type="button" class="btn btn-outline" id="empty-clear-filter">Xóa bộ lọc</button>' : ''}
        ${openMatcher ? `<button type="button" class="btn btn-primary" id="empty-matcher-btn">${ic('sparkles', 16)} Trợ lý chọn chim</button>` : ''}
        <button type="button" class="btn btn-zalo" id="empty-find-zalo-btn">${ic('zalo', 17)} Nhắn ${esc(st.settings.contact?.contact_name || 'Ms Phượng')} tìm giúp</button>
        <a href="#/dang-tin" class="btn btn-outline">${ic('plus', 15)} Đăng tin ngay</a>
      </div></div>`;
  }

  function results(st, list, loading) {
    const wrap = byId('feed-results-wrap');
    const cls = feed.viewMode === 'list' ? 'listing-list' : 'listing-grid';
    wrap.setAttribute('aria-busy', String(loading));
    if (loading) {
      wrap.innerHTML = `<div class="${cls}" aria-hidden="true">${`<div class="mf-placeholder">
        <div class="skeleton"></div><div><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>
      </div>`.repeat(feed.viewMode === 'list' ? 3 : 4)}</div>`;
      return;
    }
    if (!list.length) {
      wrap.innerHTML = empty(st);
      byId('empty-find-zalo-btn').onclick = () => byId('bird-finder-section')?.scrollIntoView({ block: 'center' });
      byId('empty-matcher-btn')?.addEventListener('click', () => openMatcher?.());
      return;
    }
    wrap.innerHTML = `<div class="${cls}"></div><div class="mf-more"><button type="button" class="btn btn-outline" id="feed-load-more-btn"></button></div>`;
    const container = wrap.firstElementChild;
    const more = byId('feed-load-more-btn');
    let shown = 0;
    function append() {
      const batch = document.createElement('div');
      batch.innerHTML = list.slice(shown, shown + PAGE_SIZE).map(l => renderCard(l, feed.viewMode)).join('');
      bindCardActions(batch);
      container.append(...batch.children);
      shown = Math.min(shown + PAGE_SIZE, list.length);
      const left = list.length - shown;
      if (left) more.innerHTML = `Xem thêm ${Math.min(PAGE_SIZE, left)} tin · Còn ${left} ${ic('chevronDown', 16)}`;
      else more.parentElement.remove();
    }
    more.onclick = append;
    append();
  }

  function update() {
    if (!root?.isConnected) return;
    const st = S.getState();
    const loading = st.loading || !st.ready;
    const list = loading ? [] : filtered(feed).sort(compare);
    const count = active(feed).length;
    byId('feed-count-text').textContent = loading ? 'Đang tải…' : `${list.length} tin`;
    byId('feed-filter-btn').innerHTML = `${ic('sliders', 16)} Bộ lọc${count ? ` <b>${count}</b>` : ''}`;
    byId('fc-sort').value = feed.sort;
    root.querySelectorAll('[data-vmode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.vmode === feed.viewMode)));
    syncControls(byId('mf-bar'), feed);
    const activeSpecies = feed.species_id ? st.species.find(sp => sp.id === feed.species_id) : null;
    const copySpeciesBtn = activeSpecies
      ? `<button type="button" id="mf-copy-species-link" data-species-key="${esc(activeSpecies.slug || activeSpecies.id)}">${ic('copy', 14)}<span>Copy link loài</span></button>`
      : '';
    byId('mf-active').innerHTML = count ? `${chips(feed)}${copySpeciesBtn}<button type="button" id="fc-clear-btn">Xóa bộ lọc</button>` : '';
    results(st, list, loading);
  }

  function mount() {
    root = byId('market-feed');
    const st = S.getState();
    fields = catalog(st);
    const place = st.selectedProvince === 'Tất cả' ? 'Miền Bắc' : st.selectedProvince;
    root.innerHTML = `<div class="mf-head">
      <div class="mf-heading"><h2>Tin đăng</h2><span class="tabular" id="feed-count-text" role="status"></span>
        <button type="button" id="mf-place">${ic('mapPin', 15)}${esc(place)}${ic('chevronDown', 13)}</button></div>
      <button type="button" id="save-search-btn">${ic('bookmark', 16)} Lưu tìm kiếm</button>
      <div class="mf-tools">
        <button type="button" id="feed-filter-btn" aria-haspopup="dialog"></button>
        <select id="fc-sort" aria-label="Sắp xếp">${options(sorts)}</select>
        <div class="mf-modes" role="group" aria-label="Cách hiển thị">
          <button type="button" data-vmode="grid" aria-label="Dạng lưới">${ic('grid', 17)}</button>
          <button type="button" data-vmode="list" aria-label="Dạng danh sách">${ic('list', 17)}</button>
        </div>
      </div>
      </div><div id="mf-bar">${controls(false)}</div>
      <div class="mf-chips" id="mf-active"></div><div id="feed-results-wrap"></div>`;
    byId('save-search-btn').onclick = saveSearch;
    byId('mf-place').onclick = openLocationPicker;
    byId('feed-filter-btn').onclick = drawer;
    byId('mf-bar').onchange = e => {
      const next = { ...feed };
      change(next, e.target);
      apply(next);
    };
    byId('fc-sort').onchange = e => { feed.sort = e.target.value; update(); };
    root.onclick = e => {
      const button = e.target.closest('button');
      if (!button) return;
      const { mfRemove, vmode } = button.dataset;
      if (button.matches('#fc-clear-btn, #empty-clear-filter')) apply({ ...defaults, sort: 'newest' });
      else if (button.matches('#mf-copy-species-link')) {
        const key = button.dataset.speciesKey;
        const url = `${location.origin}/share?species=${encodeURIComponent(key)}`;
        copyText(url, 'Đã copy link loài — dán gửi khách qua Zalo!');
      }
      else if (mfRemove) apply({ ...feed, [mfRemove]: defaults[mfRemove] });
      else if (vmode && vmode !== feed.viewMode) {
        feed.viewMode = vmode;
        localStorage.setItem('ccmb_view_mode', vmode);
        update();
      }
    };
    update();
  }
  return { mount, update };
};
