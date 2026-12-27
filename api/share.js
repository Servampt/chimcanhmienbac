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

function isValidSlugOrId(raw) {
  if (!raw || raw.length > 64) return false;
  return /^[A-Za-z0-9_-]{1,64}$/.test(raw);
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

  const supabaseUrl = String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const anonKey = String(process.env.SUPABASE_ANON_KEY || '').trim();
  const sbHeaders = anonKey ? { apikey: anonKey, Authorization: `Bearer ${anonKey}` } : null;

  const rawId = String(req.query?.id || '').trim();
  const rawSpecies = String(req.query?.species || '').trim();
  let listing = null;
  let speciesInfo = null;

  if (isValidIdOrCode(rawId) && supabaseUrl && sbHeaders) {
    try {
      const filterCol = isUuid(rawId) ? 'id' : 'code';
      const qUrl = `${supabaseUrl}/rest/v1/listings?${filterCol}=eq.${encodeURIComponent(rawId)}&status=in.(APPROVED,RESERVED,SOLD)&select=id,code,title,price,price_negotiable,status,province,district,images,species(name),accessory_categories(name)&limit=1`;
      const resp = await fetch(qUrl, { headers: sbHeaders });
      if (resp.ok) {
        const rows = await resp.json();
        if (Array.isArray(rows) && rows[0]) listing = rows[0];
      }
    } catch {
      listing = null;
    }
  } else if (!rawId && isValidSlugOrId(rawSpecies) && supabaseUrl && sbHeaders) {
    try {
      const spCol = isUuid(rawSpecies) ? 'id' : 'slug';
      const spUrl = `${supabaseUrl}/rest/v1/species?${spCol}=eq.${encodeURIComponent(rawSpecies)}&select=id,name,slug,image_url&limit=1`;
      const spResp = await fetch(spUrl, { headers: sbHeaders });
      if (spResp.ok) {
        const spRows = await spResp.json();
        if (Array.isArray(spRows) && spRows[0]) {
          const sp = spRows[0];
          let count = 0;
          let coverImage = '';
          const lstUrl = `${supabaseUrl}/rest/v1/listings?species_id=eq.${encodeURIComponent(sp.id)}&status=in.(APPROVED,RESERVED)&select=id,images&order=is_pinned.desc,created_at.desc&limit=12`;
          const lstResp = await fetch(lstUrl, {
            headers: { ...sbHeaders, Prefer: 'count=exact' }
          });
          if (lstResp.ok) {
            const range = String(lstResp.headers.get('content-range') || '');
            const totalMatch = range.match(/\/(\d+)$/);
            const lstRows = await lstResp.json();
            if (Array.isArray(lstRows)) {
              count = totalMatch ? Number(totalMatch[1]) : lstRows.length;
              for (const row of lstRows) {
                const candidate = Array.isArray(row?.images) ? row.images[0] : '';
                if (/^https?:\/\//i.test(String(candidate || '').trim())) {
                  coverImage = String(candidate).trim();
                  break;
                }
              }
            }
          }
          speciesInfo = { ...sp, count, coverImage };
        }
      }
    } catch {
      speciesInfo = null;
    }
  }

  let ogTitle = 'chimcanhmienbac — Chim Cảnh Miền Bắc';
  let ogDesc = 'Chợ mua bán & giao lưu chim cảnh, phụ kiện tại Hà Nội và Miền Bắc. Liên hệ Zalo Ms Phượng: 0985290542.';
  let ogImage = fallbackImage;
  let targetPath = '/#/';
  let shareUrl = `${origin}/`;
  let ctaLabel = 'Mở xem tin ngay';
  let jsonLd = '';

  if (listing) {
    const statusSuffix = listing.status === 'RESERVED'
      ? ' [Đã cọc]'
      : listing.status === 'SOLD'
        ? ' [Đã bán]'
        : '';
    ogTitle = `${listing.title}${statusSuffix} — ${formatPriceVND(listing.price, listing.price_negotiable)}`;
    const spName = listing.species?.name || listing.accessory_categories?.name || '';
    const locStr = [listing.district, listing.province].filter(Boolean).join(', ');
    ogDesc = [spName, locStr, 'Liên hệ Zalo Ms Phượng: 0985290542'].filter(Boolean).join(' • ');
    const firstImg = Array.isArray(listing.images) ? listing.images[0] : '';
    ogImage = safePublicUrl(firstImg, fallbackImage);
    targetPath = `/#/tin/${encodeURIComponent(listing.id)}`;
    shareUrl = `${origin}/share?id=${encodeURIComponent(listing.id)}`;

    const availMap = {
      APPROVED: 'https://schema.org/InStock',
      RESERVED: 'https://schema.org/LimitedAvailability',
      SOLD: 'https://schema.org/OutOfStock'
    };
    jsonLd = JSON.stringify({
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
    }).replace(/</g, '\\u003c');
  } else if (speciesInfo) {
    const countLabel = speciesInfo.count > 0 ? ` (${speciesInfo.count} tin)` : '';
    ogTitle = `${speciesInfo.name}${countLabel} — chimcanhmienbac`;
    ogDesc = speciesInfo.count > 0
      ? `Hiện có ${speciesInfo.count} tin ${speciesInfo.name} đang bán/đã cọc tại Hà Nội & Miền Bắc. Liên hệ Zalo Ms Phượng: 0985290542.`
      : `Xem các tin ${speciesInfo.name} tuyển chọn tại Hà Nội & Miền Bắc. Liên hệ Zalo Ms Phượng: 0985290542.`;
    ogImage = safePublicUrl(speciesInfo.coverImage || speciesInfo.image_url, fallbackImage);
    targetPath = `/#/?species=${encodeURIComponent(speciesInfo.id)}`;
    shareUrl = `${origin}/share?species=${encodeURIComponent(speciesInfo.slug || speciesInfo.id)}`;
    ctaLabel = `Xem tin ${speciesInfo.name}`;
  } else if (!rawId && isValidSlugOrId(rawSpecies)) {
    targetPath = `/#/?species=${encodeURIComponent(rawSpecies)}`;
    shareUrl = `${origin}/share?species=${encodeURIComponent(rawSpecies)}`;
    ctaLabel = 'Mở xem danh mục chim';
  }

  const targetUrl = `${origin}${targetPath}`;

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
    <a href="${escHtml(targetPath)}" style="display:inline-block;background:#1a4f35;color:#fff;text-decoration:none;font-weight:700;padding:10px 18px;border-radius:10px;">${escHtml(ctaLabel)}</a>
  </main>
  <script>window.location.replace(${JSON.stringify(targetUrl)});</script>
</body>
</html>`);
}
