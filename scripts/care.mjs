import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const jsQR = createRequire(import.meta.url)('jsqr');

export async function testCare(page) {
  await page.evaluate(()=>{
    const row=window.CCMBStore.getState().listings[0];
    row.bird_profile={feed:'Cám quen'};
    const proto=CanvasRenderingContext2D.prototype;
    const paint=proto.fillText;
    window.careErrors=[];
    window.restorePaint=()=>{proto.fillText=paint;};
    proto.fillText=function(text,x,y,...args){
      if(this.canvas.width===1080 && this.canvas.height===1350){
        const m=this.measureText(text);
        if(x-m.actualBoundingBoxLeft<0 || x+m.actualBoundingBoxRight>1080 || y-m.actualBoundingBoxAscent<0 || y+m.actualBoundingBoxDescent>1350 || !document.fonts.check(this.font,text)) window.careErrors.push(text);
      }
      return paint.call(this,text,x,y,...args);
    };
  });
  await page.click('[data-care="test-1"]');
  await page.fill('#care-form [name=shipDate]', '2026-12-30');
  assert.equal(await page.inputValue('#care-form [name=feed]'),'Cám quen');
  await page.fill('#care-form [name=feed]', 'Cám quen '.repeat(40));
  await page.fill('#care-form [name=note]', '<img src=x onerror=window.xss=1>' + 'Chăm sóc '.repeat(40));
  const result = await page.locator('#care-download[download]').evaluate(async link => {
    const image = new Image();
    image.src = link.href;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(756, 866, 288, 288);
    return { width: canvas.width, height: canvas.height, pixels: Array.from(pixels.data),
      filename: link.download, unsafe: !!window.xss || document.documentElement.scrollWidth > innerWidth };
  });
  assert.deepEqual([result.width, result.height], [1080, 1350]);
  assert.match(result.filename, /-phieu-cham-soc\.png$/);
  assert.equal(result.unsafe, false);
  assert.equal(jsQR(Uint8ClampedArray.from(result.pixels), 288, 288)?.data, new URL('/share?id=test-1', page.url()).href);
  assert.deepEqual(await page.evaluate(()=>{window.restorePaint(); return window.careErrors;}),[]);
  await page.click('.modal-studio [data-close-modal]');
  await page.locator('#care-form').waitFor({ state: 'hidden' });
}
