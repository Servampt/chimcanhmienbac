// Shared Vercel helper (not an endpoint). Never derive public links from Host / X-Forwarded-*.
const { isIP } = require('node:net');
const origin = 'https://chimcanhmienbac.vercel.app';

// Best effort per warm function, not a distributed quota. Don't trust client X-Forwarded-For.
function rateLimit(limit) {
  const hits = new Map();
  let reset = 0;
  return (req, res) => {
    const ip = process.env.VERCEL === '1' ? req.headers?.['x-vercel-forwarded-for'] : req.socket?.remoteAddress;
    if (typeof ip !== 'string' || !isIP(ip)) return false;
    const now = Date.now();
    if (now >= reset) {
      hits.clear();
      reset = now + 60000;
    }
    if (!hits.has(ip) && hits.size >= 4096) hits.delete(hits.keys().next().value);
    const count = (hits.get(ip) || 0) + 1;
    hits.set(ip, count);
    if (count <= limit) return false;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Retry-After', String(Math.ceil((reset - now) / 1000)));
    res.status(429).json({ error: 'Quá nhiều yêu cầu. Vui lòng thử lại sau.' });
    return true;
  };
}

function projectOrigin(value) {
  try {
    const url = new URL(value);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return '';
    if (url.username || url.password || url.search || url.hash || !/^\/+$/u.test(url.pathname)) return '';
    return url.origin;
  } catch { return ''; }
}

// Decode only to prevent accidental key disclosure, never to authenticate users.
function isPublicKey(key) {
  if (/^sb_publishable_[\w-]+$/.test(key)) return true;
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(key)) return false;
  try {
    const claims = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString('utf8'));
    return claims?.role === 'anon' && !claims.sub;
  } catch { return false; }
}

function publicConfig() {
  const url = projectOrigin(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL);
  const key = (process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
  return url && isPublicKey(key) ? { url, key, configured: true } : { url: '', key: '', configured: false };
}

function validGuideSlug(value) {
  return typeof value === 'string' && value.length <= 200 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

function isUuid(value) {
  return typeof value === 'string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value);
}

// Return an absolute HTTP(S) URL for metadata, or '' for unsafe input.
function publicUrl(value) {
  if (typeof value !== 'string') return '';
  const s = value.trim();
  if (!s || /[\x00-\x1f\x7f\\<>"']/.test(s) || s.startsWith('//')) return '';
  const absolute = /^https?:\/\/[^\s/?#]/i.test(s);
  if (!absolute && /^[^/?#]*:/.test(s)) return '';
  try {
    const url = new URL(s, origin);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return '';
    return absolute || url.origin === origin ? url.href : '';
  } catch {
    return '';
  }
}

// Anonymous reads only. Failure of one optional dataset must not hide other public pages.
async function readPublic(path, exactCount = false) {
  const { url: base, key } = publicConfig();
  const empty = { rows: [], count: 0 };
  if (!base || !key) return empty;
  const headers = { apikey: key, Accept: 'application/json' };
  if (!key.startsWith('sb_publishable_')) headers.Authorization = `Bearer ${key}`;
  if (exactCount) headers.Prefer = 'count=exact';
  try {
    const resp = await fetch(`${base}/rest/v1/${path}`, {
      headers, redirect: 'error', signal: AbortSignal.timeout(4500)
    });
    if (!resp.ok) return empty;
    const rows = await resp.json();
    if (!Array.isArray(rows)) return empty;
    const total = exactCount && resp.headers?.get('content-range')?.match(/\/(\d+)$/);
    return { rows, count: total ? Number(total[1]) : rows.length };
  } catch {
    return empty;
  }
}

async function publicSettings(load = true) {
  const { rows } = load ? await readPublic('site_settings?select=key,value&key=in.(v3_flagship,contact)') : { rows: [] };
  const contact = rows.find(row => row?.key === 'contact')?.value;
  // Match the storefront's approved identity even with stale or blank settings.
  const fallback = { contact_name: 'Ms Phượng', hotline: '0985290542' };
  return {
    ready: rows.some(row => row?.key === 'v3_flagship' && row.value === true),
    contact: contact?.contact_name === fallback.contact_name && contact.hotline === fallback.hotline ? contact : fallback
  };
}

module.exports = { origin, validGuideSlug, isUuid, publicUrl, readPublic, publicSettings, publicConfig, projectOrigin, rateLimit };
