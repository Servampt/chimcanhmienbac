// Admin overview: read only. A failed connection is not evidence of a missing migration.
window.CCMBSystemStatus = (() => {
  const v3File = 'supabase/migration_v3_flagship.sql';
  const unknown = 'Chưa xác minh được. Hãy kiểm tra kết nối và quyền đọc.';

  async function probe(read) {
    try {
      return { ready: true, value: await read() };
    } catch (error) {
      return { ready: false, missing: ['42703', '42P01', 'PGRST204', 'PGRST205'].includes(error?.code) };
    }
  }

  async function rows(query) {
    const { data, error } = await query;
    if (error || !Array.isArray(data)) throw error;
    return data;
  }

  // Include drafts and hidden feedback visible to the admin, beyond the API row cap.
  async function tally(sb, table, column, matches) {
    let total = 0, matched = 0;
    while (true) {
      const { data, error, count } = await sb.from(table).select(column, { count: 'exact' })
        .order('id').range(total, total + 499);
      if (error || !Array.isArray(data) || !Number.isInteger(count)) throw error;
      total += data.length;
      matched += data.filter(row => matches(row[column])).length;
      if (total >= count) return { total, matched };
      if (!data.length) throw new Error('Incomplete page');
    }
  }

  function card(title, ok, note) {
    return `<div class="health-card ${ok ? '' : 'has-items'}"><div>
      <span>${ok ? '🟢' : '🟡'} ${title}</span><small class="text-muted">${note}</small>
    </div></div>`;
  }

  async function mount(body, S) {
    const { user } = S.getState();
    if (!user?.id || user.role !== 'ADMIN') return;
    const panel = document.createElement('section');
    panel.className = 'card-panel mt-3';
    panel.style.overflowWrap = 'anywhere';
    panel.innerHTML = `<h3>Trạng thái hệ thống &amp; Migration</h3>
      <p class="text-muted mt-1 mb-2">Chỉ đọc dữ liệu. Nếu thiếu cấu trúc, chạy tệp được gợi ý trong Supabase → SQL Editor.</p>
      <div class="health-grid" aria-live="polite">Đang kiểm tra…</div>`;
    body.appendChild(panel);
    const sb = window.ccmbSb;
    const [clicks, flag, fields, guides, feedback] = await Promise.all([
      probe(() => rows(sb.from('listings').select('contact_clicks').limit(1))),
      probe(() => rows(sb.from('site_settings').select('value').eq('key', 'v3_flagship').limit(1))),
      probe(() => rows(sb.from('listings').select('original_price,bird_profile').limit(1))),
      probe(() => tally(sb, 'care_guides', 'cover_image', url => !url?.trim() || /\.svg(?:[?#]|$)/i.test(url.trim()))),
      probe(() => tally(sb, 'customer_feedbacks', 'image_url', url => Boolean(window.CCMBUtil.image(url))))
    ]);
    const current = S.getState().user;
    if (!panel.isConnected || current?.id !== user.id || current.role !== 'ADMIN') return;
    const upload = S.getUploadStatus?.();
    const v3Enabled = flag.value?.[0]?.value === true;
    const ready = v3Enabled && fields.ready && guides.ready;
    const needsV3 = (flag.ready && !v3Enabled) || fields.missing || guides.missing;
    panel.querySelector('.health-grid').innerHTML = [
      card('Storage · tải tệp', upload === 'ok', upload === 'ok' ? 'Lần tải gần nhất thành công trên trình duyệt này.'
        : upload === 'denied' ? 'Đã bị từ chối. Kiểm tra RLS: supabase/migration_storage_rls_fix.sql'
          : 'Chưa có lịch sử tải trên trình duyệt này. Nếu gặp lỗi RLS, kiểm tra supabase/migration_storage_rls_fix.sql.'),
      card('Lượt liên hệ · contact_clicks', clicks.ready, clicks.ready ? 'Đã có cột thống kê.'
        : clicks.missing ? 'supabase/migration_final_polish.sql' : unknown),
      card('v3_flagship', ready, ready ? 'Đã bật · original_price, bird_profile, care_guides' : needsV3 ? v3File : unknown),
      card('Cẩm nang · care_guides', guides.ready && !guides.value.matched, guides.ready
        ? `${guides.value.total} bài · ${guides.value.matched} bài thiếu ảnh bìa hoặc dùng SVG.` : guides.missing ? v3File : unknown),
      card('Ảnh khách · customer_feedbacks', feedback.ready, feedback.ready
        ? `${feedback.value.matched} ảnh đã lưu (kể cả ảnh ẩn).` : feedback.missing ? 'supabase/migration_zalo_conversion.sql' : unknown)
    ].join('');
  }

  return { mount };
})();
