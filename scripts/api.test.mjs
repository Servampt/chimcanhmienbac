// Standalone, offline: node scripts/api.test.mjs. Pass jsqr via NODE_PATH for QR round-trips.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import admin from '../api/admin.js';
import syncYoutube from '../api/sync-youtube.js';
const channelId = 'UC' + 'aB_9-'.repeat(4) + 'YZ';
import config from '../api/public-config.js';
import share from '../api/share.js';
import sitemap from '../api/sitemap.js';
import shared from '../api/_public.js';

const origin = 'https://chimcanhmienbac.vercel.app';
const base = 'https://project.invalid';
const anon = 'sb_publishable_offline';
const service = 'offline-private-marker';
const id = 'aaaaaaaa-0000-4000-8000-000000000001';
const other = 'bbbbbbbb-0000-4000-8000-000000000002';
const slug = 'cham-chao-mao-mua-lanh-mien-bac';
const attack = `"'><img src=x onerror=alert(1)></script><script>alert(1)</script>&\u2028\u2029`;
const unsafe = ['javascript:alert(1)', 'jav\tascript:alert(1)', 'vbscript:msgbox(1)', 'data:text/html,x', 'data:image/svg+xml,x', '//example.invalid', '/\\example.invalid', 'https://user@example.invalid/'];
const calls = [];
const json = (data, total) => Response.json(data, { headers: total == null ? {} : { 'Content-Range': `0-${data.length - 1}/${total}` } });
let upstream;
let checked = 0;

async function invoke(handler, options = {}, expected = 200) {
  calls.length = 0;
  const res = {
    headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    status(code) { this.code = code; return this; },
    send(body) { this.body = body; }, json(body) { this.body = body; }, end() {}
  };
  const headers = { host: 'spoof.invalid', 'x-forwarded-host': 'spoof.invalid', ...options.headers };
  await handler({ method: 'GET', ...options, headers }, res);
  assert.equal(res.code, expected, JSON.stringify(res.body)?.slice(0, 140));
  assert.doesNotMatch(JSON.stringify(res), /spoof\.invalid|offline-private-marker|SUPABASE_|Error:|stack trace/);
  const privileged = handler === admin || handler === syncYoutube;
  for (const { url, init } of calls) {
    assert.equal(init.redirect, 'error');
    assert.ok(init.signal instanceof AbortSignal);
    if (handler === syncYoutube && url.origin !== base) {
      assert.equal(url.href, `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`);
      assert.equal(init.headers, undefined);
      continue;
    }
    assert.equal(url.origin, base);
    assert.equal(init.headers.apikey, privileged ? service : anon);
    if (!privileged) assert.equal(init.headers.Authorization, undefined);
  }
  if (privileged || handler === share || handler === sitemap) assert.match(res.headers['cache-control'], /no-store/);
  if (handler === share && expected === 200 && res.body) {
    const redirect = res.body.match(/http-equiv="refresh" content="0;url=([^"]+)"/)[1];
    assert.equal(new URL(redirect, origin).origin, origin);
    assert.doesNotMatch(res.body, /<script>/i);
    assert.match(res.body, /http-equiv="refresh" content="0;url=\/#\//);
    assert.doesNotMatch(res.body, /<img|<script>alert|javascript:|vbscript:|data:image/i);
  }
  checked++;
  return res;
}

const preview = query => invoke(share, { query });
const ld = html => JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
function checkBreadcrumb(html, query, name) {
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)];
  const trail = JSON.parse(blocks.at(-1)[1]);
  assert.equal(trail['@type'], 'BreadcrumbList');
  assert.deepEqual(trail.itemListElement, [
    { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: `${origin}/` },
    { '@type': 'ListItem', position: 2, name, item: `${origin}/share?${query}` }
  ]);
}
const noindex = res => {
  assert.equal(res.headers['x-robots-tag'], 'noindex');
  assert.doesNotMatch(res.body, /application\/ld\+json|nonpublic/);
};

async function publicTests() {
  for (const value of unsafe) assert.equal(shared.publicUrl(value), '');
  assert.equal(shared.publicUrl('/assets/atelier.webp'), `${origin}/assets/atelier.webp`);
  assert.deepEqual((await invoke(config)).body, { url: base, key: anon, configured: true });
  const legacy = role => `header.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.offline`;
  for (const key of [service, 'sb_secret_offline', legacy('service_role'), legacy('authenticated'), 'bad.key.data']) {
    process.env.SUPABASE_ANON_KEY = key;
    assert.deepEqual((await invoke(config)).body, { url: '', key: '', configured: false });
    noindex(await preview({ id }));
    assert.equal(calls.length, 0);
  }
  process.env.SUPABASE_ANON_KEY = legacy('anon');
  assert.equal((await invoke(config)).body.configured, true);
  process.env.SUPABASE_ANON_KEY = anon;
  for (const url of ['https://x@y.invalid', `${base}?x=1`, 'http://unsafe.invalid']) {
    process.env.SUPABASE_URL = url;
    assert.equal((await invoke(config)).body.configured, false);
  }
  process.env.SUPABASE_URL = base;
  for (const handler of [config, share, sitemap, admin]) {
    await invoke(handler, { method: 'DELETE' }, 405);
    assert.equal(calls.length, 0);
  }
  for (const query of [{ id: ['x', 'y'] }, { id, guide: slug }, { id: attack }, { guide: '../bad' }, { guide: '' }, { species: '//spoof.invalid' }, { species: 'x'.repeat(65) }]) {
    noindex(await preview(query));
    assert.equal(calls.length, 0);
  }

  const listing = { id, code: 'TEST-01', title: attack, price: 123, status: 'APPROVED', images: [...unsafe, '/pic.jpg?a=1&b=2'] };
  const species = { id: other, slug: 'chao-mao', name: attack, is_active: true };
  const guide = { slug, title: attack, summary: attack, cover_image: '/assets/test.svg', is_published: true, created_at: '2026-01-02T00:00:00Z' };
  let active = true, listings = [listing], guides = [guide];
  upstream = url => {
    switch (url.pathname) {
      case '/rest/v1/site_settings': return json([{ key: 'v3_flagship', value: active }, { key: 'contact', value: { hotline: 'invalid', contact_name: 'nonpublic' } }]);
      case '/rest/v1/listings': return json(listings, listings.length);
      case '/rest/v1/species': return json([species]);
      case '/rest/v1/care_guides': {
        const offset = Number(url.searchParams.get('offset'));
        return json(guides.slice(offset, offset + 1), guides.length);
      }
      default: throw Error('Unexpected endpoint');
    }
  };
  const product = (await preview({ id })).body;
  assert.match(product, /&lt;\/script&gt;/);
  assert.ok(product.includes(`href="/#/tin/${id}"`));
  checkBreadcrumb(product, `id=${id}`, attack);
  const data = ld(product);
  assert.equal(data['@type'], 'Product');
  assert.equal(data.name, attack);
  assert.deepEqual(data.image, [`${origin}/pic.jpg?a=1&b=2`]);
  assert.equal(data.offers.seller.telephone, '0985290542');
  assert.equal(data.offers.price, 123);
  assert.equal(data.offers.availability, 'https://schema.org/InStock');
  listing.status = 'RESERVED';
  assert.equal(ld((await preview({ id: listing.code })).body).offers.availability, 'https://schema.org/LimitedAvailability');
  listing.status = 'SOLD';
  assert.doesNotMatch((await preview({ id })).body, /application\/ld\+json/);
  noindex(await preview({ id: other }));
  const hidden = ['PENDING', 'HIDDEN', 'REJECTED'].map((status, i) => ({ id: other.slice(0, -1) + (i + 3), status, title: 'nonpublic', images: ['/nonpublic.jpg'] }));
  for (const item of hidden) {
    listings = [item];
    noindex(await preview({ id: item.id }));
  }
  listing.status = 'APPROVED';
  listings = [...hidden, listing];
  for (const key of [species.slug, species.id]) {
    const result = (await preview({ species: key })).body;
    assert.doesNotMatch(result, /nonpublic/);
    assert.match(result, /\(1 tin\)/);
    checkBreadcrumb(result, `species=${species.slug}`, attack);
    assert.ok(result.includes(`/#/?species=${other}`));
    assert.match(result, /pic\.jpg\?a=1&amp;b=2/);
    const params = calls.find(c => c.url.pathname.endsWith('/listings')).url.searchParams;
    assert.equal(params.get('status'), 'in.(APPROVED,RESERVED)');
    assert.ok(params.get('select').includes('status'));
  }
  species.is_active = false;
  noindex(await preview({ species: species.slug }));
  const guideHtml = (await preview({ guide: slug })).body;
  checkBreadcrumb(guideHtml, `guide=${slug}`, attack);
  const article = ld(guideHtml);
  assert.equal(article['@type'], 'Article');
  assert.equal(article.headline, attack);
  assert.equal(article.description, attack.trim());
  assert.deepEqual(article.image, [`${origin}/assets/guides/og/${slug}.png`]);
  assert.equal(article.datePublished, '2026-01-02T00:00:00.000Z');
  noindex(await preview({ guide: 'missing' }));
  guide.is_published = false;
  noindex(await preview({ guide: slug }));
  guide.is_published = true;
  guides = [guide, { ...guide, slug: 'nonpublic', is_published: false }, { ...guide, slug: attack }, { ...guide, slug: 'next-page' }];
  listings.push({ id: other, status: 'SOLD' }, { id: attack, status: 'APPROVED' });
  const xml = (await invoke(sitemap)).body;
  assert.match(xml, /<urlset xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9">/);
  assert.equal(xml.match(/<url>/g).length, 6);
  assert.ok(xml.includes(`/share?id=${id}</loc>`) && xml.includes(`/share?guide=${slug}</loc>`));
  assert.match(xml, /guide=next-page<\/loc>/);
  assert.doesNotMatch(xml, /nonpublic|<script|<img/);
  active = false;
  noindex(await preview({ guide: slug }));
  assert.doesNotMatch((await invoke(sitemap)).body, /guide=/);
  upstream = () => { throw Error(service); };
  noindex(await preview({ id }));
  assert.equal((await invoke(sitemap)).body.match(/<url>/g).length, 3);
  for (const handler of [sitemap, share]) assert.equal((await invoke(handler, { method: 'HEAD' })).body, undefined);
}

async function adminTests() {
  const headers = { authorization: 'Bearer offline.session.token' };
  const post = (body, code) => invoke(admin, { method: 'POST', headers, body }, code);
  const adminRow = { id, role: 'ADMIN', is_banned: false };
  const users = [{ id }, { id: other }];
  let profiles = [adminRow], authUser = { id, user_metadata: { role: 'ADMIN' } }, recipients = users.length;
  upstream = (url, init) => {
    if (url.pathname === '/auth/v1/user') return authUser ? json(authUser) : new Response(null, { status: 401 });
    if (url.pathname === '/rest/v1/notifications') return new Response(null, { status: 201 });
    if (url.pathname === '/rest/v1/profiles') {
      if (init.method === 'PATCH') return json([{ id: other }]);
      if (url.searchParams.has('id')) return json(profiles);
      return json(users, recipients);
    }
    throw Error('Unexpected endpoint');
  };
  for (const authorization of ['', 'no-bearer', 'Basic wrong', 'Bearer two words', 'Bearer ' + 'a'.repeat(8193)]) {
    await invoke(admin, { headers: { authorization } }, 401);
    assert.equal(calls.length, 0);
  }
  for (const bad of [null, { id: 'malformed' }, { id, is_anonymous: true }]) {
    authUser = bad;
    await invoke(admin, { headers }, 401);
    assert.equal(calls.length, 1);
  }
  authUser = { id, user_metadata: { role: 'ADMIN' } };
  for (const rows of [[], [adminRow, adminRow], [{ ...adminRow, id: other }], [{ ...adminRow, role: 'USER' }], [{ ...adminRow, is_banned: true }], [{ id, role: 'ADMIN' }]]) {
    profiles = rows;
    await post({ action: 'SET_ROLE', userId: other, role: 'ADMIN' }, 403);
    assert.equal(calls.length, 2);
  }
  profiles = [adminRow];
  assert.deepEqual((await invoke(admin, { headers })).body.users, users);
  assert.equal(calls[0].init.headers.Authorization, headers.authorization);
  assert.equal(calls[1].url.searchParams.get('id'), `eq.${id}`);
  assert.ok(calls.slice(1).every(c => c.init.headers.Authorization === `Bearer ${service}`));
  const notification = { action: 'SEND_NOTIFICATION', title: 'Offline', userId: other, link: '#/cam-nang' };
  for (const body of [null, [], { action: 'UNKNOWN', userId: other }, { action: 'SET_ROLE', userId: id.toUpperCase(), role: 'USER' },
    { action: 'SET_BANNED', userId: id.toUpperCase(), isBanned: true }, { action: 'SET_ROLE', userId: other, role: 'invalid' },
    { action: 'SET_ROLE', userId: 'bad', role: 'USER' }, { action: 'SET_BANNED', userId: other, isBanned: 'false' },
    { action: 'SET_VERIFIED', userId: other, isVerified: 1 }, { ...notification, broadcast: 'false' }, { ...notification, broadcast: true },
    { ...notification, title: {} }, { ...notification, body: [] }, { ...notification, userId: '' },
    ...[...unsafe, 'a'.repeat(201), {}].map(link => ({ ...notification, link }))]) {
    await post(body, 400);
    assert.equal(calls.length, 2);
  }
  for (const [input, patch] of [
    [{ action: 'SET_ROLE', role: 'USER' }, { role: 'USER' }],
    [{ action: 'SET_BANNED', isBanned: false }, { is_banned: false }],
    [{ action: 'SET_VERIFIED', isVerified: true }, { is_verified_seller: true }]
  ]) {
    assert.deepEqual((await post({ ...input, userId: other, injected: true })).body, { ok: true, ...patch });
    assert.equal(calls.at(-1).init.method, 'PATCH');
    assert.deepEqual(JSON.parse(calls.at(-1).init.body), patch);
  }
  assert.equal((await post(notification)).body.sent, 1);
  assert.deepEqual(JSON.parse(calls.at(-1).init.body).map(u => u.user_id), [other]);
  const broadcast = { action: notification.action, title: 'Offline', broadcast: true };
  assert.equal((await post(broadcast)).body.sent, 2);
  recipients++;
  await post(broadcast, 502);
  assert.ok(calls.every(c => !c.init.method));
  upstream = () => { throw Error(service); };
  await invoke(admin, { headers }, 502);
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  await invoke(admin, { headers }, 500);
  assert.equal(calls.length, 0);
  const ip = { 'x-vercel-forwarded-for': '192.0.2.1' };
  for (let i = 0; i < 60; i++) await invoke(admin, { headers: { ...ip, 'x-forwarded-for': `192.0.2.${i}` } }, 401);
  const limited = await invoke(admin, { headers: ip }, 429);
  assert.ok(Number(limited.headers['retry-after']) > 0);
  await invoke(admin, { headers: { 'x-vercel-forwarded-for': '192.0.2.2' } }, 401);
}

async function youtubeTests() {
  const headers = { authorization: 'Bearer offline-user' };
  const sync = (value, status = 200) => invoke(syncYoutube, { method: 'POST', headers, body: { channelId: value } }, status);
  let profile = { id, role: 'USER', is_banned: false };
  let feed = '<feed></feed>';
  upstream = url => {
    if (url.pathname === '/auth/v1/user') return json({ id, user_metadata: { role: 'ADMIN' } });
    if (url.pathname === '/rest/v1/profiles') return json([profile]);
    return new Response(feed);
  };
  await invoke(syncYoutube, {}, 401);
  assert.equal(calls.length, 0);
  await sync(channelId, 403);
  assert.equal(calls.length, 2);
  profile = { ...profile, role: 'ADMIN', is_banned: true };
  await sync(channelId, 403);
  assert.equal(calls.length, 2);
  profile.is_banned = false;
  await invoke(syncYoutube, { headers }, 405);
  for (const bad of [null, [channelId], 'https://example.invalid/', channelId + '&extra=x', channelId + '\n', channelId.slice(1), 'UC../' + 'a'.repeat(19)]) {
    await sync(bad, 400);
    assert.equal(calls.length, 2);
  }
  assert.deepEqual((await sync(channelId)).body.videos, []);
  const entry = day => `<entry><yt:videoId>abc_1234-${day}</yt:videoId><title>[ma-tin] Hót &amp; &#x1F426; &lt;b&gt;</title>
    <published>2026-01-${day}T12:00:00+07:00</published><media:group><media:title>ignore</media:title><media:thumbnail url="https://example.invalid/"/></media:group></entry>`;
  feed = `<?xml version="1.0" encoding="UTF-8"?><feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/"><title>Channel</title>
    ${Array.from({ length: 16 }, (_, i) => entry(String(i + 1).padStart(2, '0'))).join('')}
    ${entry('17').replace('abc_1234-17', '../invalid!')}${entry('16')}</feed>`;
  const { videos } = (await sync(channelId)).body;
  assert.equal(videos.length, 15);
  assert.deepEqual(videos[0], { videoId: 'abc_1234-16', url: 'https://www.youtube.com/watch?v=abc_1234-16',
    thumbnail: 'https://i.ytimg.com/vi/abc_1234-16/hqdefault.jpg', title: '[ma-tin] Hót & 🐦 b', published: '2026-01-16T05:00:00.000Z', code: 'MA-TIN' });
  assert.equal(videos.at(-1).videoId, 'abc_1234-02');
  feed = `<feed><!-- ignore -->${entry('01').replace(/<title>.*?<\/title>/, '<title><![CDATA[Chào & bạn]]></title>')}</feed>`;
  const [plain] = (await sync(channelId)).body.videos;
  assert.equal(plain.title, 'Chào & bạn');
  assert.equal(plain.code, '');
  for (feed of ['', '<html>oops</html>', '<feed><entry></feed>', '<feed><entry></entry>', '<!DOCTYPE feed [<!ENTITY x SYSTEM "file:///example">]><feed></feed>', 'a'.repeat(1048577)]) {
    await sync(channelId, 502);
    assert.equal(calls.length, 3);
  }
  upstream = () => { throw Error(service); };
  await sync(channelId, 502);
  assert.equal(calls.length, 1);
}

function qrTests() {
  const require = createRequire(import.meta.url);
  let jsQR;
  try { jsQR = require('jsqr'); } catch (err) {
    if (err.code !== 'MODULE_NOT_FOUND') throw err;
    console.log('SKIP QR decode: optional jsqr not found on NODE_PATH.');
  }
  const window = {};
  runInNewContext(readFileSync(new URL('../js/features/qr.js', import.meta.url), 'utf8'), { window, TextEncoder });
  const links = [`${origin}/share?id=${id}`, `${origin}/share?species=chao-mao`, `${origin}/share?guide=${slug}`, 'https://zalo.me/0985290542'];
  for (const link of links) {
    const grid = window.CCMBQR.matrix(link);
    assert.ok(grid.length >= 21 && grid.every(row => row.length === grid.length));
    if (!jsQR) continue;
    const scale = 5, side = (grid.length + 8) * scale;
    const rgba = new Uint8ClampedArray(side * side * 4).fill(255);
    for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
      if (!grid[Math.floor(y / scale) - 4]?.[Math.floor(x / scale) - 4]) continue;
      const pixel = (y * side + x) * 4;
      rgba.fill(0, pixel, pixel + 3);
    }
    assert.equal(jsQR(rgba, side, side)?.data, link);
  }
  console.log(`OK QR: ${links.length} matrices${jsQR ? ' decoded' : ''}`);
}

const originalFetch = globalThis.fetch, originalEnv = process.env;
try {
  process.env = { VERCEL: '1', SUPABASE_URL: base, SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: service };
  globalThis.fetch = async (input, init) => {
    const url = new URL(input);
    calls.push({ url, init });
    return upstream(url, init);
  };
  await publicTests();
  await youtubeTests();
  await adminTests();
  console.log(`OK API: ${checked} offline requests (share, sitemap, public-config, admin, sync-youtube)`);
} finally {
  globalThis.fetch = originalFetch;
  process.env = originalEnv;
}
qrTests();
