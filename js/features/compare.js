// Public listings only. Persist keys, never a snapshot of prices, availability or contacts.
(function () {
  'use strict';
  const KEY = 'ccmb_compare_ids';
  const LIMIT = 3;
  const arrows = '<svg class="ic" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h18l-4-4M21 17H3l4 4"/></svg>';
  let app, bar, ids = [];

  function restore() {
    try {
      const value = JSON.parse(localStorage.getItem(KEY));
      if (Array.isArray(value)) return [...new Set(value.filter(id => typeof id === 'string' && id))].slice(0, LIMIT);
    } catch { /* Storage is optional. */ }
    return [];
  }

  function save() {
    try {
      if (ids.length) localStorage.setItem(KEY, JSON.stringify(ids));
      else localStorage.removeItem(KEY);
    } catch { /* Keep the selection in memory. */ }
  }

  function button(l, fullLabel = false) {
    const { esc } = app;
    const selected = ids.includes(l.id);
    const label = selected ? 'Bỏ so sánh' : 'So sánh';
    return `<button type="button" class="compare-btn ${fullLabel ? 'btn btn-outline' : 'is-compact'}" data-compare-id="${esc(l.id)}" aria-pressed="${selected}" aria-label="${label}" title="${label}">${arrows}${fullLabel ? `<span>${label}</span>` : ''}</button>`;
  }

  function selectedListings() {
    const { listings } = app.S.getState();
    return ids.map(id => listings.find(l => l.id === id)).filter(Boolean);
  }

  function refresh() {
    if (!bar) return;
    const { ready, schemaReady, loading, error } = app.S.getState();
    const selected = selectedListings();
    // Do not clear storage during boot, on a failed request or while offline.
    if (ready && schemaReady && !loading && !error && selected.length !== ids.length) {
      ids = selected.map(l => l.id);
      save();
    }
    bar.hidden = !selected.length;
    document.body.classList.toggle('has-compare', !bar.hidden);
    bar.querySelector('span').textContent = `So sánh (${selected.length}/${LIMIT})`;
    document.querySelectorAll('[data-compare-id]').forEach(el => {
      const active = ids.includes(el.dataset.compareId);
      const label = active ? 'Bỏ so sánh' : 'So sánh';
      el.setAttribute('aria-pressed', String(active));
      el.setAttribute('aria-label', label);
      el.title = label;
      const caption = el.querySelector('span, small');
      if (caption) caption.textContent = label;
    });
    if (document.getElementById('compare-table')) {
      if (selected.length) renderTable(selected);
      else app.closeModal();
    }
  }

  function renderTable(listings) {
    const { S, LBL, esc, ic } = app;
    const { contact } = S.getState().settings;
    const util = window.CCMBUtil;
    const zalo = util.zaloUrl(contact);
    const birds = listings.every(l => l.item_type === 'BIRD');
    const rows = [
      ['Giá', l => `${S.formatVND(l.price, l.price_negotiable)}${window.CCMBUtil?.discount(l) > 0 ? ` (Gốc ${S.formatVND(l.original_price)}, -${window.CCMBUtil.discount(l)}%)` : ''}`, 'cmp-price'],
      ['Trạng thái', l => l.status === 'RESERVED' ? 'Đã cọc' : LBL.status[l.status], 'cmp-status'],
      [birds ? 'Loài' : 'Loài / Loại', l => l.species?.name || l.accessory_categories?.name],
      ['Độ tuổi', l => l.item_type === 'BIRD' && LBL.ageGroup[l.age_group]],
      ['Giới tính', l => l.item_type === 'BIRD' && LBL.gender[l.gender]],
      ['Đặc điểm', l => l.bird_traits],
      ['Có video', l => util.absoluteUrl(l.video_url) || util.video(l.video_url) ? 'Có' : 'Không'],
      ['Khu vực', l => [l.district, l.province].filter(Boolean).join(', ')]
    ];
    const table = document.getElementById('compare-table');
    table.style.setProperty('--columns', listings.length);
    table.innerHTML = `
      <thead><tr><th scope="col">Tin đã chọn</th>${listings.map(l => {
        const src = util.image(l.images?.[0]);
        return `<th scope="col" class="cmp-item">
          <a href="#/tin/${encodeURIComponent(l.id)}" data-compare-detail>
            <span class="cmp-cover">${ic(l.item_type === 'BIRD' ? 'bird' : 'cage', 34)}${src ? `<img src="${esc(src)}" alt="" decoding="async">` : ''}</span>
            <span class="cmp-title">${esc(l.title)}</span>
          </a>
          <button type="button" data-compare-remove="${esc(l.id)}" aria-label="Bỏ ${esc(l.title)} khỏi so sánh">${ic('x', 16)}</button>
        </th>`;
      }).join('')}</tr></thead>
      <tbody>${rows.map(([name, get, cls = '']) => `<tr class="${cls}"><th scope="row">${name}</th>${listings.map(l => `<td>${esc(get(l) || '—')}</td>`).join('')}</tr>`).join('')}</tbody>
      <tfoot><tr><td></td>${listings.map(l => `<td>
        <a class="btn btn-zalo" href="${esc(zalo)}" target="_blank" rel="noopener noreferrer" data-compare-zalo="${esc(l.id)}">${l.item_type === 'BIRD' ? 'Chốt con này qua Zalo' : 'Chốt món này qua Zalo'}</a>
      </td>`).join('')}</tr></tfoot>`;
    table.querySelectorAll('img').forEach(img => img.addEventListener('error', () => img.remove(), { once: true }));
    document.getElementById('cmp-hint').textContent = listings.length === 1 ? 'Chọn thêm một tin để xem song song.' : `${listings.length} tin đã chọn`;
    const exportBtn = document.getElementById('cmp-export-btn');
    if (exportBtn) {
      exportBtn.hidden = listings.length < 2;
      exportBtn.disabled = listings.length < 2;
    }
  }

  function openComparison() {
    const { ic, openModal } = app;
    const listings = selectedListings();
    if (!listings.length) return;
    openModal(`
      <div class="modal-head">
        <div><h3>So sánh nhanh</h3></div>
        <button class="icon-btn" type="button" data-close-modal aria-label="Đóng">${ic('x', 18)}</button>
      </div>
      <div class="cmp-toolbar">
        <small id="cmp-hint" class="text-muted" aria-live="polite"></small>
        <button type="button" class="btn btn-primary btn-sm" id="cmp-export-btn" data-compare-export ${listings.length < 2 ? 'hidden disabled' : ''}>${ic('camera', 15)} Xuất ảnh so sánh</button>
      </div>
      <div class="cmp-scroll"><table id="compare-table" aria-label="So sánh thông tin từng tin"></table></div>`, 'modal-compare');
    renderTable(listings);
  }

  function onClick(event) {
    const el = event.target.closest('[data-compare-id],[data-compare-open],[data-compare-remove],[data-compare-clear],[data-compare-zalo],[data-compare-detail],[data-compare-export]');
    if (!el) return;
    const data = el.dataset;
    if ('compareDetail' in data) return app.closeModal();
    if ('compareOpen' in data) return openComparison();
    if ('compareExport' in data) {
      const listings = selectedListings();
      if (listings.length < 2) return app.showToast('Chọn từ 2 đến 3 tin để xuất ảnh so sánh.', 'error');
      return window.CCMBShareCard?.openCompareCard?.({
        listings, S: app.S, LBL: app.LBL, openModal: app.openModal, showToast: app.showToast, onBack: openComparison
      });
    }
    if (data.compareZalo) {
      const listing = selectedListings().find(l => l.id === data.compareZalo);
      if (!listing) return event.preventDefault();
      app.S.trackContactClick?.(listing.id, 'zalo');
      app.copyText(app.buildInquiryMessage(listing), 'Đã sao chép tin nhắn. Dán vào Zalo để hỏi ngay!');
      return;
    }
    // A compact button can sit inside a clickable listing card.
    event.preventDefault();
    event.stopPropagation();
    const id = data.compareId || data.compareRemove;
    if ('compareClear' in data) ids = [];
    else if (ids.includes(id)) ids = ids.filter(value => value !== id);
    else if (ids.length === LIMIT) return app.showToast('Chỉ so sánh tối đa 3 tin. Hãy bỏ bớt một tin trước.');
    else if (data.compareId) ids.push(id);
    save();
    refresh();
    if (data.compareRemove && ids.length) document.querySelector('[data-compare-remove]')?.focus({ preventScroll: true });
  }

  function init(context) {
    app = context;
    if (bar) return;
    ids = restore();
    bar = document.createElement('aside');
    bar.id = 'compare-bar';
    bar.hidden = true;
    bar.innerHTML = `<button type="button" data-compare-open aria-haspopup="dialog">${arrows}<span aria-live="polite"></span>${app.ic('chevronRight', 15)}</button>
      <button type="button" data-compare-clear aria-label="Bỏ tất cả tin so sánh" title="Bỏ tất cả">${app.ic('x', 17)}</button>`;
    document.body.append(bar);
    document.addEventListener('click', onClick, true);
    window.addEventListener('storage', event => {
      if (event.key === KEY || event.key === null) { ids = restore(); refresh(); }
    });
    refresh();
  }

  window.CCMB_Compare = { init, button, refresh };
})();
