import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const jsQR = createRequire(import.meta.url)('jsqr');

export async function testCompare(page) {
  page.setDefaultTimeout(6000);
  await page.goto(page.origin + '/#/');
  await page.evaluate(() => {
    const st = window.CCMBStore.getState();
    const sp0 = st.species[0];
    const sp1 = st.species[1] || { id: 'sp-other', name: 'Cu Gáy', slug: 'cu-gay' };
    if (!st.species[1]) st.species.push(sp1);
    const base = st.listings[0];
    st.listings = [
      {
        ...base, id: 'cmp-1', code: 'CM-001',
        title: 'Chào Mào mộc dở đấu giàn tiếng ché dài đặc biệt miền Bắc '.repeat(2),
        status: 'APPROVED', species: sp0, species_id: sp0.id,
        price: 1500000, original_price: 2000000,
        images: ['/assets/atelier.webp'],
        bird_profile: { tameness: 'Mộc dở cực lanh', origin: 'Huế nuôi sinh sản', diet: 'Cám dưỡng + cào cào tươi hằng ngày' }
      },
      {
        ...base, id: 'cmp-2', code: 'CM-002',
        title: 'Chào Mào thuần 2 mùa giọng kép chuẩn dáng đấu <img src=x onerror=window.xss=1>',
        status: 'RESERVED', species: sp0, species_id: sp0.id,
        price: 2800000, original_price: null,
        images: ['https://cors-blocked.invalid/cover.jpg'],
        bird_profile: { tameness: 'Thuần', origin: 'Quảng Nam', diet: 'Cám ổn định, chuối mốc' }
      },
      {
        ...base, id: 'cmp-3', code: 'CG-003',
        title: 'Cu Gáy gù trầm ấm rất hợp nuôi chung cư tại Hà Nội',
        status: 'APPROVED', species: sp1, species_id: sp1.id,
        price: 900000, original_price: 1200000,
        images: ['/assets/atelier.webp'],
        bird_profile: { tameness: 'Dạn người', origin: 'Bắc Ninh', diet: 'Thóc sạch + kê + vừng' }
      }
    ];
    localStorage.setItem('ccmb_compare_ids', JSON.stringify(['cmp-1', 'cmp-2']));
    window.dispatchEvent(new StorageEvent('storage', { key: 'ccmb_compare_ids' }));
  });

  const checkExport = async (expectedQr, expectedCount) => {
    await page.evaluate(() => {
      const proto = CanvasRenderingContext2D.prototype;
      if (!window._origFillText) window._origFillText = proto.fillText;
      window.cmpErrors = [];
      proto.fillText = function (text, x, y, ...args) {
        if (this.canvas.width === 1080 && this.canvas.height === 1350) {
          const m = this.measureText(text);
          const left = x - (m.actualBoundingBoxLeft || 0);
          const right = x + (m.actualBoundingBoxRight || 0);
          const top = y - (m.actualBoundingBoxAscent || 0);
          const bottom = y + (m.actualBoundingBoxDescent || 0);
          if (left < -1 || right > 1081 || top < -1 || bottom > 1351 || !document.fonts.check(this.font, text)) {
            window.cmpErrors.push({ text, left, right, top, bottom, font: this.font, fontOk: document.fonts.check(this.font, text) });
          }
        }
        return window._origFillText.call(this, text, x, y, ...args);
      };
    });
    await page.click('#compare-bar [data-compare-open]');
    await page.locator('#cmp-export-btn').waitFor({ state: 'visible' });
    await page.click('#cmp-export-btn');
    const result = await page.locator('#sc-compare-dl[download]').evaluate(async link => {
      const img = new Image();
      img.src = link.href;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      // QR box sits at x=926..1040, y=1223..1337 with 6px white padding around it.
      const pixels = ctx.getImageData(912, 1212, 142, 138);
      return {
        width: canvas.width, height: canvas.height,
        w: pixels.width, h: pixels.height,
        data: Array.from(pixels.data),
        filename: link.download,
        unsafe: !!window.xss || document.documentElement.scrollWidth > innerWidth,
        warned: !document.getElementById('sc-compare-warn').hidden
      };
    });
    const errors = await page.evaluate(() => {
      if (window._origFillText) CanvasRenderingContext2D.prototype.fillText = window._origFillText;
      return window.cmpErrors;
    });
    assert.deepEqual([result.width, result.height], [1080, 1350], `Expected 1080x1350 for ${expectedCount} items`);
    assert.match(result.filename, /-so-sanh\.png$/);
    assert.equal(result.unsafe, false);
    assert.equal(result.warned, true, 'Missing/CORS cover should show graceful fallback warning');
    assert.deepEqual(errors, [], `Canvas text/font errors for ${expectedCount} items: ${JSON.stringify(errors)}`);
    const decoded = jsQR(Uint8ClampedArray.from(result.data), result.w, result.h);
    assert.equal(decoded?.data, expectedQr, `QR mismatch for ${expectedCount} items`);
    await page.click('.modal-studio [data-close-modal]');
    await page.locator('#sc-compare-dl').waitFor({ state: 'hidden' });
  };

  const origin = page.origin;
  const spSlug = await page.evaluate(() => window.CCMBStore.getState().species[0].slug || window.CCMBStore.getState().species[0].id);
  // 2 same-species birds -> QR links to /share?species=...
  await checkExport(`${origin}/share?species=${encodeURIComponent(spSlug)}`, 2);

  // 3 mixed-species birds -> QR links to ${origin}/
  await page.evaluate(() => {
    localStorage.setItem('ccmb_compare_ids', JSON.stringify(['cmp-1', 'cmp-2', 'cmp-3']));
    window.dispatchEvent(new StorageEvent('storage', { key: 'ccmb_compare_ids' }));
  });
  await checkExport(`${origin}/`, 3);
  await page.evaluate(() => {
    localStorage.removeItem('ccmb_compare_ids');
    window.dispatchEvent(new StorageEvent('storage', { key: 'ccmb_compare_ids' }));
  });
  console.log('Compare PNG 2 & 3 items (1080×1350, Vietnamese fonts, CORS fallback, jsQR): OK');
}
