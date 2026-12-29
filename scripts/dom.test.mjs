import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Run the actual deferred scripts without a browser, network or backend.
const location = new URL('https://shop.test/#/cam-nang/test');
const document = { getElementById: () => null, addEventListener() {} };
const window = { document, location };
const context = vm.createContext({ window, document, location, URL });
for (const file of ['config', 'util', 'features/cards', 'views/guides']) {
  const source = readFileSync(new URL(`../js/${file}.js`, import.meta.url), 'utf8');
  vm.runInContext(source, context, { filename: `${file}.js` });
}

const { safeUrl, absoluteUrl, image, video, zaloUrl } = window.CCMBUtil;
for (const value of [null, {}, '', ' ', 'JaVaScRiPt:alert(1)', 'java\tscript:x', 'vbscript:x',
  'data:text/html,<svg>', 'data:image/svg+xml,<svg>', 'blob:https://shop.test/1', 'file:///tmp/x',
  '//other.test/foo', '/\\other.test', 'https:other.test', 'http:///other.test', 'https://',
  'https://u:p@other.test', 'https://other.test/\u0000', 'https://other.test/\\a']) {
  assert.equal(safeUrl(value), '', String(value));
}
assert.equal(safeUrl(' /assets/a b.webp '), 'https://shop.test/assets/a%20b.webp');
assert.equal(safeUrl('#/clip'), 'https://shop.test/#/clip');
assert.equal(safeUrl('https://EXAMPLE.test:443/a?a=b&b=c'), 'https://example.test/a?a=b&b=c');
assert.equal(absoluteUrl('example.test'), '');
assert.equal(absoluteUrl('https://shop.test@other.test'), '');
assert.equal(zaloUrl({ zalo_url: 'https://zalo.me.evil.test/' }), window.CCMB_DEFAULTS.contact.zalo_url);
assert.equal(image('data:image/png;base64,AA=='), 'data:image/png;base64,AA==');
assert.equal(image('data:image/svg+xml;base64,AA=='), '');
assert.equal(image('blob:https://shop.test/1'), 'blob:https://shop.test/1');
assert.equal(image('blob:https://other.test/1'), '');
assert.equal(video('https://notyoutube.com/watch?v=abcdef'), null);
assert.equal(video('https://www.youtube.com/watch?v=abc%22def'), null);
assert.equal(video('/uploads/clip.MP4?x=1')?.type, 'file');

const esc = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const ic = () => '';
const { renderVideoMarkup } = window.CCMB_Cards({ esc, ic });
assert.equal(renderVideoMarkup('javascript:x'), '');
assert.equal(renderVideoMarkup('https://user@other.test/file.mp4'), '');
assert.doesNotMatch(renderVideoMarkup('https://other.test/youtu.be/abc1234'), /<iframe/);
assert.match(renderVideoMarkup('https://youtu.be/abc1234?t=5'), /src="https:\/\/www\.youtube\.com\/embed\/abc1234\?/);
assert.match(renderVideoMarkup('https://www.tiktok.com/@test/video/1234'), /src="https:\/\/www\.tiktok\.com\/player\/v1\/1234"/);

const guide = { slug: 'test', title: '<svg onload=x>', cover_image: 'javascript:x', category: '__proto__' };
const appEl = { querySelectorAll: () => [] };
const render = window.CCMB_Guides({
  S: { getState: () => ({ guides: [guide], settings: { contact: { zalo_url: 'javascript:x' } } }) },
  appEl, esc, ic, normalize: text => text.toLowerCase(), bindCardActions() {}
});
function prose(content) {
  guide.content = content;
  render(guide.slug);
  assert.doesNotMatch(appEl.innerHTML, /<svg\b|(?:href|src)="(?:javascript|vbscript|data):/i);
  return appEl.innerHTML.match(/<div class="guide-prose">([\s\S]*?)<\/div>/)[1];
}
assert.equal(prose('[A & B](javascript:x) [C](vbscript:x) [D](data:text/html,bad) [E](//other.test)'),
  '<p>A &amp; B C D E</p>');
assert.equal(prose('[**A**](/share?a=1&b=2) `*code* [x](https://other.test)`'),
  '<p><a href="https://shop.test/share?a=1&amp;b=2"><strong>A</strong></a> <code>*code* [x](https://other.test)</code></p>');
assert.equal(prose('[*X*](https://shop.test.other.test/*keep*)'),
  '<p><a href="https://shop.test.other.test/*keep*" target="_blank" rel="noopener noreferrer"><em>X</em></a></p>');
const html = prose('## <svg onload=x>\n### </h3><script>x</script>\n- [<img src=x onerror=x>](/ok)\n> `</code><iframe>`');
assert.doesNotMatch(html, /<(?:script|img|iframe)\b/i);
assert.match(html, /&lt;img src=x onerror=x&gt;/);
assert.match(html, /<code>&lt;\/code&gt;&lt;iframe&gt;<\/code>/);
console.log('DOM: safeUrl, media and guide Markdown passed (offline).');
