import assert from 'node:assert/strict';

export async function testLabels(page) {
  page.setDefaultTimeout(6000);
  await page.goto(page.origin+'/#/');
  await page.evaluate(()=>{
    const st=window.CCMBStore.getState();
    st.user={id:'fixture',role:'ADMIN'};
    st.session={access_token:'fixture'};
    const sample=st.listings[0];
    st.listings=Array.from({length:8},(_,i)=>({...sample,id:`print-${i}`,code:`PRINT-${i}`,
      title:sample.title.repeat(5),original_price:sample.price*2}));
    location.hash='#/admin';
  });
  await page.waitForSelector('.ops-chart');
  assert.equal(await page.locator('.ops-chart').count(),3);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.click('[data-atab="listings"]');
  await page.check('#adm-sel-all');
  for(const action of ['discount','restore']) {
    await page.click('#adm-bulk-'+action);
    if(action==='discount') {
      await page.fill('#discount-percent','51');
      assert(await page.isDisabled('#price-confirm'));
      await page.fill('#discount-percent','15');
    }
    assert(await page.isEnabled('#price-confirm'));
    assert.equal(await page.locator('#price-preview strong').count(),8);
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'adm-bulk-'+action);
  }
  await page.click('#adm-bulk-print');
  const cards=page.locator('.cage-sheet > .cage-label');
  await cards.first().waitFor();
  assert.equal(await cards.count(),8);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.setViewportSize({width:718,height:1047}); // A4 content box at 96 dpi, 10 mm margins
  await page.emulateMedia({media:'print'});
  await page.evaluate(()=>document.fonts.ready);
  const layout=await cards.evaluateAll(nodes=>nodes.map(el=>{
    const r=el.getBoundingClientRect();
    return {x:Math.round(r.x),y:Math.round(r.y),fits:el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1,
      qr:!!el.querySelector('svg,canvas,img'),text:el.textContent};
  }));
  assert.equal(new Set(layout.map(c=>c.x)).size,2,JSON.stringify(layout[0]));
  assert.equal(new Set(layout.map(c=>c.y)).size,4);
  for(const card of layout) assert(card.fits && card.qr && /PRINT-\d/.test(card.text) && card.text.includes('0985290542'),JSON.stringify(card));
  assert.equal(await page.locator('.site-header').isVisible(),false);
  const pdf=await page.pdf({format:'A4',preferCSSPageSize:true,printBackground:true});
  assert.equal(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length,1,'Expected a single A4 page');
  assert.deepEqual(await page.evaluate(()=>window.violations),[]);
  await page.close();
  console.log('Admin SVG & 8 cage labels: 2×4, single A4 PDF OK');
}
