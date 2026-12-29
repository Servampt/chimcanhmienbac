// =========================================================
// chimcanhmienbac — Feature: Đăng tin Chim cảnh & Phụ kiện
// Tối đa 10 ảnh, xử lý tuần tự để hạn chế bộ nhớ trên điện thoại.
(function () {
  function esc(str) {
    return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  async function compressToBlob(file, maxSize, quality, watermark, S) {
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) throw new Error('Định dạng không hợp lệ.');
    const url = URL.createObjectURL(file);
    const img = new Image();
    try {
      img.src = url;
      await img.decode();
      const scale = Math.min(1, maxSize / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      if (watermark) S.drawPhotoWatermark(canvas);
      return await S.canvasToBestBlob(canvas, quality);
    } finally { URL.revokeObjectURL(url); }
  }

  function getProvinces(locations) {
    return [...new Set(locations.map((l) => l.province).filter(Boolean))];
  }

  function getDistricts(locations, province) {
    return locations.filter((l) => l.province === province && l.district).map((l) => l.district);
  }

  function renderForm({ appEl, S, renderCard, showToast, openModal, closeModal, openAuthModal, editListing = null, onDone }) {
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
    const util = window.CCMBUtil;
    const mediaItems = existingImages.map((u) => ({ url: u, preview: util.image(u) }));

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
            <div id="lf-draft" class="draft-banner mb-2" role="status" aria-live="polite" hidden>
              <span id="lf-draft-text"></span>
              <div class="flex-gap">
                <button class="btn btn-sm btn-primary" id="lf-restore-draft" type="button">Khôi phục</button>
                <button class="btn btn-sm btn-outline" id="lf-clear-draft" type="button">Bỏ qua</button>
              </div>
            </div>
            <div class="type-switch mb-3">
              <label class="type-option ${initType === 'BIRD' ? 'active' : ''}">
                <input type="radio" name="item_type" value="BIRD" ${initType === 'BIRD' ? 'checked' : ''} />
                <span>🐦 Chim cảnh</span>
              </label>
              <label class="type-option ${initType === 'ACCESSORY' ? 'active' : ''}">
                <input type="radio" name="item_type" value="ACCESSORY" ${initType === 'ACCESSORY' ? 'checked' : ''} />
                <span>🪺 Phụ kiện</span>
              </label>
            </div>

            <div class="field mb-2">
              <label for="lf-title">Tiêu đề tin đăng <span class="req">*</span></label>
              <input class="input" id="lf-title" name="title" maxlength="120" required
                value="${esc(editListing?.title || '')}"
                placeholder="VD: Chào mào thuần 1 mùa" />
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
                <input class="input" id="lf-traits" name="bird_traits" value="${esc(editListing?.bird_traits || '')}" placeholder="VD: Thuần, hót đấu…" />
                <div class="lf-traits">${['Thuần', 'Căng lửa', 'Hót đấu', 'Biết nói', 'Dạn người', 'Ăn cám'].map(t => `<button type="button" data-trait="${t}">${t}</button>`).join('')}</div>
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
                <input type="number" class="input tabular" id="lf-stock" name="stock_qty" min="0" value="${esc(editListing?.stock_qty ?? 1)}" />
              </div>
            </div>

            <div class="form-grid-2 mb-2">
              <div class="field">
                <label for="lf-price">Giá bán (VNĐ)</label>
                <input type="number" class="input tabular" id="lf-price" name="price" min="0" step="1000"
                  value="${esc(editListing?.price ?? '')}" placeholder="VD: 500000" ${editListing?.price_negotiable ? 'disabled' : ''} />
              </div>
              <div class="field" style="justify-content:flex-end;">
                <label class="checkbox-row" style="height:44px;">
                  <input type="checkbox" id="lf-neg" name="price_negotiable" ${editListing?.price_negotiable ? 'checked' : ''} />
                  Giá thương lượng / Liên hệ
                </label>
              </div>
            </div>

            ${st.v3Ready ? `
              <div class="field mb-2">
                <label for="lf-orig-price">Giá gốc (tùy chọn — để gạch ngang nếu đang giảm giá)</label>
                <input type="number" class="input tabular" id="lf-orig-price" name="original_price" min="0" step="1000"
                  value="${esc(editListing?.original_price ?? '')}" placeholder="VD: 800000 (phải lớn hơn giá bán)" ${editListing?.price_negotiable ? 'disabled' : ''} />
              </div>
              <details class="lf-dossier mb-2" ${editListing?.bird_profile && Object.values(editListing.bird_profile).some(Boolean) ? 'open' : ''}>
                <summary>Hồ sơ Nghệ nhân (tùy chọn — tăng uy tín chốt đơn)</summary>
                <div class="form-grid-2 mt-2">
                  <div class="field">
                    <label for="lf-bp-tameness">Mức độ thuần</label>
                    <select class="select" id="lf-bp-tameness" name="bp_tameness">
                      <option value="">— Chưa chọn —</option>
                      ${['Mộc', 'Mộc dở', 'Thuần', 'Cực thuần'].map((v) => `<option value="${esc(v)}" ${editListing?.bird_profile?.tameness === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}
                    </select>
                  </div>
                  <div class="field">
                    <label for="lf-bp-origin">Vùng miền / Nguồn gốc</label>
                    <input class="input" id="lf-bp-origin" name="bp_origin" value="${esc(editListing?.bird_profile?.origin || '')}" placeholder="VD: Huế, Quảng Nam, nuôi sinh sản" />
                  </div>
                  <div class="field">
                    <label for="lf-bp-plumage">Tình trạng lông</label>
                    <input class="input" id="lf-bp-plumage" name="bp_plumage" value="${esc(editListing?.bird_profile?.plumage || '')}" placeholder="VD: Xong lông 100%, mượt ôm sát" />
                  </div>
                  <div class="field">
                    <label for="lf-bp-diet">Chế độ cám đang ăn</label>
                    <input class="input" id="lf-bp-diet" name="bp_diet" value="${esc(editListing?.bird_profile?.diet || '')}" placeholder="VD: Cám dưỡng, dế & hoa quả" />
                  </div>
                  <div class="field">
                    <label for="lf-bp-style">Phong cách / Độ căng</label>
                    <input class="input" id="lf-bp-style" name="bp_style" value="${esc(editListing?.bird_profile?.style || '')}" placeholder="VD: Cánh chớp, sàng cầu, hót bền" />
                  </div>
                  <div class="field">
                    <label for="lf-bp-notes">Ghi chú đi giàn / bảo hành</label>
                    <input class="input" id="lf-bp-notes" name="bp_notes" value="${esc(editListing?.bird_profile?.notes || '')}" placeholder="VD: Bao tật lỗi, đi giàn ổn" />
                  </div>
                </div>
              </details>
            ` : ''}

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
              <label for="lf-video">Video thực tế (không bắt buộc)</label>
              <input class="input" id="lf-video" name="video_url" value="${esc(editListing?.video_url || '')}" placeholder="Link YouTube / TikTok" />
              <div class="flex-gap mt-1">
                <input type="file" id="lf-video-file" accept="video/mp4,video/webm,video/quicktime" hidden />
                <button type="button" class="btn btn-sm btn-outline" id="lf-pick-video-btn">${window.CCMB_ICONS?.icon('video', 15) || ''} Tải video từ máy · ≤ 45 MB</button>
                <small class="text-muted" role="status" id="lf-video-status">${editListing?.video_url ? 'Đã có video đính kèm.' : ''}</small>
              </div>
              <div class="video-tip">
                ${window.CCMB_ICONS?.icon('info', 15) || ''}
                <span>Mẹo tiết kiệm dung lượng: Nếu video <strong>&gt; 25MB</strong> hoặc dài <strong>&gt; 30 giây</strong>, hãy đăng lên <strong>YouTube / TikTok</strong> rồi dán link vào ô trên để video phát nhanh tức thì trên điện thoại.</span>
              </div>
            </div>

            <div class="field mb-2">
              <label>Ảnh thực tế</label>
              <div class="dropzone" id="lf-dropzone" tabindex="0" role="button">
                <input type="file" id="lf-files" accept="image/jpeg,image/png,image/webp" multiple hidden />
                <div class="inline-icon-btn" style="justify-content:center;">${window.CCMB_ICONS?.icon('upload', 18) || ''} Chọn ảnh từ máy</div>
                <small class="text-muted">Tối đa 10 ảnh • JPG, PNG, WebP <span>• Tự nén 1200px</span></small>
              </div>
              <label class="checkbox-row mt-1 lf-watermark">
                <input type="checkbox" id="lf-watermark" ${(isAdmin && (!editListing || editListing.seller_type === 'SHOP')) ? 'checked' : ''} />
                <span>Đóng dấu ảnh (watermark)<small>chimcanhmienbac • 0985290542</small></span>
              </label>
              <div id="lf-progress" role="status" hidden><span></span><progress aria-label="Tiến trình ảnh"></progress></div>
              <div class="upload-previews" id="lf-previews"></div>
              <div class="field mt-1">
                <input class="input" id="lf-img-url" placeholder="Hoặc dán URL ảnh" />
                <button type="button" class="btn btn-sm btn-outline mt-1" id="lf-add-url-btn" style="align-self:flex-start;">+ Thêm URL ảnh</button>
              </div>
            </div>

            <div class="field mb-3">
              <label for="lf-desc">Mô tả chi tiết <span class="req">*</span></label>
              <button class="link-btn" type="button" id="lf-template">+ Chèn mẫu mô tả nhanh</button>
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
                      <option value="REJECTED" ${editListing?.status === 'REJECTED' ? 'selected' : ''}>Từ chối</option>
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

            <button type="button" class="btn btn-outline mb-2" id="lf-preview">Xem trước thẻ tin</button>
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
      for (const input of [priceInput, form.elements.original_price]) {
        if (!input) continue;
        input.disabled = negCheck.checked;
        if (negCheck.checked) input.value = '';
      }
    });

    provSel.addEventListener('change', () => {
      distList.innerHTML = getDistricts(st.locations, provSel.value).map((d) => `<option value="${esc(d)}"></option>`).join('');
    });

    const uid = st.user.id;
    const draftKey = isEdit ? `ccmb:draft:edit:${uid}:${editListing.id}` : (!isClone ? `ccmb:draft:post:${uid}` : null);
    const legacyDraftKey = !isEdit && !isClone ? `ccmb:post:${uid}` : null;
    const draftBanner = form.querySelector('#lf-draft');
    const draftText = form.querySelector('#lf-draft-text');
    const restoreBtn = form.querySelector('#lf-restore-draft');
    const clearBtn = form.querySelector('#lf-clear-draft');
    const traitInput = form.querySelector('#lf-traits');
    const watermark = form.querySelector('#lf-watermark');
    const submit = form.querySelector('#lf-submit-btn');
    const previewBtn = form.querySelector('#lf-preview');
    const progress = form.querySelector('#lf-progress');
    const video = form.querySelector('#lf-video');
    const videoStatus = form.querySelector('#lf-video-status');
    const picker = form.querySelector('#lf-pick-video-btn');
    let busy = false;
    let disposed = false;
    let draftTimer;
    let dirty = false;
    let pendingDraft = null;
    const active = () => !disposed && form.isConnected && S.getState().user?.id === uid;
    const fields = ['item_type','title','species_id','age_group','gender','bird_traits','accessory_category_id',
      'stock_qty','price','original_price','price_negotiable','province','district','ward','description','video_url',
      'bp_tameness','bp_origin','bp_plumage','bp_diet','bp_style','bp_notes'];
    const fmtDraftTime = (ts) => {
      const d = new Date(Number(ts) || Date.now());
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    };
    function saveDraft() {
      clearTimeout(draftTimer);
      if (!draftKey || !dirty) return;
      const values = { watermark: watermark.checked };
      for (const key of fields) {
        const control = form.elements.namedItem(key);
        if (!control) continue;
        values[key] = control.type === 'checkbox' ? control.checked : control.value;
      }
      if (!util.absoluteUrl(values.video_url)) delete values.video_url;
      try {
        localStorage.setItem(draftKey, JSON.stringify({ savedAt: Date.now(), values }));
        dirty = false;
      } catch { showToast('Không thể lưu nháp trên thiết bị này.', 'error'); }
    }
    function queueDraft() {
      if (!draftKey || !active()) return;
      dirty = true;
      clearTimeout(draftTimer);
      draftTimer = setTimeout(saveDraft, 1000);
    }
    function clearDraft() {
      if (!draftKey) return;
      clearTimeout(draftTimer);
      dirty = false;
      pendingDraft = null;
      try {
        localStorage.removeItem(draftKey);
        if (legacyDraftKey) localStorage.removeItem(legacyDraftKey);
      } catch { return showToast('Không thể xóa nháp.', 'error'); }
      draftBanner.hidden = true;
    }
    function applyDraftValues(values) {
      if (!values || typeof values !== 'object') return;
      for (const key of fields) {
        const el = form.elements.namedItem(key);
        if (!el) continue;
        if (el.type === 'checkbox') el.checked = values[key] === true;
        else if (typeof values[key] === 'string' && (!el.options || [...el.options].some(o => o.value === values[key]))) el.value = values[key];
      }
      if (typeof values.watermark === 'boolean') watermark.checked = values.watermark;
      syncFields();
    }
    function syncFields() {
      form.querySelector('input[name=item_type]:checked').dispatchEvent(new Event('change'));
      provSel.dispatchEvent(new Event('change'));
      negCheck.dispatchEvent(new Event('change'));
      syncTraits();
    }
    if (draftKey) {
      let saved;
      try {
        const raw = localStorage.getItem(draftKey) || (legacyDraftKey ? localStorage.getItem(legacyDraftKey) : null);
        saved = raw ? JSON.parse(raw) : null;
      } catch {}
      if (saved && typeof saved === 'object') {
        const hasEnvelope = saved.values && typeof saved.values === 'object';
        pendingDraft = {
          savedAt: hasEnvelope && Number.isFinite(saved.savedAt) ? saved.savedAt : Date.now(),
          values: hasEnvelope ? saved.values : saved
        };
        draftText.textContent = `Phát hiện bản nháp lúc ${fmtDraftTime(pendingDraft.savedAt)} (không gồm file ảnh/video từ máy).`;
        draftBanner.hidden = false;
      }
      restoreBtn.onclick = () => {
        if (!pendingDraft) return;
        applyDraftValues(pendingDraft.values);
        pendingDraft = null;
        draftBanner.hidden = true;
        showToast('Đã khôi phục bản nháp.', 'success');
      };
      clearBtn.onclick = () => {
        clearDraft();
        showToast('Đã bỏ qua bản nháp.');
      };
      form.addEventListener('input', queueDraft);
      form.addEventListener('change', queueDraft);
      window.addEventListener('pagehide', saveDraft);
    }
    syncFields();
    traitInput.addEventListener('input', syncTraits);
    function syncTraits() {
      const selected = traitInput.value.toLowerCase().split(/[,;]+/).map(t => t.trim());
      form.querySelectorAll('[data-trait]').forEach(b => b.setAttribute('aria-pressed', String(selected.includes(b.dataset.trait.toLowerCase()))));
    }
    form.querySelectorAll('[data-trait]').forEach(b => b.onclick = () => {
      const values = traitInput.value.split(/[,;]+/).map(t => t.trim()).filter(Boolean);
      const index = values.findIndex(t => t.toLowerCase() === b.dataset.trait.toLowerCase());
      if (index === -1) values.push(b.dataset.trait);
      else values.splice(index, 1);
      traitInput.value = values.join(', ');
      syncTraits();
      queueDraft();
    });
    form.querySelector('#lf-template').onclick = () => {
      const bird = form.elements.item_type.value === 'BIRD';
      const select = form.elements[bird ? 'species_id' : 'accessory_category_id'];
      const name = select.value ? select.selectedOptions[0].textContent.trim() : bird ? 'Chim cảnh' : 'Phụ kiện';
      const desc = form.elements.description;
      const lines = bird ? [name, 'Nguồn gốc nuôi cảnh hợp pháp: …', `Giới tính: ${form.querySelector('#lf-gender').selectedOptions[0].textContent}`,
        `Đặc điểm: ${traitInput.value.trim() || '…'}`, 'Tình trạng sức khỏe: …'] : [name, 'Kích thước / chất liệu: …', 'Tình trạng: …'];
      lines.push('Cam kết giao dịch: …', `Liên hệ Zalo Ms Phượng: ${st.settings.contact.hotline}`);
      desc.value = [desc.value.trim(), lines.join('\n')].filter(Boolean).join('\n\n');
      queueDraft();
      desc.focus();
    };
    previewBtn.onclick = () => {
      const data = Object.fromEntries(new FormData(form));
      const card = renderCard({ ...data, id: 'preview', title: data.title.trim() || 'Tiêu đề tin đăng',
        images: mediaItems.filter(m => m.preview).map(m => m.preview), profiles: st.user,
        price_negotiable: negCheck.checked, seller_type: data.seller_type || 'PERSONAL' }, 'grid', true);
      openModal(`<div class="modal-head"><h3>Xem trước thẻ tin</h3><button type="button" class="icon-btn" data-close-modal aria-label="Đóng">×</button></div><div class="lf-card-preview" inert>${card}</div>`, 'lf-modal');
      const preview = document.querySelector('.lf-card-preview');
      preview.querySelectorAll('button,.admin-inline-bar').forEach(el => el.remove());
      preview.querySelectorAll('a').forEach(el => el.removeAttribute('href'));
      preview.querySelector('img')?.classList.add('is-loaded');
    };

    function release(item) {
      if (item.blob && item.preview) URL.revokeObjectURL(item.preview);
    }
    window.CCMBListing.dispose = () => {
      disposed = true;
      saveDraft();
      window.removeEventListener('pagehide', saveDraft);
      mediaItems.forEach(release);
      window.CCMBListing.dispose = null;
    };
    function setBusy(value, text = '') {
      busy = value;
      form.setAttribute('aria-busy', String(value));
      submit.disabled = previewBtn.disabled = picker.disabled = fileInput.disabled = watermark.disabled = value;
      restoreBtn.disabled = clearBtn.disabled = value;
      form.querySelector('#lf-add-url-btn').disabled = value;
      progress.hidden = !text;
      progress.querySelector('span').textContent = text;
      if (!text) progress.querySelector('progress').removeAttribute('value');
      previewsEl.querySelectorAll('button').forEach(b => b.disabled = value || b.dataset.edge === 'true');
    }
    function step(text, n, total) {
      setBusy(true, `${text} ${n}/${total}`);
      const bar = progress.querySelector('progress');
      bar.max = total;
      bar.value = n - 1;
    }
    function renderPreviews() {
      previewsEl.innerHTML = mediaItems.map((m, i) => `
        <div class="lf-photo" data-index="${i}">
          <div class="upload-thumb">
            ${m.preview ? `<img src="${esc(m.preview)}" decoding="async" alt="Ảnh ${i + 1}">` : 'Chưa đọc được ảnh'}
            ${i === 0 && m.preview ? '<span class="thumb-main-tag">Ảnh bìa</span>' : ''}
            <button type="button" class="upload-remove" data-op="remove" aria-label="Xóa ảnh ${i + 1}">×</button>
          </div>
          <div class="lf-order">
            <button type="button" data-op="prev" data-edge="${i === 0}" aria-label="Đưa ảnh ${i + 1} sang trái">◀</button>
            <button type="button" data-op="cover" data-edge="${i === 0}" aria-label="Đặt ảnh ${i + 1} làm ảnh bìa">${i ? 'Làm bìa' : 'Bìa'}</button>
            <button type="button" data-op="next" data-edge="${i === mediaItems.length-1}" aria-label="Đưa ảnh ${i + 1} sang phải">▶</button>
          </div>
          ${m.error ? `<div class="lf-error">${esc(m.error)} <button type="button" class="link-btn" data-op="retry">Thử lại</button></div>` : ''}
        </div>`).join('');
      previewsEl.querySelectorAll('button').forEach(b => b.disabled = busy || b.dataset.edge === 'true');
    }
    async function compress(item) {
      try {
        const out = await compressToBlob(item.file, 1200, 0.78, watermark.checked, S);
        if (!active()) return;
        Object.assign(item, out, { preview: URL.createObjectURL(out.blob), error: '', file: null });
      } catch { item.error = 'Không nén được ảnh. Hãy chọn JPG, PNG hoặc WebP.'; }
    }
    async function handleFiles(fileList) {
      if (busy) return;
      const files = Array.from(fileList || []);
      const picked = files.slice(0, Math.max(0, 10 - mediaItems.length));
      if (picked.length < files.length) showToast('Tối đa 10 ảnh cho mỗi tin đăng.', 'error');
      try {
        for (const [i, file] of picked.entries()) {
          step('Đang nén ảnh', i+1, picked.length);
          const item = { file };
          await compress(item);
          if (!active()) return;
          mediaItems.push(item);
          renderPreviews();
        }
      } finally { setBusy(false); }
    }
    async function upload(item) {
      if (item.url) return true;
      if (!item.blob) return false;
      const result = await S.uploadListingImage(item.blob);
      item.error = result.ok ? '' : result.message;
      if (result.ok) item.url = result.url;
      return result.ok;
    }
    previewsEl.onclick = async e => {
      const b = e.target.closest('[data-op]');
      if (!b || busy) return;
      const i = Number(b.closest('[data-index]').dataset.index);
      const item = mediaItems[i];
      const op = b.dataset.op;
      if (op === 'retry') {
        setBusy(true, item.blob ? 'Đang tải lại ảnh…' : 'Đang nén lại…');
        try {
          if (!item.blob) await compress(item);
          else if (await upload(item) && active()) showToast('Đã tải lại ảnh. Bấm gửi tin để hoàn tất.', 'success');
        } finally { setBusy(false); }
      } else {
        mediaItems.splice(i, 1);
        if (op === 'remove') release(item);
        else mediaItems.splice(op === 'cover' ? 0 : i + (op === 'prev' ? -1 : 1), 0, item);
      }
      renderPreviews();
    };
    renderPreviews();
    const videoFile = form.querySelector('#lf-video-file');
    picker.onclick = () => videoFile.click();
    video.oninput = () => { videoStatus.textContent = ''; videoStatus.classList.remove('lf-error'); };
    videoFile.onchange = async () => {
      const file = videoFile.files[0];
      if (!file || busy) return;
      videoFile.value = '';
      video.readOnly = true;
      setBusy(true);
      videoStatus.classList.remove('lf-error');
      videoStatus.textContent = 'Đang tải video…';
      try {
        const result = await S.uploadListingVideo(file);
        if (!active()) return;
        videoStatus.classList.toggle('lf-error', !result.ok);
        videoStatus.textContent = result.ok ? 'Đã tải video thành công.' : result.message;
        if (result.ok) { video.value = result.url; queueDraft(); }
      } finally { video.readOnly = false; setBusy(false); }
    };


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
        if (!active() || !ev.target.isConnected) return;
        if (!res.ok) return showToast(res.message || 'Không thêm được loài mới.', 'error');
        const list = S.getState().species.filter((s) => s.is_active !== false);
        const sel = document.getElementById('lf-species');
        sel.innerHTML = `<option value="">— Chọn loài chim —</option>` + list.map((s) => `<option value="${esc(s.id)}">${esc(s.emoji || '🐦')} ${esc(s.name)}</option>`).join('');
        const created = list.find((s) => s.name.toLowerCase() === fd.name.trim().toLowerCase());
        if (created) { sel.value = created.id; queueDraft(); }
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
        if (!active() || !ev.target.isConnected) return;
        if (!res.ok) return showToast(res.message || 'Không thêm được danh mục.', 'error');
        const list = S.getState().accessoryCategories.filter((c) => c.is_active !== false);
        const sel = document.getElementById('lf-acccat');
        sel.innerHTML = `<option value="">— Chọn danh mục —</option>` + list.map((c) => `<option value="${esc(c.id)}">${esc(c.icon || '🧺')} ${esc(c.name)}</option>`).join('');
        const created = list.find((c) => c.name.toLowerCase() === fd.name.trim().toLowerCase());
        if (created) { sel.value = created.id; queueDraft(); }
        closeModal?.();
        showToast(`Đã thêm danh mục "${fd.name}" và tự chọn sẵn!`, 'success');
      });
    });

    dropzone.addEventListener('click', e => { if (e.target !== fileInput) fileInput.click(); });
    dropzone.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
    });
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
      const u = util.absoluteUrl(inp.value);
      if (!u) return showToast('Vui lòng nhập URL ảnh hợp lệ (https://...).', 'error');
      if (mediaItems.length >= 10) return showToast('Tối đa 10 ảnh cho mỗi tin đăng.', 'error');
      mediaItems.push({ url: u, preview: u });
      inp.value = '';
      renderPreviews();
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy || !active()) return;
      const fd = new FormData(form);
      const itemType = fd.get('item_type') || 'BIRD';
      if (itemType === 'BIRD' && !fd.get('species_id')) {
        return showToast('Vui lòng chọn loài chim.', 'error');
      }
      if (itemType === 'ACCESSORY' && !fd.get('accessory_category_id')) {
        return showToast('Vui lòng chọn danh mục phụ kiện.', 'error');
      }

      const videoUrl = video.value.trim();
      if (videoUrl && !util.absoluteUrl(videoUrl) && !util.video(videoUrl)) {
        video.focus();
        return showToast('Vui lòng nhập URL video hợp lệ (https://...).', 'error');
      }
      const priceNum = Number(fd.get('price') || 0);
      const origRaw = String(fd.get('original_price') || '').trim();
      const origNum = origRaw === '' ? null : Number(origRaw);
      if (st.v3Ready && !negCheck.checked && origNum !== null && priceNum > 0 && origNum < priceNum) {
        return showToast('Giá gốc không được thấp hơn giá bán.', 'error');
      }

      const original = submit.textContent;
      saveDraft();
      setBusy(true);
      form.inert = true;
      try {
        const finalUrls = [];
        const total = mediaItems.filter(m => !m.url).length;
        let n = 0;
        for (const item of mediaItems) {
          if (!item.url) {
            step('Đang tải ảnh', ++n, total);
            submit.textContent = `Đang tải ảnh ${n}/${total}…`;
            const ok = await upload(item);
            if (!active()) return;
            if (!ok) {
              renderPreviews();
              previewsEl.querySelector('.lf-error')?.scrollIntoView({ block: 'center' });
              return;
            }
            renderPreviews();
          }
          finalUrls.push(item.url);
        }
        submit.textContent = 'Đang lưu tin…';
        progress.hidden = true;
        const payload = {
          id: isEdit ? editListing.id : undefined,
          item_type: itemType,
          species_id: fd.get('species_id') || null,
          accessory_category_id: fd.get('accessory_category_id') || null,
          title: fd.get('title'),
          description: fd.get('description'),
          price: fd.get('price'),
          original_price: origRaw,
          bird_profile: st.v3Ready ? {
            tameness: fd.get('bp_tameness') || '',
            origin: fd.get('bp_origin') || '',
            plumage: fd.get('bp_plumage') || '',
            diet: fd.get('bp_diet') || '',
            style: fd.get('bp_style') || '',
            notes: fd.get('bp_notes') || ''
          } : undefined,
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
          video_url: videoUrl,
          images: finalUrls
        };
        if (isAdmin) {
          payload.seller_type = fd.get('seller_type') || editListing?.seller_type || 'SHOP';
          const selectedStatus = String(fd.get('status') || '').trim();
          if (selectedStatus) payload.status = selectedStatus;
          else if (isEdit && editListing?.status) payload.status = editListing.status;
          payload.is_pinned = Boolean(form.querySelector('[name="is_pinned"]')?.checked);
          payload.admin_note = String(fd.get('admin_note') || '').trim();
        }
        const res = await S.saveListing(payload);
        if (res.ok && active()) clearDraft();
        if (!active()) return;
        if (!res.ok) return showToast(res.message || 'Không lưu được tin đăng.', 'error');
        showToast(isEdit ? 'Đã cập nhật tin đăng!' : (res.data?.status === 'APPROVED' ? 'Đã đăng tin thành công!' : 'Đã gửi tin — đang chờ Admin duyệt!'), 'success');
        if (typeof onDone === 'function') onDone(res.data);
        else location.hash = res.data?.status === 'APPROVED' ? `#/tin/${res.data.id}` : '#/ho-so';
      } catch {
        if (active()) showToast('Không thể lưu tin. Kiểm tra kết nối rồi thử lại.', 'error');
      } finally {
        form.inert = false;
        submit.textContent = original;
        setBusy(false);
      }
    });
  }

  window.CCMBListing = { renderForm, getProvinces, getDistricts };
})();
