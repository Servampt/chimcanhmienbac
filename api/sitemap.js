// =========================================================
// chimcanhmienbac — Dynamic Sitemap for Google Search
// Endpoint: GET /sitemap.xml (rewritten via vercel.json)
// Trả XML gồm trang chủ, chuyên mục sạch và tối đa 500 tin
// đang APPROVED / RESERVED dạng /share?id=<id>.
// =========================================================

function escXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getOrigin(req) {
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'chimcanhmienbac.vercel.app').split(',')[0].trim();
  return `${proto}://${host}`;
}

function formatLastmod(iso) {
  if (!iso) return '';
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
  const origin = getOrigin(req);
  const today = new Date().toISOString().slice(0, 10);

  const staticUrls = [
    { loc: `${origin}/`, lastmod: today, changefreq: 'daily', priority: '1.0' },
    { loc: `${origin}/#/phu-kien`, lastmod: today, changefreq: 'daily', priority: '0.8' },
    { loc: `${origin}/#/lien-he`, lastmod: today, changefreq: 'monthly', priority: '0.6' }
  ];

  const supaUrl = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

  let listingUrls = [];
  if (supaUrl && anonKey) {
    try {
      const apiUrl = `${supaUrl}/rest/v1/listings?select=id,updated_at,created_at&status=in.(APPROVED,RESERVED)&order=created_at.desc&limit=500`;
      const resp = await fetch(apiUrl, {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
          Accept: 'application/json'
        }
      });
      if (resp.ok) {
        const rows = await resp.json();
        if (Array.isArray(rows)) {
          listingUrls = rows
            .filter((r) => r && /^[0-9a-f-]{36}$/i.test(String(r.id)))
            .map((r) => ({
              loc: `${origin}/share?id=${encodeURIComponent(String(r.id))}`,
              lastmod: formatLastmod(r.updated_at || r.created_at) || today,
              changefreq: 'weekly',
              priority: '0.7'
            }));
        }
      }
    } catch (_) {
      // Fallback im lặng về XML tĩnh cơ bản
    }
  }

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
  return res.status(200).send(buildXml([...staticUrls, ...listingUrls]));
};
