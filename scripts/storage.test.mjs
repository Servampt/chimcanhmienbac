// Offline only: exercise the real store in a fresh realm with an in-memory Supabase double.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { test } from 'node:test';

const source = readFileSync(new URL('../js/store.js', import.meta.url), 'utf8');
const panel = readFileSync(new URL('../js/features/admin-panel.js', import.meta.url), 'utf8');
const origin = 'https://project.invalid';
const url = path => `${origin}/storage/v1/object/public/listings/${path}`;
const path = 'user/images/unused.jpg';
const listing = (id, ...images) => ({ id, user_id: 'user', images, video_url: '' });
const guide = (content, cover_image = '') => ({ id: 'g', content, cover_image });

function fixture(paths = [path]) {
  const rows = {
    listings: [], care_guides: [], customer_feedbacks: [], species: [],
    profiles: [{ id: 'admin', avatar_url: '' }],
    site_settings: [{ key: 'v3_flagship', value: true }]
  };
  const objects = new Map(paths.map(name => [name, { id: `id-${name}`, metadata: { size: 10 } }]));
  const options = {}, removals = [], pages = [], lists = [];
  const bucket = {
    async list(prefix, { offset, limit, sortBy }) {
      lists.push({ prefix, offset, limit, sortBy });
      if (options.failFolder === prefix) throw Error('offline');
      const entries = new Map();
      for (const [key, file] of objects) {
        const dir = prefix ? prefix + '/' : '';
        if (!key.startsWith(dir)) continue;
        const [name, ...rest] = key.slice(dir.length).split('/');
        entries.set(name, rest.length ? { name, id: null, metadata: null } : { ...file, name });
      }
      const sorted = [...entries.keys()].sort().map(key => entries.get(key));
      if (options.repeat) offset = 0;
      return { data: sorted.slice(offset, offset + Math.min(limit, options.cap ?? limit)) };
    },
    async remove(batch) {
      removals.push([...batch]);
      if (options.throwRemove) throw Error('offline');
      if (options.failBatch === removals.length) return { error: { message: 'denied' } };
      const data = [...batch].slice(0, options.confirmed ?? batch.length).map(name => ({ name }));
      data.forEach(file => objects.delete(file.name));
      options.afterRemove?.();
      return { data };
    }
  };
  const sb = {
    supabaseUrl: origin,
    storage: { from(name) { assert.equal(name, 'listings'); return bucket; } },
    async rpc(name) { assert.equal(name, 'is_admin'); return { data: !options.denied }; },
    from(table) {
      let fields, exact, order, id, update, deleting, previousVideo;
      const query = {
        select(str, opts) { fields = str.split(','); exact = opts?.count; return query; },
        order(column) { order = column; return query; },
        eq(key, value) { if (key === 'id') id = value; if (key === 'video_url') previousVideo = value; return query; },
        is(key, value) { assert.equal(key, 'video_url'); assert.equal(value, null); previousVideo = value; return query; },
        update(patch) { update = patch; return query; },
        delete() { deleting = true; return query; },
        abortSignal() { return query; }, in() { return query; }, limit() { return query; },
        then(resolve) {
          if (table === 'listings' && options.reads) {
            options.reads.push(fields);
            if (options.reads.length === 1 && options.failOnce) return resolve({error:{message:'Failed to fetch'}});
          }
          if (options.stall === table) return;
          resolve(options.offline === table ? { error: { message: 'offline' } } : { data: rows[table] || [] });
        },
        async single() {
          const row = rows[table].find(r => r.id === id);
          if (options.failWrite || !row) return { error: { message: 'not updated' } };
          if (previousVideo !== undefined && previousVideo !== row.video_url) return { data: null };
          if (deleting) rows[table] = rows[table].filter(r => r !== row);
          if (update) Object.assign(row, update);
          return { data: structuredClone(row) };
        },
        maybeSingle() { return query.single(); },
        async range(start, end) {
          pages.push({ table, start, end, exact, order });
          if (table === options.failRead) return { error: { code: '42501' } };
          if (table === options.throwRead) throw Error('offline');
          const all = rows[table];
          const data = all.slice(start, end + 1).map(row => Object.fromEntries(fields.map(k => [k, row[k]])));
          const page = { data, count: all.length };
          options.changePage?.(table, start, page);
          return page;
        }
      };
      return query;
    }
  };
  const window = {
    ccmbSb: sb, CCMB_SUPABASE_CONFIG: { url: origin },
    CCMB_DEFAULTS: { contact: {hotline:'0985290542'}, shipping_policy: {}, species: [], accessory_categories: [], locations: [] }
  };
  const context = vm.createContext({ window, URL, AbortController, setTimeout, clearTimeout, localStorage: { getItem: () => null } });
  vm.runInContext(source, context);
  const store = window.CCMBStore;
  const state = store.getState();
  Object.assign(state, { authReady: true, v3Ready: true, user: { id: 'admin', role: 'ADMIN' }, session: { user: { id: 'admin' } } });
  return { rows, objects, options, removals, pages, lists, context, store, state, window };
}

test('all references, including private rows, Markdown and arbitrary settings keys', async () => {
  const refs = ['user/images/a.jpg', 'user/videos/b.mp4', 'feedbacks/c.jpg', 'admin/guides/d.jpg',
    'admin/guides/e.jpg', 'user/images/f.jpg', 'user/images/g.jpg', 'user/images/h.jpg',
    'user/images/i.jpg', 'user/images/j.jpg', 'user/images/k.jpg', 'user/images/l.jpg'];
  const { rows, store, removals } = fixture([...refs, path]);
  const u = refs.map(url);
  rows.listings.push({ ...listing('private', u[0]), video_url: u[1], status: 'HIDDEN' });
  rows.customer_feedbacks.push({ id: 'f', image_url: u[2], is_visible: false });
  rows.care_guides.push(guide(`![ảnh](${u[4]}?width=40) [x](${u[5]}#test)\n<${u[6]}>`, u[3]));
  rows.species.push({ id: 's', image_url: u[7] });
  rows.site_settings.push({ key: 'brand', value: { banner_image_url: u[8] } },
    { key: 'custom', value: { a: [{ b: [{ c: [u[9], { [u[10]]: true }] }] }] } });
  rows.profiles[0].avatar_url = u[11];
  const res = await store.scanOrphanStorage();
  assert.equal(res.completeScan, true);
  assert.deepEqual(Array.from(res.orphans, f => f.path), [path]);
  assert.equal(res.totalBytes, 10);
  assert.equal((await store.deleteOrphanStoragePaths([path, refs[4]])).ok, false);
  assert.deepEqual(removals, []);
});

test('exact ranges, >1000 files, deep folders, server-capped Storage pages', async () => {
  const paths = Array.from({ length: 1005 }, (_, n) => `user/images/sub/a/b/c/${n}.jpg`);
  const { store, rows, pages, lists } = fixture(paths);
  rows.listings = Array.from({ length: 202 }, (_, n) => listing(`id-${n}`));
  rows.listings.at(-1).images = [url(paths.at(-1))];
  const res = await store.scanOrphanStorage();
  assert.equal(res.completeScan, true);
  assert.equal(res.totalScanned, 1005);
  assert.equal(res.orphans.length, 1004);
  assert.ok(pages.every(p => p.exact === 'exact' && p.order === (p.table === 'site_settings' ? 'key' : 'id')));
  assert.deepEqual(pages.filter(p => p.table === 'listings').map(p => p.start), [0, 100, 200]);
  assert.ok(lists.some(p => p.offset === 1000));
  const capped = fixture(paths.slice(0, 119));
  capped.options.cap = 25;
  assert.equal((await capped.store.scanOrphanStorage()).totalScanned, 119);
});

test('strict origin, bucket and path validation before normalization', async () => {
  const { store, window, removals } = fixture();
  assert.equal(store.extractStoragePath(url('user/images/a%20b.jpg?x=1')), 'user/images/a b.jpg');
  const bad = ['', '.', '..', `/${path}`, `../${path}`, `a/../${path}`, `a/./${path}`, `a//${path}`,
    `a\\${path}`, `a/%2E%2e/${path}`, `a/%252e%252e/${path}`, `a%5C${path}`, `a%00${path}`, `a\0${path}`, 'a%ZZ'];
  for (const value of bad) assert.equal(store.extractStoragePath(url(value)), null, value);
  for (const value of [url(path).replace(origin, 'https://another.invalid'), url(path).replace('/listings/', '/other/'),
    url(path).replace('://', '://name@'), url(path).replace('/storage/', '/x/../storage/'), '//project.invalid/' + path]) {
    assert.equal(store.extractStoragePath(value), null);
  }
  assert.equal((await store.deleteOrphanStoragePaths([path])).ok, false);
  await store.scanOrphanStorage();
  for (const value of [...bad, url(path), 'https://another.invalid/file', null, 'not-previewed']) {
    assert.equal((await store.deleteOrphanStoragePaths([value, path])).ok, false);
  }
  window.CCMB_SUPABASE_CONFIG.url = '';
  assert.equal(store.extractStoragePath(url(path)), null);
  assert.equal((await store.deleteOrphanStoragePaths([path])).ok, false);
  assert.deepEqual(removals, []);
});

test('failed, truncated, incomplete or RLS-filtered scans invalidate previous permission', async () => {
  for (const error of [
    { failRead: 'care_guides' }, { throwRead: 'species' }, { denied: true }, { failFolder: 'user/images' }, { repeat: true },
    { changePage: (table, _, page) => { if (table === 'listings') page.count = null; } },
    { changePage: (table, _, page) => { if (table === 'listings') page.count++; } },
    { changePage: (table, _, page) => { if (table === 'profiles') delete page.data[0].avatar_url; } },
    { changePage: (table, _, page) => { if (table === 'site_settings') page.data[0].value = false; } }
  ]) {
    const { store, options, removals } = fixture();
    assert.equal((await store.scanOrphanStorage()).completeScan, true);
    Object.assign(options, error);
    const result = await store.scanOrphanStorage();
    assert.equal(result.ok, true);
    assert.equal(result.completeScan, false);
    assert.ok(result.warnings.length);
    assert.equal((await store.deleteOrphanStoragePaths([path])).ok, false);
    assert.deepEqual(removals, []);
  }
});

test('revalidate both object version and references after selection, never trust preview data from UI', async () => {
  for (const change of [f => f.rows.care_guides.push(guide(`[x](${url(path)})`)),
    f => { f.objects.get(path).id = 'replacement'; }, f => { f.options.failRead = 'customer_feedbacks'; },
    f => { f.options.denied = true; }, f => { f.state.user.role = 'USER'; }, f => { f.objects.clear(); }]) {
    const f = fixture();
    const res = await f.store.scanOrphanStorage();
    res.orphans[0].id = 'replacement';
    change(f);
    assert.equal((await f.store.deleteOrphanStoragePaths([path])).ok, false);
    assert.deepEqual(f.removals, []);
  }
});

test('successful delete is deduplicated, batched <=50, single-use; failure stops next batch', async () => {
  const paths = Array.from({ length: 103 }, (_, n) => `feedbacks/${n}.jpg`);
  for (const [options, counts, deleted] of [[{}, [50, 50, 3], 103], [{ failBatch: 2 }, [50, 50], 50],
    [{ throwRemove: true }, [50], 0], [{ confirmed: 7 }, [50], 7]]) {
    const f = fixture(paths);
    Object.assign(f.options, options);
    await f.store.scanOrphanStorage();
    const result = await f.store.deleteOrphanStoragePaths([...paths, paths[0]]);
    assert.equal(result.ok, deleted === paths.length);
    assert.equal(result.deleted, deleted);
    assert.deepEqual(f.removals.map(batch => batch.length), counts);
    assert.equal((await f.store.deleteOrphanStoragePaths(paths)).ok, false);
  }
  const f = fixture(paths);
  f.options.afterRemove = () => f.rows.listings.push(listing('fresh', url(paths[55])));
  await f.store.scanOrphanStorage();
  assert.equal((await f.store.deleteOrphanStoragePaths(paths)).deleted, 50);
  assert.equal(f.removals.length, 1);
});

test('automatic cleanup on deletion uses returned row, keeps shared media and skips unverified removals', async () => {
  for (const blocked of ['shared', 'incomplete', 'ordinary', 'denied', 'write', 'none']) {
    const f = fixture();
    f.rows.listings.push(listing('delete', url(path), 'https://external.invalid/foo'));
    f.state.adminListings = structuredClone(f.rows.listings);
    if (blocked === 'shared') f.rows.site_settings.push({ key: 'other', value: { photo: url(path) } });
    if (blocked === 'incomplete') f.options.failRead = 'care_guides';
    if (blocked === 'ordinary') f.state.user.role = 'USER';
    if (blocked === 'denied') f.options.denied = true;
    if (blocked === 'write') f.options.failWrite = true;
    assert.equal((await f.store.deleteListing('delete')).ok, blocked !== 'write');
    assert.deepEqual(f.removals, blocked === 'none' ? [[path]] : []);
  }
});

test('replacement keeps same-row Markdown and alternate spellings, deletes only an unused cover', async () => {
  const cover = 'admin/guides/cover.jpg';
  for (const content of [`![cover](${url(cover)})`, '']) {
    const f = fixture([cover]);
    f.rows.care_guides.push(guide('', url(cover)));
    f.state.adminGuides = structuredClone(f.rows.care_guides);
    await f.store.saveGuide({ id: 'g', title: 'test', content, cover_image: '' });
    assert.deepEqual(f.removals, content ? [] : [[cover]]);
  }
  const f = fixture();
  f.rows.listings.push(listing('x', url(path)));
  f.state.adminListings = structuredClone(f.rows.listings);
  await f.store.saveListing(listing('x', url(path) + '?v=2'));
  assert.deepEqual(f.removals, []);
});

test('incomplete admin dry run renders a read-only warning and escapes paths/errors', async () => {
  const { context, window, store, options } = fixture(['user/images/<unsafe>.jpg']);
  options.failRead = 'species';
  const handlers = {};
  const element = { isConnected: true, querySelectorAll: () => [], addEventListener: () => {} };
  const scan = { addEventListener: (event, fn) => { handlers[event] = fn; } };
  const box = { isConnected: true };
  context.document = { getElementById: id => ({ 'adm-scan-orphan': scan, 'adm-orphan-result': box })[id] || element };
  vm.runInContext(panel, context);
  window.CCMBAdmin.render({ appEl: element, S: store });
  await handlers.click({ currentTarget: scan });
  assert.match(box.innerHTML, /role="alert"/);
  assert.match(box.innerHTML, /species/);
  assert.match(box.innerHTML, /id="orph-del-btn" disabled/);
  assert.match(box.innerHTML, /data-orph="[^"]+"[^>]+disabled/);
  assert.doesNotMatch(box.innerHTML, /<unsafe>/);
});


test('protect normalized, signed, transformed and encoded references; ignore lookalike external origins', async () => {
  const paths = ['user/images/a(2).jpg', 'user/images/b.jpg', 'feedbacks/c.jpg', 'user/images/d.jpg', path];
  const f = fixture(paths);
  const links = [url(paths[0]), url(paths[1]).replace('object/public/', 'render/image/public/') + '?width=80',
    url('archive/../' + paths[2]), url(paths[3].replaceAll('/', '%2F')).replace('object/public/', 'object/sign/'),
    url(path).replace(origin, origin + '.other.invalid')];
  f.rows.care_guides.push(guide(links.map(link => `[photo](${link})`).join(' ')));
  const result = await f.store.scanOrphanStorage();
  assert.equal(result.completeScan, true);
  assert.deepEqual(Array.from(result.orphans, file => file.path), [path]);
});

test('a known hidden row missing from a successful, exactly-counted page blocks removal', async () => {
  const f = fixture();
  f.state.adminListings = [listing('hidden', url(path))];
  const result = await f.store.scanOrphanStorage();
  assert.equal(result.completeScan, false);
  assert.match(result.warnings.join(' '), /listings/);
  assert.equal((await f.store.deleteOrphanStoragePaths([path])).ok, false);
  assert.deepEqual(f.removals, []);
});

test('admin must select then confirm before deleting; an abandoned preview cannot confirm', async () => {
  for (const abandoned of [true, false]) {
    const f = fixture();
    function element() {
      return { isConnected: true, querySelectorAll: () => [], addEventListener(event, fn) { this[event] = fn; } };
    }
    const body = element(), scan = element(), box = element(), all = element(), del = element(), table = element();
    const cb = { checked: false, dataset: { orph: path } };
    box.querySelector = sel => ({ '#orph-all': all, '#orph-del-btn': del, tbody: table })[sel];
    box.querySelectorAll = () => [cb];
    f.context.document = { getElementById: id => ({ 'adm-scan-orphan': scan, 'adm-orphan-result': box })[id] || body };
    vm.runInContext(panel, f.context);
    let modal;
    f.window.CCMBAdmin.render({ appEl: body, S: f.store, showToast() {}, openConfirmModal(opts) { modal = opts; } });
    await scan.click({ currentTarget: scan });
    del.click();
    assert.equal(modal, undefined);
    cb.checked = true;
    table.change();
    assert.equal(del.disabled, false);
    del.click();
    assert.equal(modal.danger, true);
    assert.deepEqual(f.removals, []);
    del.isConnected = !abandoned;
    await modal.onConfirm();
    assert.deepEqual(f.removals, abandoned ? [] : [[path]]);
  }
});


test('settings and listings have separate deadlines; a retry restores the feed', async () => {
  const { context, store, state, options, rows } = fixture();
  context.setTimeout = (fn, ms) => setTimeout(fn, ms / 100);
  rows.listings.push(listing('real-row'));
  options.stall = 'site_settings';
  await store.refreshPublicData();
  assert.equal(state.settings.contact.hotline, '0985290542');
  assert.equal(state.v3Ready, false);
  assert.equal(state.listings.length, 1);
  assert(!state.loading && state.ready && !state.error);
  options.stall = 'listings';
  await store.refreshPublicData();
  assert(state.error && !state.loading && state.v3Ready);
  options.stall = null;
  options.offline = 'site_settings';
  await store.refreshPublicData();
  assert(!state.error && !state.loading && !state.v3Ready);
  assert.equal(state.listings.length, 1);
});

test('YouTube update requires ADMIN and unchanged previous URL, including null', async () => {
  const {store, state, rows} = fixture();
  const original = { ...listing('bird'), video_url: null, status: 'REJECTED' };
  rows.listings = [structuredClone(original)];
  state.adminListings = [structuredClone(original)];
  const attach = previous => store.attachYouTube('bird', previous, 'fixture1234');
  state.user.role = 'USER';
  assert.equal(await attach(null), false);
  state.user.role = 'ADMIN';
  assert.equal(await attach('stale'), false);
  assert.deepEqual(rows.listings[0], original);
  assert.equal(await attach(null), true);
  assert.equal(await attach(null), false);
  assert.deepEqual(rows.listings[0], { ...original, video_url: 'https://www.youtube.com/watch?v=fixture1234' });
  assert.deepEqual(state.adminListings[0], rows.listings[0]);
});


test('first feed recovers from a network failure before a stalled auxiliary request finishes', async () => {
  const {context,store,state,options,rows}=fixture();
  context.setTimeout=(fn,ms)=>setTimeout(fn,ms/50);
  state.ready=false;
  rows.listings.push(listing('first'));
  options.reads=[];
  options.failOnce=true;
  options.stall='customer_feedbacks';
  let emitted=false;
  store.subscribe(st=>{if(st.ready && !st.loading && st.listings.length) emitted=true;});
  const pending=store.refreshPublicData();
  await new Promise(resolve=>setTimeout(resolve,70));
  assert(emitted);
  await pending;
  assert.equal(options.reads.length,2);
  assert(!state.error);
});
