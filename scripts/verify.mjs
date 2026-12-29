import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const read = file => readFileSync(file, 'utf8');
const git = (...args) => execFileSync('git',args,{encoding:'utf8'}).split('\0').filter(Boolean);
const files = git('ls-files','--cached','--others','--exclude-standard','-z').filter(existsSync);
const staged = git('diff','--cached','--name-only','-z');
const forbidden = /(^|\/)\.env(?:$|\.)|^supabase\/schema_chimcanhmienbac\.sql$/;
assert(!staged.some(f=>forbidden.test(f)), 'Protected file staged');
const scripts = files.filter(f=>/\.[cm]?js$/.test(f));
for(const f of scripts) execFileSync(process.execPath,['--check',f],{stdio:'inherit'});
const secrets = /(?:sb_secret_|gh[pousr]_|github_pat_|AKIA)[a-zA-Z0-9_-]{16,}|eyJ[\w-]{8,}\.[\w-]{10,}\.[\w-]{12,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|(?:SERVICE_ROLE_KEY|API_SECRET|SECRET_ACCESS_KEY)\s*[:=]\s*['"]?[\w-]{20,}/i;
const oldNumber = ['08383','90083'].join('');
const html = read('index.html');
const version = html.match(/styles\.css\?v=(\d{8}-ccmb\d+)/)?.[1];
assert(version, 'Missing cache version');
for (const f of files.filter(f=>!/(?:\.png|\.webp|\.woff2?|\.jpe?g)$/i.test(f))) {
  const source = read(f);
  assert(!source.includes(oldNumber), `Retired number: ${f}`);
  if (f !== '.env.example') assert(!secrets.test(source), `Possible secret: ${f}`);
  for(const [v] of source.matchAll(/\d{8}-ccmb\d+/g)) assert.equal(v,version,`Stale version: ${f}`);
}
const app = read('js/app.js');
for(const [,path] of html.matchAll(/(?:src|href)="((?:js\/[^"?]+\.js|(?:styles|ops|compact|accessibility)\.css)[^"]*)"/g)) {
  assert(path.endsWith('?v='+version) && existsSync(path.split('?')[0]),path);
}
for(const file of scripts.filter(f=>f.startsWith('js/'))) {
  if (html.includes(`src="${file}?v=${version}" defer`)) continue;
  const name = file.split('/').at(-1).slice(0,-3);
  const lazy = app.includes(`${file}?v=${version}`) || (file.startsWith('js/views/') && app.includes(`'${name}'`) && app.includes(`'js/views/' + name + '.js?v=${version}'`));
  assert(lazy, 'Unversioned or missing script: '+file);
}
assert(!html.includes('admin-panel.js'));
assert.match(read('styles.css'),/@layer tokens, base, layout, components, views, utilities;/);
const config = JSON.parse(read('vercel.json'));
for(const [source,destination] of [['/sitemap.xml','/api/sitemap'],['/share','/api/share']]) assert(config.rewrites.some(r=>r.source===source && r.destination===destination));
assert(config.headers.flatMap(r=>r.headers).some(h=>/^Content-Security-Policy/.test(h.key) && h.value.includes("object-src 'none'")));
const manifest=JSON.parse(read('manifest.webmanifest'));
assert.equal(manifest.start_url,'/');
for(const size of [192,512]) {
  const icon=manifest.icons.find(i=>i.sizes===`${size}x${size}`);
  const bytes=readFileSync('.'+icon.src);
  assert(bytes.readUInt32BE(16)===size && bytes.readUInt32BE(20)===size);
}
assert.equal(read('robots.txt').trim().replace(/\s+/g,' '),'User-agent: * Allow: / Sitemap: https://chimcanhmienbac.vercel.app/sitemap.xml');

// Audit all asset references & internal links (read-only) + list Top 5 heaviest assets.
const assetScanFiles = [
  'index.html', 'manifest.webmanifest', 'offline.html', 'sw.js',
  'styles.css', 'ops.css', 'compact.css', 'accessibility.css',
  'supabase/seed_care_guides.sql',
  ...files.filter(f => /^(?:js\/|api\/).*\.js$/.test(f))
].filter(existsSync);
const assetRefs = new Set();
for (const file of assetScanFiles) {
  const source = read(file);
  for (const m of source.matchAll(/assets\/[A-Za-z0-9_./-]+\.(?:png|webp|svg|jpe?g|gif|ico|woff2?)/gi)) {
    if (!m[0].includes('..')) assetRefs.add(m[0]);
  }
}
// Expand dynamic guide OG PNGs (api/share.js) and local SVG covers (js/views/guides.js).
const shareSrc = read('api/share.js');
const ogBlock = shareSrc.match(/GUIDE_OG_SLUGS\s*=\s*new Set\(\[([\s\S]*?)\]\)/)?.[1] || '';
for (const m of ogBlock.matchAll(/'([a-z0-9-]+)'/g)) assetRefs.add(`assets/guides/og/${m[1]}.png`);
const guidesSrc = read('js/views/guides.js');
const coverBlock = guidesSrc.match(/LOCAL_COVERS\s*=\s*new Set\(\[([\s\S]*?)\]\)/)?.[1] || '';
for (const m of coverBlock.matchAll(/'([a-z0-9-]+)'/g)) assetRefs.add(`assets/guides/${m[1]}.svg`);
const missingAssets = [...assetRefs].filter(p => !existsSync(p));
assert.deepEqual(missingAssets, [], `Missing assets: ${missingAssets.join(', ')}`);

const knownStaticRoutes = new Set(['/', '/phu-kien', '/clip', '/cam-nang', '/gioi-thieu', '/kinh-nghiem', '/dang-tin', '/yeu-thich', '/thong-bao', '/ho-so', '/lien-he', '/admin']);
const brokenLinks = [];
for (const file of assetScanFiles.filter(f => /\.(?:html|js)$/.test(f))) {
  const source = read(file);
  for (const m of source.matchAll(/href="(#\/[a-z0-9-]*)(?:[?"])/gi)) {
    if (!knownStaticRoutes.has(m[1].slice(1))) brokenLinks.push(`${file}: ${m[1]}`);
  }
}
assert.deepEqual(brokenLinks, [], `Unknown internal routes: ${brokenLinks.join(', ')}`);

function walkAssets(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = `${dir}/${entry.name}`;
    if (entry.isDirectory()) out.push(...walkAssets(full));
    else out.push({ path: full, size: statSync(full).size });
  }
  return out;
}
const topAssets = walkAssets('assets').sort((a, b) => b.size - a.size).slice(0, 5);
console.log(`Assets & links: ${assetRefs.size} refs, 0 missing, 0 broken internal links`);
console.log('Top 5 heaviest assets:\n' + topAssets.map((a, i) => `  ${i + 1}. ${a.path} (${(a.size / 1024).toFixed(1)} KB / ${a.size} B)`).join('\n'));

console.log(`Syntax: ${scripts.length} scripts; ${version}, manifest, robots, headers & secret patterns OK`);
const require = createRequire(import.meta.url);
try { require.resolve('jsqr'); } catch { throw Error('Install test dependencies as documented in context.md'); }
for(const name of ['api','storage','dom','filters','discount','retention','matcher-admin','v9','browser']) {
  execFileSync(process.execPath,[`scripts/${name}.test.mjs`],{stdio:'inherit'});
}

// Fetch never executes meta refresh: inspect the crawler response, not the SPA.
if (process.argv.includes('--live')) {
  const origin = 'https://chimcanhmienbac.vercel.app';
  async function get(path) {
    const url = new URL(path, origin);
    const res = await fetch(url, {redirect:'error', signal:AbortSignal.timeout(15000)});
    assert.equal(res.status, 200, `${url.pathname}: HTTP ${res.status}`);
    return res;
  }
  const start = performance.now();
  const sync = await fetch(origin + '/api/sync-youtube', { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000) });
  assert([401, 403].includes(sync.status), 'Unexpected anonymous sync HTTP ' + sync.status);
  console.log('Anonymous YouTube sync HTTP', sync.status);
  await sync.body.cancel();
  const home = await get('/');
  const body = await home.text();
  console.log(`Home HTTP 200, HTML ${Math.round(performance.now()-start)} ms, ${body.match(/styles\.css\?v=([\w-]+)/)?.[1]}`);
  assert(body.includes('styles.css?v='+version), 'Production cache version mismatch');
  for (const {key,value} of config.headers.find(h=>h.source==='/(.*)').headers) {
    assert.equal(home.headers.get(key),value,key);
  }
  const sdk = html.match(/id="supabase-sdk" src="(https:\/\/cdn\.jsdelivr\.net\/[^" ]+)"/)?.[1];
  assert(sdk && body.includes(sdk));
  const [map, manifestRes, invalid, library] = await Promise.all(['/sitemap.xml','/manifest.webmanifest','/share?guide=khong-ton-tai',sdk].map(get));
  assert.equal((await manifestRes.json()).start_url, '/');
  assert.match(invalid.headers.get('x-robots-tag') || '', /\bnoindex\b/i);
  await Promise.all([library.body.cancel(),invalid.body.cancel()]);
  const xml = await map.text();
  const id = xml.match(/\/share\?id=([a-f0-9-]{36})<\/loc>/i)?.[1];
  const guide = xml.match(/\/share\?guide=([\w-]+)<\/loc>/)?.[1];
  assert(id && guide, 'No real listing or guide in sitemap');
  await Promise.all([
    [`id=${id}`, 'Product', `/\#/tin/${id}`],
    ['species=chao-mao', null, /^\/#\/\?species=[a-f0-9-]{36}$/i],
    [`guide=${guide}`, 'Article', `/#/cam-nang/${guide}`]
  ].map(async ([query,type,target]) => {
    const page = await (await get('/share?'+query)).text();
    const refresh = page.match(/http-equiv="refresh" content="0;url=([^"]+)"/)?.[1];
    if (type) assert.equal(refresh,target); else assert.match(refresh,target);
    const meta = name => page.match(new RegExp(`<meta property="og:${name}" content="([^"]+)"`))?.[1]?.replaceAll('&amp;', '&');
    assert(meta('title')?.trim() && meta('image'), query);
    const schemas = [...page.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
    const trail = schemas.find(ld=>ld['@type']==='BreadcrumbList')?.itemListElement;
    assert(trail?.length >= 2 && trail.every((item,i)=>item.position===i+1 && item.name),query);
    if (type) {
      const ld = schemas.find(ld=>ld['@type']===type);
      assert.equal(ld['@context'],'https://schema.org');
      assert.equal(ld['@type'],type);
      assert(type==='Product' ? ld.name && ld.offers?.['@type']==='Offer' && ld.offers.url===meta('url') : ld.headline && ld.url===meta('url'));
    }
    const image = new URL(meta('image'));
    assert(!image.username && !image.password && !image.port && !/\.svg$/i.test(image.pathname));
    assert(image.origin===origin || (/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(image.origin) && image.pathname.startsWith('/storage/v1/object/public/')));
    const photo = await get(image);
    const mime = photo.headers.get('content-type');
    assert.match(mime,/^image\/(png|jpeg|webp|gif|avif)\b/i);
    const bytes = Buffer.from(await photo.arrayBuffer());
    assert(/^(89504e470d0a1a0a|ffd8ff|47494638|52494646.{8}57454250|.{8}6674797061766966)/.test(bytes.subarray(0,12).toString('hex')), 'Not raster');
    console.log(`200 /share?${query} → ${refresh}; OG ${mime}; ${type || 'species'}`);
  }));
  console.log('Live headers, SDK, manifest, sitemap, noindex & shares OK');
}
