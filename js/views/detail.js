'use strict';

// Listing detail. Shared shell owns the lightbox, modal stack and route lifecycle.
window.CCMB_Detail = function ({ S, LBL, appEl, mobileBuyBar, ic, esc, openModal, closeModal,
  openConfirmModal, openAuthModal, showToast, copyText, renderCard, bindCardActions,
  renderRecentSection, renderSetupNotice, renderVideoMarkup, buildInquiryMessage, openLightbox, bindImageStates, render }) {
  const { image: safeImage, zaloUrl } = window.CCMBUtil;
  const birdQuestions = [
    ['Con này còn không?', 'Con này còn không ạ?'],
    ['Xin clip hót hôm nay', 'Chị gửi mình xin clip hót hôm nay được không ạ?'],
    ['Hỏi gửi xe đi tỉnh', 'Chị cho mình hỏi cách gửi xe đi tỉnh và điểm nhận chim với ạ.'],
    ['Chế độ cám / đi giàn', 'Chim đang ăn cám gì và đã quen đi giàn chưa ạ?']
  ];
  const accessoryQuestions = [
    ['Còn hàng không?', 'Sản phẩm này còn hàng không ạ?'],
    ['Xin ảnh thực tế', 'Chị gửi mình xin ảnh thực tế của sản phẩm nhé.'],
    ['Hỏi gửi xe đi tỉnh', 'Chị cho mình hỏi cách gửi xe đi tỉnh với ạ.'],
    ['Cách sử dụng', 'Chị hướng dẫn mình cách sử dụng sản phẩm này được không ạ?']
  ];
  const questionsFor = l => l.item_type === 'BIRD' ? birdQuestions : accessoryQuestions;
  const cooldownKey = 'ccmb_cm_cd_until';
  let commentCooldownTimer = null;
  let commentCooldownUntil = 0;
  try { commentCooldownUntil = Number(localStorage.getItem(cooldownKey)) || 0; } catch {}

  function gallery(l, images, video) {
    const count = images.length + Number(Boolean(video));
    const videoThumb = video ? `<button class="gthumb dt-video-thumb" type="button" data-gthumb="${images.length}" aria-label="Xem video" aria-pressed="false">${ic('play', 21)} Video</button>` : '';
    return `<section class="dt-gallery" aria-label="Hình ảnh và video">
      <div class="gallery-main" id="dt-main">
        <div class="dt-slide">${!count ? `<div class="media-placeholder">${ic(l.item_type === 'BIRD' ? 'bird' : 'cage', 58)}</div>` : ''}</div>
        ${count > 1 ? `
          <button type="button" class="gal-nav prev" id="gal-prev" aria-label="Ảnh trước">${ic('chevronLeft', 23)}</button>
          <button type="button" class="gal-nav next" id="gal-next" aria-label="Ảnh sau">${ic('chevronRight', 23)}</button>` : ''}
        ${video && images.length ? `<button type="button" class="dt-open-video" id="dt-open-video">${ic('play', 15)} Xem video</button>` : ''}
        ${count ? `<span class="gal-counter tabular" id="gal-counter" aria-live="polite">1 / ${count}</span>` : ''}
      </div>
      ${count > 1 ? `<div class="gallery-thumbs">${images.map((src, i) => `
        <button type="button" class="gthumb" data-gthumb="${i}" aria-label="Xem ảnh ${i + 1}" aria-pressed="false">
          <img class="img-fade" src="${esc(src)}" alt="" loading="lazy" decoding="async">
        </button>`).join('')}${videoThumb}</div>` : ''}
    </section>`;
  }

  function bindGallery(l, images, video) {
    const count = images.length + Number(Boolean(video));
    if (!count) return;
    const main = appEl.querySelector('#dt-main');
    const slide = main.querySelector('.dt-slide');
    const thumbs = appEl.querySelectorAll('[data-gthumb]');
    const strip = appEl.querySelector('.gallery-thumbs');
    let index = -1;
    let touch;
    const showSlide = (next) => {
      const i = (next + count) % count;
      if (index === i) return;
      index = i;
      // Replace the video node when leaving it so hidden players can't keep playing.
      const isVideo = i === images.length;
      main.classList.toggle('has-video', isVideo);
      slide.innerHTML = isVideo ? video : `
        <button class="dt-zoom" type="button" aria-label="Phóng to ảnh ${i + 1}">
          <img id="dt-main-img" class="img-fade" src="${esc(images[i])}" alt="${esc(l.title)}" fetchpriority="high" decoding="async">
          <span>${ic('search', 15)} Phóng to</span>
        </button>`;
      if (!isVideo) bindImageStates(slide);
      main.querySelector('#gal-counter').textContent = `${i + 1} / ${count}`;
      thumbs.forEach((btn, n) => {
        btn.classList.toggle('active', n === i);
        btn.setAttribute('aria-pressed', String(n === i));
      });
      if (strip) {
        const selected = thumbs[i];
        const left = selected.offsetLeft - (strip.clientWidth - selected.offsetWidth) / 2;
        strip.scrollLeft = left;
      }
    };
    showSlide(0);
    main.addEventListener('click', (e) => {
      if (e.target.closest('#gal-prev')) showSlide(index - 1);
      else if (e.target.closest('#gal-next')) showSlide(index + 1);
      else if (e.target.closest('#dt-open-video')) showSlide(images.length);
      else if (index < images.length && !main.querySelector('[data-fallback]')) openLightbox(images, index);
    });
    thumbs.forEach((btn, i) => btn.addEventListener('click', () => showSlide(i)));
    main.addEventListener('touchstart', (e) => {
      touch = e.touches.length === 1 && e.target.closest('.dt-zoom') ? e.touches[0] : null;
    }, { passive: true });
    main.addEventListener('touchend', (e) => {
      if (!touch) return;
      const dx = e.changedTouches[0].clientX - touch.clientX;
      const dy = e.changedTouches[0].clientY - touch.clientY;
      touch = null;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) showSlide(index + (dx < 0 ? 1 : -1));
    }, { passive: true });
  }

  function specifications(l, settings) {
    const rows = l.item_type === 'BIRD' ? [
      ['Loài chim', l.species?.name || '—'], ['Độ tuổi', LBL.ageGroup[l.age_group] || '—'],
      ['Giới tính', LBL.gender[l.gender] || '—'], ['Đặc điểm', l.bird_traits || 'Xem mô tả']
    ] : [['Danh mục', l.accessory_categories?.name || 'Phụ kiện'], ['Tồn kho', l.stock_qty ?? '—']];
    const policy = settings.shipping_policy || window.CCMB_DEFAULTS?.shipping_policy || {};
    const items = Array.isArray(policy.items) ? policy.items.filter(Boolean) : [];
    return `<section class="card-panel dt-information">
      <h2>Mô tả chi tiết</h2>
      <p class="dt-description">${esc(l.description || 'Người đăng chưa thêm mô tả chi tiết.')}</p>
      <h2>Thông số</h2>
      <dl class="dt-specs">${rows.map(([label, value]) => `<div><dt>${label}</dt><dd class="tabular">${esc(value)}</dd></div>`).join('')}</dl>
      ${(() => {
        const bp = l.bird_profile && typeof l.bird_profile === 'object' ? l.bird_profile : {};
        const fields = [
          ['Mức độ thuần', bp.tameness],
          ['Vùng miền / Nguồn gốc', bp.origin],
          ['Tình trạng lông', bp.plumage],
          ['Chế độ cám đang ăn', bp.diet],
          ['Phong cách / Độ căng', bp.style],
          ['Ghi chú đi giàn / bảo hành', bp.notes]
        ].filter(([, v]) => String(v || '').trim());
        if (!fields.length) return '';
        return `<section class="dt-dossier" aria-label="Hồ sơ cá thể">
          <h3>${ic('shieldCheck', 17)} Hồ sơ cá thể</h3>
          <dl>${fields.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        </section>`;
      })()}
      <details class="dt-policy">
        <summary>${ic('truck', 21)}<span>${esc(policy.title || 'Chính sách giao dịch & gửi xe Miền Bắc')}</span>${ic('chevronDown', 18)}</summary>
        ${items.length ? `<ul>${items.map(item => `<li>${esc(item)}</li>`).join('')}</ul>` : ''}
        <a class="btn btn-outline mb-2 dt-shipping-link" href="#/gioi-thieu?tin=${encodeURIComponent(l.id)}">Chọn tỉnh nhận hàng ${ic('arrowRight', 15)}</a>
      </details>
    </section>`;
  }

  function summary(l, st, isAdmin) {
    const { hotline, contact_name } = st.settings.contact;
    const zalo = zaloUrl(st.settings.contact);
    const seller = l.profiles || {};
    const shop = l.seller_type === 'SHOP';
    const sellerName = shop ? st.settings.brand.display_name || 'Shop chính chủ' : seller.full_name || 'Thành viên';
    const area = [l.ward, l.district, l.province].filter(Boolean).join(', ');
    const canEdit = st.user?.id && (isAdmin || st.user.id === l.user_id);
    const isFav = st.favorites.has(l.id);
    const compare = window.CCMB_Compare.button(l, true);
    const msgHref = shop && window.CCMBSocial?.safeUrl(st.settings.contact.messenger_url);
    const rating = Number(seller.rating_count) > 0 && seller.rating_avg != null && Number.isFinite(Number(seller.rating_avg));
    return `<aside class="card-panel dt-summary" aria-labelledby="dt-title">
      <div class="flex-between dt-topline">
        <span class="dt-code tabular">Mã tin · ${esc(l.code || l.id.slice(0, 6))}</span>
        <div class="flex-gap">
          ${l.is_pinned ? `<span class="badge badge-warn">${ic('star', 12)} Nổi bật</span>` : ''}
          <span class="badge ${l.status === 'APPROVED' ? 'badge-ok' : l.status === 'RESERVED' ? 'badge-warn' : 'badge-muted'}">${esc(LBL.status[l.status] || l.status)}</span>
        </div>
      </div>
      <h1 id="dt-title">${esc(l.title)}</h1>
      <div class="dt-price-row">
        <div class="dt-price tabular">${esc(S.formatVND(l.price, l.price_negotiable))}</div>
        ${window.CCMBUtil?.priceExtra(l) || ''}
      </div>
      <div class="dt-meta tabular">
        ${area ? `<span>${ic('mapPin', 15)} ${esc(area)}</span>` : ''}
        <span>${ic('clock', 14)} ${esc(S.timeAgo(l.created_at))}</span>
        <span>${ic('eye', 15)} ${esc(l.view_count || 0)} lượt xem</span>
      </div>
      <div class="dt-seller">
        <span class="seller-avatar" aria-hidden="true">${esc(sellerName[0]?.toUpperCase())}</span>
        <div><div class="flex-gap"><strong>${esc(sellerName)}</strong>
          ${shop ? `<span class="badge badge-shop">${ic('shieldCheck', 12)} Shop chính chủ</span>` : ''}</div>
          <small class="text-muted tabular">${rating ? `${Number(seller.rating_avg).toFixed(1)} ★ (${esc(seller.rating_count)} đánh giá) · ` : ''}${Number(seller.sold_count) > 0 ? `${esc(seller.sold_count)} đã bán` : 'Người bán tại chimcanhmienbac'}</small>
        </div>
      </div>
      <div class="dt-contact">
        <a href="${esc(zalo)}" target="_blank" rel="noopener noreferrer" class="btn btn-zalo btn-lg dt-zalo-primary" id="dt-zalo-btn">${ic('zalo', 22)} Nhắn Zalo ${esc(contact_name)}</a>
        <div class="dt-quick" role="group" aria-labelledby="dt-quick-title">
          <strong class="inline-icon-btn mb-1" id="dt-quick-title">${ic('message', 15)} Hỏi nhanh ${esc(contact_name)}</strong>
          <div class="form-grid-2 dt-questions">${questionsFor(l).map(([label], i) => `
            <a class="btn btn-secondary btn-sm dt-question" data-question="${i}" href="${esc(zalo)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`).join('')}
          </div>
        </div>
        <div class="dt-call-row">
          <a href="tel:${esc(hotline)}" class="btn btn-primary tabular" id="dt-call-btn">${ic('phone', 17)} Gọi ${esc(hotline)}</a>
          <button type="button" class="btn btn-outline" id="dt-copy-phone">${ic('copy', 15)} Copy số</button>
        </div>
        ${msgHref ? `<a href="${esc(msgHref)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline">${ic('message', 16)} Nhắn Messenger</a>` : ''}
        <div class="dt-tools">
          <button type="button" class="btn btn-outline ${isFav ? 'active' : ''}" id="dt-fav-btn" aria-pressed="${isFav}">${ic(isFav ? 'heartFilled' : 'heart', 17)} ${isFav ? 'Đã lưu' : 'Lưu tin'}</button>
          ${compare}
          <button type="button" class="btn btn-outline" id="dt-share-btn">${ic('share', 16)} Copy link</button>
          <button type="button" class="btn btn-outline" id="dt-qr-btn">Mã QR</button>
        </div>
        <button type="button" class="btn btn-outline" id="dt-print-btn">${ic('printer', 16)} In / Lưu PDF hồ sơ</button>
        ${canEdit ? `<button type="button" class="btn btn-secondary" id="dt-export-card-btn">${ic('camera', 17)} Xuất ảnh đăng Zalo / FB</button>
          ${isAdmin ? `<button type="button" class="btn btn-outline" id="dt-deposit-btn">${ic('shieldCheck', 16)} Phiếu cọc / gửi chim</button>` : ''}
          ${isAdmin && l.item_type === 'BIRD' ? `<button type="button" class="btn btn-outline" id="dt-care-btn">${ic('bird', 16)} Phiếu chăm sóc</button>` : ''}
          <a href="#/sua-tin/${esc(l.id)}" class="btn btn-accent">${ic('edit', 15)} Chỉnh sửa tin đăng</a>` : ''}
      </div>
      <div class="dt-links flex-between">
        <button type="button" class="link-btn" id="dt-inquiry-btn">${ic('message', 14)} Copy lời nhắn &amp; mã tin</button>
        <button type="button" class="link-btn" id="dt-report-btn">${ic('flag', 14)} Báo cáo</button>
      </div>
      ${(() => {
        const note = window.CCMBNotes?.get(l.id) || '';
        const maxLen = window.CCMBNotes?.MAX_LEN || 120;
        return `<div class="dt-note-box mt-2" id="dt-note-box">
          <div class="flex-between">
            <label for="dt-note-input"><strong>Ghi chú riêng của bạn</strong></label>
            <small class="text-muted tabular" id="dt-note-count">${note.length}/${maxLen}</small>
          </div>
          <input type="text" class="input" id="dt-note-input" maxlength="${maxLen}" value="${esc(note)}" placeholder="VD: giọng kép, hỏi lại cuối tuần…" autocomplete="off" />
          <div class="dt-note-actions">
            <button type="button" class="btn btn-sm btn-outline" id="dt-note-save">Lưu ghi chú</button>
            <button type="button" class="btn btn-sm btn-outline" id="dt-note-clear" ${note ? '' : 'hidden'}>Xóa</button>
            <small class="text-muted">Chỉ lưu trên máy này</small>
          </div>
        </div>`;
      })()}
      ${isAdmin && l.admin_note ? `<div class="admin-note-box mt-2"><strong>Ghi chú nội bộ (chỉ Admin thấy):</strong><div>${esc(l.admin_note)}</div></div>` : ''}
    </aside>`;
  }

  function bindActions(l, st) {
    const { hotline, contact_name } = st.settings.contact;
    const zalo = zaloUrl(st.settings.contact);
    const payload = buildInquiryMessage(l);
    const isFav = st.favorites.has(l.id);
    if (mobileBuyBar) mobileBuyBar.innerHTML = `
      <a class="btn btn-outline mb-call" id="mb-call-btn" href="tel:${esc(hotline)}" aria-label="Gọi ${esc(hotline)}">${ic('phone', 18)} Gọi</a>
      <a class="btn btn-zalo mb-zalo" id="mb-zalo-btn" href="${esc(zalo)}" target="_blank" rel="noopener noreferrer">${ic('zalo', 19)} Nhắn Zalo ${esc(contact_name)}</a>
      <button type="button" class="fav-btn mb-fav ${isFav ? 'active' : ''}" id="mb-fav-btn" aria-label="Lưu tin" aria-pressed="${isFav}">${ic(isFav ? 'heartFilled' : 'heart', 20)}</button>`;
    const favorites = [appEl.querySelector('#dt-fav-btn'), mobileBuyBar?.querySelector('#mb-fav-btn')].filter(Boolean);
    const toggle = async () => {
      favorites.forEach(btn => { btn.disabled = true; });
      try {
        const res = await S.toggleFavorite(l.id);
        if (!favorites.some(btn => btn.isConnected)) return;
        if (!res.ok) {
          showToast(res.message, 'error');
          if (res.needLogin) openAuthModal('login');
          return;
        }
        favorites.forEach((btn, i) => {
          btn.classList.toggle('active', res.added);
          btn.setAttribute('aria-pressed', String(res.added));
          btn.innerHTML = ic(res.added ? 'heartFilled' : 'heart', i ? 20 : 17) + (i ? '' : res.added ? ' Đã lưu' : ' Lưu tin');
        });
      } finally { favorites.forEach(btn => { btn.disabled = false; }); }
    };
    favorites.forEach(btn => btn.addEventListener('click', toggle));
    const track = channel => {
      try { S.trackContactClick?.(l.id, channel)?.catch?.(() => {}); } catch { /* Optional analytics. */ }
    };
    appEl.querySelector('#dt-similar')?.addEventListener('click', () => {
      const species = l.species?.name || st.species.find(x => x.id === l.species_id)?.name || l.title;
      const budget = Number(l.price) > 0 ? `tầm ${S.formatVND(l.price)}` : 'nhờ chị tư vấn tầm giá';
      copyText(`Chào ${contact_name}, mình muốn tìm ${species} tương tự tin ${l.code || l.title}, ${budget}. Chị gửi mình xem clip nhé!`);
      track('zalo');
    });
    // Start copying in the gesture; the native link opens Zalo even if clipboard access fails.
    appEl.querySelectorAll('[data-question]').forEach(link => {
      const question = questionsFor(l)[link.dataset.question][1];
      link.addEventListener('click', () => {
        copyText(`${payload}\n${question}`, 'Đã chép sẵn câu hỏi — dán gửi Zalo nhé');
        track('zalo');
      });
    });
    ['dt', 'mb'].forEach(prefix => {
      document.getElementById(`${prefix}-call-btn`)?.addEventListener('click', () => track('call'));
      document.getElementById(`${prefix}-zalo-btn`)?.addEventListener('click', () => {
        track('zalo');
        copyText(payload, `Đã copy mã tin — dán vào Zalo ${contact_name} nhé!`);
      });
    });
    appEl.querySelector('#dt-copy-phone').addEventListener('click', () => copyText(hotline, 'Đã sao chép số điện thoại.'));
    appEl.querySelector('#dt-share-btn').addEventListener('click', () => copyText(`${location.origin}/share?id=${encodeURIComponent(l.id)}`, 'Đã sao chép link chia sẻ.'));
    appEl.querySelector('#dt-print-btn')?.addEventListener('click', async () => {
      const sheetImgs = [...appEl.querySelectorAll('.dt-print-sheet img')];
      sheetImgs.forEach(img => { img.loading = 'eager'; });
      await Promise.race([
        Promise.allSettled(sheetImgs.map(img => img.complete ? Promise.resolve() : img.decode().catch(() => {}))),
        new Promise(resolve => setTimeout(resolve, 1200))
      ]);
      window.print();
    });
    appEl.querySelector('#dt-qr-btn')?.addEventListener('click', () => {
      window.CCMBQR?.openQrModal({
        url: `${location.origin}/share?id=${encodeURIComponent(l.id)}`,
        title: `Mã QR — ${l.code || l.title.slice(0, 28)}`,
        subtitle: l.title,
        filename: `qr-${l.code || 'tin'}.png`,
        openModal,
        showToast
      });
    });
    appEl.querySelector('#dt-care-btn')?.addEventListener('click', () => {
      window.CCMBShareCard?.openCareCard?.({ listing: l, S, openModal, showToast });
    });
    appEl.querySelector('#dt-deposit-btn')?.addEventListener('click', () => {
      window.CCMBShareCard?.openDepositSlip?.({ listing: l, S, openModal, closeModal, showToast });
    });
    appEl.querySelector('#dt-inquiry-btn').addEventListener('click', () => copyText(payload, 'Đã sao chép lời nhắn và link tin đăng.'));
    const noteInput = appEl.querySelector('#dt-note-input');
    const noteCount = appEl.querySelector('#dt-note-count');
    const noteSave = appEl.querySelector('#dt-note-save');
    const noteClear = appEl.querySelector('#dt-note-clear');
    if (noteInput && window.CCMBNotes) {
      const maxLen = window.CCMBNotes.MAX_LEN;
      noteInput.addEventListener('input', () => {
        if (noteCount) noteCount.textContent = `${noteInput.value.length}/${maxLen}`;
      });
      const persist = (text) => {
        const res = window.CCMBNotes.set(l.id, text);
        noteInput.value = res.value;
        if (noteCount) noteCount.textContent = `${res.value.length}/${maxLen}`;
        if (noteClear) noteClear.hidden = !res.value;
        showToast(res.ok ? (res.value ? 'Đã lưu ghi chú riêng trên máy bạn.' : 'Đã xóa ghi chú riêng.') : 'Không thể lưu ghi chú trên trình duyệt này.', res.ok ? 'success' : 'error');
      };
      noteSave?.addEventListener('click', () => persist(noteInput.value));
      noteInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); persist(noteInput.value); }
      });
      noteClear?.addEventListener('click', () => persist(''));
    }
    appEl.querySelector('#dt-export-card-btn')?.addEventListener('click', () => {
      window.CCMBShareCard?.openShareCardModal?.({ listing: l, S, openModal, showToast });
    });
    appEl.querySelector('#dt-report-btn').addEventListener('click', () => {
      openModal(`
        <div class="modal-head"><h3>Báo cáo tin vi phạm</h3><button class="icon-btn" type="button" data-close-modal aria-label="Đóng">${ic('x', 18)}</button></div>
        <form id="rp-form">
          <div class="field mb-2"><label for="rp-reason">Lý do</label><select class="select" id="rp-reason" name="reason"><option>Sai sự thật / ảnh giả</option><option>Nghi lừa đảo</option><option>Loài chim cấm nuôi nhốt</option><option>Tin trùng lặp / spam</option><option>Khác</option></select></div>
          <div class="field mb-3"><label for="rp-details">Chi tiết thêm</label><textarea class="textarea" id="rp-details" name="details"></textarea></div>
          <button type="submit" class="btn btn-danger">Gửi báo cáo tới Admin</button>
        </form>`);
      document.getElementById('rp-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const res = await S.submitReport({ listing_id: l.id, reason: fd.get('reason'), details: fd.get('details') });
        if (!e.target.isConnected) return;
        if (!res.ok) return showToast(res.message, 'error');
        closeModal();
        showToast('Đã gửi báo cáo tới Admin.', 'success');
      });
    });
  }

  function comments(l, st, isAdmin) {
    const allowGuest = st.settings.posting?.allow_anonymous_comments !== false;
    return `<section class="card-panel dt-comments">
      <h2>Hỏi đáp / Bình luận</h2>
      ${l.comments_locked && !isAdmin ? `
        <div class="empty-inline mb-2">Bình luận đã khóa. Vui lòng nhắn Zalo hoặc gọi <strong>${esc(st.settings.contact.hotline)}</strong> để hỏi thêm.</div>`
        : st.user?.id || allowGuest ? `
          ${l.comments_locked ? '<div class="empty-inline mb-2">Bình luận đã khóa với khách. Bạn vẫn có thể gửi với quyền Admin.</div>' : ''}
          <form id="dt-comment-form" class="comment-form mb-3">
            <input type="text" name="website" id="dt-cm-hp" class="hp-field" tabindex="-1" autocomplete="off" aria-hidden="true">
            <textarea class="textarea comment-textarea" id="dt-comment-input" minlength="3" maxlength="500" rows="3" aria-label="Nội dung bình luận" placeholder="Bạn muốn hỏi thêm điều gì? (3–500 ký tự)" required></textarea>
            <div class="comment-form-foot">
              ${st.user?.id ? `<label class="checkbox-row"><input type="checkbox" id="dt-cm-anon"> Bình luận ẩn danh (giấu tên và tài khoản)</label>`
                : `<span class="anon-note">${ic('shieldCheck', 16)}<span>Gửi dưới tên <strong>Khách ẩn danh</strong>, không cần đăng nhập.</span></span>`}
              <button type="submit" class="btn btn-primary" id="dt-cm-submit">${ic('send', 15)} Gửi bình luận</button>
            </div>
          </form>`
        : `<div class="empty-inline mb-2">Bình luận khách ẩn danh đang tạm tắt. <button type="button" class="link-btn" id="dt-cm-login">Đăng nhập để bình luận</button>.</div>`}
      <div id="dt-comments-wrap" aria-live="polite"><p class="text-muted">Đang tải bình luận…</p></div>
    </section>`;
  }

  function commentRow(cm, isAdmin) {
    const anon = cm.is_anonymous;
    const author = anon ? (cm.author_name === 'Khách ẩn danh' ? cm.author_name : 'Người dùng ẩn danh') : cm.author_name || 'Thành viên';
    const avatar = !anon && safeImage(cm.author_avatar);
    const shop = !anon && cm.author_role === 'ADMIN';
    return `<article class="comment-item ${cm.is_pinned ? 'is-pinned' : ''}">
      <div class="flex-between">
        <div class="comment-author">
          <span class="comment-avatar ${anon ? 'anon' : ''}">${avatar ? `<img src="${esc(avatar)}" loading="lazy" decoding="async" alt="">` : ic('user', 14)}</span>
          <div>
            <div class="flex-gap">
              <strong>${esc(author)}</strong>
              ${anon ? '<span class="badge badge-muted">Ẩn danh</span>' : ''}
              ${cm.is_pinned ? `<span class="badge badge-ok">${ic('pin', 11)} Ghim</span>` : ''}
              ${shop ? `<span class="badge badge-shop">${ic('shieldCheck', 11)} Shop chính chủ</span>` : ''}
              ${!anon && !shop && cm.is_verified_seller ? `<span class="badge badge-ok">${ic('check', 11)} Uy tín</span>` : ''}
            </div>
            <small class="text-muted">${esc(S.timeAgo(cm.created_at))}</small>
          </div>
        </div>
        ${isAdmin || cm.is_mine ? `<div class="flex-gap">
          ${isAdmin ? `<button type="button" class="btn btn-sm btn-outline" data-dt-cm-pin="${esc(cm.id)}" data-p="${cm.is_pinned ? '1' : '0'}">${cm.is_pinned ? 'Bỏ ghim' : 'Ghim'}</button>` : ''}
          <button type="button" class="btn btn-sm btn-danger" data-dt-cm-del="${esc(cm.id)}">Xóa</button>
        </div>` : ''}
      </div>
      <p class="comment-body">${esc(cm.content)}</p>
    </article>`;
  }

  function bindComments(l, isAdmin) {
    const wrap = appEl.querySelector('#dt-comments-wrap');
    const form = appEl.querySelector('#dt-comment-form');
    let request = 0;
    const loadComments = async () => {
      const token = ++request;
      const rows = await S.fetchComments(l.id);
      if (!wrap.isConnected || token !== request) return;
      wrap.innerHTML = rows.length ? rows.map(cm => commentRow(cm, isAdmin)).join('')
        : `<p class="text-muted">Chưa có bình luận nào.${form ? ' Hãy đặt câu hỏi đầu tiên!' : ''}</p>`;
      wrap.querySelectorAll('.comment-avatar img').forEach(img => {
        const fallback = () => { if (img.isConnected) img.parentElement.innerHTML = ic('user', 14); };
        if (img.complete && !img.naturalWidth) fallback();
        else img.addEventListener('error', fallback, { once: true });
      });
    };
    loadComments();
    wrap.addEventListener('click', async (e) => {
      const pin = e.target.closest('[data-dt-cm-pin]');
      const del = e.target.closest('[data-dt-cm-del]');
      if (pin && isAdmin) {
        const res = await S.pinComment(pin.dataset.dtCmPin, pin.dataset.p !== '1');
        showToast(res.ok ? 'Đã cập nhật ghim bình luận.' : res.message, res.ok ? 'success' : 'error');
        if (res.ok && wrap.isConnected) loadComments();
      } else if (del) {
        openConfirmModal({
          title: 'Xóa bình luận?', message: 'Bình luận này sẽ bị xóa khỏi bài đăng.', confirmLabel: 'Xóa ngay', danger: true,
          onConfirm: async () => {
            const res = await S.deleteComment(del.dataset.dtCmDel);
            showToast(res.ok ? 'Đã xóa bình luận.' : res.message, res.ok ? 'success' : 'error');
            if (res.ok && wrap.isConnected) loadComments();
          }
        });
      }
    });
    appEl.querySelector('#dt-cm-login')?.addEventListener('click', () => openAuthModal('login'));
    if (!form) return;
    const btn = form.querySelector('#dt-cm-submit');
    const input = form.querySelector('#dt-comment-input');
    const anon = form.querySelector('#dt-cm-anon');
    const updateCooldown = () => {
      const left = Math.ceil((commentCooldownUntil - Date.now()) / 1000);
      if (!btn.isConnected) return;
      if (left > 0 && !isAdmin) {
        btn.disabled = true;
        btn.textContent = `Đợi ${left}s…`;
        commentCooldownTimer = setTimeout(updateCooldown, 1000);
      } else {
        btn.disabled = false;
        btn.innerHTML = `${ic('send', 15)} Gửi bình luận`;
      }
    };
    updateCooldown();
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (btn.disabled || form.querySelector('#dt-cm-hp').value) return;
      const text = input.value.trim();
      if (text.length < 3 || text.length > 500) return showToast('Bình luận cần từ 3 đến 500 ký tự.', 'error');
      const isAnonymous = Boolean(anon?.checked || !S.getState().user?.id);
      btn.disabled = true;
      const res = await S.postComment(l.id, text, { isAnonymous });
      if (!res.ok) {
        if (!form.isConnected) return;
        btn.disabled = false;
        showToast(res.message, 'error');
        if (res.needLogin) openAuthModal('login');
        return;
      }
      if (!isAdmin) {
        commentCooldownUntil = Date.now() + 20000;
        try { localStorage.setItem(cooldownKey, String(commentCooldownUntil)); } catch {}
      }
      if (!form.isConnected) return;
      input.value = '';
      if (anon) anon.checked = false;
      updateCooldown();
      showToast(isAnonymous ? 'Đã gửi bình luận ẩn danh!' : 'Đã đăng bình luận!', 'success');
      loadComments();
    });
  }

  function printSheet(l, images, st) {
    const contact = st.settings.contact || {};
    const contactName = contact.contact_name || 'Ms Phượng';
    const hotline = contact.hotline || '0985290542';
    const shareUrl = `${location.origin}/share?id=${encodeURIComponent(l.id)}`;
    const qrSvg = window.CCMBQR?.toSvg ? window.CCMBQR.toSvg(shareUrl, { size: 112, fg: '#164733', bg: '#ffffff', margin: 4 }) : '';
    const photos = images.slice(0, 3);
    const bp = l.bird_profile && typeof l.bird_profile === 'object' ? l.bird_profile : {};
    const area = [l.ward, l.district, l.province].filter(Boolean).join(', ');
    const disc = window.CCMBUtil?.discount?.(l) || 0;
    const baseSpecs = l.item_type === 'BIRD' ? [
      ['Loài chim', l.species?.name || '—'],
      ['Độ tuổi', LBL.ageGroup[l.age_group] || '—'],
      ['Giới tính', LBL.gender[l.gender] || '—'],
      ['Đặc điểm', l.bird_traits || '—']
    ] : [
      ['Danh mục', l.accessory_categories?.name || 'Phụ kiện'],
      ['Tồn kho', l.stock_qty ?? '—']
    ];
    const profileSpecs = [
      ['Mức độ thuần', bp.tameness],
      ['Nguồn gốc / Vùng miền', bp.origin],
      ['Tình trạng lông', bp.plumage],
      ['Chế độ cám đang ăn', bp.diet],
      ['Phong cách / Độ căng', bp.style],
      ['Đi giàn / Bảo hành', bp.notes]
    ].filter(([, v]) => String(v || '').trim());
    const allSpecs = [...baseSpecs, ...profileSpecs];
    const statusText = l.status === 'RESERVED' ? 'Đã cọc' : (LBL.status[l.status] || l.status);
    return `<section class="dt-print-sheet" aria-hidden="true">
      <header class="dp-head">
        <div>
          <strong class="dp-brand">chimcanhmienbac</strong>
          <small>Hồ sơ ${l.item_type === 'BIRD' ? 'cá thể chim cảnh' : 'phụ kiện'}</small>
        </div>
        <div class="dp-meta">
          <span class="dp-code">Mã tin: ${esc(l.code || l.id.slice(0, 6))}</span>
          <span class="dp-status">${esc(statusText)}</span>
        </div>
      </header>
      ${photos.length ? `<div class="dp-photos dp-photos-${photos.length}">
        ${photos.map((src, i) => `<figure class="${i === 0 ? 'dp-main-photo' : 'dp-sub-photo'}"><img src="${esc(src)}" alt="" loading="lazy" decoding="async"></figure>`).join('')}
      </div>` : ''}
      <div class="dp-title-block">
        <h1>${esc(l.title)}</h1>
        <div class="dp-price-line">
          <strong class="dp-price">${esc(S.formatVND(l.price, l.price_negotiable))}</strong>
          ${disc > 0 ? `<span class="dp-orig"><s>${esc(S.formatVND(l.original_price))}</s> <b>-${disc}%</b></span>` : ''}
          ${area ? `<span class="dp-area">${esc(area)}</span>` : ''}
        </div>
      </div>
      <section class="dp-block">
        <h2>Thông số &amp; Hồ sơ chăm sóc</h2>
        <dl class="dp-specs">${allSpecs.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      </section>
      <section class="dp-block dp-desc-block">
        <h2>Mô tả chi tiết</h2>
        <p>${esc(l.description || 'Liên hệ trực tiếp qua Zalo để nhận thêm clip và thông tin chi tiết.')}</p>
      </section>
      <footer class="dp-foot">
        <div>
          <strong>Zalo / Hotline duy nhất: ${esc(contactName)} — ${esc(hotline)}</strong>
          <small>https://chimcanhmienbac.vercel.app • Chỉ giao lưu chim cảnh nuôi sinh sản hợp pháp</small>
        </div>
        ${qrSvg ? `<div class="dp-qr">${qrSvg}<small>Quét xem tin &amp; clip</small></div>` : ''}
      </footer>
    </section>`;
  }

  function renderDetail(id) {
    clearTimeout(commentCooldownTimer);
    const st = S.getState();
    if (!st.ready) {
      mobileBuyBar.replaceChildren();
      appEl.innerHTML = `<section class="section dt-page" role="status" aria-label="Đang tải tin đăng">
        <div class="container"><div class="skeleton dt-loading-path"></div>
          <div class="detail-layout"><div class="dt-gallery"><div class="gallery-main skeleton"></div></div>
            <div class="dt-summary card-panel dt-loading-summary"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>
          </div>
        </div></section>`;
      return;
    }
    const isAdmin = st.user?.role === 'ADMIN';
    const l = (isAdmin && st.adminListings.find(x => x.id === id))
      || (st.user?.id && st.myListings.find(x => x.id === id && x.user_id === st.user.id))
      || st.listings.find(x => x.id === id && ['APPROVED', 'RESERVED', 'SOLD'].includes(x.status));
    if (!l) {
      if (st.error) {
        mobileBuyBar.replaceChildren();
        appEl.innerHTML = `<section class="section container">${renderSetupNotice()}</section>`;
        return;
      }
      return window.renderNotFound('listing');
    }
    S.incrementView(l.id);
    S.pushRecent(l.id);
    const images = Array.isArray(l.images) ? l.images.map(safeImage).filter(Boolean) : [];
    const video = renderVideoMarkup(l.video_url, false);
    const bird = l.item_type === 'BIRD';
    const unavailable = bird && ['RESERVED', 'SOLD'].includes(l.status);
    const available = unavailable && l.species_id ? st.listings.filter(x => x.item_type === 'BIRD' &&
      x.id !== l.id && x.species_id === l.species_id && x.status === 'APPROVED').slice(0, 4) : [];
    const related = unavailable ? [] : st.listings.filter(x => x.id !== l.id && x.item_type === l.item_type && ['APPROVED', 'RESERVED', 'SOLD'].includes(x.status) && (
      (l.species_id && x.species_id === l.species_id) || (l.province && x.province === l.province)
    )).slice(0, 4);
    const accessories = bird ? st.listings.filter(x => x.item_type === 'ACCESSORY' && x.status === 'APPROVED').slice(0, 4) : [];
    appEl.innerHTML = `<section class="section fade-in dt-page">
      <div class="container">
        <nav class="breadcrumb" aria-label="Đường dẫn">
          <a href="#/">Trang chủ</a>${ic('chevronRight', 13)}
          <a href="${bird ? '#/' : '#/phu-kien'}">${bird ? 'Chim cảnh' : 'Phụ kiện'}</a>${ic('chevronRight', 13)}
          <strong class="tabular" aria-current="page">${esc(l.code || l.title.slice(0, 24))}</strong>
        </nav>
        <div class="detail-layout">
          ${gallery(l, images, video)}
          ${summary(l, st, isAdmin)}
          <div class="dt-content">
            <div class="dt-assurances">
              <span>${ic('video', 17)} Quay clip trước khi gửi</span>
              <span>${ic('truck', 18)} Hỗ trợ xe khách Miền Bắc</span>
            </div>
            ${unavailable ? `<section class="recent-section">
              ${available.length ? `<h2>Con cùng loài đang sẵn hàng</h2>
                <div class="listing-grid">${available.map(x => renderCard(x, 'grid')).join('')}</div>` : ''}
              <a id="dt-similar" class="btn btn-zalo" target="_blank" rel="noopener noreferrer" href="${esc(zaloUrl(st.settings.contact))}">Nhắn ${esc(st.settings.contact.contact_name)} tìm con tương tự</a>
            </section>` : ''}
            ${specifications(l, st.settings)}
            ${comments(l, st, isAdmin)}
          </div>
        </div>
        ${accessories.length ? `<section class="dt-more">
          <div class="section-head"><h2>Phụ kiện gợi ý đi kèm</h2><a href="#/phu-kien" class="btn btn-outline btn-sm">Xem tất cả ${ic('arrowRight', 15)}</a></div>
          <div class="listing-grid">${accessories.map(x => renderCard(x, 'grid')).join('')}</div>
        </section>` : ''}
        ${related.length ? `<section class="dt-more">
          <div class="section-head"><h2>${bird ? 'Tin cùng loài / cùng khu vực' : 'Phụ kiện cùng khu vực'}</h2></div>
          <div class="listing-grid">${related.map(x => renderCard(x, 'grid')).join('')}</div>
        </section>` : ''}
        ${renderRecentSection(l.id)}
      </div>
      ${printSheet(l, images, st)}
    </section>`;
    bindGallery(l, images, video);
    bindActions(l, st);
    bindComments(l, isAdmin);
    bindCardActions(appEl);
  }

  return renderDetail;
};
