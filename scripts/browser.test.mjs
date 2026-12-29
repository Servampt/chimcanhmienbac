import { testCare } from './care.mjs';
import { testLabels } from './labels.mjs';
import { testCompact } from './compact.mjs';
import { testCompare } from './compare.mjs';
// Local-only fixture: no account, database or third-party video request.
import { createServer } from 'node:http';
import { readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const chrome = [process.env.CHROME_PATH, ...['PROGRAMFILES','PROGRAMFILES(X86)','LOCALAPPDATA'].map(k => join(process.env[k] || '', 'Google/Chrome/Application/chrome.exe')),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => p && existsSync(p));
const root = process.cwd(), out = process.env.AUDIT_DIR;
const read = path => readFileSync(join(root, path));
const policy = JSON.parse(read('vercel.json')).headers.find(h => h.source === '/(.*)').headers;
const guides = readdirSync('assets/guides').filter(f => f.endsWith('.svg')).map(name => name.slice(0, -4));
const routes = ['', 'phu-kien', 'clip', 'cam-nang', 'cam-nang/'+guides[0], 'gioi-thieu', 'yeu-thich', 'lien-he', 'tin/test-1', 'dang-tin', 'admin', 'khong-ton-tai','tin/missing'];
const mime = {'.html':'text/html; charset=utf-8','.webmanifest':'application/manifest+json','.css':'text/css','.js':'text/javascript','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'};
function fixture(slugs) {
  const st = window.CCMBStore.getState();
  Object.assign(st, {live:true, schemaReady:true, v3Ready:true, ready:true, authReady:true, loading:false});
  st.guides = slugs.map((slug, idx) => ({slug, title: slug.replaceAll('-', ' '), category:'Kiểm thử', cover_image:`/assets/guides/${slug}.svg`,content: idx === 0 ? '## Kiểm tra\n**Tiếng Việt** ' + 'từ '.repeat(210) + '\n### Chi tiết\nNội dung\n## Ghi chú\n<img src=x onerror=window.xss=1>' : '## Kiểm tra\n**Tiếng Việt**\n## Ghi chú\n<img src=x onerror=window.xss=1>'}));
  st.listings = ['https://youtu.be/testonly123','https://www.tiktok.com/player/v1/1234567890123456789'].map((video_url,i) => ({
    id:`test-${i+1}`, code:`TEST-${i+1}`, title:'Kiểm thử bố cục tiếng Việt', status:'APPROVED', seller_type:'SHOP', item_type:'BIRD', species:st.species[0], species_id:st.species[0].id,
    province:'Hà Nội', images:['/assets/atelier.webp'], created_at:new Date().toISOString(), price:1234567, video_url, description:'Kiểm tra <img src=x onerror=window.xss=1>'
  }));
  window.CCMBStore.init = async () => {};
}
function serve(req,res) {
  const path = new URL(req.url,'http://localhost').pathname.slice(1) || 'index.html';
  if (!/^(?:index\.html|offline\.html|sw\.js|(?:styles|ops|compact|accessibility)\.css|manifest\.webmanifest|(?:js|assets)\/[\w./-]+)$/.test(path) || path.includes('..') || !mime[extname(path)] || !existsSync(path)) return res.writeHead(404).end();
  for (const {key,value} of policy) res.setHeader(key,value);
  res.setHeader('Content-Type',mime[extname(path)]);
  const bytes = read(path);
  res.end(path === 'js/store.js' ? `${bytes}\n;(${fixture})(${JSON.stringify(guides)});` : bytes);
}
function observe() {
  window.violations = []; window.vitals = {cls:0,lcp:0};
  addEventListener('securitypolicyviolation', e => violations.push(`${e.effectiveDirective}: ${e.blockedURI}`));
  new PerformanceObserver(list => { for(const e of list.getEntries()) if (!e.hadRecentInput) vitals.cls += e.value; }).observe({type:'layout-shift', buffered:true});
  new PerformanceObserver(list => { vitals.lcp = list.getEntries().at(-1).startTime; }).observe({type:'largest-contentful-paint', buffered:true});
}
function audit() {
  const find = sel => [...document.querySelectorAll(sel)].filter(el => el.checkVisibility({opacityProperty:true,visibilityProperty:true}) && el.getBoundingClientRect().height);
  const fixed = find('.bottom-nav,.mobile-buy-bar,#compare-bar,.contact-fab-btn,.fab-zalo-btn,.scroll-top-btn.show,.toast');
  const collisions = [];
  for(const [i,a] of fixed.entries()) for(const b of fixed.slice(i+1)) {
    const x=a.getBoundingClientRect(), y=b.getBoundingClientRect();
    if(x.left<y.right && x.right>y.left && x.top<y.bottom && x.bottom>y.top) collisions.push([a.className,b.className]);
  }
  const short = find('button,a.btn,summary,select,.bottom-nav-item').filter(e=>!e.disabled && e.getBoundingClientRect().height<39.99).map(e=>`${e.className || e.id}:${Math.round(e.getBoundingClientRect().height)}`);
  const sizes = find('.atelier-story,.atelier h1,.lcard,.site-header,.market-nav,.guide-mag-card,.dt-summary,.about-lead,.mobile-buy-bar').map(e=>[e.className,e.offsetWidth,e.offsetHeight,getComputedStyle(e).fontSize]);
  return {overflow:document.documentElement.scrollWidth-innerWidth,collisions,short:[...new Set(short)],sizes, violations, xss:!!window.xss};
}
async function measure(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:200000,uploadThroughput:93750,connectionType:'cellular4g'});
  await page.goto(page.origin+'/#/');
  await page.waitForLoadState('networkidle');
  const data = await page.evaluate(()=>{
    const resources=performance.getEntriesByType('resource').filter(e=>e.name.startsWith(location.origin));
    const bytes={}; for (const r of resources) {const k=/\.js\?/.test(r.name)?'js':/\.css\?/.test(r.name)?'css':'images'; bytes[k]=(bytes[k]||0)+r.decodedBodySize;}
    return {requests:resources.length+1,...bytes,html:performance.getEntriesByType('navigation')[0].decodedBodySize, load:Math.round(performance.getEntriesByType('navigation')[0].loadEventEnd),...vitals};
  });
  data.js -= Buffer.byteLength(`\n;(${fixture})(${JSON.stringify(guides)});`);
  data.total = data.js+data.css+data.images+data.html;
  console.log('Local 4G (uncompressed, first party, ms):',JSON.stringify(data));
  await page.close();
}
async function run() {
  if (!chrome) return console.warn('SKIP Chrome: không tìm thấy Chrome/Chromium; đặt CHROME_PATH để chạy.');
  const {chromium} = require('playwright-core');
  const browser=await chromium.launch({executablePath:chrome,headless:true});
  const server=createServer(serve);
  const errors=new Set(), short=new Set(), contrast=new Set(), snapshots={};
  if(out) mkdirSync(out,{recursive:true});
  try {
    await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
    const origin=`http://127.0.0.1:${server.address().port}`;
    async function open(width,height) {
      const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'});
      page.origin=origin;
      page.on('console',m=>{if(m.type()==='error') errors.add(m.text());});
      page.on('pageerror',e=>errors.add(e.stack));
      await page.addInitScript(observe);
      await page.route(/^https:\/\//,r=> {
        const url = new URL(r.request().url());
        if (url.hostname === 'fonts.googleapis.com') {
          const css = [400,500,600,700,800].map(w=>readFileSync(require.resolve('@fontsource/be-vietnam-pro/'+w+'.css'),'utf8')).join('\n');
          return r.fulfill({contentType:'text/css',body:css.replaceAll('./files/','https://fonts.gstatic.com/')});
        }
        if (url.hostname === 'fonts.gstatic.com' && /^\/be-vietnam-pro-[a-z-]+-\d00-normal\.woff2$/.test(url.pathname)) {
          return r.fulfill({contentType:'font/woff2',headers:{'Access-Control-Allow-Origin':'*'},body:readFileSync(require.resolve('@fontsource/be-vietnam-pro/files'+url.pathname))});
        }
        return r.fulfill({contentType:r.request().resourceType()==='script'?'text/javascript':'text/html',body:''});
      });
      return page;
    }
    if (process.env.MEASURE) await measure(await open(390,844));
    for(const [width,height] of [[1440,900],[390,844],[1280,720],[400,851],[360,740]]) {
      const page=await open(width,height);
      await page.goto(origin+'/#/');
      await page.evaluate(readFileSync(require.resolve('axe-core/axe.min.js'),'utf8'));
      await page.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important}'});
      for(const [i,route] of routes.entries()) {
        if(i) await page.evaluate(hash=>new Promise(done=>{addEventListener('hashchange',()=>done(),{once:true});location.hash=hash;}),'#/'+route);
        await page.waitForFunction(()=>document.querySelector('#app > :not(.route-loading)') && !document.querySelector('#app .route-loading'),null,{timeout:5000});
        await page.evaluate(async()=>{document.body.getBoundingClientRect(); await document.fonts.ready; await Promise.all([...document.querySelectorAll('.guide-mag-img img,.guide-cover img,.atelier-art,.dt-zoom img,.lcard-media img,.not-found-art')].map(im=>im.decode())); await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
        if (route==='clip') {
          await page.locator('.reel').last().scrollIntoViewIfNeeded();
          await page.waitForFunction(()=>document.querySelector('iframe[src*="tiktok.com"]'),null,{timeout:3000});
        }
        if(route==='gioi-thieu') {
          const faq=await page.locator('.about-faq').evaluate(el=>{
            const ld=JSON.parse(el.querySelector('script').textContent);
            return ld['@type']==='FAQPage' && ld.mainEntity.length===5 && ld.mainEntity.every((q,i)=>{
              const item=el.querySelectorAll('details')[i];
              return q.name===item.querySelector('summary').textContent && q.acceptedAnswer.text===item.querySelector('p').textContent;
            });
          });
          assert(faq);
        }
        if (route==='cam-nang/'+guides[0]) {
          assert.ok(await page.locator('#guide-progress-bar').count() === 1, 'Reading progress bar mounted');
          assert.ok(await page.locator('.guide-toc').count() === 1, 'Guide TOC shown when >= 3 headings');
          assert.match(await page.locator('.guide-article .guide-meta').innerText(), /phút đọc/);
        }
        if(route==='cam-nang') {
          assert.equal(await page.locator('#guide-progress-bar').count(), 0, 'Reading progress bar removed off article');
          assert.equal(await page.locator('.guide-mag-img img').count(),guides.length);
        }
        const result=await page.evaluate(audit);
        const key=width+'-'+i; snapshots[key]=result.sizes;
        if(width<641) for(const s of result.short) short.add(s);
        if(result.overflow || result.violations.length || result.xss || result.collisions.length) errors.add(`${width} /${route} ${JSON.stringify({...result,sizes:undefined,short:undefined})}`);
        const issues=await page.evaluate(async()=> (await axe.run(document,{runOnly:['color-contrast'],iframes:false})).violations.flatMap(v=>v.nodes.map(n=>`${n.target.join()} ${n.any[0]?.message}`)));
        for(const item of issues) contrast.add(item);
        if(out && [0,3,5,8,11].includes(i)) await page.screenshot({path:join(out,key+'.png'),animations:'disabled'});
      }
      if (width<641) {
        const mobile=await open(width,height);
        await mobile.goto(origin+'/#/');
        await testCompact(mobile);
        await mobile.close();
      }
      if (width===360 || width===400) {
        // Confirm floating Zalo/Call FABs never overlap buttons in error banner or empty state.
        const overlapPage = await open(width, height);
        await overlapPage.goto(origin+'/#/');
        await overlapPage.evaluate(() => {
          const st = window.CCMBStore.getState();
          st.error = 'Chưa tải được danh sách tin. Vui lòng kiểm tra kết nối.';
          location.hash = '#/phu-kien';
        });
        await overlapPage.locator('.setup-banner').waitFor();
        await overlapPage.evaluate(() => { location.hash = '#/'; });
        await overlapPage.locator('.setup-banner').waitFor();
        const checkBanner = async (label) => {
          const res = await overlapPage.evaluate(() => {
            const visible = sel => [...document.querySelectorAll(sel)].filter(el => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && el.getBoundingClientRect().height);
            const floats = visible('.contact-fab-root,.fab-zalo-btn,.contact-fab-btn,.scroll-top-btn.show,#compare-bar,.bottom-nav');
            const ctas = visible('.setup-banner a,.setup-banner button,.mf-empty a,.mf-empty button');
            const hits = [];
            for (const f of floats) for (const c of ctas) {
              const a = f.getBoundingClientRect(), b = c.getBoundingClientRect();
              if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) hits.push([f.className || f.id, c.textContent.trim()]);
            }
            const shortCtas = ctas.filter(c => c.getBoundingClientRect().height < 39.99).map(c => c.textContent.trim());
            return { hits, shortCtas, overflow: document.documentElement.scrollWidth - innerWidth };
          });
          assert.deepEqual(res.hits, [], `${width}px ${label} FAB overlap: ${JSON.stringify(res.hits)}`);
          assert.deepEqual(res.shortCtas, [], `${width}px ${label} CTA <40px: ${JSON.stringify(res.shortCtas)}`);
          assert.equal(res.overflow, 0, `${width}px ${label} horizontal overflow`);
        };
        await overlapPage.locator('.setup-banner').scrollIntoViewIfNeeded();
        await checkBanner('error-banner');
        if (out) await overlapPage.screenshot({ path: join(out, `${width}-error-banner.png`), animations: 'disabled' });
        await overlapPage.evaluate(() => {
          const st = window.CCMBStore.getState();
          st.error = null;
          st.listings = [];
          location.hash = '#/phu-kien';
        });
        await overlapPage.waitForFunction(() => location.hash === '#/phu-kien');
        await overlapPage.evaluate(() => { location.hash = '#/'; });
        await overlapPage.locator('.mf-empty').waitFor();
        await overlapPage.locator('.mf-empty').scrollIntoViewIfNeeded();
        await checkBanner('empty-state');
        if (out) await overlapPage.screenshot({ path: join(out, `${width}-empty-state.png`), animations: 'disabled' });
        await overlapPage.close();
        console.log(`Mobile ${width}×${height}: error banner & empty state FAB clearance OK`);
      }
      if (width===360) {
        await testCompare(await open(width, height));
        page.setDefaultTimeout(4000);
        // Smart Vietnamese search quick-apply chip, recent7 & onSale filters + Accessories search
        await page.goto(origin+'/#/');
        await page.locator('#header-search-input').fill('chao mao duoi 1tr5');
        await page.locator('#mf-intent .intent-chip.is-primary').waitFor();
        assert.match(await page.locator('#mf-intent').innerText(), /Chào Mào/);
        await page.click('#mf-intent .intent-chip.is-primary');
        assert.equal(await page.locator('#mf-price').inputValue(), 'custom');
        await page.locator('#fc-clear-btn').click();
        await page.evaluate(() => {
          const st = window.CCMBStore.getState();
          st.listings[0].original_price = 2469134;
          st.listings.push({ ...st.listings[0], id: 'acc-1', code: 'PK-1', title: 'Lồng chào mào đẹp', item_type: 'ACCESSORY', species_id: null, species: null, accessory_category_id: st.accessoryCategories[0].id, accessory_categories: st.accessoryCategories[0], price: 400000, status: 'APPROVED' });
          location.hash = '#/phu-kien';
        });
        await page.locator('#acc-search').waitFor();
        await page.locator('#acc-search').fill('long duoi 500k');
        await page.locator('#acc-apply-price').waitFor();
        assert.match(await page.locator('.listing-grid').innerText(), /Lồng chào mào đẹp/);
        await page.evaluate(() => {
          const st = window.CCMBStore.getState();
          st.listings = st.listings.filter(x => x.id !== 'acc-1');
          location.hash = '#/';
        });
        console.log('Smart Vietnamese search & Accessories search OK');

        // Personal notes (XSS escape) + Favorites quote inclusion
        await page.evaluate(() => {
          location.hash = '#/tin/test-1';
        });
        await page.locator('#dt-note-input').waitFor();
        await page.fill('#dt-note-input', 'Giọng kép <img src=x onerror=window.xss=1>');
        await page.click('#dt-note-save');
        assert.equal(await page.evaluate(() => !!window.xss), false);
        // Feedback gallery: 0 items hidden honestly; 6 items show 4 + "Xem tất cả" modal + captioned lightbox
        await page.goto(origin+'/#/');
        assert.equal(await page.locator('#customer-feedbacks-section').count(), 0);
        await page.evaluate(() => {
          const st = window.CCMBStore.getState();
          st.feedbacksReady = true;
          st.feedbacks = Array.from({ length: 6 }, (_, i) => ({
            id: `fb-${i + 1}`,
            image_url: '/assets/atelier.webp',
            caption: `Khách nhận chim số ${i + 1}`,
            species_name: 'Chào Mào',
            customer_area: 'Hà Nội',
            delivered_at: '2026-12-20T00:00:00Z'
          }));
          location.hash = '#/phu-kien';
        });
        await page.waitForFunction(() => location.hash === '#/phu-kien');
        await page.evaluate(() => { location.hash = '#/'; });
        await page.locator('#fb-view-all-btn').waitFor();
        assert.equal(await page.locator('#customer-feedbacks-section .fb-card').count(), 4);
        await page.locator('#customer-feedbacks-section .fb-card').first().click();
        await page.locator('#lightbox-backdrop.open').waitFor();
        assert.match(await page.locator('#lb-caption').innerText(), /Khách nhận chim số 1/);
        await page.keyboard.press('ArrowRight');
        assert.match(await page.locator('#lb-caption').innerText(), /Khách nhận chim số 2/);
        await page.keyboard.press('Escape');
        await page.click('#fb-view-all-btn');
        assert.equal(await page.locator('#fb-modal-grid .fb-card').count(), 6);
        await page.locator('#fb-modal-grid .fb-card').nth(4).click();
        assert.equal(await page.locator('#lb-counter').innerText(), '5 / 6');
        assert.match(await page.locator('#lb-caption').innerText(), /Khách nhận chim số 5/);
        await page.keyboard.press('Escape');
        await page.locator('#lightbox-backdrop').waitFor({ state: 'hidden' });
        await page.keyboard.press('Escape');
        await page.locator('#fb-modal-grid').waitFor({ state: 'hidden' });
        console.log('Feedback gallery (0 hidden, 6 => 4 + Xem tất cả + captioned lightbox): OK');

        // Favorites quote copy with subtotal of priced items only
        await page.evaluate(() => {
          const st = window.CCMBStore.getState();
          st.user = { id: 'fav-user', role: 'USER', full_name: 'Khách thử' };
          st.listings.push({
            ...st.listings[0], id: 'fav-neg', code: 'NEG-1',
            title: 'Tin thương lượng', price: 0, price_negotiable: true, status: 'APPROVED'
          });
          st.favorites = new Set(['test-1', 'test-2', 'fav-neg']);
          Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.favCopied = text; } }, configurable: true });
          location.hash = '#/yeu-thich';
        });
        await page.locator('#favorites-copy-quote').waitFor();
        assert.match(await page.locator('.fav-note-chip').innerText(), /Giọng kép/);
        assert.equal(await page.evaluate(() => !!window.xss), false);
        await page.click('#favorites-copy-quote');
        const quote = await page.evaluate(() => window.favCopied);
        assert.ok(quote.includes('TEST-1') && quote.includes('TEST-2') && quote.includes('NEG-1') && quote.includes('2.469.134 đ') && quote.includes('1 tin thương lượng') && quote.includes('Ghi chú: Giọng kép'), quote);
        await page.evaluate(() => {
          window.CCMBNotes.remove('test-1');
          const st = window.CCMBStore.getState();
          st.user = null;
          st.favorites = new Set();
        });
        console.log('Favorites quote copy, personal notes & subtotal OK');

        // Detail 1-page A4 PDF print check (with 3 images, bird_profile, discount, admin_note hidden)
        const printPage = await open(width, height);
        await printPage.goto(origin+'/#/');
        await printPage.evaluate(() => {
          const st = window.CCMBStore.getState();
          st.listings[0].images = ['/assets/atelier.webp', '/assets/atelier.webp', '/assets/atelier.webp'];
          st.listings[0].original_price = 2469134;
          st.listings[0].bird_profile = { tameness: 'Thuần', origin: 'Huế', plumage: 'Xong lông', diet: 'Cám dưỡng + cào cào', style: 'Đấu bền', notes: 'Bao tật lỗi' };
          st.listings[0].admin_note = 'SECRET_INTERNAL_NOTE';
          location.hash = '#/tin/test-1';
        });
        await printPage.locator('#dt-print-btn').waitFor();
        assert((await printPage.locator('#dt-print-btn').boundingBox()).height >= 40);
        await printPage.setViewportSize({ width: 718, height: 1047 });
        await printPage.emulateMedia({ media: 'print' });
        await printPage.evaluate(() => document.fonts.ready);
        const sheetInfo = await printPage.evaluate(() => ({
          visible: getComputedStyle(document.querySelector('.dt-print-sheet')).display !== 'none',
          headerHidden: getComputedStyle(document.querySelector('.site-header')).display === 'none',
          hasQr: !!document.querySelector('.dt-print-sheet .dp-qr svg'),
          text: document.querySelector('.dt-print-sheet').textContent
        }));
        assert(sheetInfo.visible && sheetInfo.headerHidden && sheetInfo.hasQr, JSON.stringify(sheetInfo));
        assert(sheetInfo.text.includes('0985290542') && sheetInfo.text.includes('Cám dưỡng') && !sheetInfo.text.includes('SECRET_INTERNAL_NOTE'));
        const dossierPdf = await printPage.pdf({ format: 'A4', preferCSSPageSize: true, printBackground: true });
        assert.equal(dossierPdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length, 1, 'Detail dossier must fit on 1 A4 page');
        await printPage.close();
        console.log('Detail dossier A4 PDF (single page, QR, bird_profile, no admin_note): OK');

        await page.goto(origin+'/#/');
        await page.evaluate(()=>window.dispatchEvent(new Event('beforeinstallprompt',{cancelable:true})));
        await page.locator('#install-app').waitFor();
        await page.click('#install-dismiss');
        assert(await page.locator('#install-hint').isHidden());
        await page.click('#feed-filter-btn');
        await page.keyboard.press('Shift+Tab');
        assert(await page.evaluate(()=>document.activeElement.closest('#modal-box')!==null));
        await page.keyboard.press('Tab');
        assert(await page.evaluate(()=>document.activeElement.closest('#modal-box')!==null));
        await page.keyboard.press('Escape');
        assert.equal(await page.evaluate(()=>document.activeElement.id),'feed-filter-btn');
        await page.keyboard.press('/');
        const input = page.locator('#header-search-input');
        assert(await input.evaluate(el=>el===document.activeElement));
        for(let i=0;i<6;i++) {
          await input.fill('chim '+i);
          await input.press('Enter');
        }
        await input.fill('');
        const choices = page.locator('#suggestions [role=option]');
        assert.equal(await choices.count(),6);
        await choices.first().click();
        assert.equal(await input.inputValue(),'chim 5');
        await input.focus();
        await input.press('Escape');
        await input.press('Escape');
        assert.equal(await input.inputValue(),'');
        await input.blur(); await input.focus();
        await choices.last().click();
        await input.focus();
        assert.equal(await choices.count(),0);
        await page.evaluate(()=>{
          const store = window.CCMBStore;
          store.pushRecent('test-2');
          store.getState().listings[0].status='RESERVED';
          Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw Error('blocked');}},configurable:true});
          document.execCommand=()=>false;
          location.hash='#/tin/test-1';
        });
        await page.locator('#dt-similar').waitFor();
        assert.equal(await page.locator('.recent-mini').count(),1);
        assert.equal(await page.locator('.recent-mini').getAttribute('href'),'#/tin/test-2');
        assert.equal(await page.getByText('Con cùng loài đang sẵn hàng').count(),1);
        await page.click('.dt-zoom');
        await page.keyboard.press('Tab');
        assert(await page.evaluate(()=>document.activeElement.closest('#lightbox-backdrop')!==null));
        await page.keyboard.press('Escape');
        assert(await page.evaluate(()=>document.activeElement.matches('.dt-zoom')));
        const check=await page.evaluate(audit);
        assert(!check.overflow && !check.short.length && !check.violations.length, JSON.stringify(check));
        await page.locator('#dt-similar').evaluate(a=>{a.addEventListener('click',e=>e.preventDefault());a.click();});
        const manual = page.locator('.manual-copy');
        await manual.waitFor();
        assert(await manual.evaluate(el=>el.selectionStart===0 && el.selectionEnd===el.value.length && el.value.includes('1.234.567')));
        await page.evaluate(()=>{
          const store = window.CCMBStore;
          store.getState().listings[0].status='SOLD';
          location.hash='#/';
        });
        await page.locator('#open-matcher').waitFor();
        assert.equal(await page.locator('.recent-mini').count(),1);
        await page.locator('#open-matcher').click();
        await page.waitForFunction(()=>!!window.CCMB_Matcher);
      }
      if (width===390) {
        await testLabels(await open(width,height));
        // Local Admin workflow: no real credentials, clipboard or database writes.
        page.setDefaultTimeout(5000);
        await page.route('**/api/sync-youtube', route => route.fulfill({json:{videos:[{
          videoId:'fixture1234', title:'[TEST-2] <img src=x onerror=window.xss=1>', published:'2026-01-01T00:00:00Z', code:'TEST-2'
        }]}}));
        await page.evaluate(()=>{
          const S=window.CCMBStore, st=S.getState();
          st.user={id:'fixture',role:'ADMIN'};
          st.session={access_token:'fixture'};
          st.listings[0].original_price=2469134;
          Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text;}},configurable:true});
          S.attachYouTube=async (...args)=>{window.attached=args; return true;};
          location.hash='#/admin';
        });
        await page.locator('[data-atab="listings"]').click();
        await page.locator('[data-caption="test-1"]').click();
        const caption=await page.evaluate(()=>window.copied);
        for(const part of ['TEST-1','-50%','Ms Phượng — 0985290542','/share?id=test-1']) assert(caption.includes(part),caption);
        await page.locator('#adm-sel-all').check();
        await page.locator('#adm-bulk-bar [data-caption-batch]').click();
        assert.equal((await page.evaluate(()=>window.copied)).split('/share?id=').length,3);
        await testCare(page);
        await page.locator('.yt-panel summary').click();
        await page.fill('#yt-channel','UC'+'a'.repeat(22));
        await page.click('#yt-sync');
        assert.equal(await page.locator('.yt-clip select').inputValue(),'test-2');
        assert(!await page.evaluate(()=>window.xss || document.documentElement.scrollWidth>innerWidth));
        await page.click('.yt-clip button');
        await page.click('button.btn[data-close-modal]');
        assert.equal(await page.evaluate(()=>window.attached),undefined);
        await page.click('.yt-clip button');
        await page.click('#ccmb-confirm-ok');
        assert.deepEqual(await page.evaluate(()=>window.attached),['test-2','https://www.tiktok.com/player/v1/1234567890123456789','fixture1234']);
        // Verify Admin inbox request matching + XSS escaping + Copy Zalo reply button
        await page.evaluate(() => {
          const st = window.CCMBStore.getState();
          st.adminContacts = [
            { id: 'ct-hit', name: 'Anh Hùng <img src=x onerror=window.xss=1>', phone_or_zalo: '0900000001', subject: 'Đặt tìm chim', message: 'Chào Mào tầm 1 - 2 triệu', status: 'NEW' },
            { id: 'ct-miss', name: 'Chị Lan', phone_or_zalo: '0900000002', subject: 'Đặt tìm chim', message: 'Họa mi dưới 200k', status: 'NEW' }
          ];
        });
        await page.click('[data-atab="inbox"]');
        assert.equal(await page.evaluate(() => !!window.xss), false);
        assert.match(await page.locator('#adm-tab-body').innerText(), /2 con khớp sẵn/);
        assert.match(await page.locator('#adm-tab-body').innerText(), /0 con khớp sẵn/);
        await page.click('[data-ct-reply="ct-hit"]');
        const hitReply = await page.evaluate(() => window.copied);
        assert.ok(hitReply.includes('TEST-1') && hitReply.includes('/share?id=test-1') && hitReply.includes('0985290542'), hitReply);
        await page.click('[data-ct-reply="ct-miss"]');
        const missReply = await page.evaluate(() => window.copied);
        assert.ok(missReply.includes('chưa có sẵn') && missReply.includes('0985290542'), missReply);
        console.log('Admin inbox auto-matching & Copy Zalo reply OK');
        // Rapid route cycle durability (no listener buildup / no errors)
        for (const pass of [1, 2]) {
          for (const r of ['/', '/tin/test-1', '/clip', '/cam-nang', '/gioi-thieu', '/yeu-thich', '/admin']) {
            await page.evaluate(h => new Promise(done => { addEventListener('hashchange', () => done(), { once: true }); location.hash = '#' + h; }), r);
            await page.waitForFunction(() => document.querySelector('#app > :not(.route-loading)') && !document.querySelector('#app .route-loading'), null, { timeout: 5000 });
          }
        }
        assert.equal(await page.evaluate(() => !!window.xss), false);
        console.log('Route cycle durability (2×7 routes): OK');

        // Draft autosave banner in #/dang-tin & #/admin Listing Health Checker
        await page.evaluate(() => {
          localStorage.setItem('ccmb:draft:post:fixture', JSON.stringify({ savedAt: Date.now(), values: { title: 'Nháp khôi phục' } }));
          location.hash = '#/dang-tin';
        });
        await page.locator('#lf-draft:not([hidden])').waitFor();
        assert.match(await page.locator('#lf-draft-text').innerText(), /Phát hiện bản nháp lúc/);
        await page.click('#lf-restore-draft');
        assert.equal(await page.locator('#lf-title').inputValue(), 'Nháp khôi phục');
        await page.evaluate(() => localStorage.removeItem('ccmb:draft:post:fixture'));
        await page.evaluate(() => { location.hash = '#/admin'; });
        await page.locator('[data-atab="overview"]').click();
        await page.locator('[data-health="short_desc"]').waitFor();
        await page.click('[data-health="short_desc"]');
        assert.match(await page.locator('#adm-clear-health').innerText(), /Mô tả < 30 ký tự/);
        console.log('Draft autosave banner & Admin Listing Health Checker OK');
      }
      if ([360, 390, 1440].includes(width)) {
        const srPage = await open(width, height);
        await srPage.goto(origin + '/#/');
        await srPage.locator('#feed-showroom-btn').waitFor();
        await srPage.click('#feed-showroom-btn');
        await srPage.locator('#showroom-overlay').waitFor();
        assert.equal(await srPage.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, `${width}px showroom overflow`);
        assert.equal(await srPage.locator('#sr-counter').innerText(), '1 / 2');
        // Verify QR matrix decodes exact /share?id=test-1 URL via jsQR
        const qrDataUrl = await srPage.locator('.sr-qr svg').evaluate(svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.outerHTML));
        const decoded = await srPage.evaluate(async (src) => {
          const img = new Image();
          img.src = src;
          await img.decode();
          const c = document.createElement('canvas');
          c.width = 240; c.height = 240;
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 240, 240);
          ctx.drawImage(img, 0, 0, 240, 240);
          return { data: [...ctx.getImageData(0, 0, 240, 240).data], w: 240, h: 240 };
        }, qrDataUrl);
        const firstHref = await srPage.locator('#sr-detail-btn').getAttribute('href');
        const firstId = firstHref.replace('#/tin/', '');
        const jsQR = require('jsqr');
        const qrResult = jsQR(new Uint8ClampedArray(decoded.data), decoded.w, decoded.h);
        assert.equal(qrResult?.data, `${origin}/share?id=${firstId}`, `Showroom QR mismatch at ${width}px`);
        // Keyboard ArrowRight, ArrowLeft, focus trap, Esc
        await srPage.keyboard.press('ArrowRight');
        assert.equal(await srPage.locator('#sr-counter').innerText(), '2 / 2');
        await srPage.keyboard.press('ArrowLeft');
        assert.equal(await srPage.locator('#sr-counter').innerText(), '1 / 2');
        await srPage.keyboard.press('Shift+Tab');
        assert.ok(await srPage.evaluate(() => !!document.activeElement.closest('#showroom-overlay')));
        await srPage.keyboard.press('Escape');
        await srPage.locator('#showroom-overlay').waitFor({ state: 'hidden' });
        assert.equal(await srPage.evaluate(() => document.activeElement.id), 'feed-showroom-btn');
        await srPage.close();
        console.log(`Showroom Mode (${width}×${height}, QR, arrows, Esc, focus trap): OK`);
      }
      await page.close();
    }
    if(out)writeFileSync(join(out,'sizes.json'),JSON.stringify(snapshots,null,2));
    console.log('Mobile <40:',[...short]); console.log('Contrast:',contrast.size,[...contrast]);
    assert.equal(short.size,0); assert.deepEqual([...errors],[]); assert.equal(contrast.size,0);
    console.log(`Chrome: ${routes.length} routes × 5 viewports OK`);
  } finally { await browser.close(); server.close(); }
}
await run();
