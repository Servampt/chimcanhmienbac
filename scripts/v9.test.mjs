// Offline unit tests covering all V9 modules: SWR cache, smart Vietnamese search,
// personal notes, guide TOC/read-time/related birds, health checker & safe exports.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function makeStorage(blocked = false) {
  const map = new Map();
  return {
    getItem(k) { if (blocked) throw new Error('blocked'); return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { if (blocked) throw new Error('quota'); map.set(k, String(v)); },
    removeItem(k) { if (blocked) throw new Error('blocked'); map.delete(k); },
    _map: map
  };
}

function makeStoreEnv(storage, sb = null) {
  const document = { documentElement: { style: { setProperty() {} } }, getElementById: () => null, addEventListener() {} };
  const location = new URL('https://chimcanhmienbac.vercel.app/#/');
  const window = { document, location, ccmbSb: sb, CCMB_SUPABASE_CONFIG: { url: 'https://proj.supabase.co' } };
  const ctx = vm.createContext({ window, document, location, localStorage: storage, URL, URLSearchParams, console, setTimeout, clearTimeout, Date, Math, Object, Array, Set, Map, JSON, Promise, AbortController });
  for (const file of ['js/config.js', 'js/util.js', 'js/store.js']) {
    vm.runInContext(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), ctx, { filename: file });
  }
  return { window, store: window.CCMBStore };
}

// 1. SWR cache: write/hydrate/privacy stripping/TTL/schemaVersion/blocked localStorage/invalidation
{
  const ls = makeStorage(false);
  const { store } = makeStoreEnv(ls, {});
  const st = store.getState();
  Object.assign(st, {
    schemaReady: true,
    v3Ready: true,
    listings: [
      { id: 'l-ok', code: 'CM-1', status: 'APPROVED', item_type: 'BIRD', title: 'Chào Mào đẹp', price: 1200000, admin_note: 'SECRET_COST', contact_phone: '0999888777', profiles: { id: 'u1', full_name: 'Shop', email: 'secret@example.com', phone: '0999' }, images: ['https://proj.supabase.co/storage/v1/object/public/listings/a.webp'] },
      { id: 'l-pend', code: 'CM-2', status: 'PENDING', item_type: 'BIRD', title: 'Tin chờ duyệt', price: 900000 }
    ],
    guides: [
      { id: 'g1', slug: 'cham-chao-mao', title: 'Chăm chào mào', content: '## A\nNội dung', is_published: true },
      { id: 'g2', slug: 'ban-nhap', title: 'Nháp', content: 'secret', is_published: false }
    ]
  });
  assert.equal(store.writePublicCache(), true);
  const raw = ls.getItem('ccmb_public_swr_v1');
  assert.ok(raw, 'SWR snapshot should be saved');
  assert.ok(!raw.includes('SECRET_COST'), 'Must strip admin_note');
  assert.ok(!raw.includes('secret@example.com'), 'Must strip email');
  assert.ok(!raw.includes('0999888777'), 'Must strip private phone');
  assert.ok(!raw.includes('l-pend'), 'Must exclude non-public PENDING listings');
  assert.ok(!raw.includes('ban-nhap'), 'Must exclude unpublished guides');

  // Hydrate into a fresh store instance
  const fresh = makeStoreEnv(ls, {});
  assert.equal(fresh.store.hydratePublicCache(), true);
  const fst = fresh.store.getState();
  assert.equal(fst.ready, true);
  assert.equal(fst.fromCache, true);
  assert.equal(fst.staleRefreshing, true);
  assert.equal(fst.listings.length, 1);
  assert.equal(fst.guides.length, 1);

  // Wrong schemaVersion rejected
  const parsed = JSON.parse(raw);
  ls.setItem('ccmb_public_swr_v1', JSON.stringify({ ...parsed, schemaVersion: 99 }));
  assert.equal(makeStoreEnv(ls, {}).store.hydratePublicCache(), false);

  // Expired cache (> 30 min) rejected
  ls.setItem('ccmb_public_swr_v1', JSON.stringify({ ...parsed, savedAt: Date.now() - 31 * 60 * 1000 }));
  assert.equal(makeStoreEnv(ls, {}).store.hydratePublicCache(), false);

  // Size cap / base64 compaction
  ls.setItem('ccmb_public_swr_v1', JSON.stringify(parsed));
  st.listings[0].images = ['data:image/png;base64,' + 'A'.repeat(1_250_000)];
  assert.equal(store.writePublicCache(), true, 'Compacts base64 when over threshold');
  assert.ok(!ls.getItem('ccmb_public_swr_v1').includes('data:image/'), 'Stripped inline base64 during compaction');

  // Invalidate removes snapshot
  store.invalidatePublicCache();
  assert.equal(ls.getItem('ccmb_public_swr_v1'), null);

  // Blocked localStorage (Edge InPrivate / strict settings) must never throw
  const blocked = makeStoreEnv(makeStorage(true), {});
  blocked.store.getState().schemaReady = true;
  assert.equal(blocked.store.writePublicCache(), false);
  assert.equal(blocked.store.hydratePublicCache(), false);
}

// 2. Smart Vietnamese search & natural price parsing + ReDoS immunity
{
  const ls = makeStorage(false);
  const window = { document: { getElementById: () => null, addEventListener() {} }, location: new URL('https://chimcanhmienbac.vercel.app/#/') };
  const ctx = vm.createContext({ window, URLSearchParams, localStorage: ls, console, Date, Math, Object, Array, Set, Map, JSON });
  vm.runInContext(readFileSync(new URL('../js/util.js', import.meta.url), 'utf8'), ctx, { filename: 'util.js' });
  vm.runInContext(readFileSync(new URL('../js/views/feed.js', import.meta.url), 'utf8'), ctx, { filename: 'feed.js' });

  const { parsePrice, parseIntent, matchesListing } = window.CCMBSearch;
  const { hash, read, defaults } = window.CCMBFilters;
  const species = [
    { id: 'sp-cm', name: 'Chào Mào', slug: 'chao-mao' },
    { id: 'sp-cg', name: 'Cu Gáy', slug: 'cu-gay' },
    { id: 'sp-vk', name: 'Vành Khuyên', slug: 'vanh-khuyen' },
    { id: 'sp-cc', name: 'Chích Choè', slug: 'chich-choe' }
  ];
  const listings = [
    { id: '1', code: 'CM-01', title: 'Chào Mào mộc dở', species_id: 'sp-cm', species: species[0], price: 1_200_000, status: 'APPROVED', item_type: 'BIRD', created_at: new Date().toISOString() },
    { id: '2', code: 'CM-02', title: 'Chào Mào thi đấu', species_id: 'sp-cm', species: species[0], price: 2_800_000, status: 'APPROVED', item_type: 'BIRD', original_price: 3_500_000 },
    { id: '3', code: 'CG-01', title: 'Cu Gáy gù hậu', species_id: 'sp-cg', species: species[1], price: 750_000, status: 'APPROVED', item_type: 'BIRD' },
    { id: '4', code: 'VK-01', title: 'Vành Khuyên líu', species_id: 'sp-vk', species: species[2], price: 2_100_000, status: 'APPROVED', item_type: 'BIRD' },
    { id: '5', code: 'CC-01', title: 'Chích Choè than thuần', species_id: 'sp-cc', species: species[3], price: 950_000, status: 'APPROVED', item_type: 'BIRD' }
  ];

  // Natural price parsing
  assert.equal(parsePrice('duoi 1tr5')?.priceMax, '1500000');
  assert.equal(parsePrice('500k-1tr')?.priceMin, '500000');
  assert.equal(parsePrice('500k-1tr')?.priceMax, '1000000');
  assert.equal(parsePrice('tam 2 trieu')?.target, 2_000_000);
  assert.equal(parsePrice('tam 2 trieu')?.priceMin, '1500000');
  assert.equal(parsePrice('tam 2 trieu')?.priceMax, '2500000');
  assert.equal(parsePrice('goi 0985290542'), null);

  // Full intent matching
  const i1 = parseIntent('chao mao duoi 1tr5', species);
  assert.equal(i1.species.id, 'sp-cm');
  assert.equal(i1.price.priceMax, '1500000');
  assert.deepEqual(listings.filter(l => matchesListing(l, 'chao mao duoi 1tr5', species)).map(l => l.id), ['1']);
  assert.deepEqual(listings.filter(l => matchesListing(l, 'cugay 500k-1tr', species)).map(l => l.id), ['3']);
  assert.deepEqual(listings.filter(l => matchesListing(l, 'khuyen tam 2 trieu', species)).map(l => l.id), ['4']);
  assert.deepEqual(listings.filter(l => matchesListing(l, 'choe than', species)).map(l => l.id), ['5']);

  // Linear safety on hostile long input (no catastrophic backtracking)
  const t0 = performance.now();
  assert.doesNotThrow(() => parseIntent('a'.repeat(5000) + ' 1tr - ' + '9'.repeat(500), species));
  assert.ok(performance.now() - t0 < 50, 'Search parser must remain fast on pathological input');

  // Filter hash round-trip for recent7 & onSale
  const f = { ...defaults, recent7: true, onSale: true };
  const h = hash(f);
  assert.ok(h.includes('recent7=1') && h.includes('onSale=1'), h);
  assert.equal(read(new URLSearchParams(h.slice(2))).recent7, true);
  assert.equal(read(new URLSearchParams(h.slice(2))).onSale, true);

  // Personal notes (120 char cap + CRUD + blocked storage safety)
  const notes = window.CCMBNotes;
  const saved = notes.set('l-1', '  giọng kép  ' + 'x'.repeat(200));
  assert.equal(saved.ok, true);
  assert.equal(saved.value.length, 120);
  assert.equal(notes.get('l-1'), saved.value);
  notes.remove('l-1');
  assert.equal(notes.get('l-1'), '');
  // Blocked storage
  const ctxBlocked = vm.createContext({ window: {}, localStorage: makeStorage(true) });
  vm.runInContext(readFileSync(new URL('../js/util.js', import.meta.url), 'utf8'), ctxBlocked);
  assert.equal(ctxBlocked.window.CCMBNotes.set('x', 'hi').ok, false);
  assert.equal(ctxBlocked.window.CCMBNotes.get('x'), '');
}

// 3. Editorial guides: TOC (>=3 h2/h3, hidden <3), reading time (~200 wpm), related APPROVED birds
{
  const location = new URL('https://chimcanhmienbac.vercel.app/#/cam-nang/cham-chao-mao');
  const document = { getElementById: () => null, addEventListener() {}, createElement: null };
  const appEl = { innerHTML: '', querySelectorAll: () => [] };
  const spCM = { id: 'sp-cm', name: 'Chào Mào', slug: 'chao-mao' };
  const spCG = { id: 'sp-cg', name: 'Cu Gáy', slug: 'cu-gay' };
  const listings = [
    { id: 'b1', status: 'APPROVED', item_type: 'BIRD', species_id: 'sp-cm', title: 'CM 1', price: 1000000 },
    { id: 'b2', status: 'SOLD', item_type: 'BIRD', species_id: 'sp-cm', title: 'CM sold', price: 1000000 },
    { id: 'b3', status: 'PENDING', item_type: 'BIRD', species_id: 'sp-cm', title: 'CM pend', price: 1000000 },
    { id: 'a1', status: 'APPROVED', item_type: 'ACCESSORY', species_id: 'sp-cm', title: 'Lồng', price: 500000 },
    { id: 'c1', status: 'APPROVED', item_type: 'BIRD', species_id: 'sp-cg', title: 'CG 1', price: 800000 }
  ];
  const guides = [
    {
      slug: 'kinh-nghiem-chon-chao-mao-moc-do',
      title: 'Kinh nghiệm chọn mộc dở',
      content: '## Mở đầu\n' + 'từ '.repeat(400) + '\n### Chi tiết 1\nNội dung\n## Kết luận\nXong'
    },
    { slug: 'bai-ngan', title: 'Mẹo chung chăm lồng', content: '## Mục 1\nNgắn\n## Mục 2\nNgắn' }
  ];
  const window = { document, location, CCMBUtil: { image: () => '', safeUrl: s => s, zaloUrl: () => 'https://zalo.me/0985290542' } };
  const ctx = vm.createContext({ window, document, location, URL, console, matchMedia: () => ({ matches: true }) });
  vm.runInContext(readFileSync(new URL('../js/views/guides.js', import.meta.url), 'utf8'), ctx);
  const esc = s => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
  const renderGuides = window.CCMB_Guides({
    S: { getState: () => ({ guides, species: [spCM, spCG], listings, settings: { contact: { hotline: '0985290542' } } }) },
    appEl, esc, ic: () => '', copyText: () => {}, renderCard: l => `<article data-id="${l.id}">${l.title}</article>`,
    bindCardActions() {}, normalize: norm
  });

  // TOC with 3 headings (2 h2 + 1 h3) renders TOC & ~3 phút đọc (~400+ words)
  renderGuides(guides[0].slug);
  assert.ok(appEl.innerHTML.includes('class="guide-toc"'), 'TOC shown when >= 3 h2/h3');
  assert.ok(appEl.innerHTML.includes('toc-sub'), 'h3 rendered as indented sub-heading');
  assert.match(appEl.innerHTML, /~[23] phút đọc/);
  // Related birds match slug "chao-mao", APPROVED BIRD only (excludes SOLD/PENDING/ACCESSORY/Cu Gáy)
  assert.ok(appEl.innerHTML.includes('Chim liên quan đang sẵn hàng'));
  assert.ok(appEl.innerHTML.includes('data-id="b1"') && !appEl.innerHTML.includes('data-id="b2"') && !appEl.innerHTML.includes('data-id="b3"') && !appEl.innerHTML.includes('data-id="a1"') && !appEl.innerHTML.includes('data-id="c1"'));

  // Short article (< 3 headings) hides TOC & hides empty related birds block
  renderGuides(guides[1].slug);
  assert.ok(!appEl.innerHTML.includes('class="guide-toc"'), 'TOC hidden when < 3 headings');
  assert.ok(!appEl.innerHTML.includes('Chim liên quan đang sẵn hàng'), 'Empty related birds section hidden');
  assert.equal(renderGuides.readingLabel('a '.repeat(200)), '~1 phút đọc');
  assert.equal(renderGuides.readingLabel('a '.repeat(201)), '~2 phút đọc');
}

// 4. Admin Health Checker, CSV Formula Injection & Safe JSON Backup
{
  const window = { CCMB_LABELS: { status: { APPROVED: 'Đang bán', RESERVED: 'Đã cọc', PENDING: 'Chờ duyệt' } } };
  const ctx = vm.createContext({ window, URL, console, Date });
  vm.runInContext(readFileSync(new URL('../js/features/admin-panel.js', import.meta.url), 'utf8'), ctx);
  const { computeHealthIssues, csvCell, buildListingsCsv, buildSafeBackupJson } = window.CCMBAdmin;

  const now = Date.parse('2026-12-30T00:00:00Z');
  const rows = [
    { id: '1', code: 'CM-1', title: '=cmd|"/C calc"!A0', item_type: 'BIRD', status: 'PENDING', created_at: '2026-12-28T00:00:00Z', price: 0, price_negotiable: false, images: [], video_url: '', bird_profile: {}, description: 'Ngắn' },
    { id: '2', code: 'CM-2', title: 'Chào mào cọc lâu', item_type: 'BIRD', status: 'RESERVED', created_at: '2026-12-20T00:00:00Z', updated_at: '2026-12-25T00:00:00Z', price: 1_000_000, original_price: 1_500_000, images: ['data:image/png;base64,AA=='], video_url: 'https://youtu.be/abc12345678', bird_profile: { origin: 'Huế' }, description: 'Mô tả đầy đủ dài trên ba mươi ký tự để kiểm tra.' },
    { id: '3', code: 'PK-1', title: 'Lồng đẹp', item_type: 'ACCESSORY', status: 'APPROVED', created_at: '2026-12-29T20:00:00Z', price: 500_000, images: ['https://a.test/1.webp'], description: 'Lồng tre già cao cấp, nan khít đẹp mắt, bao kiểm tra.' }
  ];
  const { counts } = computeHealthIssues(rows, now);
  assert.equal(counts.missing_img, 1);
  assert.equal(counts.missing_video, 1);
  assert.equal(counts.no_price, 1);
  assert.equal(counts.missing_profile, 1);
  assert.equal(counts.short_desc, 1);
  assert.equal(counts.stale_pending, 1);
  assert.equal(counts.stale_reserved, 1);
  assert.equal(counts.base64, 1);

  // CSV formula injection defense + UTF-8 BOM + original_price column
  for (const dangerous of ['=cmd|x', '+1+1', '-2+3', '@SUM(A1)', '\t=1', '\r=1']) {
    const escaped = csvCell(dangerous);
    assert.ok(escaped.startsWith("'") || escaped.startsWith("\"'"), `Formula not escaped: ${dangerous} -> ${escaped}`);
  }
  const csv = buildListingsCsv(rows, 'https://chimcanhmienbac.vercel.app');
  assert.ok(csv.startsWith('\uFEFF'), 'CSV must start with UTF-8 BOM');
  assert.ok(csv.includes('Giá gốc (VNĐ)') && csv.includes('1500000') && csv.includes('/share?id=2'));
  assert.ok(csv.includes("'=cmd|"), 'Title formula payload escaped');

  // Safe JSON backup excludes private data completely
  const backup = buildSafeBackupJson({
    adminListings: [{ id: '1', title: 'Tin', admin_note: 'ok', profiles: { full_name: 'Shop', email: 'leak@test.com' } }],
    species: [{ id: 'sp-1', name: 'Chào Mào' }],
    accessoryCategories: [],
    locations: [],
    adminGuides: [{ id: 'g1', slug: 's1', title: 'Guide 1' }],
    adminFeedbacks: [],
    adminComments: [{ id: 'c1', content: 'private' }],
    adminContacts: [{ id: 'ct1', phone_or_zalo: '0900000001' }],
    adminReports: [{ id: 'r1', reason: 'spam' }],
    adminUsers: [{ id: 'u1', email: 'admin@test.com' }],
    settings: { brand: { name: 'ccmb' }, contact: { hotline: '0985290542' }, secret: 'NOPE', token: 'NOPE' }
  });
  const json = JSON.stringify(backup);
  assert.ok(Array.isArray(backup.care_guides) && backup.care_guides.length === 1);
  for (const forbidden of ['comments', 'adminComments', 'adminContacts', 'contact_messages', 'inquiries', 'adminReports', 'adminUsers', 'leak@test.com', '0900000001', 'NOPE', 'admin@test.com']) {
    assert.ok(!json.includes(forbidden), `Backup leaked forbidden field/value: ${forbidden}`);
  }
}

console.log('OK: V9 SWR cache, smart Vietnamese search, personal notes, guide editorial UX, health checker & safe exports');
