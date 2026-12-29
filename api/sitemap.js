// =========================================================
// chimcanhmienbac — Dynamic Sitemap for Google Search
// Endpoint: GET /sitemap.xml (rewritten via vercel.json)
// Trả XML gồm trang chủ, chuyên mục sạch và tối đa 500 tin
// đang APPROVED / RESERVED và các bài cẩm nang đã xuất bản.
// =========================================================

const { origin, validGuideSlug, isUuid, readPublic, publicSettings, rateLimit } = require('./_public.js');
const limited = rateLimit(30);

function escXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function formatLastmod(iso) {
  if (typeof iso !== 'string') return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function buildXml(urls) {
  const body = urls.map((u) => {
    const lines = [`    <loc>${escXml(u.loc)}</loc>`];
    if (u.lastmod) lines.push(`    <lastmod>${escXml(u.lastmod)}</lastmod>`);
    if (u.changefreq) lines.push(`    <changefreq>${escXml(u.changefreq)}</changefreq>`);
    if (u.priority) lines.push(`    <priority>${escXml(u.priority)}</priority>`);
    return `  <url>\n${lines.join('\n')}\n  </url>`;
  }).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).send('Method Not Allowed');
  }
  if (limited(req, res)) return;
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  if (req.method === 'HEAD') return res.status(200).end();
  const today = new Date().toISOString().slice(0, 10);

  const staticUrls = [
    { loc: `${origin}/`, lastmod: today, changefreq: 'daily', priority: '1.0' },
    { loc: `${origin}/#/phu-kien`, lastmod: today, changefreq: 'daily', priority: '0.8' },
    { loc: `${origin}/#/lien-he`, lastmod: today, changefreq: 'monthly', priority: '0.6' }
  ];

  const [listings, guides] = await Promise.all([
    readPublic('listings?select=id,status,updated_at,created_at&status=in.(APPROVED,RESERVED)&order=created_at.desc&limit=500'),
    guideUrls()
  ]);
  const listingUrls = listings.rows
    .filter(row => isUuid(row?.id) && ['APPROVED', 'RESERVED'].includes(row.status))
    .map(row => ({
      loc: `${origin}/share?id=${row.id}`,
      lastmod: formatLastmod(row.updated_at || row.created_at) || today,
      changefreq: 'weekly', priority: '0.7'
    }));

  return res.status(200).send(buildXml([...staticUrls, ...listingUrls, ...guides]));
};

async function guideUrls() {
  if (!(await publicSettings()).ready) return [];
  const urls = [];
  // Respect the 50,000-URL sitemap limit and Supabase's server-side page cap.
  let offset = 0;
  // Bound work even when upstream returns only a few rows per page.
  for (let page = 0; page < 50 && offset < 49497; page++) {
    const { rows, count } = await readPublic(`care_guides?select=slug,is_published,updated_at,created_at&is_published=eq.true&order=slug.asc&limit=1000&offset=${offset}`, true);
    for (const row of rows) {
      if (row?.is_published !== true || !validGuideSlug(row.slug)) continue;
      urls.push({
        loc: `${origin}/share?guide=${row.slug}`,
        lastmod: formatLastmod(row.updated_at || row.created_at),
        changefreq: 'monthly', priority: '0.8'
      });
    }
    offset += rows.length;
    if (!rows.length || offset >= count) break;
  }
  return urls.slice(0, 49497);
}
