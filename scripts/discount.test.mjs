import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = vm.createContext({ window: {} });
for (const name of ['config', 'store']) {
  vm.runInContext(readFileSync(new URL(`../js/${name}.js`, import.meta.url), 'utf8'), ctx);
}
const { priceChange, savePrices } = ctx.window.CCMBStore;
const row = { status: 'APPROVED', price: 1234567, original_price: null };
const first = priceChange(row, 10);
assert.equal(first.price, 1111000);
assert.equal(first.original_price, row.price);
const second = priceChange({ ...row, ...first }, 50);
assert.equal(second.price, 556000);
assert.equal(second.original_price, row.price);
const restore = priceChange({ ...row, ...second }, null);
assert.equal(restore.price, row.price);
assert.equal(restore.original_price, null);
for (const price of [NaN, null, Infinity, 0, -100, '', '120000', 200]) {
  assert.equal(priceChange({ ...row, price }, 5), null);
}
for (const percent of [4, 51, 20.5, null, NaN]) assert.equal(priceChange(row, percent), null);
for (const percent of [null, 5]) assert.equal(priceChange({ ...second, status: 'SOLD' }, percent), null);
assert.equal(priceChange({ price: row.price }, 10), null);
assert.equal((await savePrices([row], 5)).ok, false);
console.log('Bulk discount and restore: OK');
