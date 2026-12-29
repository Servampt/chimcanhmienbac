import { testCare } from './care.mjs';
import { testLabels } from './labels.mjs';
import { testCompact } from './compact.mjs';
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
  st.guides = slugs.map(slug => ({slug, title: slug.replaceAll('-', ' '), category:'Kiểm thử', cover_image:`/assets/guides/${slug}.svg`,content:'## Kiểm tra\n**Tiếng Việt**\n## Ghi chú\n<img src=x onerror=window.xss=1>'}));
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
    for(const [width,height] of [[1440,900],[390,844],[1280,720],[360,740]]) {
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
        if(route==='cam-nang') assert.equal(await page.locator('.guide-mag-img img').count(),guides.length);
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
      if (width===360) {
        page.setDefaultTimeout(4000);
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
          Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw Error('blocked');}}});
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
          Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text;}}});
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
      }
      await page.close();
    }
    if(out)writeFileSync(join(out,'sizes.json'),JSON.stringify(snapshots,null,2));
    console.log('Mobile <40:',[...short]); console.log('Contrast:',contrast.size,[...contrast]);
    assert.equal(short.size,0); assert.deepEqual([...errors],[]); assert.equal(contrast.size,0);
    console.log(`Chrome: ${routes.length} routes × 4 viewports OK`);
  } finally { await browser.close(); server.close(); }
}
await run();
