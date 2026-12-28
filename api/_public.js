// Shared Vercel helper (not an endpoint). Never derive public links from Host / X-Forwarded-*.
const origin = 'https://chimcanhmienbac.vercel.app';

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
  const base = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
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

async function publicSettings() {
  const { rows } = await readPublic('site_settings?select=key,value&key=in.(v3_flagship,contact)');
  const contact = rows.find(row => row?.key === 'contact')?.value;
  // Match the storefront's approved identity even with stale or blank settings.
  const fallback = { contact_name: 'Ms Phượng', hotline: '0985290542' };
  return {
    ready: rows.some(row => row?.key === 'v3_flagship' && row.value === true),
    contact: contact?.contact_name === fallback.contact_name && contact.hotline === fallback.hotline ? contact : fallback
  };
}

module.exports = { origin, validGuideSlug, isUuid, publicUrl, readPublic, publicSettings };
