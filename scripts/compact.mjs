import assert from 'node:assert/strict';

export async function testCompact(page) {
  const assertLayout = async () => {
    await page.waitForSelector('.price-row img');
    const result = await page.evaluate(() => {
      const targets = [...document.querySelectorAll('.price-row a, .mf-modes button')];
      const img = document.querySelector('.price-row img');
      return [document.documentElement.scrollWidth <= innerWidth, targets.every(t => t.offsetWidth >= 40 && t.offsetHeight >= 40), img.offsetWidth, img.offsetHeight];
    });
    assert.deepEqual(result, [true,true,64,64]);
  };
  await page.locator('[data-vmode="list"]').click();
  await assertLayout();
  await page.evaluate(() => {
    const st = window.CCMBStore.getState();
    st.listings.push({...st.listings[0], id:'accessory-test', item_type:'ACCESSORY', species:null, status:'RESERVED', original_price:2469134});
    location.hash = '#/phu-kien';
  });
  await page.waitForSelector('.accessory-mode [data-vmode="list"][aria-pressed="true"]');
  await assertLayout();
  assert.match(await page.locator('.price-row').first().innerText(), /Đã cọc/);
  assert.match(await page.locator('.price-row').first().innerText(), /-50%/);
  await page.locator('[data-vmode="grid"]').click();
  await page.evaluate(() => { location.hash = '#/?type=BIRD&hasVideo=1'; });
  await page.locator('#mf-save-filter').click();
  await page.evaluate(() => {
    const st = window.CCMBStore.getState();
    const key = 'ccmb_saved_filters_v1';
    const saved = JSON.parse(localStorage.getItem(key));
    saved[0].lastSeenAt -= 60000;
    localStorage.setItem(key, JSON.stringify(saved));
    const created_at = new Date().toISOString();
    st.listings[0].created_at = created_at;
    st.listings[1].created_at = created_at;
    st.listings[1].status = 'SOLD';
    location.hash = '#/';
  });
  await page.waitForSelector('.saved-notice');
  assert.match(await page.locator('.saved-notice').innerText(), /Có 1 con mới/);
  await page.locator('.saved-notice [data-open-filter]').click();
  assert.ok(page.url().includes('hasVideo=1'));
  await page.locator('[data-seen-filter]').click();
  assert.equal(await page.locator('.saved-notice').count(), 0);
  await page.locator('#mf-saved summary').click();
  await page.locator('[data-delete-filter]').click();
  assert.equal(await page.locator('#mf-saved details').count(), 0);
}
