// =========================================================
// chimcanhmienbac — Feature: Admin Chỉnh Sửa Trực Tiếp (Inline Edit)
// Khi Admin bật toggle trên header:
//   - Sửa nhanh banner / tiêu đề / slogan / thông báo / liên hệ
//   - Thêm / sửa loài chim ngay trên dải icon
//   - Sửa / Ghim / Đánh dấu đã bán / Ẩn-Hiện / Xóa trực tiếp trên thẻ tin
// =========================================================

(function () {
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function ic(name, size = 15) {
    return window.CCMB_ICONS ? window.CCMB_ICONS.icon(name, size) : '';
  }

  function openBrandQuickEdit({ S, openModal, closeModal, showToast, rerender }) {
    const b = S.getState().settings.brand || {};
    openModal(`
      <div class="modal-head">
        <h3 class="inline-icon-btn">${ic('edit', 17)} Chỉnh sửa giao diện &amp; banner</h3>
        <button type="button" class="icon-btn" data-close-modal aria-label="Đóng">${ic('x', 18)}</button>
      </div>
      <form id="ie-brand-form">
        <div class="form-grid-2 mb-2">
          <div class="field"><label>Tên thương hiệu (logo)</label><input class="input" name="name" value="${esc(b.name || 'chimcanhmienbac')}" required /></div>
          <div class="field"><label>Tên hiển thị đầy đủ</label><input class="input" name="display_name" value="${esc(b.display_name || 'Chim Cảnh Miền Bắc')}" required /></div>
        </div>
        <div class="field mb-2"><label>Tiêu đề chính trang chủ</label><input class="input" name="banner_title" value="${esc(b.banner_title || '')}" /></div>
        <div class="field mb-2"><label>Phụ đề Hero Banner</label><input class="input" name="banner_subtitle" value="${esc(b.banner_subtitle || '')}" placeholder="Quay video thực tế, giao dịch rõ ràng..." /></div>
        <div class="field mb-2"><label>Ảnh bìa Hero Banner (URL, để trống dùng tranh minh họa)</label><input class="input" name="banner_image_url" value="${esc(b.banner_image_url || '')}" placeholder="https://..." /></div>
        <div class="field mb-2"><label>Slogan / Mô tả ngắn footer</label><input class="input" name="slogan" value="${esc(b.slogan || '')}" /></div>
        <div class="field mb-2"><label>Thông báo đỉnh trang (để trống để ẩn)</label><input class="input" name="top_notice" value="${esc(b.top_notice || '')}" placeholder="VD: Giao chim tận nơi nội thành Hà Nội cuối tuần" /></div>
        <div class="field mb-3"><label>Màu nhấn chính</label><input type="color" class="input" name="accent_color" value="${esc(b.accent_color || '#1a4f35')}" style="height:44px;padding:4px;" /></div>
        <button type="submit" class="btn btn-primary" style="width:100%;">Lưu thay đổi ngay</button>
      </form>
    `);
    document.getElementById('ie-brand-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('button[type="submit"]');
      btn.disabled = true;
      const next = Object.assign({}, b, Object.fromEntries(new FormData(e.target).entries()));
      const res = await S.saveSetting('brand', next);
      btn.disabled = false;
      if (!res.ok) return showToast(res.message, 'error');
      closeModal();
      showToast('Đã lưu cấu hình giao diện!', 'success');
      rerender();
    });
  }

  function openSpeciesQuickModal({ S, openModal, closeModal, showToast, rerender, item = null }) {
    const isEdit = Boolean(item && item.id);
    openModal(`
      <div class="modal-head">
        <h3>${isEdit ? '✎ Sửa loài chim' : '+ Thêm loài chim mới'}</h3>
        <button type="button" class="icon-btn" data-close-modal aria-label="Đóng">✕</button>
      </div>
      <form id="ie-species-form">
        <div class="form-grid-2 mb-2">
          <div class="field"><label>Tên loài <span class="req">*</span></label><input class="input" name="name" value="${esc(item?.name || '')}" required placeholder="VD: Họa Mi" /></div>
          <div class="field"><label>Emoji icon</label><input class="input" name="emoji" value="${esc(item?.emoji || '🐦')}" /></div>
        </div>
        <div class="field mb-2"><label>URL ảnh đại diện loài (tùy chọn)</label><input class="input" name="image_url" value="${esc(item?.image_url || '')}" placeholder="https://..." /></div>
        <div class="form-grid-2 mb-2">
          <div class="field">
            <label>Hiển thị ở</label>
            <select class="select" name="group_type">
              <option value="PRIMARY" ${(!item || item.group_type === 'PRIMARY') ? 'selected' : ''}>Hàng icon nổi bật</option>
              <option value="MORE" ${item?.group_type === 'MORE' ? 'selected' : ''}>Hàng tag phụ</option>
            </select>
          </div>
          <div class="field"><label>Thứ tự sắp xếp</label><input type="number" class="input" name="sort_order" value="${esc(item?.sort_order ?? 100)}" /></div>
        </div>
        <label class="checkbox-row mb-3">
          <input type="checkbox" name="is_active" ${item?.is_active !== false ? 'checked' : ''} />
          Hiển thị công khai trên website
        </label>
        <div class="flex-gap">
          <button type="submit" class="btn btn-primary" style="flex:1;">${isEdit ? 'Lưu loài' : 'Thêm loài'}</button>
          ${isEdit && !String(item.id).startsWith('sp-') ? `<button type="button" class="btn btn-danger" id="ie-sp-del">Xóa</button>` : ''}
        </div>
      </form>
    `);
    document.getElementById('ie-species-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      fd.is_active = Boolean(e.target.querySelector('[name="is_active"]').checked);
      if (isEdit) fd.id = item.id;
      const res = await S.saveSpecies(fd);
      if (!res.ok) return showToast(res.message, 'error');
      closeModal();
      showToast(isEdit ? 'Đã cập nhật loài chim!' : 'Đã thêm loài chim mới!', 'success');
      rerender();
    });
    document.getElementById('ie-sp-del')?.addEventListener('click', async () => {
      const res = await S.deleteSpecies(item.id);
      if (!res.ok) return showToast(res.message, 'error');
      closeModal();
      showToast('Đã xóa loài chim.');
      rerender();
    });
  }

  function openQuickPriceModal({ S, openModal, closeModal, showToast, rerender, listing }) {
    if (S.getState().user?.role !== 'ADMIN' || !listing) return;
    const isNeg = Boolean(listing.price_negotiable);
    openModal(`
      <div class="modal-head">
        <h3 class="inline-icon-btn">${ic('edit', 17)} Sửa giá nhanh</h3>
        <button type="button" class="icon-btn" data-close-modal aria-label="Đóng">${ic('x', 18)}</button>
      </div>
      <p class="text-muted" style="margin:0 0 12px;font-size:0.86rem;"><strong>${esc(listing.title)}</strong></p>
      <form id="ie-price-form">
        <div class="field mb-2">
          <label for="ie-price-input">Giá bán (VNĐ)</label>
          <input id="ie-price-input" type="number" min="0" step="1000" inputmode="numeric" class="input tabular" name="price" value="${listing.price ? esc(listing.price) : ''}" placeholder="VD: 1200000" ${isNeg ? 'disabled' : ''} />
        </div>
        ${S.getState().v3Ready ? `<div class="field mb-2">
          <label for="ie-orig-price-input">Giá gốc (để gạch ngang nếu đang giảm)</label>
          <input id="ie-orig-price-input" type="number" min="0" step="1000" inputmode="numeric" class="input tabular" name="original_price" value="${listing.original_price ? esc(listing.original_price) : ''}" placeholder="VD: 1500000" ${isNeg ? 'disabled' : ''} />
        </div>` : ''}
        <label class="checkbox-row mb-3">
          <input type="checkbox" id="ie-price-neg" name="price_negotiable" ${isNeg ? 'checked' : ''} />
          Giá thương lượng / Liên hệ
        </label>
        <div class="flex-gap">
          <button type="button" class="btn btn-outline" data-close-modal>Hủy</button>
          <button type="submit" class="btn btn-primary" style="flex:1;">Lưu giá mới</button>
        </div>
      </form>
    `);
    const priceInput = document.getElementById('ie-price-input');
    const origInput = document.getElementById('ie-orig-price-input');
    const negCheck = document.getElementById('ie-price-neg');
    negCheck.addEventListener('change', () => {
      priceInput.disabled = negCheck.checked;
      if (origInput) origInput.disabled = negCheck.checked;
      if (negCheck.checked) { priceInput.value = ''; if (origInput) origInput.value = ''; }
    });
    document.getElementById('ie-price-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (S.getState().user?.role !== 'ADMIN') return;
      const neg = Boolean(negCheck.checked);
      const rawVal = priceInput.value.trim();
      const numVal = rawVal === '' ? null : Number(rawVal);
      if (!neg && numVal !== null && (!Number.isFinite(numVal) || numVal < 0)) {
        return showToast('Vui lòng nhập giá hợp lệ (>= 0).', 'error');
      }
      const patch = {
        price_negotiable: neg,
        price: neg || numVal === null || numVal === 0 ? null : Math.round(numVal)
      };
      if (origInput && S.getState().v3Ready) {
        const rawOrig = origInput.value.trim();
        const origVal = rawOrig === '' ? null : Number(rawOrig);
        if (!neg && origVal !== null && patch.price && origVal < patch.price) {
          return showToast('Giá gốc không được thấp hơn giá bán.', 'error');
        }
        patch.original_price = (!neg && origVal !== null && patch.price && origVal > patch.price) ? Math.round(origVal) : null;
      }
      const btn = e.target.querySelector('button[type="submit"]');
      btn.disabled = true;
      let res;
      try {
        res = await S.patchListing(listing.id, patch);
      } catch {
        return showToast('Không lưu được giá mới. Kiểm tra kết nối rồi thử lại.', 'error');
      } finally {
        btn.disabled = false;
      }
      if (!btn.isConnected) return;
      if (!res.ok) return showToast(res.message || 'Không lưu được giá mới.', 'error');
      closeModal();
      showToast('Đã cập nhật giá bán!', 'success');
      rerender();
    });
  }

  function bindCardAdminActions(scope, { S, openModal, closeModal, openConfirmModal, showToast, rerender }) {
    if (S.getState().user?.role !== 'ADMIN') return;
    const findListing = (id) => {
      const st = S.getState();
      return st.adminListings.find((x) => x.id === id) || st.listings.find((x) => x.id === id) || st.myListings.find((x) => x.id === id);
    };
    const statusLabelMap = {
      APPROVED: 'Còn hàng',
      RESERVED: 'Đã cọc',
      SOLD: 'Đã bán'
    };

    scope.querySelectorAll('[data-adm-status]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (S.getState().user?.role !== 'ADMIN') return;
        const id = btn.getAttribute('data-adm-status');
        const next = btn.getAttribute('data-next-status');
        if (!statusLabelMap[next]) return;
        btn.disabled = true;
        const res = await S.patchListing(id, { status: next });
        if (!res.ok) {
          btn.disabled = false;
          return showToast(res.message || 'Không đổi được trạng thái.', 'error');
        }
        showToast(`Đã chuyển sang "${statusLabelMap[next]}".`, 'success');
        rerender();
      });
    });

    scope.querySelectorAll('[data-adm-slip]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (S.getState().user?.role !== 'ADMIN') return;
        const listing = findListing(btn.getAttribute('data-adm-slip'));
        if (!listing) return;
        window.CCMBShareCard?.openDepositSlip?.({ listing, S, openModal, closeModal, showToast });
      });
    });
    scope.querySelectorAll('[data-adm-price]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (S.getState().user?.role !== 'ADMIN') return;
        const listing = findListing(btn.getAttribute('data-adm-price'));
        if (!listing || typeof openModal !== 'function') return;
        openQuickPriceModal({ S, openModal, closeModal, showToast, rerender, listing });
      });
    });

    scope.querySelectorAll('[data-adm-edit]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (S.getState().user?.role !== 'ADMIN') return;
        location.hash = `#/sua-tin/${btn.getAttribute('data-adm-edit')}`;
      });
    });
    scope.querySelectorAll('[data-adm-clone]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (S.getState().user?.role !== 'ADMIN') return;
        const id = btn.getAttribute('data-adm-clone');
        const src = findListing(id);
        if (!src) return;
        S.setCloneDraft(src);
        showToast('Đã sao chép thông tin sang form đăng tin mới (chưa tự đăng).', 'info');
        location.hash = '#/dang-tin';
      });
    });
    scope.querySelectorAll('[data-adm-pin]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (S.getState().user?.role !== 'ADMIN') return;
        const id = btn.getAttribute('data-adm-pin');
        const next = btn.getAttribute('data-pinned') !== '1';
        const res = await S.patchListing(id, { is_pinned: next });
        showToast(res.ok ? (next ? 'Đã ghim tin lên đầu.' : 'Đã bỏ ghim tin.') : res.message, res.ok ? 'success' : 'error');
        if (res.ok) rerender();
      });
    });
    scope.querySelectorAll('[data-adm-hide]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (S.getState().user?.role !== 'ADMIN') return;
        const id = btn.getAttribute('data-adm-hide');
        const next = btn.getAttribute('data-status') === 'HIDDEN' ? 'APPROVED' : 'HIDDEN';
        const res = await S.patchListing(id, { status: next });
        showToast(res.ok ? (next === 'HIDDEN' ? 'Đã ẩn tin.' : 'Đã hiện lại tin.') : res.message, res.ok ? 'info' : 'error');
        if (res.ok) rerender();
      });
    });
    scope.querySelectorAll('[data-adm-del]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (S.getState().user?.role !== 'ADMIN') return;
        const id = btn.getAttribute('data-adm-del');
        const title = btn.getAttribute('data-title') || 'tin này';
        openConfirmModal({
          title: 'Xóa tin đăng?',
          message: `Bạn có chắc muốn xóa vĩnh viễn "${title}"?`,
          confirmLabel: 'Xóa ngay',
          danger: true,
          onConfirm: async () => {
            const res = await S.deleteListing(id);
            showToast(res.ok ? 'Đã xóa tin đăng.' : res.message, res.ok ? 'success' : 'error');
            if (res.ok) rerender();
          }
        });
      });
    });
  }

  window.CCMBInlineEdit = {
    openBrandQuickEdit,
    openSpeciesQuickModal,
    openQuickPriceModal,
    bindCardAdminActions
  };
})();
