// Full-screen vertical Reels feed (#/clip).
window.CCMB_Reels = function ({ S, appEl, esc, ic, showToast, openAuthModal, copyText, buildInquiryMessage }) {
  const util = window.CCMBUtil;
  let observer = null;
  let keyHandler = null;
  let activeSpecies = '';
  let activeIdx = 0;
  let muted = true;

  function unmount() {
    if (observer) {
      observer.takeRecords();
      observer.disconnect();
      observer = null;
    }
    if (keyHandler) {
      document.removeEventListener('keydown', keyHandler);
      keyHandler = null;
    }
    appEl.querySelectorAll('.reel iframe[src]').forEach(frame => frame.removeAttribute('src'));
    appEl.querySelectorAll('.reel video').forEach((v) => {
      try { v.pause(); } catch {}
    });
  }

  function videoListings() {
    return S.getState().listings.filter((l) =>
      ['APPROVED', 'RESERVED'].includes(l.status) &&
      util.video(l.video_url)
    );
  }

  function renderMedia(l) {
    const info = util.video(l.video_url);
    if (!info) return '';
    const poster = util.image(l.images?.[0]);
    if (info.type === 'file') {
      return `<video class="reel-video" src="${esc(info.url)}" ${poster ? `poster="${esc(poster)}"` : ''} playsinline loop preload="metadata" ${muted ? 'muted' : ''}></video>`;
    }
    // Use a quoted CSS string; HTML escaping alone cannot delimit a CSS url().
    const background = poster ? `style="background:url(&quot;${esc(poster)}&quot;) center/cover no-repeat;"` : '';
    if (info.type === 'youtube') {
      return `<div class="reel-embed" ${background}><iframe data-src="https://www.youtube.com/embed/${esc(info.id)}?rel=0&playsinline=1&enablejsapi=1&autoplay=1&mute=${muted ? 1 : 0}" title="Video ${esc(l.title)}" allow="autoplay; encrypted-media; fullscreen" allowfullscreen loading="lazy"></iframe></div>`;
    }
    if (info.type === 'tiktok') {
      return `<div class="reel-embed" ${background}><iframe data-src="https://www.tiktok.com/player/v1/${esc(info.id)}?muted=${muted ? 1 : 0}" title="Video TikTok ${esc(l.title)}" allow="autoplay; encrypted-media; fullscreen" allowfullscreen loading="lazy"></iframe></div>`;
    }
    return '';
  }

  function renderEmpty(allCount) {
    const st = S.getState();
    const c = st.settings.contact || {};
    const isAdmin = st.user?.role === 'ADMIN';
    return `<div class="reels-shell">
      <div class="reels-top">
        <a href="#/" class="reel-exit" aria-label="Thoát rạp video">${ic('chevronLeft', 20)} Thoát</a>
        <strong class="reels-brand">${ic('play', 16)} Clip hót</strong>
      </div>
      <div class="reels-empty">
        <div class="reels-empty-icon">${ic('video', 38)}</div>
        <h2>${allCount ? 'Chưa có clip cho loài này' : 'Chưa có video chim hót nào'}</h2>
        <p>${allCount
          ? 'Thử chọn loài khác hoặc quay lại danh sách tất cả clip đang có.'
          : 'Các tin có clip thực tế sẽ tự động xuất hiện tại đây để bạn nghe giọng trước khi chốt.'}</p>
        <div class="reels-empty-actions">
          ${activeSpecies ? `<button type="button" class="btn btn-outline-light" id="reel-reset-sp">Xem tất cả loài</button>` : ''}
          <a href="#/" class="btn btn-primary">Xem chim đang bán</a>
          <a href="${esc(util.zaloUrl(c))}" target="_blank" rel="noopener noreferrer" class="btn btn-zalo">${ic('zalo', 17)} Nhắn ${esc(c.contact_name || 'Ms Phượng')} xin clip</a>
          ${isAdmin ? `<a href="#/dang-tin" class="btn btn-outline-light">${ic('plus', 15)} Đăng tin kèm video</a>` : ''}
        </div>
      </div>
    </div>`;
  }

  function render() {
    unmount();
    const st = S.getState();
    const all = videoListings();
    const speciesMap = new Map();
    all.forEach((l) => {
      if (l.species_id && l.species?.name) speciesMap.set(l.species_id, l.species.name);
    });
    const list = activeSpecies ? all.filter((l) => l.species_id === activeSpecies) : all;

    if (!list.length) {
      appEl.innerHTML = renderEmpty(all.length);
      document.getElementById('reel-reset-sp')?.addEventListener('click', () => {
        activeSpecies = '';
        render();
      });
      return;
    }

    const c = st.settings.contact || {};
    appEl.innerHTML = `<div class="reels-shell">
      <div class="reels-top">
        <a href="#/" class="reel-exit" aria-label="Thoát rạp video">${ic('chevronLeft', 20)} <span>Thoát</span></a>
        <div class="reels-chips" role="tablist" aria-label="Lọc clip theo loài">
          <button type="button" class="reel-chip ${!activeSpecies ? 'active' : ''}" data-reel-sp="">Tất cả (${all.length})</button>
          ${[...speciesMap.entries()].map(([id, name]) =>
            `<button type="button" class="reel-chip ${activeSpecies === id ? 'active' : ''}" data-reel-sp="${esc(id)}">${esc(name)}</button>`
          ).join('')}
        </div>
        <button type="button" class="reel-mute" id="reel-mute-btn" aria-label="${muted ? 'Bật tiếng' : 'Tắt tiếng'}" aria-pressed="${!muted}">
          ${muted ? '🔇' : '🔊'}
        </button>
      </div>
      <div class="reel-track" id="reel-track">
        ${list.map((l) => {
          const isFav = st.favorites.has(l.id);
          const extraPrice = util.priceExtra(l);
          const badge = l.status === 'RESERVED' ? '<span class="reel-badge warn">Đã cọc</span>' : l.seller_type === 'SHOP' ? '<span class="reel-badge ok">Shop chính chủ</span>' : '';
          const vInfo = util.video(l.video_url);
          const area = [l.district, l.province].filter(Boolean).join(', ');
          return `<article class="reel" data-reel-id="${esc(l.id)}">
            <div class="reel-stage" data-reel-toggle>
              ${renderMedia(l)}
              ${vInfo?.type === 'file' ? `<span class="reel-pause-hint" aria-hidden="true">${ic('play', 34)}</span>` : ''}
            </div>
            <div class="reel-scrim"></div>
            <div class="reel-side">
              <button type="button" class="reel-act ${isFav ? 'active' : ''}" data-fav-id="${esc(l.id)}" aria-label="Lưu yêu thích" aria-pressed="${isFav}">
                ${ic(isFav ? 'heartFilled' : 'heart', 22)}
                <small>${isFav ? 'Đã lưu' : 'Lưu'}</small>
              </button>
              <button type="button" class="reel-act" data-compare-id="${esc(l.id)}" aria-label="So sánh tin" title="So sánh">
                ${ic('sliders', 20)}
                <small>So sánh</small>
              </button>
              <button type="button" class="reel-act" data-reel-share="${esc(l.id)}" aria-label="Chia sẻ tin">
                ${ic('share', 21)}
                <small>Chia sẻ</small>
              </button>
              ${vInfo?.url ? `<a class="reel-act" href="${esc(vInfo.url)}" target="_blank" rel="noopener noreferrer" aria-label="Mở link video gốc">
                ${ic('globe', 20)}
                <small>Gốc</small>
              </a>` : ''}
            </div>
            <div class="reel-info">
              <div class="reel-meta">${badge}${l.species?.name ? `<span>${esc(l.species.name)}</span>` : ''}${area ? `<span>${esc(area)}</span>` : ''}</div>
              <h2>${esc(l.title)}</h2>
              <div class="reel-price tabular"><strong>${esc(S.formatVND(l.price, l.price_negotiable))}</strong>${extraPrice}</div>
              <div class="reel-ctas">
                <a class="btn btn-zalo" href="${esc(util.zaloUrl(c))}" target="_blank" rel="noopener noreferrer" data-reel-zalo="${esc(l.id)}">${ic('zalo', 18)} Chốt Zalo con này</a>
                <a class="btn btn-outline-light" href="#/tin/${esc(l.id)}">Xem chi tiết</a>
              </div>
            </div>
          </article>`;
        }).join('')}
      </div>
    </div>`;

    appEl.querySelectorAll('[data-reel-sp]').forEach((btn) => btn.addEventListener('click', () => {
      activeSpecies = btn.dataset.reelSp || '';
      render();
    }));

    appEl.querySelectorAll('[data-reel-toggle]').forEach((stage) => stage.addEventListener('click', () => {
      const video = stage.querySelector('video');
      if (!video) return;
      if (video.paused) {
        video.play().catch(() => {});
        stage.classList.remove('is-paused');
      } else {
        video.pause();
        stage.classList.add('is-paused');
      }
    }));

    appEl.querySelectorAll('[data-reel-share]').forEach((btn) => btn.addEventListener('click', () => {
      const url = `${location.origin}/share?id=${encodeURIComponent(btn.dataset.reelShare)}`;
      copyText(url, 'Đã sao chép link chia sẻ video!');
    }));

    appEl.querySelectorAll('[data-reel-zalo]').forEach((a) => a.addEventListener('click', () => {
      const row = list.find((x) => x.id === a.dataset.reelZalo);
      if (!row) return;
      S.trackContactClick?.(row.id, 'zalo');
      copyText(buildInquiryMessage(row), `Đã sao chép mã tin gửi ${c.contact_name || 'Ms Phượng'}!`);
    }));

    const slides = [...appEl.querySelectorAll('.reel')];
    activeIdx = 0;
    // Mount only the visible player. Adjacent embeds may also autoplay audio.
    const activateFrame = slide => {
      const frame = slide.querySelector('iframe[data-src]');
      if (!frame) return;
      const url = new URL(frame.dataset.src);
      url.searchParams.set(url.hostname === 'www.tiktok.com' ? 'muted' : 'mute', muted ? '1' : '0');
      if (frame.src !== url.href) frame.src = url.href;
    };
    window.CCMB_Compare?.refresh?.();

    const toggleMute = () => {
      muted = !muted;
      const b = document.getElementById('reel-mute-btn');
      if (b) {
        b.textContent = muted ? '🔇' : '🔊';
        b.setAttribute('aria-label', muted ? 'Bật tiếng' : 'Tắt tiếng');
        b.setAttribute('aria-pressed', String(!muted));
      }
      appEl.querySelectorAll('.reel video').forEach((v) => { v.muted = muted; });
      if (slides[activeIdx]?.querySelector('iframe[src]')) activateFrame(slides[activeIdx]);
    };

    document.getElementById('reel-mute-btn')?.addEventListener('click', toggleMute);
    keyHandler = (e) => {
      if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input,textarea,select,[contenteditable]')) return;
      if (document.body.classList.contains('no-scroll')) return;
      const k = e.key;
      if (k === 'ArrowDown' || k === 'j' || k === 'J') {
        e.preventDefault();
        activeIdx = Math.min(slides.length - 1, activeIdx + 1);
        slides[activeIdx]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (k === 'ArrowUp' || k === 'k' || k === 'K') {
        e.preventDefault();
        activeIdx = Math.max(0, activeIdx - 1);
        slides[activeIdx]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (k === 'm' || k === 'M') {
        e.preventDefault();
        toggleMute();
      } else if (k === ' ' && !e.target.closest?.('button,a')) {
        const video = slides[activeIdx]?.querySelector('video');
        if (video) {
          e.preventDefault();
          const stEl = slides[activeIdx]?.querySelector('.reel-stage');
          if (video.paused) { video.play().catch(() => {}); stEl?.classList.remove('is-paused'); }
          else { video.pause(); stEl?.classList.add('is-paused'); }
        }
      }
    };
    document.addEventListener('keydown', keyHandler);

    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver((entries, source) => {
        if (source !== observer) return;
        entries.forEach((entry) => {
          const slide = entry.target;
          const idx = slides.indexOf(slide);
          const video = slide.querySelector('video');
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            if (idx >= 0) activeIdx = idx;
            activateFrame(slide);
            if (video) {
              video.muted = muted;
              video.play().catch(() => {});
              slide.querySelector('.reel-stage')?.classList.remove('is-paused');
            }
          } else {
            slide.querySelector('iframe[src]')?.removeAttribute('src');
            video?.pause();
          }
        });
      }, { root: document.getElementById('reel-track'), threshold: 0.6 });
      slides.forEach((s) => observer.observe(s));
    } else if (slides[0]) {
      // Older browsers: keep lazy frames usable without autoplaying offscreen.
      appEl.querySelectorAll('.reel iframe[data-src]').forEach(frame => {
        frame.src = frame.dataset.src.replace('autoplay=1', 'autoplay=0');
      });
      const v = slides[0].querySelector('video');
      if (v) { v.muted = muted; v.play().catch(() => {}); }
    }
  }

  return { render, unmount };
};
