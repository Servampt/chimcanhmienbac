// GET /share?id=… | ?species=… | ?guide=… — public metadata and SPA redirect.
import shared from './_public.js';
const { origin, validGuideSlug, isUuid, publicUrl, readPublic, publicSettings } = shared;

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// HTML entities don't escape raw script text. Encode delimiters in the JSON itself.
function scriptJson(value) {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, c =>
    `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

function dateIso(value) {
  const time = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isFinite(time) ? new Date(time).toISOString() : undefined;
}

function queryText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

const GUIDE_OG_SLUGS = new Set([
  'cham-chao-mao-mua-lanh-mien-bac',
  'kinh-nghiem-chon-chao-mao-moc-do',
  'phan-biet-cu-gay-trong-mai-va-chon-giong',
  'che-do-cam-va-vao-lua-cho-chim-canh',
  'quy-trinh-nhan-chim-gui-xe-khach-an-toan',
  'goi-y-loai-chim-de-nuoi-cho-nguoi-moi'
]);

function isSvgUrl(u) {
  if (!u) return false;
  try { return /\.svg$/i.test(new URL(u, origin).pathname); } catch { return /\.svg(\?|#|$)/i.test(u); }
}

function resolveGuideOgImage(guide, fallbackImage) {
  const custom = publicUrl(guide?.cover_image);
  if (custom && !isSvgUrl(custom)) return custom;
  if (guide?.slug && GUIDE_OG_SLUGS.has(guide.slug)) {
    return `${origin}/assets/guides/og/${guide.slug}.png`;
  }
  return fallbackImage;
}

function firstImage(row) {
  if (!Array.isArray(row?.images)) return '';
  for (const image of row.images) {
    const url = publicUrl(image);
    if (url) return url;
  }
  return '';
}

async function getListing(id) {
  const column = isUuid(id) ? 'id' : 'code';
  if (column === 'code' && !/^[A-Za-z0-9_-]{3,32}$/.test(id)) return null;
  const { rows } = await readPublic(`listings?${column}=eq.${encodeURIComponent(id)}&status=in.(APPROVED,RESERVED,SOLD)&select=id,code,title,price,price_negotiable,status,province,district,images,species(name),accessory_categories(name)&limit=1`);
  const row = rows[0];
  return isUuid(row?.id) && ['APPROVED', 'RESERVED', 'SOLD'].includes(row.status) ? row : null;
}

async function getSpecies(key) {
  const column = isUuid(key) ? 'id' : 'slug';
  const { rows } = await readPublic(`species?${column}=eq.${encodeURIComponent(key)}&select=id,name,slug,image_url&limit=1`);
  const sp = rows[0];
  if (!sp?.id) return null;
  const listings = await readPublic(`listings?species_id=eq.${encodeURIComponent(sp.id)}&status=in.(APPROVED,RESERVED)&select=id,images&order=is_pinned.desc,created_at.desc&limit=12`, true);
  const coverImage = listings.rows.map(firstImage).find(Boolean) || publicUrl(sp.image_url);
  return { ...sp, count: listings.count, coverImage };
}

async function getGuide(slug, settings) {
  if (!validGuideSlug(slug) || !(await settings).ready) return null;
  const { rows } = await readPublic(`care_guides?slug=eq.${slug}&is_published=eq.true&select=slug,title,summary,cover_image,category,is_published,created_at,updated_at&limit=1`);
  const row = rows[0];
  return row?.is_published === true && row.slug === slug ? row : null;
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).send('Method Not Allowed');

  const rawId = queryText(req.query?.id);
  const rawSpecies = queryText(req.query?.species);
  const rawGuide = queryText(req.query?.guide);
  const isSpecies = !rawId && /^[A-Za-z0-9_-]{1,64}$/.test(rawSpecies);
  const isGuide = !rawId && !rawSpecies && Boolean(rawGuide);
  const settings = publicSettings();
  const listing = rawId ? await getListing(rawId) : null;
  const speciesInfo = isSpecies ? await getSpecies(rawSpecies) : null;
  const guide = isGuide ? await getGuide(rawGuide, settings) : null;
  const { contact } = await settings;
  const contactLabel = `Liên hệ Zalo ${contact.contact_name}: ${contact.hotline}`;
  const fallbackImage = `${origin}/assets/og-cover.png`;
  let ogTitle = 'chimcanhmienbac — Chim Cảnh Miền Bắc';
  let ogDesc = `Chợ mua bán & giao lưu chim cảnh, phụ kiện tại Hà Nội và Miền Bắc. ${contactLabel}.`;
  let ogImage = fallbackImage;
  let targetPath = '/#/';
  let shareUrl = `${origin}/`;
  let ctaLabel = 'Mở xem tin ngay';
  let jsonLd;

  if (listing) {
    const statusSuffix = listing.status === 'RESERVED' ? ' [Đã cọc]' : listing.status === 'SOLD' ? ' [Đã bán]' : '';
    const price = Number(listing.price);
    const priced = Number.isFinite(price) && price > 0;
    const label = priced ? `${price.toLocaleString('vi-VN')} đ` : listing.price_negotiable ? 'Thương lượng' : 'Liên hệ';
    ogTitle = `${listing.title}${statusSuffix} — ${label}`;
    const spName = listing.species?.name || listing.accessory_categories?.name || '';
    const locStr = [listing.district, listing.province].filter(Boolean).join(', ');
    ogDesc = [spName, locStr, contactLabel].filter(Boolean).join(' • ');
    const image = firstImage(listing);
    ogImage = image || fallbackImage;
    targetPath = `/#/tin/${listing.id}`;
    shareUrl = `${origin}/share?id=${listing.id}`;

    // Keep old SOLD links useful, but never advertise a sold bird as an offer.
    if (listing.status !== 'SOLD') {
      jsonLd = {
        '@context': 'https://schema.org', '@type': 'Product',
        name: listing.title, description: ogDesc,
        image: image ? [image] : undefined,
        sku: listing.code || listing.id,
        offers: {
          '@type': 'Offer', url: shareUrl,
          priceCurrency: priced ? 'VND' : undefined, price: priced ? price : undefined,
          availability: listing.status === 'RESERVED' ? 'https://schema.org/LimitedAvailability' : 'https://schema.org/InStock',
          seller: { '@type': 'Person', name: contact.contact_name, telephone: contact.hotline }
        }
      };
    }
  } else if (speciesInfo) {
    const countLabel = speciesInfo.count > 0 ? ` (${speciesInfo.count} tin)` : '';
    ogTitle = `${speciesInfo.name}${countLabel} — chimcanhmienbac`;
    ogDesc = speciesInfo.count > 0
      ? `Hiện có ${speciesInfo.count} tin ${speciesInfo.name} đang bán/đã cọc tại Hà Nội & Miền Bắc. ${contactLabel}.`
      : `Xem các tin ${speciesInfo.name} tuyển chọn tại Hà Nội & Miền Bắc. ${contactLabel}.`;
    ogImage = speciesInfo.coverImage || fallbackImage;
    targetPath = `/#/?species=${encodeURIComponent(speciesInfo.id)}`;
    shareUrl = `${origin}/share?species=${encodeURIComponent(speciesInfo.slug || speciesInfo.id)}`;
    ctaLabel = `Xem tin ${speciesInfo.name}`;
  } else if (isSpecies) {
    targetPath = `/#/?species=${encodeURIComponent(rawSpecies)}`;
    shareUrl = `${origin}/share?species=${encodeURIComponent(rawSpecies)}`;
    ctaLabel = 'Mở xem danh mục chim';
  } else if (guide) {
    ogTitle = `${guide.title} — chimcanhmienbac`;
    ogDesc = queryText(guide.summary) || `Cẩm nang nuôi chim • ${guide.title}`;
    const image = resolveGuideOgImage(guide, fallbackImage);
    ogImage = image;
    targetPath = `/#/cam-nang/${guide.slug}`;
    shareUrl = `${origin}/share?guide=${guide.slug}`;
    ctaLabel = 'Đọc bài viết';
    jsonLd = {
      '@context': 'https://schema.org', '@type': 'Article',
      url: shareUrl, mainEntityOfPage: shareUrl, inLanguage: 'vi-VN',
      headline: guide.title, description: ogDesc, articleSection: guide.category || undefined,
      image: [image],
      datePublished: dateIso(guide.created_at), dateModified: dateIso(guide.updated_at),
      publisher: { '@type': 'Organization', name: 'chimcanhmienbac' }
    };
  } else if (isGuide) {
    targetPath = '/#/cam-nang';
    ogTitle = 'Cẩm nang nuôi chim — chimcanhmienbac';
    ctaLabel = 'Xem cẩm nang';
    res.setHeader('X-Robots-Tag', 'noindex');
  }

  const targetUrl = `${origin}${targetPath}`;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', isGuide ? 'no-store' : 'public, s-maxage=120, stale-while-revalidate=300');

  return res.status(200).send(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escHtml(ogTitle)}</title>
  <meta name="description" content="${escHtml(ogDesc)}" />
  <link rel="canonical" href="${escHtml(shareUrl)}" />
  <meta property="og:type" content="${guide ? 'article' : 'website'}" />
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
  ${jsonLd ? `<script type="application/ld+json">${scriptJson(jsonLd)}</script>` : ''}
</head>
<body style="font-family:system-ui,-apple-system,sans-serif;background:#f6f7f4;color:#18211c;display:grid;place-items:center;min-height:100vh;margin:0;padding:20px;text-align:center;">
  <main style="max-width:460px;background:#fff;border:1px solid #e2e7e0;border-radius:16px;padding:24px;box-shadow:0 8px 24px rgba(0,0,0,.06);">
    <h1 style="font-size:1.15rem;margin:0 0 8px;color:#1a4f35;">${escHtml(ogTitle)}</h1>
    <p style="font-size:0.9rem;color:#4f5e56;margin:0 0 16px;">${escHtml(ogDesc)}</p>
    <a href="${escHtml(targetPath)}" style="display:inline-block;background:#1a4f35;color:#fff;text-decoration:none;font-weight:700;padding:10px 18px;border-radius:10px;">${escHtml(ctaLabel)}</a>
  </main>
  <script>window.location.replace(${scriptJson(targetUrl)});</script>
</body>
</html>`);
}
