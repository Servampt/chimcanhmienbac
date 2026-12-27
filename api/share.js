// =========================================================
// Vercel Serverless Function: /api/share (rewritten from /share)
// Trả HTML tối giản có đầy đủ Open Graph & Twitter Card
// cho TỪNG tin đăng (ảnh thật của chim, tiêu đề, giá, Zalo Ms Phượng).
// CHỈ đọc tin công khai (APPROVED / RESERVED / SOLD) bằng ANON KEY.
// =========================================================

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatPriceVND(price, negotiable) {
  if (price === null || price === undefined || price === '' || Number(price) === 0) {
    return negotiable ? 'Thương lượng' : 'Liên hệ';
  }
  return `${Number(price).toLocaleString('vi-VN')} đ`;
}

function isValidIdOrCode(raw) {
  if (!raw || raw.length > 64) return false;
  return /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(raw)
    || /^[A-Za-z0-9_-]{3,32}$/.test(raw);
}

function isUuid(raw) {
  return /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(raw);
}

function safePublicUrl(u, fallback) {
  const s = String(u || '').trim();
  if (/^https?:\/\//i.test(s)) return s;
  return fallback;
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).send('Method Not Allowed');
  }

  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'chimcanhmienbac.vercel.app').replace(/[^A-Za-z0-9.:-]/g, '');
  const proto = String(req.headers['x-forwarded-proto'] || 'https').replace(/[^a-z]/g, '') || 'https';
  const origin = `${proto}://${host}`;
  const fallbackImage = `${origin}/assets/og-cover.png`;

  const rawId = String(req.query?.id || '').trim();
  let listing = null;

  if (isValidIdOrCode(rawId)) {
    const supabaseUrl = String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
    const anonKey = String(process.env.SUPABASE_ANON_KEY || '').trim();
    if (supabaseUrl && anonKey) {
      try {
        const filterCol = isUuid(rawId) ? 'id' : 'code';
        const qUrl = `${supabaseUrl}/rest/v1/listings?${filterCol}=eq.${encodeURIComponent(rawId)}&status=in.(APPROVED,RESERVED,SOLD)&select=id,code,title,price,price_negotiable,status,province,district,images,species(name),accessory_categories(name)&limit=1`;
        const resp = await fetch(qUrl, {
          headers: {
            apikey: anonKey,
            Authorization: `Bearer ${anonKey}`
          }
        });
        if (resp.ok) {
          const rows = await resp.json();
          if (Array.isArray(rows) && rows[0]) listing = rows[0];
        }
      } catch {
        listing = null;
      }
    }
  }

  const statusSuffix = listing?.status === 'RESERVED'
    ? ' [Đã cọc]'
    : listing?.status === 'SOLD'
      ? ' [Đã bán]'
      : '';

  const ogTitle = listing
    ? `${listing.title}${statusSuffix} — ${formatPriceVND(listing.price, listing.price_negotiable)}`
    : 'chimcanhmienbac — Chim Cảnh Miền Bắc';

  const spName = listing?.species?.name || listing?.accessory_categories?.name || '';
  const locStr = listing ? [listing.district, listing.province].filter(Boolean).join(', ') : 'Hà Nội & Miền Bắc';
  const ogDesc = listing
    ? [spName, locStr, 'Liên hệ Zalo Ms Phượng: 0985290542'].filter(Boolean).join(' • ')
    : 'Chợ mua bán & giao lưu chim cảnh, phụ kiện tại Hà Nội và Miền Bắc. Liên hệ Zalo Ms Phượng: 0985290542.';

  const firstImg = Array.isArray(listing?.images) ? listing.images[0] : '';
  const ogImage = safePublicUrl(firstImg, fallbackImage);
  const targetPath = listing ? `/#/tin/${encodeURIComponent(listing.id)}` : '/#/';
  const targetUrl = `${origin}${targetPath}`;
  const shareUrl = listing ? `${origin}/share?id=${encodeURIComponent(listing.id)}` : `${origin}/`;

  const availMap = {
    APPROVED: 'https://schema.org/InStock',
    RESERVED: 'https://schema.org/LimitedAvailability',
    SOLD: 'https://schema.org/OutOfStock'
  };
  const jsonLd = listing ? JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: listing.title,
    description: ogDesc,
    image: [ogImage],
    sku: listing.code || listing.id,
    brand: { '@type': 'Brand', name: 'chimcanhmienbac' },
    offers: {
      '@type': 'Offer',
      url: shareUrl,
      priceCurrency: 'VND',
      price: listing.price && Number(listing.price) > 0 ? Number(listing.price) : undefined,
      availability: availMap[listing.status] || 'https://schema.org/InStock',
      seller: { '@type': 'Person', name: 'Ms Phượng', telephone: '0985290542' }
    }
  }).replace(/</g, '\\u003c') : '';

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=300');

  return res.status(200).send(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escHtml(ogTitle)}</title>
  <meta name="description" content="${escHtml(ogDesc)}" />
  <meta property="og:type" content="website" />
  <meta property="og:locale" content="vi_VN" />
  <meta property="og:url" content="${escHtml(shareUrl)}" />
  <meta property="og:title" content="${escHtml(ogTitle)}" />
  <meta property="og:description" content="${escHtml(ogDesc)}" />
  <meta property="og:image" content="${escHtml(ogImage)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escHtml(ogTitle)}" />
  <meta name="twitter:description" content="${escHtml(ogDesc)}" />
  <meta name="twitter:image" content="${escHtml(ogImage)}" />
  <meta http-equiv="refresh" content="0;url=${escHtml(targetPath)}" />
  ${jsonLd ? `<script type="application/ld+json">${jsonLd}</script>` : ''}
</head>
<body style="font-family:system-ui,-apple-system,sans-serif;background:#f6f7f4;color:#18211c;display:grid;place-items:center;min-height:100vh;margin:0;padding:20px;text-align:center;">
  <main style="max-width:460px;background:#fff;border:1px solid #e2e7e0;border-radius:16px;padding:24px;box-shadow:0 8px 24px rgba(0,0,0,.06);">
    <h1 style="font-size:1.15rem;margin:0 0 8px;color:#1a4f35;">${escHtml(ogTitle)}</h1>
    <p style="font-size:0.9rem;color:#4f5e56;margin:0 0 16px;">${escHtml(ogDesc)}</p>
    <a href="${escHtml(targetPath)}" style="display:inline-block;background:#1a4f35;color:#fff;text-decoration:none;font-weight:700;padding:10px 18px;border-radius:10px;">Mở xem tin ngay</a>
  </main>
  <script>window.location.replace(${JSON.stringify(targetUrl)});</script>
</body>
</html>`);
}
