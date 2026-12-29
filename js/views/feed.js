// URL state is independent of the DOM and of the recipient's saved preferences.
window.CCMBFilters = (() => {
  const defaults = Object.freeze({
    q: '', item_type: '', species_id: '', accessory_category_id: '', province: 'Hà Nội', district: '',
    priceMin: '', priceMax: '', age_group: '', gender: '', seller_type: '', onlyAvailable: false,
    hasVideo: false, recent7: false, onSale: false, sort: 'newest', viewMode: 'grid'
  });
  const sorts = { newest: 'Tin mới nhất', price_asc: 'Giá thấp → cao', price_desc: 'Giá cao → thấp', views: 'Xem nhiều nhất' };
  // VND is integral. Preserve the old strict endpoints and exclude unpriced listings.
  const bands = {
    under500: ['Dưới 500k', '1', '499999'], '500to2m': ['500k – 2tr', '500000', '2000000'],
    '2mto5m': ['2tr – 5tr', '2000000', '5000000'], over5m: ['Trên 5tr', '5000001', '']
  };
  function amount(value) {
    return /^\d{1,15}$/.test(value) ? String(Number(value)) : '';
  }
  function inRange(f, price) {
    if (!f.priceMin && !f.priceMax) return true;
    const p = Number(price);
    return Number.isFinite(p) && p > 0 && p >= Number(f.priceMin) && (!f.priceMax || p <= Number(f.priceMax));
  }
  const query = value => value.replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 200).replace(/[\uD800-\uDBFF]$/, '');
  function read(params, st = {}) {
    const get = key => params.get(key) || '';
    const flag = key => /^(1|true)$/i.test(get(key));
    const pick = (key, values) => values.includes(get(key)) ? get(key) : '';
    const id = (key, rows) => {
      const value = get(key);
      if (!/^[\w-]{1,100}$/.test(value)) return '';
      return (st.ready && rows?.find(row => row.id === value || row.slug === value)?.id) || value;
    };
    const f = { ...defaults, q: query(get('q')), item_type: pick('type', ['BIRD', 'ACCESSORY']),
      species_id: id('species', st.species), accessory_category_id: id('category', st.accessoryCategories),
      district: get('district').trim().slice(0, 80), age_group: pick('age', ['CHICK', 'ADULT', 'BOI', 'THUAN']),
      gender: pick('gender', ['MALE', 'FEMALE', 'PAIR']), seller_type: flag('shopOnly') ? 'SHOP' : pick('seller', ['SHOP', 'PERSONAL']),
      onlyAvailable: flag('inStock'), hasVideo: flag('hasVideo'), recent7: flag('recent7'), onSale: flag('onSale'),
      sort: pick('sort', Object.keys(sorts)) || defaults.sort,
      viewMode: get('view') === 'list' ? 'list' : 'grid', priceMin: amount(get('priceMin')), priceMax: amount(get('priceMax')) };
    const province = get('province').trim();
    if (/^[\p{L}\p{M} .-]{1,32}$/u.test(province)) f.province = province;
    if (f.item_type === 'ACCESSORY' || (!f.item_type && !f.species_id && f.accessory_category_id)) {
      f.item_type = 'ACCESSORY';
      f.species_id = f.age_group = f.gender = '';
    } else {
      if (f.species_id) f.item_type = 'BIRD';
      f.accessory_category_id = '';
    }
    return f;
  }
  function hash(f) {
    const params = new URLSearchParams();
    const values = { q: f.q, type: f.item_type, species: f.species_id, category: f.accessory_category_id,
      province: f.province !== defaults.province && f.province, district: f.district, priceMin: f.priceMin, priceMax: f.priceMax,
      age: f.age_group, gender: f.gender, shopOnly: f.seller_type === 'SHOP' && '1', seller: f.seller_type === 'PERSONAL' && 'PERSONAL',
      hasVideo: f.hasVideo && '1', inStock: f.onlyAvailable && '1', recent7: f.recent7 && '1', onSale: f.onSale && '1',
      sort: f.sort !== defaults.sort && f.sort,
      view: f.viewMode === 'list' && 'list' };
    for (const [key, value] of Object.entries(values)) if (value) params.set(key, value);
    const search = params.toString();
    return search ? '#/?' + search : '#/';
  }
  return Object.freeze({ defaults, sorts, bands, query, read, hash, amount, inRange });
})();

// Smart Vietnamese search (diacritic-insensitive, common abbreviations, natural price intents).
// Uses bounded linear regexes without nested quantifiers to prevent ReDoS.
window.CCMBSearch = (() => {
  const norm = (val) => String(val ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd').toLowerCase().trim().replace(/\s+/g, ' ');
  const compact = (val) => norm(val).replace(/[^a-z0-9]/g, '');

  const ALIASES = [
    ['chaomao', 'chao mao'],
    ['cugay', 'cu gay'],
    ['hutmat', 'hut mat'],
    ['chichchoe', 'chich choe'],
    ['choe than', 'chich choe'],
    ['choe lua', 'chich choe'],
    ['choe', 'chich choe'],
    ['vanhkhuyen', 'vanh khuyen'],
    ['khuyen', 'vanh khuyen'],
    ['bocau', 'bo cau'],
    ['hoangyen', 'hoang yen'],
    ['yenhot', 'yen hot'],
    ['tieumi', 'tieu mi'],
    ['sonca', 'son ca'],
    ['hongtuoc', 'hong tuoc'],
    ['bachthanh', 'bach thanh'],
    ['cutcanh', 'cut canh']
  ];

  const UNIT_RE = '(?:trieu|tr|cu|nghin|ngan|k)';
  const NUM_RE = '\\d+(?:[.,]\\d+)?';

  function parseUnit(numStr, unit) {
    const u = String(unit || '').toLowerCase();
    let raw = String(numStr || '').trim();
    if (/^\d{1,3}(?:\.\d{3})+$/.test(raw) && !u) return Number(raw.replace(/\./g, ''));
    raw = raw.replace(',', '.');
    const n = Number(raw);
    if (!Number.isFinite(n) || n <= 0) return null;
    if (/^(?:trieu|tr|cu)$/.test(u)) return Math.round(n * 1_000_000);
    if (/^(?:k|nghin|ngan)$/.test(u)) return Math.round(n * 1_000);
    if (n >= 10_000) return Math.round(n);
    return null;
  }

  const fmtVnd = (n) => `${Number(n).toLocaleString('vi-VN')}đ`;
  const round1k = (n) => Math.max(1000, Math.round(n / 1000) * 1000);

  function parsePrice(rawText) {
    const raw = norm(rawText).slice(0, 200);
    if (!raw) return null;
    const clean = raw
      .replace(/\b0\d{8,10}\b/g, ' ')
      .replace(/(\d+)\s*(tr|c)\s*(\d{1,3})\b/g, '$1.$3$2');

    // Range: "500k-1tr", "500 - 1 trieu", "1tr den 2tr5"
    const rangeM = clean.match(new RegExp(`(${NUM_RE})\\s*(${UNIT_RE})?\\s*(?:-|–|—|~|den|toi)\\s*(${NUM_RE})\\s*(${UNIT_RE})\\b`));
    if (rangeM) {
      const [, aStr, aUnitRaw, bStr, bUnit] = rangeM;
      let aUnit = aUnitRaw || bUnit;
      const aNum = Number(aStr.replace(',', '.'));
      if (!aUnitRaw && /^(?:trieu|tr|cu)$/.test(bUnit) && aNum >= 50) aUnit = 'k';
      const a = parseUnit(aStr, aUnit);
      const b = parseUnit(bStr, bUnit);
      if (a && b) {
        const min = Math.min(a, b), max = Math.max(a, b);
        return { priceMin: String(min), priceMax: String(max), mode: 'range', matched: rangeM[0], label: `${fmtVnd(min)} – ${fmtVnd(max)}` };
      }
    }

    // Under: "duoi 1tr5", "<= 2 trieu"
    const underM = clean.match(new RegExp(`(?:duoi|<=|<|khong qua|toi da)\\s*(${NUM_RE})\\s*(${UNIT_RE})\\b`));
    if (underM) {
      const v = parseUnit(underM[1], underM[2]);
      if (v) return { priceMin: '1', priceMax: String(v), mode: 'under', matched: underM[0], label: `≤ ${fmtVnd(v)}` };
    }

    // Over: "tren 3 trieu", "tu 2tr"
    const overM = clean.match(new RegExp(`(?:tren|>=|>|tu|toi thieu)\\s*(${NUM_RE})\\s*(${UNIT_RE})\\b`));
    if (overM) {
      const v = parseUnit(overM[1], overM[2]);
      if (v) return { priceMin: String(v), priceMax: '', mode: 'over', matched: overM[0], label: `≥ ${fmtVnd(v)}` };
    }

    // Approx: "tam 2 trieu", "khoang 1tr5", "quanh 800k"
    const approxM = clean.match(new RegExp(`(?:tam|khoang|quanh|gia|~)\\s*(${NUM_RE})\\s*(${UNIT_RE})\\b`));
    if (approxM) {
      const v = parseUnit(approxM[1], approxM[2]);
      if (v) {
        const min = round1k(v * 0.75), max = round1k(v * 1.25);
        return { priceMin: String(min), priceMax: String(max), mode: 'approx', target: v, matched: approxM[0], label: `Tầm ${fmtVnd(v)} (${fmtVnd(min)} – ${fmtVnd(max)})` };
      }
    }

    // Bare explicit price unit: e.g. "1tr5", "500k", "2 trieu"
    const bareM = clean.match(new RegExp(`(?:^|\\s)(${NUM_RE})\\s*(${UNIT_RE})(?=\\s|$)`));
    if (bareM) {
      const v = parseUnit(bareM[1], bareM[2]);
      if (v && v >= 10_000) {
        const min = round1k(v * 0.75), max = round1k(v * 1.25);
        return { priceMin: String(min), priceMax: String(max), mode: 'approx', target: v, matched: bareM[0].trim(), label: `Tầm ${fmtVnd(v)}` };
      }
    }

    return null;
  }

  function hasPhrase(haystack, phrase) {
    if (!haystack || !phrase) return false;
    const esc = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|[^a-z0-9])${esc}(?:$|[^a-z0-9])`).test(haystack);
  }

  function expandAliases(text) {
    let out = norm(text);
    for (const [alias, target] of ALIASES) {
      if (hasPhrase(out, alias) && alias !== target) {
        const esc = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        out = out.replace(new RegExp(`(^|[^a-z0-9])${esc}(?=$|[^a-z0-9])`, 'g'), `$1${target}`);
      }
    }
    return out.replace(/\s+/g, ' ').trim();
  }

  function findSpecies(text, speciesList = []) {
    if (!text || !Array.isArray(speciesList) || !speciesList.length) return null;
    const cleaned = norm(text);
    const expanded = expandAliases(cleaned);
    const cands = speciesList
      .filter((s) => s && s.is_active !== false && s.name)
      .map((s) => ({
        species: s,
        normName: norm(s.name),
        slugName: norm(String(s.slug || '').replace(/-/g, ' ')),
        compactName: compact(s.name)
      }))
      .sort((a, b) => b.normName.length - a.normName.length);

    for (const c of cands) {
      if ((c.normName && (hasPhrase(expanded, c.normName) || hasPhrase(cleaned, c.normName))) ||
          (c.slugName && hasPhrase(expanded, c.slugName)) ||
          (c.compactName.length >= 4 && hasPhrase(cleaned, c.compactName))) {
        return { species: c.species, matchedNorm: c.normName, matchedCompact: c.compactName };
      }
    }
    return null;
  }

  function parseIntent(rawQuery, speciesList = []) {
    const raw = String(rawQuery ?? '').slice(0, 200);
    const price = parsePrice(raw);
    let textWithoutPrice = norm(raw).replace(/(\d+)\s*(tr|c)\s*(\d{1,3})\b/g, '$1.$3$2');
    if (price?.matched) {
      textWithoutPrice = textWithoutPrice.replace(price.matched, ' ').replace(/\s+/g, ' ').trim();
    }
    const spHit = findSpecies(textWithoutPrice, speciesList);
    let remainder = textWithoutPrice;
    if (spHit) {
      const remAliases = ALIASES.filter(([, target]) => target === spHit.matchedNorm).map(([a]) => a);
      const stripList = [spHit.matchedNorm, ...remAliases].sort((a, b) => b.length - a.length);
      for (const term of stripList) {
        const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        // Keep trailing modifiers like "than" / "lua" from "choe than"
        if (term === 'choe than') { remainder = remainder.replace(new RegExp(`(^|[^a-z0-9])choe than(?=$|[^a-z0-9])`, 'g'), '$1than'); continue; }
        if (term === 'choe lua') { remainder = remainder.replace(new RegExp(`(^|[^a-z0-9])choe lua(?=$|[^a-z0-9])`, 'g'), '$1lua'); continue; }
        remainder = remainder.replace(new RegExp(`(^|[^a-z0-9])${esc}(?=$|[^a-z0-9])`, 'g'), '$1 ');
      }
      remainder = remainder.replace(/\s+/g, ' ').trim();
    }
    const tokens = remainder ? remainder.split(' ').filter(Boolean) : [];
    const parts = [];
    if (spHit?.species?.name) parts.push(spHit.species.name);
    if (price?.label) parts.push(price.label);
    return {
      raw,
      price,
      species: spHit?.species || null,
      remainder,
      tokens,
      hasIntent: Boolean(price || spHit?.species),
      summary: parts.join(' • ')
    };
  }

  function matchesListing(l, rawQuery, speciesList = []) {
    const q = norm(rawQuery);
    if (!q) return true;
    const intent = parseIntent(rawQuery, speciesList);
    if (intent.price && !window.CCMBFilters.inRange(intent.price, l.price)) return false;

    const spName = l.species?.name || '';
    const spCompact = compact(spName);
    const haystack = norm([
      l.code, l.title, l.description, l.bird_traits, l.province, l.district,
      spName, spCompact, l.accessory_categories?.name
    ].join(' '));

    if (intent.species) {
      const spOk = l.species_id === intent.species.id || hasPhrase(haystack, norm(intent.species.name));
      if (!spOk) return false;
      return intent.tokens.every((tok) => haystack.includes(tok));
    }

    const expanded = intent.price ? intent.remainder : expandAliases(q);
    if (!expanded) return Boolean(intent.price);
    return expanded.split(' ').every((tok) => haystack.includes(tok));
  }

  return Object.freeze({ norm, compact, parsePrice, parseIntent, matchesListing, expandAliases });
})();

// Preserve the existing view=list links and share one preference across both catalogs.
window.CCMBCatalog = (() => {
  function mode() {
    try { return localStorage.getItem('ccmb_view_mode') === 'list' ? 'list' : 'grid'; }
    catch { return 'grid'; }
  }
  function remember(value) {
    try { localStorage.setItem('ccmb_view_mode', value); } catch {}
  }
  function switcher(ic, selected) {
    return `<div class="mf-modes" role="group" aria-label="Cách hiển thị">
      ${[['grid', 'Lưới ảnh'], ['list', 'Bảng giá gọn']].map(([key, label]) =>
        `<button type="button" data-vmode="${key}" title="${label}" aria-label="${label}" aria-pressed="${selected === key}">${ic(key, 17)}</button>`).join('')}
    </div>`;
  }
  function row(l, { S, esc, ic, LBL }) {
    const util = window.CCMBUtil;
    const src = util.image(Array.isArray(l.images) && l.images[0]);
    const rate = util.discount(l);
    const kind = l.species?.name || l.accessory_categories?.name;
    const status = l.status === 'RESERVED' ? 'Đã cọc' : l.status === 'SOLD' ? 'Đã bán' : '';
    const chip = status || (l.age_group !== 'NA' && LBL.ageGroup[l.age_group]) || l.district || l.province;
    return `<article class="price-row">
      <a class="price-detail" href="#/tin/${esc(l.id)}">
        <span class="price-photo">${src ? `<img width="64" height="64" alt="" loading="lazy" src="${esc(src)}">` : ic(l.item_type === 'BIRD' ? 'bird' : 'cage', 24)}</span>
        <span class="price-copy"><strong>${esc(l.title)}</strong>
          <span>${chip ? `<em>${esc(chip)}</em>` : ''}${esc([l.code, kind].filter(Boolean).join(' · '))}</span>
          <b class="tabular">${esc(S.formatVND(l.price, l.price_negotiable))}${rate ? ` <small>-${rate}%</small>` : ''}</b>
        </span>
      </a>
      <a class="price-zalo" href="${esc(util.zaloUrl(S.getState().settings.contact))}" target="_blank" rel="noopener noreferrer" aria-label="Zalo · ${esc(l.title)}">Zalo</a>
    </article>`;
  }
  return { mode, remember, switcher, row };
})();

// Store only canonical filter URLs, never HTML, listing snapshots or account data.
window.CCMBAlerts = (() => {
  const key = 'ccmb_saved_filters_v1';
  const limit = 5;
  function load() {
    try {
      const data = JSON.parse(localStorage.getItem(key));
      return Array.isArray(data) ? data.filter(x => typeof x?.hash === 'string' && x.hash.startsWith('#/?') && x.hash.length < 6000
        && Number.isFinite(x.lastSeenAt) && x.lastSeenAt > 0).slice(0, limit) : [];
    } catch { return []; }
  }
  function save(entries) {
    try { localStorage.setItem(key, JSON.stringify(entries.slice(0, limit))); return true; }
    catch { return false; }
  }
  function count(matches, lastSeenAt) {
    return matches.filter(l => l.status === 'APPROVED' && Date.parse(l.created_at) > lastSeenAt).length;
  }
  return { load, save, count, limit };
})();

// Home feed: the drawer edits a private draft until the visitor applies it.
window.CCMB_Feed = function ({ S, LBL, feed, esc, ic, openModal, closeModal, openAuthModal, openMatcher, openShowroom, showToast, copyText,
  renderSetupNotice, renderCard, bindCardActions, normalize, matches, renderHome, openLocationPicker, syncFilters }) {
  const PAGE_SIZE = 20;
  const { defaults, sorts, bands, amount, inRange, hash } = window.CCMBFilters;
  const prices = Object.fromEntries(Object.entries(bands).map(([key, [label]]) => [key, label]));
  prices.custom = 'Tự nhập giá…';
  const byId = id => document.getElementById(id);
  const active = f => {
    const keys = Object.keys(defaults).filter(key => !['viewMode', 'priceMin', 'priceMax'].includes(key) && f[key] !== defaults[key]);
    if (f.priceMin || f.priceMax) keys.push('priceRange');
    return keys;
  };
  let root, fields;

  function priceChoice(f) {
    if (!f.priceMin && !f.priceMax) return '';
    return Object.keys(bands).find(key => bands[key][1] === f.priceMin && bands[key][2] === f.priceMax) || 'custom';
  }

  function isRecent7(l) {
    const ts = Date.parse(l?.created_at);
    const now = Date.now();
    return Number.isFinite(ts) && ts <= now + 86400_000 && (now - ts) <= 7 * 86400_000;
  }

  function filtered(f) {
    const { listings } = S.getState();
    const query = normalize(f.q);
    const exact = ['item_type', 'species_id', 'accessory_category_id', 'district', 'age_group', 'gender', 'seller_type'].filter(key => f[key]);
    return listings.filter(l => (f.province === 'Tất cả' || l.province === f.province)
      && exact.every(key => l[key] === f[key]) && (!f.onlyAvailable || (l.status === 'APPROVED' && l.stock_qty !== 0))
      && (!f.hasVideo || window.CCMBUtil.video(l.video_url))
      && (!f.recent7 || isRecent7(l))
      && (!f.onSale || window.CCMBUtil.discount(l) > 0)
      && inRange(f, l.price) && (!query || matches(l, f.q)));
  }

  function compare(a, b) {
    if (!!a.is_pinned !== !!b.is_pinned) return a.is_pinned ? -1 : 1;
    switch (feed.sort) {
      case 'price_asc': return (Number(a.price) || Infinity) - (Number(b.price) || Infinity);
      case 'price_desc': return (Number(b.price) || 0) - (Number(a.price) || 0);
      case 'views': return (Number(b.view_count) || 0) - (Number(a.view_count) || 0);
      default: return new Date(b.created_at || 0) - new Date(a.created_at || 0);
    }
  }

  function catalog(st) {
    const districts = [...new Set([...st.locations, ...st.listings]
      .filter(l => feed.province === 'Tất cả' || l.province === feed.province)
      .map(l => l.district).filter(Boolean))];
    const names = rows => Object.fromEntries(rows.filter(row => row.is_active !== false).map(row => [row.id, row.name]));
    const { NA, ...ages } = LBL.ageGroup;
    const { UNKNOWN, ...genders } = LBL.gender;
    return {
      item_type: ['type', 'Loại tin', { BIRD: 'Chim cảnh', ACCESSORY: 'Phụ kiện' }],
      species_id: ['species', 'Loài chim', names(st.species)],
      accessory_category_id: ['category', 'Danh mục', names(st.accessoryCategories)],
      priceRange: ['price', 'Khoảng giá', prices],
      age_group: ['age', 'Độ tuổi', ages],
      gender: ['gender', 'Giới tính', genders],
      district: ['district', 'Quận/Huyện', Object.fromEntries(districts.map(d => [d, d]))]
    };
  }

  function options(items) {
    return Object.entries(items).map(([value, label]) => `<option value="${esc(value)}">${esc(label)}</option>`).join('');
  }

  function controls(mobile) {
    const prefix = mobile ? 'fc' : 'mf';
    const selects = Object.entries(fields).map(([key, [id, label, items]]) => `
      <label class="mf-field">
        <span>${label}</span>
        <select id="${prefix}-${id}" name="${key}" aria-label="${label}">
          <option value="">${mobile ? 'Tất cả' : label}</option>${options(items)}
        </select>${ic('chevronDown', 14)}
      </label>`).join('');
    const toggle = (key, id, text, icon, value = '') => `
      <label class="mf-toggle"><input type="checkbox" name="${key}" id="${prefix}-${id}" value="${value}">
        ${ic(icon, 15)}${text}</label>`;
    const bounds = [['priceMin', 'Giá từ (đ)'], ['priceMax', 'Giá đến (đ)']].map(([name, label]) => `
      <label class="field" hidden><span>${label}</span>
        <input class="input" id="${prefix}-${name}" name="${name}" inputmode="numeric" maxlength="15" pattern="[0-9]*" placeholder="Không giới hạn">
      </label>`).join('');
    return `<div class="mf-fields">${selects}${bounds}</div><div class="mf-toggles">
      ${toggle('onlyAvailable', 'available', 'Còn hàng', 'checkCircle')}
      ${toggle('hasVideo', 'video', 'Có video', 'video')}
      ${toggle('recent7', 'recent7', 'Mới về 7 ngày<span class="mf-qcount"></span>', 'clock')}
      ${toggle('onSale', 'onSale', 'Đang giảm giá<span class="mf-qcount"></span>', 'tag')}
      ${toggle('seller_type', 'shop', 'Shop chính chủ', 'shieldCheck', 'SHOP')}
      ${toggle('seller_type', 'personal', 'Cá nhân', 'user', 'PERSONAL')}
    </div>`;
  }

  function syncControls(scope, f) {
    const range = priceChoice(f);
    const custom = scope.dataset.custom === '1' || range === 'custom';
    scope.querySelectorAll('select[name], input[name]').forEach(el => {
      const key = el.name;
      if (el.type === 'checkbox') {
        el.checked = key === 'seller_type' ? f[key] === el.value : f[key];
      } else if (key === 'priceMin' || key === 'priceMax') {
        el.parentElement.hidden = !custom;
        el.value = f[key];
      } else {
        el.value = key === 'priceRange' ? (custom ? 'custom' : range) : f[key];
        const accessory = f.item_type === 'ACCESSORY' || f.accessory_category_id;
        el.parentElement.hidden = key === 'accessory_category_id' ? !accessory
          : (accessory && ['species_id', 'gender', 'age_group'].includes(key)) || (key === 'district' && el.length < 2);
      }
      el.parentElement.classList.toggle('is-on', el.type === 'checkbox' ? el.checked : !!el.value);
    });
  }

  function change(f, el) {
    const key = el.name;
    const scope = el.closest('#mf-bar, #feed-filter-form');
    if (key === 'priceRange') {
      scope.dataset.custom = el.value === 'custom' ? '1' : '';
      if (!scope.dataset.custom) [, f.priceMin, f.priceMax] = bands[el.value] || ['', '', ''];
      return;
    }
    if (key === 'priceMin' || key === 'priceMax') {
      scope.dataset.custom = '1';
      f[key] = amount(el.value);
      return;
    }
    if (!Object.hasOwn(defaults, key)) return;
    if (key === 'seller_type') f[key] = el.checked ? el.value : '';
    else f[key] = el.type === 'checkbox' ? el.checked : el.value;
    if (key === 'species_id' && f.species_id) f.item_type = 'BIRD';
    if (key === 'item_type' && !f.item_type) f.species_id = '';
    if (f.item_type === 'ACCESSORY') f.species_id = f.age_group = f.gender = '';
    else if (key === 'item_type' || f.item_type === 'BIRD') f.accessory_category_id = '';
  }

  function chips(f, summary = false) {
    const range = priceChoice(f);
    const price = [f.priceMin && 'Từ ' + Number(f.priceMin).toLocaleString('vi-VN') + 'đ',
      f.priceMax && 'Đến ' + Number(f.priceMax).toLocaleString('vi-VN') + 'đ'].filter(Boolean).join(' · ');
    const labels = { q: `“${f.q}”`, seller_type: f.seller_type === 'SHOP' ? 'Shop chính chủ' : 'Cá nhân',
      priceRange: range === 'custom' ? price : prices[range], sort: sorts[f.sort],
      onlyAvailable: 'Còn hàng', hasVideo: 'Có video', recent7: 'Mới về 7 ngày', onSale: 'Đang giảm giá' };
    return active(f).map(key => {
      const items = fields[key]?.[2];
      const label = esc(labels[key] || (items && Object.hasOwn(items, f[key]) ? items[f[key]] : f[key]));
      if (summary) return label;
      return `<button type="button" data-mf-remove="${key}" aria-label="Gỡ ${label}"><span>${label}</span>${ic('x', 14)}</button>`;
    }).join(summary ? ' · ' : '');
  }

  function remove(f, key, scope) {
    if (!key || key === 'priceRange') {
      scope.dataset.custom = '';
      f.priceMin = f.priceMax = '';
    }
    if (!key) Object.assign(f, defaults, { viewMode: f.viewMode });
    else if (Object.hasOwn(defaults, key)) f[key] = defaults[key];
    if (key === 'item_type') f.species_id = f.accessory_category_id = '';
    if (key === 'province') f.district = '';
  }

  function apply(next) {
    if (!root?.isConnected) return;
    const moved = next.province !== feed.province;
    if (next.q !== feed.q) byId('header-search-input').value = next.q;
    Object.assign(feed, next);
    syncFilters();
    if (moved) {
      byId('header-loc-text').textContent = feed.province;
      return renderHome();
    }
    document.querySelectorAll('[data-pick-sp]').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.pickSp === feed.species_id)));
    update();
  }

  function drawer() {
    const draft = { ...feed };
    openModal(`<form id="feed-filter-form">
      <div class="modal-head"><h3>${ic('sliders', 18)} Bộ lọc</h3>
        <button type="button" class="icon-btn" data-close-modal aria-label="Đóng bộ lọc">${ic('x', 18)}</button></div>
      <div class="mf-body">${controls(true)}<div class="mf-chips"></div></div>
      <div class="mf-footer">
        <button type="button" class="btn btn-outline" id="feed-filter-reset">Đặt lại</button>
        <button type="submit" class="btn btn-primary" id="feed-filter-apply" aria-live="polite"></button>
      </div></form>`, 'mf-sheet');
    const form = byId('feed-filter-form');
    function refresh() {
      syncControls(form, draft);
      form.querySelector('.mf-chips').innerHTML = chips(draft);
      byId('feed-filter-apply').textContent = `Xem ${filtered(draft).length} tin phù hợp`;
    }
    form.onchange = e => { change(draft, e.target); refresh(); };
    form.onclick = e => {
      const key = e.target.closest('[data-mf-remove]')?.dataset.mfRemove;
      if (!key && !e.target.closest('#feed-filter-reset')) return;
      remove(draft, key, form);
      refresh();
    };
    form.onsubmit = e => {
      e.preventDefault();
      if (!form.isConnected) return;
      byId('mf-bar').dataset.custom = '';
      closeModal();
      apply(draft);
    };
    refresh();
  }

  async function saveSearch(e) {
    const button = e.currentTarget;
    const selectedProvince = feed.province;
    button.disabled = true;
    try {
      const result = await S.saveSearch(feed.q, { species_id: feed.species_id, province: selectedProvince === 'Tất cả' ? '' : selectedProvince });
      if (!button.isConnected) return;
      if (!result.ok) {
        showToast(result.message, 'error');
        if (result.needLogin) openAuthModal('login');
      } else showToast('Đã lưu tìm kiếm. Bạn sẽ nhận thông báo khi có tin mới phù hợp.', 'success');
    } catch {
      showToast('Không thể lưu tìm kiếm. Vui lòng thử lại.', 'error');
    } finally { button.disabled = false; }
  }

  function empty(st) {
    const hasListings = st.listings.length > 0;
    return `<div class="empty-state mf-empty">
      <div class="emoji">${ic(hasListings ? 'search' : 'bird', 28)}</div>
      <h3>${hasListings ? 'Chưa có tin phù hợp' : 'Chưa có tin đăng'}</h3>
      <p>${hasListings ? 'Thử đổi khu vực, bỏ bớt điều kiện hoặc nhờ tìm theo yêu cầu.' : 'Bạn có thể đặt tìm chim theo yêu cầu hoặc đăng tin đầu tiên.'}</p>
      <div class="flex-gap">
        ${active(feed).length ? '<button type="button" class="btn btn-outline" id="empty-clear-filter">Xóa bộ lọc</button>' : ''}
        ${openMatcher ? `<button type="button" class="btn btn-primary" id="empty-matcher-btn">${ic('sparkles', 16)} Trợ lý chọn chim</button>` : ''}
        <button type="button" class="btn btn-zalo" id="empty-find-zalo-btn">${ic('zalo', 17)} Nhắn ${esc(st.settings.contact?.contact_name || 'Ms Phượng')} tìm giúp</button>
        <a href="#/dang-tin" class="btn btn-outline">${ic('plus', 15)} Đăng tin ngay</a>
      </div></div>`;
  }

  function results(st, list, loading) {
    const wrap = byId('feed-results-wrap');
    const cls = feed.viewMode === 'list' ? 'listing-list' : 'listing-grid';
    wrap.setAttribute('aria-busy', String(loading));
    if (loading) {
      wrap.innerHTML = `<div class="${cls}" aria-hidden="true">${`<div class="mf-placeholder">
        <div class="skeleton"></div><div><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>
      </div>`.repeat(feed.viewMode === 'list' ? 3 : 4)}</div>`;
      return;
    }
    if (st.error) {
      wrap.innerHTML = renderSetupNotice();
      return;
    }
    if (!list.length) {
      wrap.innerHTML = empty(st);
      byId('empty-find-zalo-btn').onclick = () => byId('bird-finder-section')?.scrollIntoView({ block: 'center' });
      byId('empty-matcher-btn')?.addEventListener('click', () => openMatcher?.());
      return;
    }
    wrap.innerHTML = `<div class="${cls}"></div><div class="mf-more"><button type="button" class="btn btn-outline" id="feed-load-more-btn"></button></div>`;
    const container = wrap.firstElementChild;
    const more = byId('feed-load-more-btn');
    let shown = 0;
    function append() {
      const batch = document.createElement('div');
      batch.innerHTML = list.slice(shown, shown + PAGE_SIZE).map(l => feed.viewMode === 'list' ? window.CCMBCatalog.row(l, { S, esc, ic, LBL }) : renderCard(l, 'grid')).join('');
      bindCardActions(batch);
      container.append(...batch.children);
      shown = Math.min(shown + PAGE_SIZE, list.length);
      const left = list.length - shown;
      if (left) more.innerHTML = `Xem thêm ${Math.min(PAGE_SIZE, left)} tin · Còn ${left} ${ic('chevronDown', 16)}`;
      else more.parentElement.remove();
    }
    more.onclick = append;
    append();
  }

  const alerts = window.CCMBAlerts;
  const alertHash = () => hash({ ...feed, viewMode: 'grid' });
  const decode = entry => window.CCMBFilters.read(new URLSearchParams(entry.hash.slice(2)), S.getState());
  function showAlerts(st) {
    const entries = alerts.load();
    const box = byId('mf-saved');
    const opened = box.querySelector('details')?.open;
    const notices = [];
    const rows = entries.map((entry, i) => {
      const f = decode(entry);
      const label = chips(f, true) || 'Tất cả';
      const count = st.ready && !st.loading && !st.error ? alerts.count(filtered(f), entry.lastSeenAt) : 0;
      if (count) notices.push(`<div class="saved-notice"><button data-open-filter="${i}">Có ${count} ${f.item_type === 'ACCESSORY' ? 'phụ kiện' : 'con'} mới khớp bộ lọc bạn đã lưu<small>${label}</small></button>
        <button data-seen-filter="${i}">Đã xem</button></div>`);
      return `<div class="saved-entry"><button data-open-filter="${i}">${label}</button><button data-delete-filter="${i}" aria-label="Xóa bộ lọc ${label}">Xóa</button></div>`;
    });
    box.innerHTML = entries.length ? `${notices.join('')}<details ${opened ? 'open' : ''}><summary>Quản lý bộ lọc đã lưu (${entries.length}/${alerts.limit})</summary>${rows.join('')}</details>` : '';
    box.onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      const d = b.dataset;
      const entry = entries[d.openFilter ?? d.seenFilter ?? d.deleteFilter];
      if (!entry) return;
      if (d.openFilter !== undefined) return apply({ ...decode(entry), viewMode: feed.viewMode });
      const current = alerts.load();
      const index = current.findIndex(x => x.hash === entry.hash);
      if (index !== -1) {
        if (d.deleteFilter !== undefined) current.splice(index, 1);
        else current[index].lastSeenAt = Date.now();
        if (!alerts.save(current)) return showToast('Không thể cập nhật bộ lọc trên thiết bị.', 'error');
      }
      showAlerts(S.getState());
    };
  }
  function saveFilter() {
    const entries = alerts.load();
    const link = alertHash();
    if (entries.some(x => x.hash === link)) return showToast('Bạn đã lưu bộ lọc này.');
    if (entries.length >= alerts.limit) return showToast('Đã lưu 5 bộ lọc. Hãy xóa một bộ trước khi thêm.');
    if (!alerts.save([...entries, { hash: link, lastSeenAt: Date.now() }])) return showToast('Không thể lưu bộ lọc trên thiết bị.', 'error');
    showAlerts(S.getState());
    showToast('Đã lưu. Khi bạn quay lại, tin mới phù hợp sẽ hiện tại đây.');
  }

  function update() {
    if (!root?.isConnected) return;
    const st = S.getState();
    const loading = st.loading || !st.ready;
    const list = loading ? [] : filtered(feed).sort(compare);
    const count = active(feed).length;
    byId('feed-count-text').textContent = loading ? 'Đang tải…' : st.error ? 'Chưa tải được tin' : `${list.length} tin`;
    const swrEl = byId('swr-status');
    if (swrEl) {
      if (st.staleRefreshing) {
        swrEl.hidden = false;
        swrEl.className = 'swr-pill is-sync';
        swrEl.textContent = 'Đang làm mới nền…';
      } else if (st.cacheNotice) {
        swrEl.hidden = false;
        swrEl.className = 'swr-pill is-offline';
        swrEl.innerHTML = `${esc(st.cacheNotice)} <button type="button" class="link-btn" data-retry-load>Tải lại</button>`;
      } else {
        swrEl.hidden = true;
        swrEl.textContent = '';
      }
    }
    byId('feed-filter-btn').innerHTML = `${ic('sliders', 16)} Bộ lọc${count ? ` <b>${count}</b>` : ''}`;
    byId('fc-sort').value = feed.sort;
    root.querySelectorAll('[data-vmode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.vmode === feed.viewMode)));
    syncControls(byId('mf-bar'), feed);
    // Show real counts on quick filters (never invent counts).
    const baseScope = st.listings.filter(l => feed.province === 'Tất cả' || l.province === feed.province);
    const r7Count = baseScope.filter(isRecent7).length;
    const saleCount = baseScope.filter(l => window.CCMBUtil.discount(l) > 0).length;
    root.querySelectorAll('input[name="recent7"]').forEach(el => {
      const span = el.parentElement.querySelector('.mf-qcount');
      if (span) span.textContent = r7Count > 0 ? ` (${r7Count})` : '';
    });
    root.querySelectorAll('input[name="onSale"]').forEach(el => {
      const span = el.parentElement.querySelector('.mf-qcount');
      if (span) span.textContent = saleCount > 0 ? ` (${saleCount})` : '';
    });
    // Render smart search quick-apply chip bar if intent detected.
    const intentBar = byId('mf-intent');
    if (intentBar) {
      const intent = feed.q ? window.CCMBSearch.parseIntent(feed.q, st.species) : null;
      if (intent?.hasIntent) {
        const btns = [`<button type="button" class="intent-chip is-primary" data-apply-intent="all">${esc(intent.summary)}</button>`];
        if (intent.species && intent.price) {
          btns.push(`<button type="button" class="intent-chip" data-apply-intent="species">${esc(intent.species.name)}</button>`);
          btns.push(`<button type="button" class="intent-chip" data-apply-intent="price">${esc(intent.price.label)}</button>`);
        }
        intentBar.hidden = false;
        intentBar.innerHTML = `<span class="intent-label">Áp dụng nhanh:</span>${btns.join('')}`;
      } else {
        intentBar.hidden = true;
        intentBar.replaceChildren();
      }
    }
    const showroomBtn = byId('feed-showroom-btn');
    if (showroomBtn) showroomBtn.disabled = loading || !list.some(l => l.status === 'APPROVED');
    const activeSpecies = feed.species_id ? st.species.find(sp => sp.id === feed.species_id) : null;
    const copySpeciesBtn = activeSpecies
      ? `<button type="button" id="mf-copy-species-link" data-species-key="${esc(activeSpecies.slug || activeSpecies.id)}">${ic('copy', 14)}<span>Copy link loài</span></button>`
      : '';
    byId('mf-active').innerHTML = count ? `${chips(feed)}
      <button type="button" id="mf-save-filter">${ic('bookmark', 14)} Lưu bộ lọc</button>
      <button type="button" id="mf-copy-filter-link">${ic('copy', 14)}<span>Copy link bộ lọc</span></button>
      ${copySpeciesBtn}<button type="button" id="fc-clear-btn">Xóa bộ lọc</button>` : '';
    showAlerts(st);
    results(st, list, loading);
  }

  function mount() {
    root = byId('market-feed');
    const st = S.getState();
    fields = catalog(st);
    const place = feed.province === 'Tất cả' ? 'Miền Bắc' : feed.province;
    root.innerHTML = `<div class="mf-head">
      <div class="mf-heading"><h2>Tin đăng</h2><span class="tabular" id="feed-count-text" role="status" aria-live="polite" aria-atomic="true"></span>
        <span id="swr-status" class="swr-pill" role="status" aria-live="polite" hidden></span>
        <button type="button" id="mf-place">${ic('mapPin', 15)}${esc(place)}${ic('chevronDown', 13)}</button></div>
      <button type="button" id="save-search-btn">${ic('bookmark', 16)} Lưu tìm kiếm</button>
      <div class="mf-tools">
        <button type="button" class="btn btn-outline btn-sm" id="feed-showroom-btn" title="Xem dạng trình chiếu">${ic('play', 14)}<span>Xem dạng trình chiếu</span></button>
        <button type="button" id="feed-filter-btn" aria-haspopup="dialog"></button>
        <select id="fc-sort" aria-label="Sắp xếp">${options(sorts)}</select>
        ${window.CCMBCatalog.switcher(ic, feed.viewMode)}
      </div>
      </div><div id="mf-bar">${controls(false)}</div>
      <div class="intent-bar" id="mf-intent" hidden></div>
      <div class="mf-chips" id="mf-active"></div><div id="mf-saved"></div><div id="feed-results-wrap"></div>`;
    byId('save-search-btn').onclick = saveSearch;
    byId('mf-place').onclick = openLocationPicker;
    byId('feed-filter-btn').onclick = drawer;
    byId('mf-bar').onchange = e => {
      const next = { ...feed };
      change(next, e.target);
      apply(next);
    };
    byId('fc-sort').onchange = e => apply({ ...feed, sort: e.target.value });
    root.onclick = e => {
      const button = e.target.closest('button');
      if (!button) return;
      if (button.id === 'mf-save-filter') return saveFilter();
      if (button.id === 'feed-showroom-btn') {
        const approved = filtered(feed).sort(compare).filter(l => l.status === 'APPROVED');
        return openShowroom?.(approved);
      }
      if (button.dataset.applyIntent) {
        const intent = window.CCMBSearch.parseIntent(feed.q, S.getState().species);
        const mode = button.dataset.applyIntent;
        const next = { ...feed };
        if ((mode === 'all' || mode === 'species') && intent.species) {
          next.item_type = 'BIRD';
          next.species_id = intent.species.id;
          next.accessory_category_id = '';
        }
        if ((mode === 'all' || mode === 'price') && intent.price) {
          next.priceMin = intent.price.priceMin;
          next.priceMax = intent.price.priceMax;
        }
        next.q = mode === 'all' ? intent.remainder : (mode === 'price' ? (intent.species ? intent.species.name + ' ' : '') + intent.remainder : intent.remainder);
        next.q = next.q.trim();
        byId('mf-bar').dataset.custom = '';
        return apply(next);
      }
      const { mfRemove, vmode } = button.dataset;
      if (mfRemove || button.matches('#fc-clear-btn, #empty-clear-filter')) {
        const next = { ...feed };
        remove(next, mfRemove, byId('mf-bar'));
        apply(next);
      } else if (button.matches('#mf-copy-filter-link')) {
        copyText(location.origin + '/' + hash(feed), 'Đã sao chép link bộ lọc — dán gửi qua Zalo nhé!');
      } else if (button.matches('#mf-copy-species-link')) {
        const key = button.dataset.speciesKey;
        const url = `${location.origin}/share?species=${encodeURIComponent(key)}`;
        copyText(url, 'Đã copy link loài — dán gửi khách qua Zalo!');
      } else if (vmode && vmode !== feed.viewMode) {
        window.CCMBCatalog.remember(vmode);
        apply({ ...feed, viewMode: vmode });
      }
    };
    update();
  }
  function unmount() {
    root = fields = null;
  }
  return { mount, update, apply, unmount };
};
