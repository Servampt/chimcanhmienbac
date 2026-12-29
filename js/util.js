// Shared presentation rules: never treat HTML escaping as URL validation.
window.CCMBUtil = (() => {
  function safeUrl(value) {
    if (typeof value !== 'string') return '';
    const raw = value.trim();
    if (!raw || /[\x00-\x1f\x7f\\]/.test(raw) || raw.startsWith('//')) return '';
    // URL() repairs malformed HTTP URLs (e.g. https:foo or https:///host).
    if (/^https?:/i.test(raw) && !/^https?:\/\/[^/?#\s]/i.test(raw)) return '';
    try {
      const url = new URL(raw, location.href);
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return '';
      return url.href;
    } catch { return ''; }
  }

  function absoluteUrl(value) {
    return typeof value === 'string' && /^https?:\/\//i.test(value.trim()) ? safeUrl(value) : '';
  }

  function zaloUrl(contact) {
    const official = window.CCMB_DEFAULTS.contact.zalo_url;
    return contact?.zalo_url === official ? contact.zalo_url : official;
  }

  function image(value) {
    // Only raster images from legacy listings and locally created form previews.
    if (typeof value !== 'string') return '';
    if (/^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/]+=*$/i.test(value)) return value;
    if (value.startsWith(`blob:${location.origin}/`) && !/[\x00-\x20\x7f\\"'<>]/.test(value)) return value;
    return safeUrl(value);
  }

  function video(value) {
    const url = safeUrl(value);
    if (!url) return null;
    const { hostname, pathname, searchParams } = new URL(url);
    const host = hostname.replace(/^(www|m|music)\./, '');
    if (['youtube.com','youtube-nocookie.com','youtu.be'].includes(host)) {
      const id = host === 'youtu.be' ? pathname.slice(1).split('/')[0]
        : pathname === '/watch' ? searchParams.get('v') : pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1];
      return /^[\w-]{6,20}$/.test(id || '') ? { type: 'youtube', id, url } : null;
    }
    if (host === 'tiktok.com') {
      const id = pathname.match(/^\/(?:@[^/]+\/video|player\/v1|embed\/v2)\/(\d+)(?:\/|$)/)?.[1];
      return id ? { type: 'tiktok', id, url } : null;
    }
    return /\.(mp4|mov|webm)$/i.test(pathname) ? { type: 'file', url } : null;
  }

  function discount(row) {
    const price = Number(row.price), original = Number(row.original_price);
    if (!(price > 0 && original > price && Number.isFinite(original))) return 0;
    const rate = (original - price) * 100 / original;
    return Math.min(99.9, Math.max(0.1, Math.round(rate * 10) / 10));
  }
  function priceExtra(row) {
    const rate = discount(row);
    if (!rate) return '';
    const old = window.CCMBStore.formatVND(Number(row.original_price));
    return `<span class="price-extra tabular"><s>${old}</s><b>-${rate.toLocaleString('vi-VN')}%</b></span>`;
  }
  return Object.freeze({ safeUrl, absoluteUrl, zaloUrl, image, video, discount, priceExtra });
})();
