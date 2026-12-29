// =========================================================
// chimcanhmienbac — Supabase Client (Tự động đọc env Vercel)
// Thứ tự ưu tiên:
//   1. window.CHIMCANH_CONFIG (nếu cấu hình trực tiếp)
//   2. <meta name="supabase-url"> / <meta name="supabase-anon-key">
//   3. localStorage 'ccmb_supabase_cfg' (kết nối nhanh để test)
//   4. /api/public-config (đọc SUPABASE_URL & SUPABASE_ANON_KEY từ Vercel)
// TUYỆT ĐỐI KHÔNG đặt SUPABASE_SERVICE_ROLE_KEY ở frontend!
// =========================================================

(function () {
  function readMeta(name) {
    const el = document.querySelector(`meta[name="${name}"]`);
    return el ? String(el.getAttribute('content') || '').trim() : '';
  }

  // The external font sheet must not block the first paint.
  document.getElementById('shop-fonts').media = 'all';
  const sdk = document.getElementById('supabase-sdk');
  function sdkReady(signal) {
    if (window.supabase?.createClient) return Promise.resolve(true);
    return new Promise(resolve => {
      sdk.addEventListener('load', () => resolve(true), { once: true, signal });
      sdk.addEventListener('error', () => resolve(false), { once: true, signal });
      signal.addEventListener('abort', () => resolve(false), { once: true });
    });
  }

  let savedCfg = {};
  try {
    savedCfg = JSON.parse(localStorage.getItem('ccmb_supabase_cfg') || '{}') || {};
  } catch {
    savedCfg = {};
  }

  const runtimeCfg = window.CHIMCANH_CONFIG || {};
  const initUrl = String(runtimeCfg.SUPABASE_URL || readMeta('supabase-url') || savedCfg.url || '').trim();
  const initKey = String(runtimeCfg.SUPABASE_ANON_KEY || readMeta('supabase-anon-key') || savedCfg.key || '').trim();

  function createClientIfValid(url, key) {
    const valid = Boolean(url && key && /^https?:\/\//i.test(url));
    window.CCMB_SUPABASE_CONFIG = { url, key, configured: valid };
    if (valid && window.supabase && window.supabase.createClient) {
      try {
        window.ccmbSb = window.supabase.createClient(url, key);
        return window.ccmbSb;
      } catch (err) {
        console.warn('Không khởi tạo được Supabase client:', err);
      }
    }
    window.ccmbSb = null;
    return null;
  }

  createClientIfValid(initUrl, initKey);

  // Tự động lấy public config từ Vercel serverless nếu chưa có sẵn ở client
  window.ccmbLoadSupabaseAsync = async function () {
    if (window.ccmbSb) return window.ccmbSb;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const [loaded, cfg] = await Promise.all([
        sdkReady(signal),
        initUrl && initKey ? { url: initUrl, key: initKey }
          : fetch('/api/public-config', { cache: 'no-store', signal }).then(res => res.ok ? res.json() : null)
      ]);
      if (!loaded) return null;
      if (cfg && cfg.url && cfg.key) {
        return createClientIfValid(String(cfg.url).trim(), String(cfg.key).trim());
      }
    } catch {} finally {
      clearTimeout(timer);
      controller.abort();
    }
    return null;
  };
})();
