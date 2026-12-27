// =========================================================
// chimcanhmienbac — Feature: Đăng tin Chim cảnh & Phụ kiện
// Hỗ trợ nén ảnh client-side (max 1200px JPEG), tối đa 6 ảnh,
// upload Supabase Storage bucket 'listings' (fallback gọn).
// =========================================================

(function () {
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function compressToBlob(file, maxSize = 1200, quality = 0.78, watermark = false, S = null) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Không đọc được file ảnh.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('File ảnh không hợp lệ.'));
        img.onload = () => {
          const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          if (watermark && S?.drawPhotoWatermark) S.drawPhotoWatermark(canvas);
          if (S?.canvasToBestBlob) {
            S.canvasToBestBlob(canvas, quality).then(resolve, reject);
            return;
          }
          canvas.toBlob((blob) => {
            if (!blob) return reject(new Error('Không nén được ảnh.'));
            resolve({ blob, ext: 'jpg', preview: canvas.toDataURL('image/jpeg', 0.65) });
          }, 'image/jpeg', quality);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function getProvinces(locations) {
    return [...new Set(locations.map((l) => l.province).filter(Boolean))];
  }

  function getDistricts(locations, province) {
    return locations.filter((l) => l.province === province && l.district).map((l) => l.district);
  }

  function renderForm({ appEl, S, showToast, openModal, closeModal, openAuthModal, editListing = null, onDone }) {
    const st = S.getState();
    if (!st.user?.id) {
      appEl.innerHTML = `
        <section class="section">
          <div class="container" style="max-width:600px;">
            <div class="empty-state">
              <div class="emoji">📝</div>
              <h2>Đăng nhập để đăng tin</h2>
              <p>Đăng tin mua bán chim cảnh, phụ kiện hoặc quản lý tin đã đăng của bạn trên <strong>chimcanhmienbac</strong>.</p>
              <button class="btn btn-primary btn-lg mt-2" type="button" id="post-login-btn">Đăng nhập / Đăng ký</button>
            </div>
          </div>
        </section>
      `;
      document.getElementById('post-login-btn')?.addEventListener('click', () => openAuthModal('login'));
      return;
    }

    const isAdmin = st.user.role === 'ADMIN';
    if (!isAdmin && !st.settings.posting.allow_user_posting) {
      appEl.innerHTML = `
        <section class="section">
          <div class="container" style="max-width:640px;">
            <div class="empty-state">
              <div class="emoji">🔒</div>
              <h2>Tạm ngưng đăng tin thành viên</h2>
              <p>Admin hiện đang tạm khóa chức năng đăng tin mới từ thành viên. Vui lòng liên hệ trực tiếp Admin để được hỗ trợ.</p>
              <a href="#/lien-he" class="btn btn-primary mt-2">Liên hệ Admin</a>
            </div>
          </div>
        </section>
      `;
      return;
    }

    const isEdit = Boolean(editListing && editListing.id);
    const isClone = Boolean(editListing && !editListing.id);
    const provinces = getProvinces(st.locations);
    const initProv = editListing?.province || st.user.province || st.selectedProvince || 'Hà Nội';
    const initType = editListing?.item_type || 'BIRD';
    const existingImages = (!isClone && Array.isArray(editListing?.images)) ? [...editListing.images] : [];
    // item: { url?, blob?, preview }
    let mediaItems = existingImages.map((u) => ({ url: u, preview: u }));

    appEl.innerHTML = `
      <section class="section">
        <div class="container" style="max-width:820px;">
          <div class="section-head">
            <div>
              <h2>${isEdit ? `Chỉnh sửa tin ${esc(editListing.code || '')}` : isClone ? 'Nhân bản tin đăng (chưa lưu)' : 'Đăng tin mới'}</h2>
              <p>${isClone
                ? 'Đã điền sẵn thông tin từ tin gốc (ảnh/video để trống để bạn tải mới). Bấm <strong>Đăng tin ngay</strong> khi kiểm tra xong.'
                : isAdmin
                  ? 'Tài khoản Admin: tin được gắn nhãn <strong>Shop chính chủ</strong> và có thể tự đăng ngay.'
                  : st.settings.posting.require_admin_approval
                    ? 'Tin thành viên sẽ được gửi tới Admin kiểm duyệt trước khi hiển thị công khai.'
                    : 'Tin sẽ được đăng công khai ngay sau khi hoàn tất.'}</p>
            </div>
            <a href="${isEdit ? `#/tin/${esc(editListing.id)}` : '#/'}" class="btn btn-outline btn-sm">Quay lại</a>
          </div>

          <form id="ccmb-listing-form" class="card-panel">
            <div class="type-switch mb-3">
              <label class="type-option ${initType === 'BIRD' ? 'active' : ''}">
                <input type="radio" name="item_type" value="BIRD" ${initType === 'BIRD' ? 'checked' : ''} />
                <span>🐦 Chim cảnh</span>
              </label>
              <label class="type-option ${initType === 'ACCESSORY' ? 'active' : ''}">
                <input type="radio" name="item_type" value="ACCESSORY" ${initType === 'ACCESSORY' ? 'checked' : ''} />
                <span>🪺 Phụ kiện / Hỗ trợ</span>
              </label>
            </div>

            <div class="field mb-2">
              <label for="lf-title">Tiêu đề tin đăng <span class="req">*</span></label>
              <input class="input" id="lf-title" name="title" maxlength="120" required
                value="${esc(editListing?.title || '')}"
                placeholder="VD: Chào mào bổi thuần 1 mùa, hót ché tốt tại Hoàng Mai" />
            </div>

            <div class="form-grid-2 mb-2" id="lf-bird-fields" style="${initType === 'BIRD' ? '' : 'display:none;'}">
              <div class="field">
                <div class="flex-between" style="gap:6px;">
                  <label for="lf-species">Loài chim <span class="req">*</span></label>
                  ${isAdmin ? `<button type="button" class="link-btn" style="font-size:0.78rem;" id="lf-quick-add-sp">+ Thêm loài mới</button>` : ''}
                </div>
                <select class="select" id="lf-species" name="species_id">
                  <option value="">— Chọn loài chim —</option>
                  ${st.species.filter((s) => s.is_active !== false).map((s) => `
                    <option value="${esc(s.id)}" ${editListing?.species_id === s.id ? 'selected' : ''}>${esc(s.emoji || '🐦')} ${esc(s.name)}</option>
                  `).join('')}
                </select>
                ${isAdmin ? `<small class="text-muted" style="font-size:0.75rem;">Chưa có loài cần đăng? Bấm <strong>+ Thêm loài mới</strong> ngay ở trên.</small>` : ''}
              </div>
              <div class="field">
                <label for="lf-age">Độ tuổi / Tình trạng</label>
                <select class="select" id="lf-age" name="age_group">
                  <option value="CHICK" ${editListing?.age_group === 'CHICK' ? 'selected' : ''}>Chim non (&lt; 3 tháng)</option>
                  <option value="ADULT" ${(!editListing || editListing?.age_group === 'ADULT') ? 'selected' : ''}>Chim lớn (từ 3 tháng)</option>
                  <option value="BOI" ${editListing?.age_group === 'BOI' ? 'selected' : ''}>Chim bổi</option>
                  <option value="THUAN" ${editListing?.age_group === 'THUAN' ? 'selected' : ''}>Chim thuần</option>
                </select>
              </div>
              <div class="field">
                <label for="lf-gender">Giới tính</label>
                <select class="select" id="lf-gender" name="gender">
                  <option value="UNKNOWN" ${(!editListing || editListing?.gender === 'UNKNOWN') ? 'selected' : ''}>Chưa rõ</option>
                  <option value="MALE" ${editListing?.gender === 'MALE' ? 'selected' : ''}>Trống</option>
                  <option value="FEMALE" ${editListing?.gender === 'FEMALE' ? 'selected' : ''}>Mái</option>
                  <option value="PAIR" ${editListing?.gender === 'PAIR' ? 'selected' : ''}>Đôi / Cặp</option>
                </select>
              </div>
              <div class="field">
                <label for="lf-traits">Đặc điểm nổi bật</label>
                <input class="input" id="lf-traits" name="bird_traits" value="${esc(editListing?.bird_traits || '')}" placeholder="VD: Thuần, hót đấu, biết nói, đang đẻ..." />
              </div>
            </div>

            <div class="form-grid-2 mb-2" id="lf-acc-fields" style="${initType === 'ACCESSORY' ? '' : 'display:none;'}">
              <div class="field">
                <div class="flex-between" style="gap:6px;">
                  <label for="lf-acccat">Danh mục phụ kiện <span class="req">*</span></label>
                  ${isAdmin ? `<button type="button" class="link-btn" style="font-size:0.78rem;" id="lf-quick-add-ac">+ Thêm danh mục</button>` : ''}
                </div>
                <select class="select" id="lf-acccat" name="accessory_category_id">
                  <option value="">— Chọn danh mục —</option>
                  ${st.accessoryCategories.filter((c) => c.is_active !== false).map((c) => `
                    <option value="${esc(c.id)}" ${editListing?.accessory_category_id === c.id ? 'selected' : ''}>${esc(c.icon || '🧺')} ${esc(c.name)}</option>
                  `).join('')}
                </select>
              </div>
              <div class="field">
                <label for="lf-stock">Số lượng tồn kho</label>
                <input type="number" class="input tabular" id="lf-stock" name="stock_qty" min="0" value="${editListing?.stock_qty ?? 1}" />
              </div>
            </div>

            <div class="form-grid-2 mb-2">
              <div class="field">
                <label for="lf-price">Giá bán (VNĐ)</label>
                <input type="number" class="input tabular" id="lf-price" name="price" min="0" step="1000"
                  value="${editListing?.price ?? ''}" placeholder="VD: 500000" ${editListing?.price_negotiable ? 'disabled' : ''} />
              </div>
              <div class="field" style="justify-content:flex-end;">
                <label class="checkbox-row" style="height:44px;">
                  <input type="checkbox" id="lf-neg" name="price_negotiable" ${editListing?.price_negotiable ? 'checked' : ''} />
                  Giá thương lượng / Liên hệ
                </label>
              </div>
            </div>

            <div class="form-grid-3 mb-2">
              <div class="field">
                <label for="lf-province">Tỉnh / Thành phố</label>
                <select class="select" id="lf-province" name="province">
                  ${provinces.map((p) => `<option value="${esc(p)}" ${initProv === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label for="lf-district">Quận / Huyện</label>
                <input class="input" id="lf-district" name="district" list="lf-district-list"
                  value="${esc(editListing?.district || st.user.district || '')}" placeholder="VD: Q. Hoàng Mai" />
                <datalist id="lf-district-list">
                  ${getDistricts(st.locations, initProv).map((d) => `<option value="${esc(d)}"></option>`).join('')}
                </datalist>
              </div>
              <div class="field">
                <label for="lf-ward">Phường / Xã (tùy chọn)</label>
                <input class="input" id="lf-ward" name="ward" value="${esc(editListing?.ward || '')}" placeholder="VD: P. Vĩnh Tuy" />
              </div>
            </div>

            <div class="form-grid-2 mb-2">
              <div class="field">
                <label for="lf-phone">Số điện thoại liên hệ</label>
                <input class="input tabular" id="lf-phone" name="contact_phone" value="${esc(editListing?.contact_phone || (isAdmin ? (st.settings.contact.hotline || '0985290542') : (st.user.phone || '')))}" placeholder="VD: 0985290542" />
              </div>
              <div class="field">
                <label for="lf-zalo">Số Zalo / Link Zalo</label>
                <input class="input" id="lf-zalo" name="contact_zalo" value="${esc(editListing?.contact_zalo || (isAdmin ? (st.settings.contact.hotline || '0985290542') : (st.user.zalo || '')))}" placeholder="VD: 0985290542 hoặc https://zalo.me/..." />
              </div>
            </div>

            <div class="field mb-2">
              <label for="lf-video">Video chim hót / bay thực tế (tải file MP4 trực tiếp hoặc dán link YouTube/TikTok)</label>
              <input class="input" id="lf-video" name="video_url" value="${esc(editListing?.video_url || '')}" placeholder="https://youtube.com/... hoặc chọn file video bên dưới" />
              <div class="flex-gap mt-1">
                <input type="file" id="lf-video-file" accept="video/mp4,video/webm,video/quicktime" hidden />
                <button type="button" class="btn btn-sm btn-outline" id="lf-pick-video-btn">${window.CCMB_ICONS?.icon('video', 15) || ''} Tải video từ máy (tối đa 45MB)</button>
                <small class="text-muted" id="lf-video-status">${editListing?.video_url ? 'Đã có video đính kèm.' : 'Không bắt buộc.'}</small>
              </div>
              <div class="video-tip">
                ${window.CCMB_ICONS?.icon('info', 15) || ''}
                <span>Mẹo tiết kiệm dung lượng: Nếu video <strong>&gt; 25MB</strong> hoặc dài <strong>&gt; 30 giây</strong>, hãy đăng lên <strong>YouTube / TikTok</strong> rồi dán link vào ô trên để video phát nhanh tức thì trên điện thoại.</span>
              </div>
            </div>

            <div class="field mb-2">
              <label>Ảnh thực tế (tối đa 10 ảnh — kéo thả hoặc chọn file, tự nén nhẹ)</label>
              <div class="dropzone" id="lf-dropzone">
                <input type="file" id="lf-files" accept="image/*" multiple hidden />
                <div class="inline-icon-btn" style="justify-content:center;">${window.CCMB_ICONS?.icon('upload', 18) || ''} Bấm chọn ảnh hoặc kéo thả ảnh vào đây</div>
                <small class="text-muted">Tối đa 10 ảnh • JPG/PNG/WebP • tự động nén dưới 1200px</small>
              </div>
              <label class="checkbox-row mt-1" style="font-size:0.84rem;">
                <input type="checkbox" id="lf-watermark" ${(isAdmin && (!editListing || editListing.seller_type === 'SHOP')) ? 'checked' : ''} />
                Đóng dấu ảnh (watermark: <strong>${esc(st.settings.brand?.name || 'chimcanhmienbac')} • ${esc(st.settings.contact?.hotline || '0985290542')}</strong>)
              </label>
              <div class="upload-previews" id="lf-previews"></div>
              <div class="field mt-1">
                <input class="input" id="lf-img-url" placeholder="Hoặc dán URL ảnh rồi nhấn Thêm..." />
                <button type="button" class="btn btn-sm btn-outline mt-1" id="lf-add-url-btn" style="align-self:flex-start;">+ Thêm URL ảnh</button>
              </div>
            </div>

            <div class="field mb-3">
              <label for="lf-desc">Mô tả chi tiết <span class="req">*</span></label>
              <textarea class="textarea" id="lf-desc" name="description" rows="5" required
                placeholder="Ghi rõ nguồn gốc nuôi cảnh hợp pháp, độ dạn người, giọng hót, sức khỏe, chế độ ăn, địa chỉ xem chim trực tiếp...">${esc(editListing?.description || '')}</textarea>
            </div>

            ${isAdmin ? `
              <div class="admin-post-box mb-3">
                <div class="form-grid-3">
                  <div class="field">
                    <label for="lf-seller">Đăng với tư cách</label>
                    <select class="select" id="lf-seller" name="seller_type">
                      <option value="SHOP" ${(!editListing || editListing.seller_type === 'SHOP') ? 'selected' : ''}>Shop chính chủ</option>
                      <option value="PERSONAL" ${editListing?.seller_type === 'PERSONAL' ? 'selected' : ''}>Cá nhân</option>
                    </select>
                  </div>
                  <div class="field">
                    <label for="lf-status">Trạng thái</label>
                    <select class="select" id="lf-status" name="status">
                      <option value="APPROVED" ${(!editListing || editListing.status === 'APPROVED') ? 'selected' : ''}>Đang bán (Công khai)</option>
                      <option value="RESERVED" ${editListing?.status === 'RESERVED' ? 'selected' : ''}>Đã cọc / Đang giữ</option>
                      <option value="PENDING" ${editListing?.status === 'PENDING' ? 'selected' : ''}>Chờ duyệt</option>
                      <option value="SOLD" ${editListing?.status === 'SOLD' ? 'selected' : ''}>Đã bán</option>
                      <option value="HIDDEN" ${editListing?.status === 'HIDDEN' ? 'selected' : ''}>Đang ẩn</option>
                    </select>
                  </div>
                  <div class="field" style="justify-content:flex-end;">
                    <label class="checkbox-row" style="height:44px;">
                      <input type="checkbox" name="is_pinned" ${editListing?.is_pinned ? 'checked' : ''} />
                      Ghim lên đầu chợ
                    </label>
                  </div>
                </div>
                <div class="field mt-2">
                  <label for="lf-admin-note">Ghi chú nội bộ (chỉ Admin thấy)</label>
                  <textarea class="textarea" id="lf-admin-note" name="admin_note" rows="2" placeholder="VD: Giá nhập, tên khách đang giữ cọc, ngày hẹn gửi xe...">${esc(editListing?.admin_note || '')}</textarea>
                </div>
              </div>
            ` : ''}

            <div class="legal-note mb-3">
              Chỉ đăng mua bán các loài chim cảnh, vật nuôi sinh sản hợp pháp theo quy định bảo vệ động vật hoang dã tại Việt Nam.
            </div>

            <button type="submit" class="btn btn-primary btn-lg" style="width:100%;" id="lf-submit-btn">
              ${isEdit ? 'Lưu thay đổi tin đăng' : isAdmin ? 'Đăng tin ngay' : 'Gửi tin đăng'}
            </button>
          </form>
        </div>
      </section>
    `;

    const form = document.getElementById('ccmb-listing-form');
    const birdFields = document.getElementById('lf-bird-fields');
    const accFields = document.getElementById('lf-acc-fields');
    const priceInput = document.getElementById('lf-price');
    const negCheck = document.getElementById('lf-neg');
    const previewsEl = document.getElementById('lf-previews');
    const fileInput = document.getElementById('lf-files');
    const dropzone = document.getElementById('lf-dropzone');
    const provSel = document.getElementById('lf-province');
    const distList = document.getElementById('lf-district-list');

    form.querySelectorAll('input[name="item_type"]').forEach((r) => {
      r.addEventListener('change', () => {
        const isBird = r.value === 'BIRD';
        birdFields.style.display = isBird ? '' : 'none';
        accFields.style.display = isBird ? 'none' : '';
        form.querySelectorAll('.type-option').forEach((lbl) => {
          lbl.classList.toggle('active', lbl.querySelector('input').checked);
        });
      });
    });

    negCheck.addEventListener('change', () => {
      priceInput.disabled = negCheck.checked;
      if (negCheck.checked) priceInput.value = '';
    });

    provSel.addEventListener('change', () => {
      distList.innerHTML = getDistricts(st.locations, provSel.value).map((d) => `<option value="${esc(d)}"></option>`).join('');
    });

    function renderPreviews() {
      previewsEl.innerHTML = mediaItems.map((m, idx) => `
        <div class="upload-thumb">
          <img src="${esc(m.preview)}" alt="Ảnh ${idx + 1}" />
          ${idx === 0 ? '<span class="thumb-main-tag">Ảnh bìa</span>' : ''}
          <button type="button" class="upload-remove" data-rm="${idx}" aria-label="Xóa ảnh">✕</button>
        </div>
      `).join('');
      previewsEl.querySelectorAll('[data-rm]').forEach((btn) => {
        btn.addEventListener('click', () => {
          mediaItems.splice(Number(btn.getAttribute('data-rm')), 1);
          renderPreviews();
        });
      });
    }
    renderPreviews();

    async function handleFiles(fileList) {
      const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
      const remain = Math.max(0, 10 - mediaItems.length);
      if (!remain) return showToast('Tối đa 10 ảnh cho mỗi tin đăng.', 'error');
      const useWm = Boolean(document.getElementById('lf-watermark')?.checked);
      for (const f of files.slice(0, remain)) {
        try {
          const item = await compressToBlob(f, 1200, 0.78, useWm, S);
          mediaItems.push(item);
        } catch (err) {
          showToast(err.message || 'Không xử lý được ảnh.', 'error');
        }
      }
      renderPreviews();
    }

    document.getElementById('lf-pick-video-btn')?.addEventListener('click', () => {
      document.getElementById('lf-video-file')?.click();
    });
    document.getElementById('lf-video-file')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      const statusEl = document.getElementById('lf-video-status');
      if (!file) return;
      if (file.size > 25 * 1024 * 1024) {
        showToast('Video > 25MB — khuyên dán link YouTube/TikTok để load nhanh & tiết kiệm dung lượng.', 'info');
      }
      if (statusEl) statusEl.textContent = 'Đang tải video lên Supabase Storage...';
      const up = await S.uploadListingVideo(file);
      e.target.value = '';
      if (!up.ok) {
        if (statusEl) statusEl.textContent = up.message || 'Không tải được video.';
        return showToast(up.message || 'Không tải được video.', 'error');
      }
      document.getElementById('lf-video').value = up.url;
      if (statusEl) statusEl.textContent = '✓ Đã tải video thành công!';
      showToast('Đã tải video lên thành công!', 'success');
    });

    document.getElementById('lf-quick-add-sp')?.addEventListener('click', () => {
      if (typeof openModal !== 'function') return;
      openModal(`
        <div class="modal-head"><h3>+ Thêm loài chim mới</h3><button class="icon-btn" type="button" data-close-modal>✕</button></div>
        <form id="lf-sp-modal-form">
          <div class="form-grid-2 mb-2">
            <div class="field"><label>Tên loài <span class="req">*</span></label><input class="input" name="name" required placeholder="VD: Vẹt Cockatiel / Họa Mi..." /></div>
            <div class="field"><label>Emoji icon</label><input class="input" name="emoji" value="🐦" /></div>
          </div>
          <div class="field mb-3">
            <label>Hiển thị ở</label>
            <select class="select" name="group_type">
              <option value="PRIMARY">Hàng icon nổi bật</option>
              <option value="MORE">Hàng tag phụ</option>
            </select>
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%;">Thêm &amp; chọn ngay</button>
        </form>
      `);
      document.getElementById('lf-sp-modal-form').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const fd = Object.fromEntries(new FormData(ev.target).entries());
        const res = await S.saveSpecies({ name: fd.name, emoji: fd.emoji || '🐦', group_type: fd.group_type, is_active: true, sort_order: 150 });
        if (!res.ok) return showToast(res.message || 'Không thêm được loài mới.', 'error');
        const list = S.getState().species.filter((s) => s.is_active !== false);
        const sel = document.getElementById('lf-species');
        sel.innerHTML = `<option value="">— Chọn loài chim —</option>` + list.map((s) => `<option value="${esc(s.id)}">${esc(s.emoji || '🐦')} ${esc(s.name)}</option>`).join('');
        const created = list.find((s) => s.name.toLowerCase() === fd.name.trim().toLowerCase());
        if (created) sel.value = created.id;
        closeModal?.();
        showToast(`Đã thêm loài "${fd.name}" và tự chọn sẵn!`, 'success');
      });
    });

    document.getElementById('lf-quick-add-ac')?.addEventListener('click', () => {
      if (typeof openModal !== 'function') return;
      openModal(`
        <div class="modal-head"><h3>+ Thêm danh mục phụ kiện</h3><button class="icon-btn" type="button" data-close-modal>✕</button></div>
        <form id="lf-ac-modal-form">
          <div class="form-grid-2 mb-3">
            <div class="field"><label>Tên danh mục <span class="req">*</span></label><input class="input" name="name" required placeholder="VD: Bẫy lồng / Máy ấp trứng..." /></div>
            <div class="field"><label>Icon emoji</label><input class="input" name="icon" value="🧺" /></div>
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%;">Thêm &amp; chọn ngay</button>
        </form>
      `);
      document.getElementById('lf-ac-modal-form').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const fd = Object.fromEntries(new FormData(ev.target).entries());
        const res = await S.saveAccessoryCategory({ name: fd.name, icon: fd.icon || '🧺', is_active: true, sort_order: 150 });
        if (!res.ok) return showToast(res.message || 'Không thêm được danh mục.', 'error');
        const list = S.getState().accessoryCategories.filter((c) => c.is_active !== false);
        const sel = document.getElementById('lf-acccat');
        sel.innerHTML = `<option value="">— Chọn danh mục —</option>` + list.map((c) => `<option value="${esc(c.id)}">${esc(c.icon || '🧺')} ${esc(c.name)}</option>`).join('');
        const created = list.find((c) => c.name.toLowerCase() === fd.name.trim().toLowerCase());
        if (created) sel.value = created.id;
        closeModal?.();
        showToast(`Đã thêm danh mục "${fd.name}" và tự chọn sẵn!`, 'success');
      });
    });

    dropzone.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => { handleFiles(e.target.files); fileInput.value = ''; });
    dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('drag'); });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('drag'));
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('drag');
      handleFiles(e.dataTransfer?.files);
    });

    document.getElementById('lf-add-url-btn').addEventListener('click', () => {
      const inp = document.getElementById('lf-img-url');
      const u = inp.value.trim();
      if (!u || !/^https?:\/\//i.test(u)) return showToast('Vui lòng nhập URL ảnh hợp lệ (https://...).', 'error');
      if (mediaItems.length >= 10) return showToast('Tối đa 10 ảnh cho mỗi tin đăng.', 'error');
      mediaItems.push({ url: u, preview: u });
      inp.value = '';
      renderPreviews();
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('lf-submit-btn');
      const fd = new FormData(form);
      const itemType = fd.get('item_type') || 'BIRD';
      if (itemType === 'BIRD' && !fd.get('species_id')) {
        return showToast('Vui lòng chọn loài chim.', 'error');
      }
      if (itemType === 'ACCESSORY' && !fd.get('accessory_category_id')) {
        return showToast('Vui lòng chọn danh mục phụ kiện.', 'error');
      }

      btn.disabled = true;
      const origTxt = btn.textContent;
      btn.textContent = 'Đang tải ảnh & lưu tin...';

      const finalUrls = [];
      let storageFallbackWarned = false;
      for (const m of mediaItems) {
        if (m.url) {
          finalUrls.push(m.url);
        } else if (m.blob) {
          const up = await S.uploadListingImage(m.blob, m.ext || 'jpg');
          if (up.ok && up.url) {
            finalUrls.push(up.url);
          } else {
            // Graceful fallback: nén nhỏ thêm thành data URL nếu chưa tạo bucket 'listings'
            if (!storageFallbackWarned) {
              storageFallbackWarned = true;
              showToast('Bucket Storage "listings" chưa sẵn sàng — đang lưu tạm ảnh nén nhẹ.', 'info');
            }
            finalUrls.push(m.preview);
          }
        }
      }

      const payload = {
        id: isEdit ? editListing.id : undefined,
        item_type: itemType,
        species_id: fd.get('species_id') || null,
        accessory_category_id: fd.get('accessory_category_id') || null,
        title: fd.get('title'),
        description: fd.get('description'),
        price: fd.get('price'),
        price_negotiable: negCheck.checked,
        age_group: fd.get('age_group') || 'ADULT',
        gender: fd.get('gender') || 'UNKNOWN',
        bird_traits: fd.get('bird_traits') || '',
        stock_qty: fd.get('stock_qty') || 1,
        province: fd.get('province') || 'Hà Nội',
        district: fd.get('district') || '',
        ward: fd.get('ward') || '',
        contact_phone: fd.get('contact_phone') || '',
        contact_zalo: fd.get('contact_zalo') || '',
        video_url: fd.get('video_url') || '',
        images: finalUrls
      };
      if (isAdmin) {
        payload.seller_type = fd.get('seller_type') || 'SHOP';
        payload.status = fd.get('status') || 'APPROVED';
        payload.is_pinned = Boolean(form.querySelector('[name="is_pinned"]')?.checked);
        payload.admin_note = String(fd.get('admin_note') || '').trim();
      }

      const res = await S.saveListing(payload);
      btn.disabled = false;
      btn.textContent = origTxt;
      if (!res.ok) return showToast(res.message || 'Không lưu được tin đăng.', 'error');
      showToast(isEdit ? 'Đã cập nhật tin đăng!' : (res.data?.status === 'APPROVED' ? 'Đã đăng tin thành công!' : 'Đã gửi tin — đang chờ Admin duyệt!'), 'success');
      if (typeof onDone === 'function') onDone(res.data);
      else location.hash = res.data?.status === 'APPROVED' ? `#/tin/${res.data.id}` : '#/ho-so';
    });
  }

  window.CCMBListing = { renderForm, getProvinces, getDistricts };
})();
