// =========================================================
// chimcanhmienbac — Supabase Client (Tách biệt project cũ)
// Đọc URL & Anon/Publishable Key từ:
//   1. window.CHIMCANH_CONFIG (nếu bạn điền trực tiếp)
//   2. <meta name="supabase-url"> / <meta name="supabase-anon-key">
//   3. localStorage 'ccmb_supabase_cfg' (kết nối nhanh để test)
// TUYỆT ĐỐI KHÔNG đặt SUPABASE_SERVICE_ROLE_KEY ở frontend!
// =========================================================

(function () {
  function readMeta(name) {
    const el = document.querySelector(`meta[name="${name}"]`);
    return el ? String(el.getAttribute('content') || '').trim() : '';
  }

  let savedCfg = {};
  try {
    savedCfg = JSON.parse(localStorage.getItem('ccmb_supabase_cfg') || '{}') || {};
  } catch {
    savedCfg = {};
  }

  const runtimeCfg = window.CHIMCANH_CONFIG || {};
  const url = String(runtimeCfg.SUPABASE_URL || readMeta('supabase-url') || savedCfg.url || '').trim();
  const key = String(runtimeCfg.SUPABASE_ANON_KEY || readMeta('supabase-anon-key') || savedCfg.key || '').trim();

  window.CCMB_SUPABASE_CONFIG = { url, key, configured: Boolean(url && key && /^https?:\/\//i.test(url)) };

  if (window.CCMB_SUPABASE_CONFIG.configured && window.supabase && window.supabase.createClient) {
    try {
      window.ccmbSb = window.supabase.createClient(url, key);
    } catch (err) {
      console.warn('Không khởi tạo được Supabase client:', err);
      window.ccmbSb = null;
    }
  } else {
    window.ccmbSb = null;
  }
})();
