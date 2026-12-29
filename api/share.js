// GET /share?id=… | ?species=… | ?guide=… — public metadata and SPA redirect.
import shared from './_public.js';
const { origin, validGuideSlug, isUuid, publicUrl, readPublic, publicSettings } = shared;
const limited = shared.rateLimit(120);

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
  const { rows } = await readPublic(`listings?${column}=eq.${encodeURIComponent(id)}&status=in.(APPROVED,RESERVED,SOLD)&select=id,code,title,price,price_negotiable,status,province,district,images,species(name),accessory_categories(name)&limit=1`);
  const row = rows[0];
  if (!isUuid(row?.id) || !['APPROVED', 'RESERVED', 'SOLD'].includes(row.status)) return null;
  return row[column] === (column === 'id' ? id.toLowerCase() : id) ? row : null;
}

async function getSpecies(key) {
  const column = isUuid(key) ? 'id' : 'slug';
  const { rows } = await readPublic(`species?${column}=eq.${encodeURIComponent(key)}&is_active=eq.true&select=id,name,slug,image_url,is_active&limit=1`);
  const sp = rows[0];
  if (!isUuid(sp?.id) || sp.is_active !== true || sp[column] !== (column === 'id' ? key.toLowerCase() : key)) return null;
  const listings = await readPublic(`listings?species_id=eq.${encodeURIComponent(sp.id)}&status=in.(APPROVED,RESERVED)&select=id,images,status&order=is_pinned.desc,created_at.desc&limit=12`, true);
  const visible = listings.rows.filter(row => isUuid(row?.id) && ['APPROVED', 'RESERVED'].includes(row.status));
  const coverImage = visible.map(firstImage).find(Boolean) || publicUrl(sp.image_url);
  const count = visible.length === listings.rows.length ? listings.count : visible.length;
  return { ...sp, count, coverImage };
}

async function getGuide(slug, settings) {
  if (!(await settings).ready) return null;
  const { rows } = await readPublic(`care_guides?slug=eq.${slug}&is_published=eq.true&select=slug,title,summary,cover_image,category,is_published,created_at,updated_at&limit=1`);
  const row = rows[0];
  return row?.is_published === true && row.slug === slug ? row : null;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store'); // A previously public item may become hidden.
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).send('Method Not Allowed');
  }
  if (limited(req, res)) return;

  const query = req.query || {};
  const keys = ['id', 'species', 'guide'].filter(key => Object.hasOwn(query, key));
  const key = keys.length === 1 ? keys[0] : '';
  const value = key ? queryText(query[key]) : '';
  const rawId = key === 'id' && (isUuid(value) || /^[A-Za-z0-9_-]{3,32}$/.test(value)) ? value : '';
  const rawSpecies = key === 'species' && /^[A-Za-z0-9_-]{1,64}$/.test(value) ? value : '';
  const rawGuide = key === 'guide' && validGuideSlug(value) ? value : '';
  const settings = publicSettings(Boolean(rawId || rawSpecies || rawGuide));
  const listing = rawId ? await getListing(rawId) : null;
  const speciesInfo = rawSpecies ? await getSpecies(rawSpecies) : null;
  const guide = rawGuide ? await getGuide(rawGuide, settings) : null;
  if (keys.length && !listing && !speciesInfo && !guide) res.setHeader('X-Robots-Tag', 'noindex');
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
  } else if (rawSpecies) {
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
  } else if (key === 'guide') {
    targetPath = '/#/cam-nang';
    ogTitle = 'Cẩm nang nuôi chim — chimcanhmienbac';
    ctaLabel = 'Xem cẩm nang';
  }

  const pageName = jsonLd?.name || jsonLd?.headline || speciesInfo?.name;
  const breadcrumb = pageName && {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: `${origin}/` },
      { '@type': 'ListItem', position: 2, name: pageName, item: shareUrl }
    ]
  };

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (req.method === 'HEAD') return res.status(200).end();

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
  ${breadcrumb ? `<script type="application/ld+json">${scriptJson(breadcrumb)}</script>` : ''}
</head>
<body style="font-family:system-ui,-apple-system,sans-serif;background:#f6f7f4;color:#18211c;display:grid;place-items:center;min-height:100vh;margin:0;padding:20px;text-align:center;">
  <main style="max-width:460px;background:#fff;border:1px solid #e2e7e0;border-radius:16px;padding:24px;box-shadow:0 8px 24px rgba(0,0,0,.06);">
    <h1 style="font-size:1.15rem;margin:0 0 8px;color:#1a4f35;">${escHtml(ogTitle)}</h1>
    <p style="font-size:0.9rem;color:#4f5e56;margin:0 0 16px;">${escHtml(ogDesc)}</p>
    <a href="${escHtml(targetPath)}" style="display:inline-block;background:#1a4f35;color:#fff;text-decoration:none;font-weight:700;padding:10px 18px;border-radius:10px;">${escHtml(ctaLabel)}</a>
  </main>
</body>
</html>`);
}
