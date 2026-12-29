import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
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
for(const [,path] of html.matchAll(/(?:src|href)="((?:js\/[^"?]+\.js|styles\.css)[^"]*)"/g)) {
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
console.log(`Syntax: ${scripts.length} scripts; ${version}, manifest, robots, headers & secret patterns OK`);
const require = createRequire(import.meta.url);
try { require.resolve('jsqr'); } catch { throw Error('Install test dependencies as documented in context.md'); }
for(const name of ['api','storage','dom','filters','browser']) {
  execFileSync(process.execPath,[`scripts/${name}.test.mjs`],{stdio:'inherit'});
}
