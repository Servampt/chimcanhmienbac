// Care Guides SEO Hub (#/cam-nang & #/cam-nang/:slug) with XSS-safe Markdown parser.
window.CCMB_Guides = function ({ S, appEl, esc, ic, copyText, renderCard, bindCardActions, normalize }) {
  const util = window.CCMBUtil;
  let searchQ = '';
  let activeCat = '';
  let activeSpecies = '';

  const LOCAL_COVERS = new Set([
    'cham-chao-mao-mua-lanh-mien-bac',
    'kinh-nghiem-chon-chao-mao-moc-do',
    'phan-biet-cu-gay-trong-mai-va-chon-giong',
    'che-do-cam-va-vao-lua-cho-chim-canh',
    'quy-trinh-nhan-chim-gui-xe-khach-an-toan',
    'goi-y-loai-chim-de-nuoi-cho-nguoi-moi'
  ]);
  const CATEGORY_COVERS = {
    'Chăm theo mùa': '/assets/guides/cham-chao-mao-mua-lanh-mien-bac.svg',
    'Chọn chim': '/assets/guides/kinh-nghiem-chon-chao-mao-moc-do.svg',
    'Dinh dưỡng': '/assets/guides/che-do-cam-va-vao-lua-cho-chim-canh.svg',
    'Gửi xe & Hồi sức': '/assets/guides/quy-trinh-nhan-chim-gui-xe-khach-an-toan.svg',
    'Người mới chơi': '/assets/guides/goi-y-loai-chim-de-nuoi-cho-nguoi-moi.svg'
  };

  function resolveCover(guide, st) {
    const custom = util.image(guide.cover_image);
    if (custom) return custom;
    if (LOCAL_COVERS.has(guide.slug)) return `/assets/guides/${guide.slug}.svg`;
    if (Object.hasOwn(CATEGORY_COVERS, guide.category)) return CATEGORY_COVERS[guide.category];
    if (guide.related_species_id) {
      const match = (st.listings || []).find((l) =>
        ['APPROVED', 'RESERVED'].includes(l.status) &&
        l.species_id === guide.related_species_id &&
        util.image(l.images?.[0])
      );
      const photo = match ? util.image(match.images?.[0]) : '';
      if (photo) return photo;
    }
    return '/assets/guides/goi-y-loai-chim-de-nuoi-cho-nguoi-moi.svg';
  }

  function readingLabel(text) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
    if (!words) return '';
    return `~${Math.max(1, Math.ceil(words / 200))} phút đọc`;
  }

  let progressCleanup = null;
  function unmountProgress() {
    if (progressCleanup) {
      progressCleanup();
      progressCleanup = null;
    }
  }
  function mountProgress() {
    unmountProgress();
    if (!document.createElement || !document.body) return;
    const bar = document.createElement('div');
    bar.id = 'guide-progress-bar';
    bar.className = 'guide-progress-bar';
    bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);
    let raf = 0;
    const update = () => {
      raf = 0;
      const article = document.querySelector('.guide-article');
      if (!article) { bar.style.transform = 'scaleX(0)'; return; }
      const rect = article.getBoundingClientRect();
      const total = Math.max(1, article.offsetHeight - window.innerHeight * 0.55);
      const passed = Math.max(0, Math.min(total, -rect.top + window.innerHeight * 0.15));
      bar.style.transform = `scaleX(${(passed / total).toFixed(4)})`;
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    update();
    progressCleanup = () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
      bar.remove();
    };
  }

  function findRelatedBirds(guide, st) {
    const speciesList = Array.isArray(st.species) ? st.species : [];
    const matchedIds = new Set();
    if (guide.related_species_id) matchedIds.add(guide.related_species_id);
    const guideText = normalize([guide.slug?.replaceAll('-', ' '), guide.title].filter(Boolean).join(' '));
    for (const sp of speciesList) {
      if (!sp?.id) continue;
      const spNorm = normalize(sp.name);
      const spSlug = normalize(String(sp.slug || '').replaceAll('-', ' '));
      const hit = (term) => {
        if (!term || term.length < 3) return false;
        const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`).test(guideText);
      };
      if (hit(spNorm) || hit(spSlug)) matchedIds.add(sp.id);
    }
    if (!matchedIds.size) return [];
    return (Array.isArray(st.listings) ? st.listings : [])
      .filter((l) => l && l.status === 'APPROVED' && l.item_type === 'BIRD' && matchedIds.has(l.species_id))
      .slice(0, 4);
  }

  function renderInline(raw) {
    // Parse raw tokens once: emphasis must never rewrite an href or code span.
    const emphasis = text => esc(text).replace(/\*\*([^*]+)\*\*|\*([^*]+)\*/g,
      (_, bold, italic) => bold ? `<strong>${bold}</strong>` : `<em>${italic}</em>`);
    let out = '', pos = 0;
    for (const token of raw.matchAll(/`([^`]+)`|\[([^\[\]]+)\]\(([^)\s]+)\)/g)) {
      const [match, code, label, url] = token;
      out += emphasis(raw.slice(pos, token.index));
      pos = token.index + match.length;
      if (code) {
        out += `<code>${esc(code)}</code>`;
        continue;
      }
      const safe = util.safeUrl(url);
      const text = emphasis(label);
      if (!safe) { out += text; continue; }
      const ext = new URL(safe).origin !== location.origin;
      out += `<a href="${esc(safe)}"${ext ? ' target="_blank" rel="noopener noreferrer"' : ''}>${text}</a>`;
    }
    return out + emphasis(raw.slice(pos));
  }

  function parseMarkdown(md) {
    const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
    const html = [];
    const toc = [];
    let inList = false;

    const closeList = () => {
      if (inList) {
        html.push('</ul>');
        inList = false;
      }
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        closeList();
        continue;
      }
      const h2 = line.match(/^##\s+(.+)$/);
      if (h2) {
        closeList();
        const text = h2[1].trim();
        const id = 'sec-' + (toc.length + 1) + '-' + normalize(text).replace(/[^a-z0-9]+/g, '-').slice(0, 32);
        toc.push({ id, text, level: 2 });
        html.push(`<h2 id="${esc(id)}">${renderInline(text)}</h2>`);
        continue;
      }
      const h3 = line.match(/^###\s+(.+)$/);
      if (h3) {
        closeList();
        const text = h3[1].trim();
        const id = 'sec-' + (toc.length + 1) + '-' + normalize(text).replace(/[^a-z0-9]+/g, '-').slice(0, 32);
        toc.push({ id, text, level: 3 });
        html.push(`<h3 id="${esc(id)}">${renderInline(text)}</h3>`);
        continue;
      }
      const li = line.match(/^[-*]\s+(.+)$/);
      if (li) {
        if (!inList) {
          html.push('<ul>');
          inList = true;
        }
        html.push(`<li>${renderInline(li[1].trim())}</li>`);
        continue;
      }
      const quote = line.match(/^>\s+(.+)$/);
      if (quote) {
        closeList();
        html.push(`<blockquote>${renderInline(quote[1].trim())}</blockquote>`);
        continue;
      }
      closeList();
      html.push(`<p>${renderInline(line)}</p>`);
    }
    closeList();
    return { html: html.join('\n'), toc };
  }

  function renderArticle(guide) {
    const st = S.getState();
    const { html, toc } = parseMarkdown(guide.content);
    const readText = readingLabel(guide.content);
    const cover = resolveCover(guide, st);
    const sp = guide.related_species_id ? (st.species || []).find((s) => s.id === guide.related_species_id) : null;
    const related = findRelatedBirds(guide, st);
    const shareUrl = `${location.origin}/share?guide=${encodeURIComponent(guide.slug)}`;
    const c = st.settings.contact || {};
    const allGuides = Array.isArray(st.guides) ? st.guides : [];
    const sameMatch = allGuides.filter((g) => g.slug !== guide.slug && (
      (guide.category && g.category === guide.category) ||
      (guide.related_species_id && g.related_species_id === guide.related_species_id)
    ));
    const otherGuides = allGuides.filter((g) => g.slug !== guide.slug && !sameMatch.some((m) => m.slug === g.slug));
    const relatedGuides = [...sameMatch, ...otherGuides].slice(0, 3);

    appEl.innerHTML = `<section class="section fade-in"><div class="container guide-article-wrap">
      <div class="guide-crumb">
        <a href="#/cam-nang">${ic('chevronLeft', 15)} Tất cả cẩm nang</a>
        <button type="button" class="btn btn-sm btn-outline" id="guide-share-btn">${ic('share', 14)} Chia sẻ bài</button>
      </div>
      <article class="guide-article">
        <div class="guide-meta">
          ${guide.category ? `<span class="badge badge-shop">${esc(guide.category)}</span>` : ''}
          ${sp ? `<span class="badge badge-muted">${esc(sp.name)}</span>` : ''}
          ${readText ? `<span class="text-muted">${ic('clock', 14)} ${esc(readText)}</span>` : ''}
          ${guide.updated_at ? `<span class="text-muted">Cập nhật ${esc(new Date(guide.updated_at).toLocaleDateString('vi-VN'))}</span>` : ''}
        </div>
        <h1>${esc(guide.title)}</h1>
        ${guide.summary ? `<p class="guide-lead">${esc(guide.summary)}</p>` : ''}
        ${cover ? `<figure class="guide-cover"><img src="${esc(cover)}" alt="${esc(guide.title)}" /></figure>` : ''}
        ${toc.length >= 3 ? `<nav class="guide-toc" aria-label="Mục lục"><strong>Mục lục bài viết</strong><ol>${toc.map((t) => `<li class="${t.level === 3 ? 'toc-sub' : ''}"><a href="#${esc(t.id)}" data-toc-id="${esc(t.id)}">${esc(t.text)}</a></li>`).join('')}</ol></nav>` : ''}
        <div class="guide-prose">${html}</div>
        <div class="guide-cta-box">
          <div>
            <strong>Cần tư vấn riêng về ${esc(sp?.name || 'chế độ chăm chim')}?</strong>
            <p class="text-muted">Nhắn Zalo để ${esc(c.contact_name || 'Ms Phượng')} hỗ trợ chọn cám, lồng và chế độ nuôi phù hợp.</p>
          </div>
          <a href="${esc(util.zaloUrl(c))}" target="_blank" rel="noopener noreferrer" class="btn btn-zalo">${ic('zalo', 17)} Zalo ${esc(c.hotline || '0985290542')}</a>
        </div>
      </article>
      ${related.length ? `<section class="mt-4 guide-related-birds">
        <div class="section-head"><div><h2>Chim liên quan đang sẵn hàng</h2><p>Gợi ý thực tế khớp nội dung bài từ chimcanhmienbac</p></div></div>
        <div class="listing-grid">${related.map((l) => renderCard(l, 'grid')).join('')}</div>
      </section>` : ''}
      ${relatedGuides.length ? `<section class="mt-4 guide-related-sec">
        <div class="section-head"><div><h2>Bài viết liên quan</h2><p>Đọc tiếp kinh nghiệm chăm &amp; chọn chim Miền Bắc</p></div><a href="#/cam-nang" class="btn btn-outline btn-sm">Xem tất cả</a></div>
        <div class="guides-grid">
          ${relatedGuides.map((g) => {
            const gCover = resolveCover(g, st);
            const gRead = readingLabel(g.content);
            return `<a class="guide-mag-card" href="#/cam-nang/${encodeURIComponent(g.slug)}">
              <div class="guide-mag-img"><img src="${esc(gCover)}" alt="${esc(g.title)}" decoding="async" /></div>
              <div class="guide-mag-body">
                <div class="guide-meta">${g.category ? `<span class="badge badge-shop">${esc(g.category)}</span>` : ''}${gRead ? `<small class="text-muted">${esc(gRead)}</small>` : ''}</div>
                <h3>${esc(g.title)}</h3>
                ${g.summary ? `<p>${esc(g.summary)}</p>` : ''}
              </div>
            </a>`;
          }).join('')}
        </div>
      </section>` : ''}
    </div></section>`;

    bindCardActions(appEl);
    mountProgress();
    document.getElementById('guide-share-btn')?.addEventListener('click', () => copyText(shareUrl, 'Đã sao chép link chia sẻ bài viết!'));
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    appEl.querySelectorAll('[data-toc-id]').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      document.getElementById(a.dataset.tocId)?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    }));
  }

  function renderHub() {
    const st = S.getState();
    const guides = Array.isArray(st.guides) ? st.guides : [];
    const cats = [...new Set(guides.map((g) => g.category).filter(Boolean))];
    const q = normalize(searchQ);
    const filtered = guides.filter((g) =>
      (!activeCat || g.category === activeCat) &&
      (!activeSpecies || g.related_species_id === activeSpecies) &&
      (!q || normalize([g.title, g.summary, g.category].join(' ')).includes(q))
    );

    appEl.innerHTML = `<section class="section fade-in"><div class="container">
      <div class="section-head">
        <div>
          <h2>Cẩm nang nuôi chim</h2>
          <p>Kiến thức chăm chim, vào cám, chọn lồng &amp; xử lý chim mới nhận gửi xe từ <strong>chimcanhmienbac</strong>.</p>
        </div>
        <a href="#/kinh-nghiem" class="btn btn-outline btn-sm">Mẹo nhanh cơ bản</a>
      </div>
      ${guides.length ? `
        <div class="guides-toolbar">
          <input type="search" class="input" id="guide-search" value="${esc(searchQ)}" placeholder="Tìm bài viết..." aria-label="Tìm bài viết cẩm nang" />
          <select class="select" id="guide-species" aria-label="Lọc theo loài chim">
            <option value="">Tất cả loài</option>
            ${st.species.filter((s) => s.is_active !== false).map((s) => `<option value="${esc(s.id)}" ${activeSpecies === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
          </select>
        </div>
        ${cats.length ? `<div class="tabs mb-3">
          <button type="button" class="tab-btn ${!activeCat ? 'active' : ''}" data-gcat="">Tất cả (${guides.length})</button>
          ${cats.map((c) => `<button type="button" class="tab-btn ${activeCat === c ? 'active' : ''}" data-gcat="${esc(c)}">${esc(c)}</button>`).join('')}
        </div>` : ''}
        ${filtered.length ? `<div class="guides-grid">
          ${filtered.map((g) => {
            const cover = resolveCover(g, st);
            const readText = readingLabel(g.content);
            return `<a class="guide-mag-card" href="#/cam-nang/${encodeURIComponent(g.slug)}">
              <div class="guide-mag-img"><img src="${esc(cover)}" alt="${esc(g.title)}" decoding="async" /></div>
              <div class="guide-mag-body">
                <div class="guide-meta">${g.category ? `<span class="badge badge-shop">${esc(g.category)}</span>` : ''}<small class="text-muted">${esc(readText)}</small></div>
                <h3>${esc(g.title)}</h3>
                ${g.summary ? `<p>${esc(g.summary)}</p>` : ''}
              </div>
            </a>`;
          }).join('')}
        </div>` : `<div class="empty-state"><h3>Không tìm thấy bài phù hợp</h3><p>Thử đổi từ khóa hoặc xóa bộ lọc danh mục.</p></div>`}
      ` : `<div class="empty-state">
        <div class="emoji">${ic('bookmark', 30)}</div>
        <h3>Chuyên mục cẩm nang đang cập nhật</h3>
        <p>${st.v3Ready ? 'Hiện chưa có bài viết nào được xuất bản.' : 'Cẩm nang sẽ hiển thị sau khi Admin kích hoạt dữ liệu V3.'} Trong lúc chờ, bạn có thể xem nhanh các lưu ý chăm chim cơ bản.</p>
        <div class="flex-gap mt-2" style="justify-content:center;">
          <a href="#/kinh-nghiem" class="btn btn-primary">Xem kinh nghiệm cơ bản</a>
          <a href="#/" class="btn btn-outline">Về chợ chim</a>
        </div>
      </div>`}
    </div></section>`;

    const search = document.getElementById('guide-search');
    const updateSearch = (e) => {
      if (e.isComposing || searchQ === search.value) return;
      const { selectionStart, selectionEnd } = search;
      searchQ = search.value;
      renderHub();
      const inp = document.getElementById('guide-search');
      if (inp) { inp.focus({ preventScroll: true }); inp.setSelectionRange(selectionStart, selectionEnd); }
    };
    search?.addEventListener('input', updateSearch);
    search?.addEventListener('compositionend', updateSearch);
    document.getElementById('guide-species')?.addEventListener('change', (e) => {
      activeSpecies = e.target.value;
      renderHub();
    });
    appEl.querySelectorAll('[data-gcat]').forEach((b) => b.addEventListener('click', () => {
      activeCat = b.dataset.gcat || '';
      renderHub();
    }));
  }

  function renderGuides(slug = '') {
    unmountProgress();
    if (slug) {
      const target = (S.getState().guides || []).find((g) => g.slug === slug);
      if (target) return renderArticle(target);
      appEl.innerHTML = `<section class="section"><div class="container"><div class="empty-state">
        <h3>Không tìm thấy bài viết</h3>
        <p>Bài viết có thể đang ẩn hoặc đường dẫn không đúng.</p>
        <a href="#/cam-nang" class="btn btn-primary mt-2">Về trang Cẩm nang</a>
      </div></div></section>`;
      return;
    }
    renderHub();
  }
  renderGuides.unmount = unmountProgress;
  renderGuides.parseMarkdown = parseMarkdown;
  renderGuides.readingLabel = readingLabel;
  renderGuides.findRelatedBirds = findRelatedBirds;
  return renderGuides;
};
