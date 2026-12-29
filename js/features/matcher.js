// Deterministic, explainable matching. A missing field is never positive evidence.
window.CCMB_Matcher = function ({ S, esc, ic, normalize, openModal, copyText }) {
  const steps = [
    ['Bạn muốn nuôi chim để làm gì?', ['Nghe hót thư giãn', 'Đi cà phê / giàn', 'Mới tập chơi (dễ nuôi)', 'Làm cảnh / trưng bày']],
    ['Tầm giá bạn dự tính?', ['Dưới 1 triệu', '1 – 3 triệu', '3 – 7 triệu', 'Trên 7 triệu', 'Mọi mức giá']],
    ['Bạn ưu tiên điều gì nhất?', ['Có video hót', 'Thuần / dạn người', 'Shop chính chủ', 'Còn hàng sẵn sàng']]
  ];
  const goals = [/\b(hot|giong|liu|gay|thanh am)\b/, /\b(gian|dau|thi|ca phe|cafe|giao luu)\b/,
    /\b(de nuoi|de cham|moi choi|moi tap)\b/, /\b(lam canh|trung bay|mau long|dang dep|ngu sac|bach tang)\b/];
  const evidence = ['Có mô tả giọng', 'Có thông tin đi giàn', 'Phù hợp người mới', 'Có mô tả dáng / màu'];
  const priceBands = [p => p < 1, p => p >= 1 && p < 3, p => p >= 3 && p <= 7, p => p > 7];
  const util = window.CCMBUtil;

  function rank(row, [goal, budget, priority]) {
    const profile = row.bird_profile || {};
    const text = normalize([row.title, row.bird_traits, row.description, profile.style].join(' '));
    const tame = profile.tameness ? ['Thuần', 'Cực thuần'].includes(profile.tameness)
      : row.age_group === 'THUAN' || /\b(thuan|dan nguoi)\b/.test(text) && !/\b(chua|khong) (thuan|dan)\b/.test(text);
    const purpose = goals[goal].test(text) || (goal === 2 && tame);
    const price = Number(row.price) / 1e6;
    const inBudget = budget === 4 || (price > 0 && priceBands[budget](price));
    const flags = [!!util.video(row.video_url), tame, row.seller_type === 'SHOP', row.status === 'APPROVED' && row.stock_qty !== 0];
    const reasons = [];
    if (budget !== 4 && inBudget) reasons.push('Đúng tầm giá');
    if (purpose) reasons.push(evidence[goal]);
    if (flags[priority]) reasons.push(['Có video', 'Đã thuần', 'Shop chính chủ', 'Còn hàng'][priority]);
    if (!reasons.length) reasons.push(flags[3] ? 'Còn hàng' : row.status === 'RESERVED' ? 'Đã cọc' : 'Cần hỏi lại tình trạng');
    return { row, reasons, exact: purpose && inBudget && flags[priority],
      score: 5 * inBudget + 4 * flags[priority] + 3 * purpose + Number(flags[3]) };
  }

  return function openMatcher() {
    const answers = [];
    function draw() {
      const n = answers.length;
      const contact = S.getState().settings.contact;
      const criteria = answers.map((choice, i) => steps[i][1][choice]);
      const results = n === 3;
      let body;
      if (results) {
        const candidates = S.getState().listings.filter(l => l.item_type === 'BIRD' && ['APPROVED','RESERVED'].includes(l.status))
          .map(row => rank(row, answers)).sort((a, b) => b.score - a.score);
        const exact = candidates.filter(item => item.exact);
        const top = (exact.length >= 3 ? exact : candidates).slice(0, 6);
        body = `<p class="match-criteria">${esc(criteria.join(' · '))}</p>
          ${!top.length ? '<p>Chưa có tin chim để đối chiếu. Gửi tiêu chí để shop tìm giúp bạn.</p>' : !exact.length ? '<p>Chưa có tin khớp cả ba tiêu chí. Bạn có thể xem các lựa chọn gần nhất:</p>' : ''}
          <div class="match-list">${top.map(({ row, reasons, exact }) => {
            const src = util.image(row.images?.[0]);
            return `<a href="#/tin/${encodeURIComponent(row.id)}" class="match-row" data-close-modal>
              ${src ? `<img src="${esc(src)}" alt="">` : ic('bird', 36)}
              <span><strong>${esc(row.title)}</strong><b>${esc(S.formatVND(row.price, row.price_negotiable))}${row.status === 'RESERVED' ? ' · Đã cọc' : ''}</b>
              <small>${exact ? '' : 'Gần đúng · '}${esc(reasons.join(' • '))}</small></span>${ic('chevronRight', 16)}</a>`;
          }).join('')}</div>
          <a id="match-zalo" class="btn btn-zalo" href="${esc(util.zaloUrl(contact))}" target="_blank" rel="noopener noreferrer">${ic('zalo',18)} Gửi bộ tiêu chí này cho ${esc(contact.contact_name)} tìm giúp</a>`;
      } else {
        body = `<h3>${steps[n][0]}</h3><div class="match-options">${steps[n][1].map((label, i) =>
          `<button type="button" data-choice="${i}">${label}${ic('arrowRight',17)}</button>`).join('')}</div>`;
      }
      openModal(`<div class="modal-head"><strong>${ic('sparkles',18)} ${results ? 'Gợi ý dành cho bạn' : `Trợ lý chọn chim · ${n+1}/3`}</strong>
        <button class="icon-btn" data-close-modal aria-label="Đóng">${ic('x',18)}</button></div>
        <div class="match-meter" style="--progress:${Math.min(n+1,3) * 100/3}%"></div>${body}
        ${n ? `<button type="button" class="link-btn mt-2" id="match-back">${ic('chevronLeft',14)} Quay lại</button>` : ''}`, 'matcher');
      const box = document.getElementById('modal-box');
      box.scrollTop = 0;
      box.querySelectorAll('[data-choice]').forEach(button => button.onclick = () => { answers.push(+button.dataset.choice); draw(); });
      box.querySelector('#match-back')?.addEventListener('click', () => { answers.pop(); draw(); });
      box.querySelector('#match-zalo')?.addEventListener('click', () => copyText(
        `Chào ${contact.contact_name}, nhờ chị tìm chim giúp mình. Mục đích: ${criteria[0]}. Tầm giá: ${criteria[1]}. Ưu tiên: ${criteria[2]}.`,
        'Đã sao chép tiêu chí. Dán vào Zalo để gửi.'));
      box.querySelector('[data-choice], .match-row, #match-zalo')?.focus({preventScroll:true});
    }
    draw();
  };
};
