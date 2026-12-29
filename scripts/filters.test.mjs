// Standalone; runs the production codec without a DOM, network or database.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const window = {};
const source = readFileSync(new URL('../js/views/feed.js', import.meta.url), 'utf8');
vm.runInNewContext(source, { window, URLSearchParams }, { filename: 'feed.js' });
const { defaults, hash, read, query, bands, inRange } = window.CCMBFilters;
const decode = (link, state) => ({ ...read(new URLSearchParams(link.slice(2)), state) });
function roundTrip(fields) {
  const expected = { ...defaults, ...fields };
  const link = hash(expected);
  assert.equal(new URL(link, 'https://shop.test/').hash, link);
  assert.deepEqual(decode(link), expected);
  assert.equal(hash(decode(link)), link);
  return link;
}

assert.equal(roundTrip({}), '#/');
const bird = roundTrip({
  q: 'Chào mào + Đà Nẵng & 50%? #1 🐦', species_id: 'sp-chao-mao', item_type: 'BIRD',
  priceMin: '350000', priceMax: '1850000', district: 'Q. Hà Đông', age_group: 'THUAN',
  gender: 'MALE', seller_type: 'SHOP', onlyAvailable: true, hasVideo: true, sort: 'price_asc', viewMode: 'list'
});
for (const param of ['species=sp-chao-mao', 'type=BIRD', 'priceMin=350000', 'priceMax=1850000',
  'shopOnly=1', 'hasVideo=1', 'inStock=1', 'sort=price_asc', 'view=list']) assert.ok(bird.includes(param), param);
roundTrip({ item_type: 'ACCESSORY', accessory_category_id: 'ac-long', seller_type: 'PERSONAL',
  province: 'Hải Phòng', priceMax: '750000', sort: 'price_desc' });
roundTrip({ province: 'Tất cả', sort: 'views', gender: 'PAIR', age_group: 'BOI' });
roundTrip({ q: 'Đỗ quyên'.normalize('NFD'), priceMin: '0' });
const hostile = roundTrip({ q: '"><svg onload=alert(1)>', district: '__proto__' });
assert.doesNotMatch(hostile, /[<>" ]/);
assert.equal(query('  Sáo\nđen  '), 'Sáo đen');
assert.equal(query('a'.repeat(199) + '🐦'), 'a'.repeat(199));

// Bare species deep links must work before the catalog resolves, then resolve a slug to its ID.
const catalog = { species: [{ id: 'sp-chao-mao', slug: 'chao-mao' }], selectedProvince: 'Hải Phòng' };
const initial = decode('#/?species=chao-mao', catalog);
assert.equal(initial.species_id, 'chao-mao');
assert.equal(initial.item_type, 'BIRD');
const ready = decode(hash(initial), { ...catalog, ready: true });
assert.equal(ready.species_id, 'sp-chao-mao');
assert.equal(ready.province, defaults.province);
assert.deepEqual(decode('#/?type=ACCESSORY&species=x&age=THUAN&gender=MALE&category=ac-long'),
  { ...defaults, item_type: 'ACCESSORY', accessory_category_id: 'ac-long' });
assert.deepEqual(decode('#/?hasVideo=true&inStock=true&shopOnly=true&seller=PERSONAL'),
  { ...defaults, hasVideo: true, onlyAvailable: true, seller_type: 'SHOP' });
assert.deepEqual(decode('#/?type=bad&species=%3Cimg%3E&priceMin=-1&priceMax=1e6&hasVideo=no&inStock=0&shopOnly=false&sort=constructor&view=bad&__proto__=1'), { ...defaults });
assert.equal(decode('#/?priceMin=000200&priceMin=1').priceMin, '200');
assert.equal(decode('#/?priceMax=9007199254740993').priceMax, '');
assert.equal(decode('#/?q=a?b').q, 'a?b');
assert.doesNotThrow(() => decode('#/?q=%XX%')); // Malformed pasted URL.

for (const [key, [, priceMin, priceMax]] of Object.entries(bands)) {
  const f = decode(roundTrip({ priceMin, priceMax }));
  assert.ok(inRange(f, Number(priceMin)), key);
  assert.ok(!inRange(f, Number(priceMin) - 1), key);
  assert.ok(!inRange(f, null), key);
  if (priceMax) {
    assert.ok(inRange(f, Number(priceMax)), key);
    assert.ok(!inRange(f, Number(priceMax) + 1), key);
  }
}
assert.ok(inRange(defaults, null));
assert.ok(!inRange(decode('#/?priceMax=500000'), 0));
console.log('OK: home filter hash round-trips, deep links, validation and VND boundaries');
