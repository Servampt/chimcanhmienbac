// =========================================================
// chimcanhmienbac — Store (State, Auth, Supabase RLS & Cache)
// KHÔNG tạo dữ liệu bán giả / đánh giá giả / sao giả.
// Graceful fallback khi chưa nối Supabase project mới.
// =========================================================

(function () {
  let sb = window.ccmbSb || null;
  const DEF = window.CCMB_DEFAULTS;
  const listeners = new Set();

  const VALID_LISTING_STATUSES = new Set(['PENDING', 'APPROVED', 'RESERVED', 'SOLD', 'REJECTED', 'HIDDEN']);
  const LISTING_SELECT = 'id,code,user_id,item_type,species_id,accessory_category_id,title,description,price,price_negotiable,age_group,gender,bird_traits,stock_qty,province,district,ward,contact_phone,contact_zalo,seller_type,status,is_pinned,images,video_url,view_count,favorite_count,created_at,updated_at,profiles:user_id(id,full_name,avatar_url,phone,zalo,is_verified_seller,sold_count,rating_avg,rating_count),species(id,name,slug,emoji),accessory_categories(id,name,slug,icon)';
  const LISTING_SELECT_EXT = LISTING_SELECT + ',comments_locked,contact_clicks';
  const LISTING_SELECT_V3 = LISTING_SELECT_EXT + ',original_price,bird_profile';
  const PROFILE_SELECT = 'id,email,full_name,phone,zalo,avatar_url,province,district,role,is_verified_seller,is_banned,sold_count,rating_avg,rating_count,created_at';
  let extrasColsReady = null; // null = chưa kiểm tra, true = đã chạy migration_final_polish.sql

  function isMissingColumnError(err) {
    const code = String(err?.code || '');
    const msg = String(err?.message || '').toLowerCase();
    return code === '42703' || msg.includes('comments_locked') || msg.includes('contact_clicks') || msg.includes('original_price') || msg.includes('bird_profile');
  }

  function listingSelectCols() {
    if (extrasColsReady === false) return LISTING_SELECT;
    return state.v3Ready ? LISTING_SELECT_V3 : LISTING_SELECT_EXT;
  }

  async function selectListingsWithFallback(builderFn) {
    let res = await builderFn(listingSelectCols());
    if (res.error && isMissingColumnError(res.error)) {
      if (state.v3Ready) {
        state.v3Ready = false;
        res = await builderFn(extrasColsReady === false ? LISTING_SELECT : LISTING_SELECT_EXT);
      }
      if (res.error && extrasColsReady !== false && isMissingColumnError(res.error)) {
        extrasColsReady = false;
        res = await builderFn(LISTING_SELECT);
      }
    } else if (!res.error && extrasColsReady === null) {
      extrasColsReady = true;
    }
    return res;
  }

  function canvasToBestBlob(canvas, quality = 0.8) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob && blob.type === 'image/webp') {
          return resolve({ blob, ext: 'webp' });
        }
        canvas.toBlob((jBlob) => {
          if (!jBlob) return reject(new Error('Không nén được ảnh.'));
          resolve({ blob: jBlob, ext: 'jpg' });
        }, 'image/jpeg', quality);
      }, 'image/webp', quality);
    });
  }

  function drawPhotoWatermark(canvas) {
    if (!canvas || !canvas.width || !canvas.height) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const brand = String(state.settings?.brand?.name || 'chimcanhmienbac').trim();
    const phone = String(state.settings?.contact?.hotline || '0985290542').trim();
    const text = phone ? `${brand} • ${phone}` : brand;
    const fontSize = Math.max(13, Math.min(34, Math.round(canvas.width * 0.028)));
    const padX = Math.max(12, Math.round(canvas.width * 0.022));
    const padY = Math.max(10, Math.round(canvas.height * 0.022));
    ctx.save();
    ctx.font = `700 ${fontSize}px "Be Vietnam Pro", system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = Math.max(4, Math.round(fontSize * 0.35));
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 1;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.fillText(text, canvas.width - padX, canvas.height - padY);
    ctx.restore();
  }

  // Some in-app browsers deny storage even for reads.
  const storage = {
    getItem(key) { try { return localStorage.getItem(key); } catch { return null; } },
    setItem(key, value) { try { localStorage.setItem(key, value); } catch {} },
    removeItem(key) { try { localStorage.removeItem(key); } catch {} }
  };
  const SWR_KEY = 'ccmb_public_swr_v1';
  const SWR_SCHEMA_VERSION = 1;
  const SWR_MAX_AGE_MS = 30 * 60 * 1000;
  const SWR_COMPACT_THRESHOLD = 1_200_000;
  const SWR_MAX_BYTES = 1_500_000;
  const PUBLIC_STATUSES = new Set(['APPROVED', 'RESERVED', 'SOLD']);
  const PUBLIC_LISTING_KEYS = [
    'id', 'code', 'user_id', 'item_type', 'species_id', 'accessory_category_id',
    'title', 'description', 'price', 'original_price', 'price_negotiable',
    'age_group', 'gender', 'bird_traits', 'bird_profile', 'stock_qty',
    'province', 'district', 'ward', 'seller_type', 'status', 'is_pinned',
    'images', 'video_url', 'view_count', 'favorite_count', 'contact_clicks',
    'comments_locked', 'created_at', 'updated_at', 'species', 'accessory_categories'
  ];

  function sanitizePublicListing(row, stripBase64 = false) {
    if (!row || typeof row !== 'object' || !PUBLIC_STATUSES.has(row.status)) return null;
    const out = {};
    for (const k of PUBLIC_LISTING_KEYS) {
      if (row[k] !== undefined) out[k] = row[k];
    }
    if (Array.isArray(out.images) && stripBase64) {
      out.images = out.images.filter((u) => typeof u === 'string' && !/^data:/i.test(u));
    }
    if (row.profiles && typeof row.profiles === 'object') {
      out.profiles = {
        id: row.profiles.id,
        full_name: row.profiles.full_name,
        avatar_url: row.profiles.avatar_url,
        is_verified_seller: row.profiles.is_verified_seller,
        sold_count: row.profiles.sold_count,
        rating_avg: row.profiles.rating_avg,
        rating_count: row.profiles.rating_count
      };
    }
    return out;
  }

  function sanitizePublicGuide(g) {
    if (!g || typeof g !== 'object' || g.is_published === false || !g.slug) return null;
    return {
      id: g.id, slug: g.slug, title: g.title, summary: g.summary, content: g.content,
      cover_image: g.cover_image, category: g.category, related_species_id: g.related_species_id,
      is_published: true, created_at: g.created_at, updated_at: g.updated_at
    };
  }

  function buildPublicSnapshot(stripBase64 = false) {
    return {
      schemaVersion: SWR_SCHEMA_VERSION,
      savedAt: Date.now(),
      v3Ready: Boolean(state.v3Ready),
      schemaReady: Boolean(state.schemaReady),
      settings: {
        brand: Object.assign({}, DEF.brand, state.settings.brand || {}),
        contact: shopContact(state.settings.contact),
        posting: Object.assign({}, DEF.posting, state.settings.posting || {}),
        shipping_policy: JSON.parse(JSON.stringify(state.settings.shipping_policy || DEF.shipping_policy)),
        youtube_channel_id: typeof state.settings.youtube_channel_id === 'string' ? state.settings.youtube_channel_id : ''
      },
      species: Array.isArray(state.species) ? state.species.map((s) => ({
        id: s.id, name: s.name, slug: s.slug, image_url: s.image_url,
        emoji: s.emoji, group_type: s.group_type, is_active: s.is_active, sort_order: s.sort_order
      })) : [],
      accessoryCategories: Array.isArray(state.accessoryCategories) ? state.accessoryCategories.map((c) => ({
        id: c.id, name: c.name, slug: c.slug, icon: c.icon, is_active: c.is_active, sort_order: c.sort_order
      })) : [],
      locations: Array.isArray(state.locations) ? state.locations.map((l) => ({
        id: l.id, province: l.province, district: l.district, is_featured: l.is_featured, sort_order: l.sort_order
      })) : [],
      listings: Array.isArray(state.listings) ? state.listings.map((r) => sanitizePublicListing(r, stripBase64)).filter(Boolean) : [],
      guides: Array.isArray(state.guides) ? state.guides.map(sanitizePublicGuide).filter(Boolean) : []
    };
  }

  function writePublicCache() {
    if (!state.schemaReady) return false;
    try {
      let json = JSON.stringify(buildPublicSnapshot(false));
      if (json.length > SWR_COMPACT_THRESHOLD) {
        json = JSON.stringify(buildPublicSnapshot(true));
      }
      if (json.length > SWR_MAX_BYTES) return false;
      localStorage.setItem(SWR_KEY, json);
      state.cacheSavedAt = Date.now();
      return true;
    } catch { return false; }
  }

  function readPublicCache(now = Date.now()) {
    const raw = storage.getItem(SWR_KEY);
    if (!raw || raw.length > SWR_MAX_BYTES) return null;
    try {
      const snap = JSON.parse(raw);
      if (!snap || typeof snap !== 'object') return null;
      if (snap.schemaVersion !== SWR_SCHEMA_VERSION) return null;
      if (!Number.isFinite(snap.savedAt)) return null;
      const age = now - snap.savedAt;
      if (age < -60_000 || age >= SWR_MAX_AGE_MS) return null;
      if (!Array.isArray(snap.listings) || !Array.isArray(snap.species)) return null;
      return snap;
    } catch { return null; }
  }

  function invalidatePublicCache() {
    storage.removeItem(SWR_KEY);
    state.fromCache = false;
    state.cacheSavedAt = 0;
    state.cacheNotice = '';
  }

  function hydratePublicCache(now = Date.now()) {
    if (!sb || state.ready) return false;
    const snap = readPublicCache(now);
    if (!snap) return false;
    const listings = snap.listings.map((r) => sanitizePublicListing(r, false)).filter(Boolean);
    if (!listings.length && !snap.guides?.length) return false;
    const s = snap.settings && typeof snap.settings === 'object' ? snap.settings : {};
    state.settings = {
      brand: Object.assign({}, DEF.brand, s.brand || {}),
      contact: shopContact(s.contact),
      posting: Object.assign({}, DEF.posting, s.posting || {}),
      shipping_policy: JSON.parse(JSON.stringify(s.shipping_policy || DEF.shipping_policy)),
      youtube_channel_id: typeof s.youtube_channel_id === 'string' ? s.youtube_channel_id : ''
    };
    if (snap.species.length) state.species = snap.species;
    if (Array.isArray(snap.accessoryCategories) && snap.accessoryCategories.length) state.accessoryCategories = snap.accessoryCategories;
    if (Array.isArray(snap.locations) && snap.locations.length) state.locations = snap.locations;
    state.listings = listings;
    state.guides = Array.isArray(snap.guides) ? snap.guides.map(sanitizePublicGuide).filter(Boolean) : [];
    state.v3Ready = Boolean(snap.v3Ready);
    state.schemaReady = snap.schemaReady !== false;
    state.ready = true;
    state.loading = false;
    state.error = null;
    state.fromCache = true;
    state.staleRefreshing = true;
    state.cacheSavedAt = snap.savedAt;
    state.cacheNotice = '';
    applyAccentColor();
    emit('swr-hydrate');
    return true;
  }

  const state = {
    live: Boolean(sb),
    ready: false,
    loading: Boolean(sb),
    schemaReady: false,
    fromCache: false,
    staleRefreshing: false,
    cacheSavedAt: 0,
    cacheNotice: '',
    error: null,
    session: null,
    authReady: false,
    authError: '',
    user: null,
    selectedProvince: storage.getItem('ccmb_province') || 'Hà Nội',
    inlineEdit: storage.getItem('ccmb_inline_edit') === '1',
    settings: {
      brand: Object.assign({}, DEF.brand),
      contact: Object.assign({}, DEF.contact),
      posting: Object.assign({}, DEF.posting),
      shipping_policy: JSON.parse(JSON.stringify(DEF.shipping_policy))
    },
    species: JSON.parse(JSON.stringify(DEF.species)),
    accessoryCategories: JSON.parse(JSON.stringify(DEF.accessory_categories)),
    locations: JSON.parse(JSON.stringify(DEF.locations)),
    listings: [],
    myListings: [],
    v3Ready: false,
    guides: [],
    feedbacks: [],
    feedbacksReady: false,
    favorites: new Set(),
    savedSearches: [],
    notifications: [],
    cloneDraft: null,
    // Admin caches
    adminListings: [],
    adminUsers: [],
    adminUsersLoaded: false,
    adminContacts: [],
    adminReports: [],
    adminComments: [],
    adminFeedbacks: [],
    adminGuides: []
  };

  function emit(reason) {
    listeners.forEach((fn) => {
      try { fn(state, reason); } catch (e) { console.error(e); }
    });
  }

  // Older settings may contain blank contact fields. Only use the approved shop identity.
  function shopContact(value) {
    const contact = { ...DEF.contact, ...value };
    for (const key of ['hotline', 'contact_name', 'zalo_url']) {
      if (contact[key] !== DEF.contact[key]) contact[key] = DEF.contact[key];
    }
    return contact;
  }

  function applyAccentColor() {
    const accent = state.settings?.brand?.accent_color;
    const color = ['#1a4f35', '#1f5c3e'].includes(accent) ? '#164733' : accent;
    if (color && /^#[0-9a-fA-F]{6}$/.test(color)) {
      document.documentElement.style.setProperty('--primary', color);
    }
  }

  function formatVND(val, negotiable = false) {
    if (val === null || val === undefined || val === '' || Number(val) === 0) {
      return negotiable ? 'Thương lượng' : 'Liên hệ';
    }
    return Number(val).toLocaleString('vi-VN') + ' đ';
  }

  function timeAgo(iso) {
    if (!iso) return '';
    const diff = Math.max(0, Date.now() - new Date(iso).getTime());
    const min = Math.floor(diff / 60000);
    if (min < 1) return 'Vừa xong';
    if (min < 60) return `${min} phút trước`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr} giờ trước`;
    const day = Math.floor(hr / 24);
    if (day < 30) return `${day} ngày trước`;
    return new Date(iso).toLocaleDateString('vi-VN');
  }

  // Bound thenables as well as fetch: an SDK waiting for auth may not reach fetch at all.
  async function publicRead(build, timeout = 8000) {
    const controller = new AbortController();
    let timer;
    try {
      const deadline = new Promise(resolve => {
        timer = setTimeout(() => {
          controller.abort();
          resolve({ error: { message: 'Hết thời gian chờ' } });
        }, timeout);
      });
      const query = build(controller.signal);
      return await Promise.race([query.abortSignal ? query.abortSignal(controller.signal) : query, deadline]);
    } catch (error) { return { error }; }
    finally { clearTimeout(timer); }
  }

  let publicVersion = 0;
  let guideRequest;
  let guidesFresh = false;
  async function ensureGuides() {
    if (!sb || !state.v3Ready || (state.guides.length && guidesFresh)) return;
    if (guideRequest) return guideRequest;
    const version = publicVersion;
    guideRequest = publicRead(() => sb.from('care_guides')
      .select('id,slug,title,summary,content,cover_image,category,related_species_id,is_published,created_at,updated_at')
      .eq('is_published', true).order('created_at', { ascending: false }).limit(100))
      .then(({ data, error }) => {
        if (version !== publicVersion) return;
        if (!error && Array.isArray(data)) {
          state.guides = data;
          guidesFresh = true;
          writePublicCache();
        } else {
          guideRequest = null;
        }
      });
    return guideRequest;
  }

  async function refreshPublicData() {
    if (!sb) return;
    const version = ++publicVersion;
    if (state.fromCache && state.listings.length) {
      state.staleRefreshing = true;
      state.cacheNotice = '';
    } else {
      state.loading = true;
    }
    state.error = null;
    try {
      const settings = publicRead(() => sb.from('site_settings').select('key,value')).then(({data, error}) => {
        if (version !== publicVersion) return;
        const values = new Map(!error && Array.isArray(data) ? data.filter(Boolean).map(r => [r.key, r.value]) : []);
        for (const key of ['brand', 'posting', 'shipping_policy']) state.settings[key] = { ...DEF[key], ...values.get(key) };
        state.settings.contact = shopContact(values.get('contact'));
        state.settings.youtube_channel_id = values.get('youtube_channel_id') || '';
        state.v3Ready = values.get('v3_flagship') === true;
        applyAccentColor();
      });
      const catalog = [
        publicRead(() => sb.from('species').select('id,name,slug,image_url,emoji,group_type,is_active,sort_order').order('sort_order')),
        publicRead(() => sb.from('accessory_categories').select('id,name,slug,icon,is_active,sort_order').order('sort_order')),
        publicRead(() => sb.from('locations').select('id,province,district,is_featured,sort_order').order('sort_order')),
        publicRead(() => sb.from('customer_feedbacks').select('id,image_url,caption,customer_area,species_name,delivered_at,is_visible,sort_order,created_at')
          .eq('is_visible', true).order('sort_order').order('created_at', { ascending: false }).limit(24))
      ];
      // Give the version flag a short head start. A stalled settings request must not
      // consume the listings budget. Never request optional columns without the flag.
      let previewTimer;
      const readListings = () => publicRead(async signal => {
        let timer;
        await Promise.race([settings, new Promise(resolve => { timer = setTimeout(resolve, 400); })]);
        clearTimeout(timer);
        const query = cols => sb.from('listings').select(cols).in('status', ['APPROVED', 'RESERVED', 'SOLD'])
          .order('is_pinned', { ascending: false }).order('created_at', { ascending: false }).limit(200).abortSignal(signal);
        const extended = state.v3Ready;
        const result = await selectListingsWithFallback(query);
        return { ...result, extended };
      });
      const listings = (async () => {
        let result = await readListings();
        // Only retry transient reads, never authorization or schema failures.
        if (version === publicVersion && result.error && (result.status >= 500 ||
            /fetch|network|offline|load failed|timeout|hết thời gian/i.test(result.error.message))) {
          await new Promise(resolve => setTimeout(resolve, 350));
          if (version === publicVersion) result = await readListings();
        }
        if (version !== publicVersion || result.error || !Array.isArray(result.data)) return result;
        // Avoid a second paint on fast connections, but don't block the first feed on metadata.
        if (!state.ready && result.data.length) previewTimer = setTimeout(() => {
          if (version !== publicVersion || state.ready) return;
          Object.assign(state, { listings: result.data, schemaReady: true, ready: true, loading: false });
          emit('feed-preview');
        }, 100);
        await settings;
        if (version !== publicVersion || result.extended || !state.v3Ready || !result.data.length) return result;
        // A late version flag must not trigger another download of all inline images.
        const extra = await publicRead(() => sb.from('listings').select('id,original_price,bird_profile')
          .in('status', ['APPROVED', 'RESERVED', 'SOLD']).order('is_pinned', { ascending: false })
          .order('created_at', { ascending: false }).limit(200), 3000);
        if (extra.error || !Array.isArray(extra.data)) return result;
        const byId = new Map(extra.data.map(row => [row.id, row]));
        return { data: result.data.map(row => {
          const details = byId.get(row.id);
          return details ? { ...row, original_price: details.original_price, bird_profile: details.bird_profile } : row;
        }) };
      })();
      const [, response, species, accessories, locations, feedback] = await Promise.all([settings, listings, ...catalog]);
      clearTimeout(previewTimer);
      if (version !== publicVersion) return;
      for (const [key, result] of Object.entries({species, accessoryCategories: accessories, locations})) {
        if (!result.error && Array.isArray(result.data) && result.data.length) state[key] = result.data;
      }
      state.feedbacksReady = !feedback.error && Array.isArray(feedback.data);
      state.feedbacks = state.feedbacksReady ? feedback.data.filter(item => item.image_url?.trim()) : [];
      const list = response;
      if (list.error || !Array.isArray(list.data)) {
        if (list.error?.code === '42P01') state.schemaReady = false;
        if (state.fromCache && state.listings.length && list.error?.code !== '42P01') {
          state.error = null;
          state.cacheNotice = 'Đang hiển thị bản lưu tạm — chưa cập nhật được dữ liệu mới.';
        } else {
          state.error = 'Chưa tải được danh sách tin. Vui lòng kiểm tra kết nối.';
        }
      } else {
        state.schemaReady = true;
        state.listings = list.data;
        state.fromCache = false;
        state.cacheNotice = '';
        guidesFresh = false;
        guideRequest = null;
        if (!state.v3Ready) state.guides = [];
        writePublicCache();
      }
    } catch {
      if (version === publicVersion) {
        if (state.fromCache && state.listings.length) {
          state.cacheNotice = 'Đang hiển thị bản lưu tạm — chưa cập nhật được dữ liệu mới.';
        } else {
          state.error = 'Chưa tải được dữ liệu. Vui lòng thử lại.';
        }
      }
    } finally {
      if (version === publicVersion) {
        state.loading = false;
        state.staleRefreshing = false;
        state.ready = true;
        emit();
      }
    }
  }

  // Invalidate all outstanding private reads when the identity or role changes.
  let authVersion = 0;
  let pendingSession = null;
  let userRead = 0;

  function clearPrivateData() {
    storagePreview = null;
    Object.assign(state, {
      user: null, session: null, myListings: [], favorites: new Set(), savedSearches: [],
      notifications: [], cloneDraft: null, inlineEdit: false, adminUsersLoaded: false,
      adminListings: [], adminUsers: [], adminContacts: [], adminReports: [],
      adminComments: [], adminFeedbacks: [], adminGuides: []
    });
  }

  function endSession(message = '') {
    authVersion++;
    pendingSession = null;
    clearPrivateData();
    storage.removeItem('ccmb_inline_edit');
    state.authReady = true;
    state.authError = message;
    emit();
  }

  const unverified = 'Không thể xác minh tài khoản. Vui lòng thử lại hoặc đăng nhập lại.';

  async function refreshUserData(session = state.session) {
    if (!sb || !session?.access_token) return;
    const version = authVersion;
    const read = ++userRead;
    const stale = () => version !== authVersion || read !== userRead;
    const uid = session.user.id;
    const { data: profile, error } = await sb.from('profiles').select(PROFILE_SELECT).eq('id', uid).maybeSingle();
    if (stale()) return;
    if (error || profile?.id !== uid || !['ADMIN', 'USER'].includes(profile.role) || profile.is_banned !== false) {
      endSession(profile?.is_banned ? 'Tài khoản đã bị tạm khóa.' : unverified);
      return;
    }
    if (state.user && state.user.role !== profile.role) {
      clearPrivateData();
      state.authReady = false;
      emit();
    }
    const [myRes, favRes, ssRes, notiRes] = await Promise.all([
      selectListingsWithFallback((cols) => sb.from('listings').select(cols).eq('user_id', uid).order('created_at', { ascending: false })),
      sb.from('favorites').select('listing_id').eq('user_id', uid),
      sb.from('saved_searches').select('id,keyword,filters,notify_enabled,created_at').eq('user_id', uid).order('created_at', { ascending: false }),
      sb.from('notifications').select('id,title,body,link,type,is_read,created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(40)
    ]);

    if (stale()) return;
    state.session = session;
    state.user = profile;
    state.myListings = Array.isArray(myRes.data) ? myRes.data : [];
    state.favorites = new Set(Array.isArray(favRes.data) ? favRes.data.map((f) => f.listing_id) : []);
    state.savedSearches = Array.isArray(ssRes.data) ? ssRes.data : [];
    state.notifications = Array.isArray(notiRes.data) ? notiRes.data : [];

    if (state.user.role === 'ADMIN') {
      state.inlineEdit = storage.getItem('ccmb_inline_edit') === '1';
      await refreshAdminData();
      if (stale()) return;
    } else {
      state.inlineEdit = false;
      storage.setItem('ccmb_inline_edit', '0');
    }
    state.authReady = true;
    state.authError = '';
    emit();
  }

  async function refreshAdminData() {
    const admin = state.user;
    if (!sb || state.user?.role !== 'ADMIN') return;
    const [allRes, ctRes, rpRes] = await Promise.all([
      selectListingsWithFallback((cols) => sb.from('listings').select(cols + ',admin_note').order('created_at', { ascending: false }).limit(300)),
      sb.from('contact_messages').select('id,name,phone_or_zalo,email,subject,message,status,admin_note,created_at').order('created_at', { ascending: false }).limit(100),
      sb.from('reports').select('id,listing_id,reason,details,status,admin_note,created_at,listings(id,code,title)').order('created_at', { ascending: false }).limit(100)
    ]);
    if (admin !== state.user) return;
    if (!allRes.error && Array.isArray(allRes.data)) state.adminListings = allRes.data;
    if (!ctRes.error && Array.isArray(ctRes.data)) state.adminContacts = ctRes.data;
    if (!rpRes.error && Array.isArray(rpRes.data)) state.adminReports = rpRes.data;
    await Promise.all([fetchAdminComments(), fetchAdminFeedbacks(), fetchAdminGuides()]);
  }

  async function fetchAdminGuides() {
    const admin = state.user;
    if (!sb || state.user?.role !== 'ADMIN' || !state.v3Ready) {
      state.adminGuides = [];
      return [];
    }
    const res = await sb.from('care_guides')
      .select('id,slug,title,summary,content,cover_image,category,related_species_id,is_published,created_at,updated_at')
      .order('updated_at', { ascending: false }).limit(200);
    if (admin !== state.user) return [];
    state.adminGuides = (!res.error && Array.isArray(res.data)) ? res.data : [];
    return state.adminGuides;
  }

  async function fetchAdminFeedbacks() {
    const admin = state.user;
    if (!sb || state.user?.role !== 'ADMIN') return [];
    const res = await sb.from('customer_feedbacks')
      .select('id,image_url,caption,customer_area,species_name,delivered_at,is_visible,sort_order,created_at')
      .order('sort_order', { ascending: true }).order('created_at', { ascending: false }).limit(100);
    if (admin !== state.user) return [];
    if (!res.error && Array.isArray(res.data)) {
      state.feedbacksReady = true;
      state.adminFeedbacks = res.data;
    } else {
      state.adminFeedbacks = [];
    }
    return state.adminFeedbacks;
  }

  async function fetchAdminComments() {
    const admin = state.user;
    if (!sb || state.user?.role !== 'ADMIN') return [];
    let res = await sb.from('comments')
      .select('id,listing_id,user_id,content,is_anonymous,guest_label,is_pinned,created_at,listings(id,code,title),profiles:user_id(full_name,email,role)')
      .order('created_at', { ascending: false }).limit(100);
    if (res.error) {
      // Fallback nếu chưa chạy migration_anonymous_comments.sql
      res = await sb.from('comments')
        .select('id,listing_id,user_id,content,created_at,listings(id,code,title),profiles:user_id(full_name,email,role)')
        .order('created_at', { ascending: false }).limit(100);
    }
    if (admin !== state.user) return [];
    state.adminComments = (!res.error && Array.isArray(res.data)) ? res.data : [];
    return state.adminComments;
  }

  async function init() {
    applyAccentColor();
    hydratePublicCache();
    if (!sb && typeof window.ccmbLoadSupabaseAsync === 'function') {
      sb = await window.ccmbLoadSupabaseAsync();
      if (!sb) sb = await window.ccmbLoadSupabaseAsync();
      state.live = Boolean(sb);
    }
    if (!sb) {
      state.ready = true;
      state.loading = false;
      state.error = 'Chưa kết nối được với cửa hàng.';
      endSession();
      return;
    }
    // onAuthStateChange runs under the SDK lock. Never await a Supabase call inside it.
    sb.auth.onAuthStateChange((_event, session) => { syncSession(session); });
    await refreshPublicData();
  }

  function syncSession(session, force = false) {
    const token = session?.access_token;
    if (!token || !session.user?.id) {
      endSession();
      return Promise.resolve();
    }
    if (pendingSession?.token === token) return pendingSession.ready;
    if (!force && state.session?.access_token === token && state.user) return Promise.resolve();

    const version = ++authVersion;
    if (state.user?.id !== session.user.id) {
      if (state.user) storage.removeItem('ccmb_inline_edit');
      clearPrivateData();
      state.authReady = false;
      state.authError = '';
      emit();
    }
    const ready = new Promise((resolve) => setTimeout(resolve, 0)).then(async () => {
      if (version !== authVersion) return;
      // A cached session alone is not proof of identity. Resolve the token at Auth.
      const { data, error } = await sb.auth.getUser(token);
      if (version !== authVersion) return;
      if (error || data?.user?.id !== session.user.id) return endSession(unverified);
      await refreshUserData(session);
    }).catch(() => {
      if (version === authVersion) endSession(unverified);
    }).finally(() => {
      if (version === authVersion) pendingSession = null;
    });
    pendingSession = { token, ready };
    return ready;
  }

  async function revalidateSession() {
    if (!sb) return;
    const version = authVersion;
    const { data, error } = await sb.auth.getSession();
    if (version !== authVersion) return pendingSession?.ready;
    if (error) return endSession(unverified);
    await syncSession(data?.session, true);
  }

  async function finishLogin(session, message) {
    await syncSession(session);
    if (!session || !state.authReady || state.session?.access_token !== session.access_token) {
      return { ok: false, message: state.authError || unverified };
    }
    return { ok: true, message };
  }

  // ---------- Auth ----------
  async function signIn(email, password) {
    if (!sb) return { ok: false, message: 'Chưa kết nối Supabase mới cho chimcanhmienbac.' };
    const { data, error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    if (error) return { ok: false, message: error.message };
    return finishLogin(data?.session, 'Đăng nhập thành công!');
  }

  async function signUp(email, password, fullName) {
    if (!sb) return { ok: false, message: 'Chưa kết nối Supabase mới cho chimcanhmienbac.' };
    const { data, error } = await sb.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: String(fullName || '').trim() } }
    });
    if (error) return { ok: false, message: error.message };
    if (!data?.session) return { ok: true, message: 'Đăng ký thành công! Vui lòng kiểm tra email để xác nhận.' };
    return finishLogin(data.session, 'Đăng ký & đăng nhập thành công!');
  }

  async function signOut() {
    try {
      const { error } = sb ? await sb.auth.signOut() : {};
      if (error) return { ok: false, message: 'Chưa đăng xuất được. Vui lòng thử lại.' };
      if (state.session || state.authError || pendingSession) endSession();
      return { ok: true };
    } catch {
      return { ok: false, message: 'Không thể đăng xuất. Hãy kiểm tra kết nối.' };
    }
  }

  async function updateProfile(fields) {
    if (!sb || !state.user?.id) return { ok: false, message: 'Vui lòng đăng nhập.' };
    const { error } = await sb.from('profiles').update({
      full_name: fields.full_name,
      phone: fields.phone,
      zalo: fields.zalo,
      province: fields.province,
      district: fields.district
    }).eq('id', state.user.id);
    if (error) return { ok: false, message: error.message };
    await refreshUserData();
    return { ok: true };
  }

  // Storage policies use the authenticated UID as the first path component.
  const mediaTypes = new Map([
    ['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp'],
    ['video/mp4', 'mp4'], ['video/webm', 'webm'], ['video/quicktime', 'mov']
  ]);
  const loginRequired = 'Phiên đăng nhập không còn hợp lệ. Hãy đăng nhập lại rồi thử tải lên.';
  const failed = message => ({ ok: false, message });

  // Evidence from actual uploads only. No test file, path, or error text is saved.
  function getUploadStatus(status) {
    const key = `ccmb_upload:${window.CCMB_SUPABASE_CONFIG?.url}:${state.user?.id}`;
    try {
      if (status) localStorage.setItem(key, status);
      return localStorage.getItem(key);
    } catch { return null; }
  }

  function uploadError(error) {
    const code = Number(error?.statusCode || error?.status);
    const text = [error?.message, error?.error, error?.code, error?.cause?.message].join(' ');
    if (code === 401 || /jwt|session|expired/i.test(text)) return loginRequired;
    if (code === 413 || /too large|size limit|maximum allowed size|payload|entitytoolarge/i.test(text))
      return 'Tệp quá lớn. Hãy nén tệp hoặc kiểm tra giới hạn dung lượng Storage.';
    if (code === 415 || /mime|unsupported|file type|invalid format/i.test(text))
      return 'Định dạng chưa được hỗ trợ. Dùng JPG, PNG, WebP hoặc MP4, WebM, MOV.';
    if (/bucket.*(not found|does not exist)|nosuchbucket/i.test(text))
      return 'Chưa có bucket listings. Nhờ Admin chạy migration_storage_rls_fix.sql.';
    if (code === 403 || /row.level security|\bRLS\b|permission denied|forbidden|accessdenied|42501/i.test(text)) {
      getUploadStatus('denied');
      return 'Storage từ chối tải lên. Hãy đăng nhập lại hoặc nhờ Admin kiểm tra quyền và chạy migration_storage_rls_fix.sql.';
    }
    if (/network|fetch|timeout|load failed|offline|connection/i.test(text) || code >= 500)
      return 'Không kết nối được Storage. Kiểm tra mạng rồi thử lại.';
    return 'Chưa tải được tệp. Vui lòng thử lại hoặc liên hệ quản trị viên.';
  }

  async function uploadMedia(file, kind) {
    const uid = state.user?.id;
    if (!sb || !uid || !state.authReady) return failed(loginRequired);
    if ((kind === 'feedback' || kind === 'guide') && state.user.role !== 'ADMIN') {
      return failed(kind === 'guide' ? 'Chỉ Admin được tải ảnh cẩm nang.' : 'Chỉ Admin được tải ảnh feedback.');
    }
    if (!file?.size) return failed('Tệp trống hoặc không đọc được. Hãy chọn lại tệp.');
    if (file.size > 45 * 1024 * 1024) return failed('Tệp vượt quá 45 MB. Hãy nén tệp hoặc dán link YouTube/TikTok.');
    const video = kind === 'video';
    const suffix = file.name?.split('.').pop()?.toLowerCase();
    const mime = file.type?.toLowerCase() || [...mediaTypes].find(([,ext]) => ext === suffix)?.[0];
    const ext = mediaTypes.get(mime);
    if (!ext || video !== mime.startsWith('video/')) return failed(video ? 'Chọn video MP4, WebM hoặc MOV.' : 'Chọn ảnh JPG, PNG hoặc WebP.');
    try {
      // The SDK refreshes the session if needed; verify the user at Auth, not from localStorage.
      const { data, error } = await sb.auth.getUser();
      if (error) return failed(/fetch|network|timeout|load failed/i.test(error.message) ? uploadError(error) : loginRequired);
      if (data?.user?.id !== uid || state.user?.id !== uid || state.user.is_banned) return failed(loginRequired);
      const folder = kind === 'feedback' ? 'feedbacks'
        : kind === 'guide' ? `${uid}/guides`
        : `${uid}/${video ? 'videos' : 'images'}`;
      const key = Array.from(crypto.getRandomValues(new Uint32Array(3)), n => n.toString(16)).join('-');
      const path = `${folder}/${Date.now()}-${key}.${ext}`;
      const bucket = sb.storage.from('listings');
      const result = await bucket.upload(path, file, { contentType: mime, upsert: false });
      if (result.error) return failed(uploadError(result.error));
      if (state.user?.id !== uid) return failed(loginRequired);
      getUploadStatus('ok');
      const url = bucket.getPublicUrl(path).data?.publicUrl;
      return url ? { ok: true, url } : failed('Không lấy được đường dẫn tệp vừa tải.');
    } catch (error) {
      return failed(uploadError(error));
    }
  }

  const uploadListingImage = blob => uploadMedia(blob, 'image');
  const uploadListingVideo = file => uploadMedia(file, 'video');
  const uploadFeedbackImage = blob => uploadMedia(blob, 'feedback');
  const uploadGuideImage = blob => uploadMedia(blob, 'guide');


  // ---------- Listings ----------
  async function saveListing(payload) {
    if (!sb || !state.user?.id) return { ok: false, message: 'Vui lòng đăng nhập và kết nối Supabase trước khi đăng tin.' };
    const isAdmin = state.user.role === 'ADMIN';
    if (payload.id && !isAdmin && !state.myListings.some((l) => l.id === payload.id && l.user_id === state.user.id)) {
      return { ok: false, message: 'Bạn không có quyền sửa tin này.' };
    }
    const row = {
      item_type: payload.item_type === 'ACCESSORY' ? 'ACCESSORY' : 'BIRD',
      species_id: payload.item_type === 'BIRD' ? (payload.species_id || null) : null,
      accessory_category_id: payload.item_type === 'ACCESSORY' ? (payload.accessory_category_id || null) : null,
      title: String(payload.title || '').trim(),
      description: String(payload.description || '').trim(),
      price: payload.price_negotiable || !payload.price ? null : Math.max(0, Number(payload.price) || 0),
      price_negotiable: Boolean(payload.price_negotiable),
      age_group: payload.age_group || (payload.item_type === 'ACCESSORY' ? 'NA' : 'ADULT'),
      gender: payload.gender || 'UNKNOWN',
      bird_traits: String(payload.bird_traits || '').trim(),
      stock_qty: Math.max(0, Number(payload.stock_qty) || 1),
      province: payload.province || 'Hà Nội',
      district: String(payload.district || '').trim(),
      ward: String(payload.ward || '').trim(),
      contact_phone: String(payload.contact_phone || '').trim(),
      contact_zalo: String(payload.contact_zalo || '').trim(),
      images: Array.isArray(payload.images) ? payload.images : [],
      video_url: String(payload.video_url || '').trim()
    };

    if (state.v3Ready) {
      const rawOrig = payload.original_price;
      const origNum = (rawOrig === '' || rawOrig === null || rawOrig === undefined) ? null : Number(rawOrig);
      if (row.price_negotiable || !row.price || !Number.isFinite(origNum) || origNum <= row.price) {
        row.original_price = null;
      } else {
        row.original_price = Math.round(origNum);
      }
      if (payload.bird_profile && typeof payload.bird_profile === 'object') {
        const bp = {};
        for (const k of ['tameness', 'origin', 'plumage', 'diet', 'style', 'notes']) {
          const v = String(payload.bird_profile[k] || '').trim();
          if (v) bp[k] = v.slice(0, 600);
        }
        row.bird_profile = bp;
      }
    }

    if (payload.id) {
      const existing = state.adminListings.find((l) => l.id === payload.id)
        || state.myListings.find((l) => l.id === payload.id)
        || state.listings.find((l) => l.id === payload.id);
      if (isAdmin) {
        // Chỉ đổi status khi truyền trạng thái hợp lệ; giữ nguyên trạng thái cũ (vd: REJECTED) nếu bỏ trống.
        const nextStatus = typeof payload.status === 'string' ? payload.status.trim() : '';
        if (VALID_LISTING_STATUSES.has(nextStatus)) row.status = nextStatus;
        if (payload.seller_type) row.seller_type = payload.seller_type;
        if (typeof payload.is_pinned === 'boolean') row.is_pinned = payload.is_pinned;
        if (typeof payload.admin_note === 'string') row.admin_note = payload.admin_note.trim();
      }
      const { data, error } = await sb.from('listings').update(row).eq('id', payload.id).select(listingSelectCols()).single();
      if (error) return { ok: false, message: error.message };
      if (existing) {
        const oldMedia = [...(Array.isArray(existing.images) ? existing.images : []), existing.video_url].filter(Boolean);
        const newMedia = new Set([...row.images, row.video_url].filter(Boolean));
        const removed = oldMedia.filter((u) => !newMedia.has(u));
        if (removed.length) await removeStorageFilesBestEffort(removed);
      }
      invalidatePublicCache();
      await Promise.all([refreshPublicData(), refreshUserData()]);
      return { ok: true, data };
    }

    row.user_id = state.user.id;
    row.seller_type = isAdmin ? (payload.seller_type || 'SHOP') : 'PERSONAL';
    row.status = isAdmin ? (payload.status || (state.settings.posting.auto_publish_shop ? 'APPROVED' : 'PENDING')) : 'PENDING';
    if (isAdmin) {
      row.is_pinned = Boolean(payload.is_pinned);
      if (typeof payload.admin_note === 'string') row.admin_note = payload.admin_note.trim();
    }

    const { data, error } = await sb.from('listings').insert(row).select(listingSelectCols()).single();
    if (error) return { ok: false, message: error.message };
    invalidatePublicCache();
    await Promise.all([refreshPublicData(), refreshUserData()]);
    return { ok: true, data };
  }

  // Compare the previous URL atomically: another admin may have edited it since preview.
  async function attachYouTube(id, previous, videoId) {
    if (!sb || state.user?.role !== 'ADMIN' || !id || !/^[\w-]{11}$/.test(videoId)) return false;
    const video_url = 'https://www.youtube.com/watch?v=' + videoId;
    const query = sb.from('listings').update({ video_url }).eq('id', id);
    const guard = previous == null ? query.is('video_url', null) : query.eq('video_url', previous);
    const { data, error } = await guard.select('id').maybeSingle();
    if (error || !data) return false;
    for (const rows of [state.adminListings, state.listings, state.myListings]) {
      const row = rows.find(item => item.id === id);
      if (row) row.video_url = video_url;
    }
    invalidatePublicCache();
    writePublicCache();
    emit();
    return true;
  }

  async function patchListing(id, patch) {
    if (!sb || !id) return { ok: false, message: 'Không thể cập nhật tin.' };
    const { error } = await sb.from('listings').update(patch).eq('id', id);
    if (error) return { ok: false, message: error.message };
    invalidatePublicCache();
    await Promise.all([refreshPublicData(), refreshUserData()]);
    return { ok: true };
  }

  // Never use the capped UI caches as evidence that an object is unused.
  const storagePage = 100;
  const mediaSources = {
    listings: ['id', 'images', 'video_url'],
    customer_feedbacks: ['id', 'image_url'],
    care_guides: ['id', 'cover_image', 'content'],
    species: ['id', 'image_url'],
    profiles: ['id', 'avatar_url'],
    site_settings: ['key', 'value']
  };
  let storagePreview = null;

  function projectOrigin() {
    try {
      const url = new URL(window.CCMB_SUPABASE_CONFIG?.url);
      if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) return '';
      if (sb?.supabaseUrl && new URL(sb.supabaseUrl).origin !== url.origin) return '';
      return url.origin;
    } catch { return ''; }
  }

  function isSafeStoragePath(path) {
    return typeof path === 'string' && path.length > 0 && path.length <= 1024 &&
      !/[\\%:?#\x00-\x1f\x7f]/.test(path) && !path.includes('..') &&
      path.split('/').every(part => part && part !== '.' && part.trim() === part);
  }

  function storageKey(pathname) {
    const key = decodeURIComponent(pathname).match(/^\/storage\/v1\/(?:object|render\/image)\/(?:(?:public|authenticated|sign)\/)?listings\/(.+)$/)?.[1];
    return isSafeStoragePath(key) ? key : null;
  }

  function extractStoragePath(rawUrl) {
    if (typeof rawUrl !== 'string' || /[\\\x00-\x1f\x7f]/.test(rawUrl)) return null;
    try {
      // Validate the raw path before URL can silently normalize /../, /%2e/ or backslashes.
      const raw = rawUrl.trim();
      const match = raw.match(/^https?:\/\/[^/?#\s]+(\/[^?#]*)/i);
      if (!match || /%2f/i.test(match[1])) return null;
      const parsed = new URL(raw);
      if (parsed.origin !== projectOrigin() || parsed.username || parsed.password) return null;
      return storageKey(match[1]);
    } catch { return null; }
  }

  function collectReferences(value, refs, origin) {
    // Be conservative for protection: browsers normalize dot segments. Never use this
    // normalization to derive a deletion target (extractStoragePath is stricter).
    const protect = raw => {
      try {
        const url = new URL(raw);
        if (url.origin !== origin) return;
        const path = storageKey(url.pathname);
        if (path) refs.add(path);
      } catch { /* Not a Storage URL. */ }
    };
    // JSON keys as well as values can contain URLs. No depth limit on nested settings.
    const pending = [value];
    while (pending.length) {
      const item = pending.pop();
      if (item && typeof item === 'object') {
        for (const key of Object.keys(item)) pending.push(key, item[key]);
      } else if (typeof item === 'string' && /https?:\/\//i.test(item)) {
        protect(item);
        // Inline Markdown, autolinks, bare URLs, multiple links, punctuation and titles.
        for (const [url] of item.matchAll(/https?:\/\/[^\s<>"\x60]+/gi)) {
          protect(url);
          protect(url.replace(/[.,;!*:'\])]+$/, ''));
          protect(url.split(/[\[\]()'*,;]/, 1)[0]);
        }
      }
    }
  }

  function storageAdmin() {
    return sb && state.authReady && state.user?.role === 'ADMIN' && !state.user.is_banned &&
      state.user.id && state.user.id === state.session?.user?.id;
  }

  function sameSession(ctx) {
    return storageAdmin() && authVersion === ctx.version && state.user.id === ctx.uid &&
      ctx.origin && ctx.origin === projectOrigin();
  }

  // A successful count is still RLS-scoped. Missing known records are an additional
  // reason to stop, never evidence that deletion is safe. Ignore only a confirmed DELETE.
  function missingKnownRow(table, seen, removed) {
    const caches = {
      listings: [state.listings, state.myListings, state.adminListings],
      customer_feedbacks: [state.feedbacks, state.adminFeedbacks],
      care_guides: [state.guides, state.adminGuides],
      species: [state.species.filter(row => !String(row.id).startsWith('sp-'))]
    };
    return caches[table]?.some(rows => rows.some(row => row.id && !seen.has(row.id) &&
      !(table === removed?.table && row.id === removed.id)));
  }

  async function readReferences(ctx, table, columns, refs, warnings) {
    const key = columns[0];
    const seen = new Set();
    let total;
    let v3 = false;
    try {
      do {
        const offset = seen.size;
        const { data, error, count } = await sb.from(table).select(columns.join(','), { count: 'exact' })
          .order(key, { ascending: true }).range(offset, offset + storagePage - 1);
        if (error || !Array.isArray(data)) throw new Error();
        for (const row of data) collectReferences(row, refs, ctx.origin);
        if (!Number.isSafeInteger(count) || count < 0 || (total !== undefined && count !== total) ||
            data.length !== Math.min(storagePage, count - offset)) {
          warnings.push(table + ': thiếu số dòng chính xác, trang bị cắt hoặc dữ liệu đã thay đổi.');
          return;
        }
        total = count;
        for (const row of data) {
          if (!row?.[key] || seen.has(row[key]) || columns.some(col => row[col] === undefined)) {
            warnings.push(table + ': thiếu trường hoặc trùng dòng khi phân trang.');
            return;
          }
          seen.add(row[key]);
          if (table === 'site_settings' && row.key === 'v3_flagship' && row.value === true) v3 = true;
        }
      } while (seen.size < total);
      if (missingKnownRow(table, seen, ctx.removed)) warnings.push(table + ': thiếu bản ghi đã biết. Kiểm tra quyền đọc (RLS) và tải lại trang.');
      if (table === 'site_settings' && !v3) warnings.push('site_settings: chưa xác minh được cờ v3_flagship.');
      if (table === 'profiles' && !seen.has(state.user?.id)) warnings.push('profiles: không thấy tài khoản quản trị (RLS).');
    } catch {
      warnings.push(table + ': không tải được dữ liệu. Kiểm tra kết nối và quyền đọc (RLS).');
    }
  }

  async function verifyReferences(ctx) {
    const refs = new Set(), warnings = [];
    if (!ctx.origin) warnings.push('Không xác minh được địa chỉ dự án Storage.');
    await Promise.all(Object.entries(mediaSources).map(([table, columns]) => readReferences(ctx, table, columns, refs, warnings)));
    // Counts alone cannot distinguish an empty table from RLS filtering private rows.
    try {
      const { data, error } = await sb.rpc('is_admin');
      if (error || data !== true) throw new Error();
    } catch {
      warnings.push('Không xác minh được quyền ADMIN trên máy chủ (RLS).');
    }
    if (!sameSession(ctx)) warnings.push('Phiên quản trị hoặc cấu hình dự án không còn hợp lệ.');
    return { refs, warnings };
  }

  function classifyStoragePath(p) {
    if (p.startsWith('feedbacks/')) return 'Feedback';
    if (/\/guides\//.test(p)) return 'Ảnh cẩm nang';
    if (/\/videos\//.test(p)) return 'Video tin';
    if (/\/images\//.test(p)) return 'Ảnh tin';
    return 'File cũ / khác';
  }

  async function listStorage(ctx, targets) {
    // For rechecks only the selected objects' parent folders need listing.
    const folders = targets ? new Set(targets.map(p => p.split('/').slice(0, -1).join('/'))) : new Set(['']);
    const files = new Map();
    const warnings = [];
    for (const prefix of folders) {
      const seen = new Set();
      try {
        while (true) {
          if (!sameSession(ctx)) throw new Error();
          const { data, error } = await sb.storage.from('listings').list(prefix, {
            limit: storagePage, offset: seen.size, sortBy: { column: 'name', order: 'asc' }
          });
          if (error || !Array.isArray(data) || data.length > storagePage) throw new Error();
          // Continue through short server-capped pages until the first empty page.
          if (!data.length) break;
          for (const entry of data) {
            const name = entry?.name;
            if (!name || typeof name !== 'string' || name.includes('/') || seen.has(name)) throw new Error();
            seen.add(name);
            const path = prefix ? prefix + '/' + name : name;
            if (name === '.emptyFolderPlaceholder' || !isSafeStoragePath(path)) continue;
            if (entry.id === null) {
              if (!targets) folders.add(path);
            } else {
              if (!entry.id) throw new Error();
              files.set(path, { path, id: entry.id, size: Number(entry.metadata?.size) || 0,
                updated_at: entry.updated_at || entry.created_at || '', group: classifyStoragePath(path) });
            }
          }
        }
      } catch {
        warnings.push('Storage: không đọc đủ thư mục ' + (prefix || '/') + ' (lỗi quyền, kết nối hoặc phân trang).');
        break;
      }
    }
    return { files, warnings };
  }

  const storageContext = () => ({ version: authVersion, uid: state.user?.id, origin: projectOrigin() });
  const fileVersion = file => file && JSON.stringify([file.id, file.updated_at, file.size]);

  async function scanOrphanStorage() {
    storagePreview = null;
    if (!storageAdmin()) return { ok: false, completeScan: false, message: 'Chỉ ADMIN mới có quyền quét Storage.' };
    const ctx = storageContext();
    storagePreview = ctx;
    const [{ files, warnings }, check] = await Promise.all([listStorage(ctx), verifyReferences(ctx)]);
    if (storagePreview !== ctx || ctx.version !== authVersion || !storageAdmin()) {
      return { ok: false, completeScan: false, message: 'Phiên quét đã thay đổi. Vui lòng quét lại.' };
    }
    warnings.push(...check.warnings);
    const completeScan = warnings.length === 0;
    const orphans = [...files.values()].filter(file => !check.refs.has(file.path));
    if (completeScan) ctx.allowed = new Map(orphans.map(file => [file.path, fileVersion(file)]));
    else storagePreview = null;
    const totalBytes = orphans.reduce((sum, f) => sum + f.size, 0);
    return { ok: true, completeScan, warnings, totalScanned: files.size, totalReferenced: check.refs.size, orphans, totalBytes };
  }

  async function removeVerified(ctx, paths) {
    let deleted = 0;
    const stop = reason => ({ ok: false, deleted, failed: [reason], message: 'Đã xác nhận xóa ' + deleted + ' file. ' + reason });
    try {
      for (let i = 0; i < paths.length; i += 50) {
        const batch = paths.slice(i, i + 50);
        const { files, warnings } = await listStorage(ctx, batch);
        if (warnings.length) return stop(warnings[0]);
        if (batch.some(p => !files.has(p) || (ctx.allowed && ctx.allowed.get(p) !== fileVersion(files.get(p))))) {
          return stop('File đã thay đổi hoặc không còn tồn tại.');
        }
        // Re-read *after* confirmation or the database mutation, including the edited row.
        const check = await verifyReferences(ctx);
        if (check.warnings.length) return stop(check.warnings.join(' '));
        const unused = batch.filter(p => !check.refs.has(p));
        if (ctx.allowed && unused.length !== batch.length) return stop('Có file đang được sử dụng.');
        if (!unused.length) continue;
        if (!sameSession(ctx)) return stop('Phiên quản trị đã thay đổi.');
        const { data, error } = await sb.storage.from('listings').remove(unused);
        if (error || !Array.isArray(data)) return stop('Storage không xác nhận thao tác xóa.');
        const removed = new Set(data.map(file => file.name));
        const confirmed = unused.filter(p => removed.has(p)).length;
        deleted += confirmed;
        if (confirmed !== unused.length) return stop('Storage chỉ xác nhận một phần. Kiểm tra quyền xóa (RLS).');
      }
      return { ok: true, deleted, failed: [], message: 'Đã xóa ' + deleted + ' file mồ côi.' };
    } catch { return stop('Không xác minh được kết quả. Kiểm tra kết nối và quét lại.'); }
  }

  async function deleteOrphanStoragePaths(paths) {
    const ctx = storagePreview;
    if (!ctx?.allowed || !sameSession(ctx)) return failed('Chưa có lần quét đầy đủ trong phiên ADMIN này.');
    const selected = Array.isArray(paths) ? [...new Set(paths)] : [];
    if (!selected.length || selected.some(p => !isSafeStoragePath(p) || !ctx.allowed.has(p))) {
      return failed('Hãy chọn file hợp lệ từ danh sách vừa quét.');
    }
    storagePreview = null;
    return removeVerified(ctx, selected);
  }

  async function removeStorageFilesBestEffort(urls, removed) {
    // Ordinary sellers cannot see private rows under RLS; defer their cleanup to an admin scan.
    if (!storageAdmin()) return;
    const paths = [...new Set(urls.map(extractStoragePath).filter(Boolean))];
    if (paths.length) await removeVerified({ ...storageContext(), removed }, paths);
  }

  // Null percent means restore; missing original_price means an older schema.
  function priceChange(row, percent) {
    const { price, original_price: original } = row;
    if (row.status === 'SOLD' || !Number.isSafeInteger(price) || price <= 0) return null;
    if (original !== null && (!Number.isSafeInteger(original) || original < price)) return null;
    if (percent === null) return original > price ? { price: original, original_price: null } : null;
    if (!Number.isInteger(percent) || percent < 5 || percent > 50) return null;
    const next = Math.round(price * (100 - percent) / 100000) * 1000;
    return next > 0 && next < price ? { price: next, original_price: original ?? price } : null;
  }

  async function savePrices(rows, percent) {
    if (!sb || state.user?.role !== 'ADMIN' || !state.v3Ready || !rows.length ||
        rows.some(row => !priceChange(row, percent))) {
      return { ok: false, message: 'Không thể cập nhật. Hãy kiểm tra quyền và cột original_price.' };
    }
    let saved = 0;
    for (const row of rows) {
      // Compare with the preview to avoid overwriting a sale or a concurrent price edit.
      const query = sb.from('listings').update(priceChange(row, percent))
        .eq('id', row.id).eq('status', row.status).eq('price', row.price);
      const guarded = row.original_price === null ? query.is('original_price', null) : query.eq('original_price', row.original_price);
      const { error, data } = await guarded.select('id').single();
      if (error || !data) break;
      saved++;
    }
    invalidatePublicCache();
    await Promise.all([refreshPublicData(), refreshAdminData()]);
    const ok = saved === rows.length;
    return { ok, message: ok ? `Đã cập nhật giá ${saved} tin.` : `Đã lưu ${saved}/${rows.length} tin. Dừng tại tin ${rows[saved].code || rows[saved].id}. Vui lòng kiểm tra lại.` };
  }

  async function bulkPatchListings(ids, patch) {
    if (!sb || state.user?.role !== 'ADMIN') return { ok: false, message: 'Chỉ ADMIN mới có quyền.' };
    const cleanIds = [...new Set((Array.isArray(ids) ? ids : []).filter(Boolean))];
    if (!cleanIds.length) return { ok: false, message: 'Chưa chọn tin nào.' };
    const allowed = {};
    if (typeof patch?.status === 'string' && VALID_LISTING_STATUSES.has(patch.status)) allowed.status = patch.status;
    if (typeof patch?.is_pinned === 'boolean') allowed.is_pinned = patch.is_pinned;
    if (typeof patch?.comments_locked === 'boolean') allowed.comments_locked = patch.comments_locked;
    if (!Object.keys(allowed).length) return { ok: false, message: 'Không có trường hợp lệ để cập nhật.' };
    const { error } = await sb.from('listings').update(allowed).in('id', cleanIds);
    if (error) return { ok: false, message: error.message };
    invalidatePublicCache();
    await Promise.all([refreshPublicData(), refreshUserData()]);
    return { ok: true, message: `Đã cập nhật ${cleanIds.length} tin.` };
  }

  async function saveGuide(item) {
    if (!sb || state.user?.role !== 'ADMIN') return { ok: false, message: 'Chỉ ADMIN mới có quyền.' };
    if (!state.v3Ready) return { ok: false, message: 'Cần chạy supabase/migration_v3_flagship.sql trước.' };
    const title = String(item.title || '').trim();
    const rawSlug = String(item.slug || title)
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 140);
    if (!title || !rawSlug) return { ok: false, message: 'Vui lòng nhập tiêu đề hợp lệ.' };
    const row = {
      slug: rawSlug,
      title,
      summary: String(item.summary || '').trim(),
      content: String(item.content || '').trim(),
      cover_image: String(item.cover_image || '').trim(),
      category: String(item.category || '').trim(),
      related_species_id: item.related_species_id || null,
      is_published: Boolean(item.is_published)
    };
    if (row.is_published && !row.content) return { ok: false, message: 'Bài xuất bản cần có nội dung.' };
    const oldCover = item.id ? state.adminGuides.find((g) => g.id === item.id)?.cover_image : '';
    const res = item.id
      ? await sb.from('care_guides').update(row).eq('id', item.id).select('id').single()
      : await sb.from('care_guides').insert(row);
    if (res.error) return { ok: false, message: res.error.message };
    if (oldCover && oldCover !== row.cover_image) await removeStorageFilesBestEffort([oldCover]);
    invalidatePublicCache();
    await Promise.all([refreshPublicData(), fetchAdminGuides()]);
    return { ok: true };
  }

  async function deleteGuide(id) {
    if (!sb || state.user?.role !== 'ADMIN') return { ok: false, message: 'Chỉ ADMIN mới có quyền.' };
    const { data, error } = await sb.from('care_guides').delete().eq('id', id).select('cover_image').single();
    if (error) return { ok: false, message: error.message };
    await removeStorageFilesBestEffort([data.cover_image], { table: 'care_guides', id });
    invalidatePublicCache();
    await Promise.all([refreshPublicData(), fetchAdminGuides()]);
    return { ok: true };
  }

  async function saveFeedback(item) {
    if (!sb || state.user?.role !== 'ADMIN') return { ok: false, message: 'Chỉ ADMIN mới có quyền.' };
    const row = {
      image_url: String(item.image_url || '').trim(),
      caption: String(item.caption || '').trim(),
      customer_area: String(item.customer_area || '').trim(),
      species_name: String(item.species_name || '').trim(),
      delivered_at: item.delivered_at || null,
      is_visible: item.is_visible !== false,
      sort_order: Number(item.sort_order) || 100
    };
    const previous = item.id && state.adminFeedbacks.find(f => f.id === item.id)?.image_url;
    const res = item.id
      ? await sb.from('customer_feedbacks').update(row).eq('id', item.id).select('id').single()
      : await sb.from('customer_feedbacks').insert(row);
    if (res.error) return { ok: false, message: res.error.message };
    if (previous && previous !== row.image_url) await removeStorageFilesBestEffort([previous]);
    await Promise.all([refreshPublicData(), fetchAdminFeedbacks()]);
    return { ok: true };
  }

  async function deleteFeedback(id) {
    if (!sb || state.user?.role !== 'ADMIN') return { ok: false, message: 'Chỉ ADMIN mới có quyền.' };
    const { data, error } = await sb.from('customer_feedbacks').delete().eq('id', id).select('image_url').single();
    if (error) return { ok: false, message: error.message };
    await removeStorageFilesBestEffort([data.image_url], { table: 'customer_feedbacks', id });
    await Promise.all([refreshPublicData(), fetchAdminFeedbacks()]);
    return { ok: true };
  }

  async function deleteListing(id) {
    if (!sb || !id) return { ok: false, message: 'Không thể xóa tin.' };
    const { data, error } = await sb.from('listings').delete().eq('id', id).select('images,video_url').single();
    if (error) return { ok: false, message: error.message };
    await removeStorageFilesBestEffort([...(Array.isArray(data.images) ? data.images : []), data.video_url], { table: 'listings', id });
    invalidatePublicCache();
    await Promise.all([refreshPublicData(), refreshUserData()]);
    return { ok: true };
  }

  async function incrementView(id) {
    if (!sb || !state.schemaReady || !id) return;
    try { await sb.rpc('increment_listing_view', { p_listing_id: id }); } catch {}
  }

  // ---------- Social: Favorites, Saved Searches, Notifications, Comments, Reviews, Contact, Reports ----------
  async function toggleFavorite(listingId) {
    if (!sb || !state.user?.id) return { ok: false, needLogin: true, message: 'Vui lòng đăng nhập để lưu tin yêu thích.' };
    const version = authVersion;
    const has = state.favorites.has(listingId);
    const res = has
      ? await sb.from('favorites').delete().eq('user_id', state.user.id).eq('listing_id', listingId)
      : await sb.from('favorites').insert({ user_id: state.user.id, listing_id: listingId });
    if (res.error) return { ok: false, message: res.error.message };
    if (version !== authVersion) return { ok: false, message: unverified };
    if (has) state.favorites.delete(listingId);
    else state.favorites.add(listingId);
    const target = state.listings.find((x) => x.id === listingId);
    if (target) target.favorite_count = Math.max(0, (target.favorite_count || 0) + (has ? -1 : 1));
    emit();
    return { ok: true, added: !has };
  }

  async function saveSearch(keyword, filters) {
    if (!sb || !state.user?.id) return { ok: false, needLogin: true, message: 'Vui lòng đăng nhập để lưu tìm kiếm & nhận thông báo.' };
    const { error } = await sb.from('saved_searches').insert({
      user_id: state.user.id,
      keyword: String(keyword || '').trim(),
      filters: filters || {},
      notify_enabled: true
    });
    if (error) return { ok: false, message: error.message };
    await refreshUserData();
    return { ok: true };
  }

  async function toggleSavedSearch(id, enabled) {
    if (!sb) return { ok: false };
    const { error } = await sb.from('saved_searches').update({ notify_enabled: Boolean(enabled) }).eq('id', id);
    if (error) return { ok: false, message: error.message };
    await refreshUserData();
    return { ok: true };
  }

  async function deleteSavedSearch(id) {
    if (!sb) return { ok: false };
    const { error } = await sb.from('saved_searches').delete().eq('id', id);
    if (error) return { ok: false, message: error.message };
    await refreshUserData();
    return { ok: true };
  }

  async function markNotificationRead(id) {
    if (!sb || !state.user?.id) return;
    if (id === 'ALL') {
      await sb.from('notifications').update({ is_read: true }).eq('user_id', state.user.id).eq('is_read', false);
      state.notifications.forEach((n) => { n.is_read = true; });
    } else {
      await sb.from('notifications').update({ is_read: true }).eq('id', id);
      const n = state.notifications.find((x) => x.id === id);
      if (n) n.is_read = true;
    }
    emit();
  }

  function isMissingRpcError(err) {
    const code = String(err?.code || '');
    const msg = String(err?.message || '').toLowerCase();
    return code === '42883' || code === 'PGRST202' || msg.includes('could not find the function') || msg.includes('does not exist');
  }

  async function fetchComments(listingId) {
    if (!sb || !state.schemaReady) return [];
    const rpcRes = await sb.rpc('get_listing_comments', { p_listing_id: listingId });
    if (!rpcRes.error && Array.isArray(rpcRes.data)) return rpcRes.data;
    if (!isMissingRpcError(rpcRes.error)) return [];

    // Graceful fallback nếu chưa chạy migration_anonymous_comments.sql
    const { data, error } = await sb.from('comments')
      .select('id,listing_id,content,created_at,user_id,profiles:user_id(full_name,avatar_url,role,is_verified_seller)')
      .eq('listing_id', listingId).order('created_at', { ascending: true });
    if (error || !Array.isArray(data)) return [];
    return data.map((cm) => ({
      id: cm.id,
      listing_id: cm.listing_id,
      content: cm.content,
      is_anonymous: false,
      is_pinned: false,
      author_name: cm.profiles?.full_name || 'Thành viên',
      author_avatar: cm.profiles?.avatar_url || '',
      author_role: cm.profiles?.role || 'USER',
      is_verified_seller: Boolean(cm.profiles?.is_verified_seller),
      is_mine: Boolean(state.user?.id && cm.user_id === state.user.id),
      created_at: cm.created_at
    }));
  }

  async function postComment(listingId, content, options = {}) {
    if (!sb || !state.schemaReady) return { ok: false, message: 'Hệ thống đang chờ kết nối Supabase.' };
    const text = String(content || '').trim();
    if (text.length < 3 || text.length > 500) {
      return { ok: false, message: 'Bình luận cần dài từ 3 đến 500 ký tự.' };
    }
    const wantAnon = Boolean(options.isAnonymous || !state.user?.id);
    const rpcRes = await sb.rpc('post_comment', {
      p_listing_id: listingId,
      p_content: text,
      p_is_anonymous: wantAnon,
      p_guest_label: !state.user?.id ? 'Khách ẩn danh' : ''
    });
    if (!rpcRes.error) return { ok: true, data: rpcRes.data };
    if (!isMissingRpcError(rpcRes.error)) {
      return { ok: false, message: rpcRes.error.message || 'Không gửi được bình luận.' };
    }

    // Graceful fallback khi chưa chạy migration_anonymous_comments.sql
    if (!state.user?.id) {
      return { ok: false, needLogin: true, message: 'Chưa bật migration bình luận ẩn danh — tạm thời vui lòng đăng nhập để bình luận.' };
    }
    if (wantAnon) {
      return { ok: false, message: 'Cần chạy file supabase/migration_anonymous_comments.sql trên Supabase để bảo mật bình luận ẩn danh.' };
    }
    const { error } = await sb.from('comments').insert({ listing_id: listingId, user_id: state.user.id, content: text });
    if (error) return { ok: false, message: error.message };
    return { ok: true };
  }

  async function pinComment(id, isPinned) {
    if (!sb || state.user?.role !== 'ADMIN') return { ok: false, message: 'Chỉ Admin mới có quyền ghim bình luận.' };
    const { error } = await sb.from('comments').update({ is_pinned: Boolean(isPinned) }).eq('id', id);
    if (error) return { ok: false, message: error.message };
    await fetchAdminComments();
    emit();
    return { ok: true };
  }

  async function deleteComment(id) {
    if (!sb) return { ok: false };
    const { error } = await sb.from('comments').delete().eq('id', id);
    if (error) return { ok: false, message: error.message };
    if (state.user?.role === 'ADMIN') {
      state.adminComments = state.adminComments.filter((c) => c.id !== id);
      emit();
    }
    return { ok: true };
  }

  async function fetchSellerReviews(sellerId) {
    if (!sb || !state.schemaReady || !sellerId) return [];
    const { data, error } = await sb.from('reviews').select('id,rating,content,created_at,profiles:reviewer_id(full_name)').eq('seller_id', sellerId).order('created_at', { ascending: false }).limit(20);
    return error || !Array.isArray(data) ? [] : data;
  }

  async function submitReview(payload) {
    if (!sb || !state.user?.id) return { ok: false, needLogin: true, message: 'Vui lòng đăng nhập để đánh giá.' };
    const { error } = await sb.from('reviews').insert({
      seller_id: payload.seller_id,
      reviewer_id: state.user.id,
      listing_id: payload.listing_id || null,
      rating: Math.max(1, Math.min(5, Number(payload.rating) || 5)),
      content: String(payload.content || '').trim()
    });
    if (error) return { ok: false, message: error.message };
    await refreshPublicData();
    return { ok: true };
  }

  async function submitContact(payload) {
    if (!sb || !state.schemaReady) return { ok: false, message: 'Hệ thống đang chờ kết nối Supabase mới. Vui lòng dùng nút Zalo/Hotline nếu có.' };
    const { error } = await sb.from('contact_messages').insert({
      user_id: state.user?.id || null,
      name: String(payload.name || '').trim(),
      phone_or_zalo: String(payload.phone_or_zalo || '').trim(),
      email: String(payload.email || '').trim(),
      subject: String(payload.subject || '').trim(),
      message: String(payload.message || '').trim()
    });
    if (error) return { ok: false, message: error.message };
    return { ok: true };
  }

  async function submitReport(payload) {
    if (!sb || !state.schemaReady) return { ok: false, message: 'Chưa kết nối Supabase.' };
    const { error } = await sb.from('reports').insert({
      listing_id: payload.listing_id,
      reporter_id: state.user?.id || null,
      reason: String(payload.reason || '').trim(),
      details: String(payload.details || '').trim()
    });
    if (error) return { ok: false, message: error.message };
    return { ok: true };
  }

  // ---------- Admin CMS CRUD ----------
  async function saveSetting(key, value) {
    if (!sb || state.user?.role !== 'ADMIN') return { ok: false, message: 'Chỉ ADMIN mới có quyền lưu cấu hình.' };
    if (key === 'contact') value = shopContact(value);
    const { error } = await sb.from('site_settings').upsert({ key, value, updated_at: new Date().toISOString() });
    if (error) return { ok: false, message: error.message };
    state.settings[key] = key === 'youtube_channel_id' ? value : Object.assign({}, DEF[key] || {}, value);
    applyAccentColor();
    invalidatePublicCache();
    writePublicCache();
    emit();
    return { ok: true };
  }

  async function saveSpecies(item) {
    if (!sb || state.user?.role !== 'ADMIN') return { ok: false, message: 'Chỉ ADMIN mới có quyền.' };
    const slug = String(item.slug || item.name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const row = {
      name: String(item.name || '').trim(),
      slug,
      emoji: String(item.emoji || '🐦').trim(),
      image_url: String(item.image_url || '').trim(),
      group_type: item.group_type === 'MORE' ? 'MORE' : 'PRIMARY',
      is_active: item.is_active !== false,
      sort_order: Number(item.sort_order) || 100
    };
    const res = item.id && !String(item.id).startsWith('sp-')
      ? await sb.from('species').update(row).eq('id', item.id)
      : await sb.from('species').insert(row);
    if (res.error) return { ok: false, message: res.error.message };
    invalidatePublicCache();
    await refreshPublicData();
    return { ok: true };
  }

  async function deleteSpecies(id) {
    if (!sb || state.user?.role !== 'ADMIN') return { ok: false };
    const { error } = await sb.from('species').delete().eq('id', id);
    if (error) return { ok: false, message: error.message };
    invalidatePublicCache();
    await refreshPublicData();
    return { ok: true };
  }

  async function saveAccessoryCategory(item) {
    if (!sb || state.user?.role !== 'ADMIN') return { ok: false, message: 'Chỉ ADMIN mới có quyền.' };
    const slug = String(item.slug || item.name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const row = {
      name: String(item.name || '').trim(),
      slug,
      icon: String(item.icon || '🧺').trim(),
      is_active: item.is_active !== false,
      sort_order: Number(item.sort_order) || 100
    };
    const res = item.id && !String(item.id).startsWith('ac-')
      ? await sb.from('accessory_categories').update(row).eq('id', item.id)
      : await sb.from('accessory_categories').insert(row);
    if (res.error) return { ok: false, message: res.error.message };
    invalidatePublicCache();
    await refreshPublicData();
    return { ok: true };
  }

  async function deleteAccessoryCategory(id) {
    if (!sb || state.user?.role !== 'ADMIN') return { ok: false };
    const { error } = await sb.from('accessory_categories').delete().eq('id', id);
    if (error) return { ok: false, message: error.message };
    invalidatePublicCache();
    await refreshPublicData();
    return { ok: true };
  }

  async function saveLocation(item) {
    if (!sb || state.user?.role !== 'ADMIN') return { ok: false, message: 'Chỉ ADMIN mới có quyền.' };
    const row = {
      province: String(item.province || 'Hà Nội').trim(),
      district: String(item.district || '').trim(),
      is_featured: Boolean(item.is_featured),
      sort_order: Number(item.sort_order) || 100
    };
    const res = item.id && !String(item.id).startsWith('loc-')
      ? await sb.from('locations').update(row).eq('id', item.id)
      : await sb.from('locations').insert(row);
    if (res.error) return { ok: false, message: res.error.message };
    invalidatePublicCache();
    await refreshPublicData();
    return { ok: true };
  }

  async function deleteLocation(id) {
    if (!sb || state.user?.role !== 'ADMIN') return { ok: false };
    const { error } = await sb.from('locations').delete().eq('id', id);
    if (error) return { ok: false, message: error.message };
    invalidatePublicCache();
    await refreshPublicData();
    return { ok: true };
  }

  async function updateContactMessage(id, status, admin_note) {
    if (!sb || state.user?.role !== 'ADMIN') return { ok: false };
    const { error } = await sb.from('contact_messages').update({ status, admin_note }).eq('id', id);
    if (error) return { ok: false, message: error.message };
    await refreshAdminData();
    emit();
    return { ok: true };
  }

  async function updateReport(id, status, admin_note) {
    if (!sb || state.user?.role !== 'ADMIN') return { ok: false };
    const { error } = await sb.from('reports').update({ status, admin_note }).eq('id', id);
    if (error) return { ok: false, message: error.message };
    await refreshAdminData();
    emit();
    return { ok: true };
  }

  // Vercel Serverless /api/admin calls
  async function adminApi(method, body) {
    const admin = state.user;
    if (admin?.role !== 'ADMIN' || !state.session?.access_token) return { ok: false, message: 'Thiếu phiên đăng nhập.' };
    try {
      const res = await fetch('/api/admin', {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${state.session.access_token}`
        },
        body: body ? JSON.stringify(body) : undefined
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403) {
        if (admin === state.user) endSession(unverified);
        return { ok: false, denied: true, message: unverified };
      }
      if (!res.ok) return { ok: false, message: json.error || `Lỗi API (${res.status})` };
      return Object.assign({ ok: true }, json);
    } catch {
      return { ok: false, message: 'Không gọi được /api/admin (kiểm tra env trên Vercel).' };
    }
  }

  async function fetchAdminUsers() {
    const admin = state.user;
    const res = await adminApi('GET');
    if (admin !== state.user) return { ok: false };
    if (res.ok && Array.isArray(res.users)) {
      state.adminUsers = res.users;
      state.adminUsersLoaded = true;
      emit();
    }
    return res;
  }

  function setProvince(prov) {
    state.selectedProvince = prov || 'Hà Nội';
    storage.setItem('ccmb_province', state.selectedProvince);
    emit();
  }

  function toggleInlineEdit() {
    if (state.user?.role !== 'ADMIN') return false;
    state.inlineEdit = !state.inlineEdit;
    storage.setItem('ccmb_inline_edit', state.inlineEdit ? '1' : '0');
    emit();
    return state.inlineEdit;
  }

  // Recently viewed listings (localStorage, max 8)
  function loadRecentIds() {
    try {
      const raw = JSON.parse(storage.getItem('ccmb_recent_ids') || '[]');
      return Array.isArray(raw) ? raw.filter(Boolean).slice(0, 8) : [];
    } catch {
      return [];
    }
  }

  function recentListing(id) {
    return state.listings.find(l => l.id === id && ['APPROVED', 'RESERVED'].includes(l.status));
  }

  function pushRecent(id) {
    if (!id || !recentListing(id)) return;
    const next = [id, ...loadRecentIds().filter((x) => x !== id)].slice(0, 8);
    storage.setItem('ccmb_recent_ids', JSON.stringify(next));
  }

  function getRecentListings() {
    return loadRecentIds()
      .map(recentListing)
      .filter(Boolean);
  }

  function countBySpecies(speciesId) {
    if (!speciesId) return 0;
    return state.listings.filter((l) => l.species_id === speciesId && l.status === 'APPROVED').length;
  }

  function setCloneDraft(listing) {
    if (!listing) { state.cloneDraft = null; return; }
    state.cloneDraft = {
      item_type: listing.item_type || 'BIRD',
      species_id: listing.species_id || null,
      accessory_category_id: listing.accessory_category_id || null,
      title: `${listing.title || ''} (Bản sao)`.trim(),
      description: listing.description || '',
      price: listing.price ?? '',
      original_price: listing.original_price ?? '',
      bird_profile: listing.bird_profile ? Object.assign({}, listing.bird_profile) : {},
      price_negotiable: Boolean(listing.price_negotiable),
      age_group: listing.age_group || 'ADULT',
      gender: listing.gender || 'UNKNOWN',
      bird_traits: listing.bird_traits || '',
      stock_qty: listing.stock_qty ?? 1,
      province: listing.province || 'Hà Nội',
      district: listing.district || '',
      ward: listing.ward || '',
      contact_phone: listing.contact_phone || '',
      contact_zalo: listing.contact_zalo || '',
      seller_type: listing.seller_type || 'SHOP',
      status: 'APPROVED',
      is_pinned: false,
      images: [],
      video_url: ''
    };
  }

  function consumeCloneDraft() {
    const d = state.cloneDraft;
    state.cloneDraft = null;
    return d;
  }

  window.CCMBStore = {
    getState: () => state,
    getUploadStatus: () => getUploadStatus(),
    subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    init, ensureGuides, refreshPublicData,
    readPublicCache, writePublicCache, hydratePublicCache, invalidatePublicCache,
    revalidateSession,
    refresh: async () => { await Promise.all([refreshPublicData(), revalidateSession()]); },
    refreshAdminData,
    formatVND,
    timeAgo,
    setProvince,
    toggleInlineEdit,
    pushRecent,
    getRecentListings,
    countBySpecies,
    setCloneDraft,
    consumeCloneDraft,
    signIn, signUp, signOut, updateProfile,
    uploadListingImage, uploadListingVideo, uploadFeedbackImage, uploadGuideImage, drawPhotoWatermark, canvasToBestBlob,
    scanOrphanStorage, deleteOrphanStoragePaths, extractStoragePath,
    saveListing, attachYouTube, patchListing, bulkPatchListings, priceChange, savePrices, deleteListing, incrementView,
    fetchAdminGuides, saveGuide, deleteGuide,
    trackContactClick: (listingId, channel) => {
      if (!sb || !listingId || (channel !== 'zalo' && channel !== 'call')) return;
      sb.rpc('track_listing_contact', { p_listing_id: listingId, p_channel: channel }).then(() => {}, () => {});
    },
    fetchAdminFeedbacks, saveFeedback, deleteFeedback,
    toggleFavorite,
    saveSearch, toggleSavedSearch, deleteSavedSearch,
    markNotificationRead,
    fetchComments, postComment, pinComment, deleteComment, fetchAdminComments,
    fetchSellerReviews, submitReview,
    submitContact, submitReport,
    saveSetting,
    saveSpecies, deleteSpecies,
    saveAccessoryCategory, deleteAccessoryCategory,
    saveLocation, deleteLocation,
    updateContactMessage, updateReport,
    fetchAdminUsers,
    adminSetRole: async (userId, role) => {
      return adminApi('POST', { action: 'SET_ROLE', userId, role });
    },
    adminSetBanned: async (userId, isBanned) => {
      return adminApi('POST', { action: 'SET_BANNED', userId, isBanned });
    },
    adminSetVerified: async (userId, isVerified) => {
      return adminApi('POST', { action: 'SET_VERIFIED', userId, isVerified });
    },
    adminSendNotification: async (payload) => {
      const link = String(payload.link || '#/').trim();
      if (link.length > 200 || !window.CCMBUtil.safeUrl(link) || !/^#?\/(?:[a-z0-9-]|\?|$)/i.test(link)) {
        return failed('Hãy dùng liên kết nội bộ, ví dụ #/cam-nang.');
      }
      return adminApi('POST', { ...payload, link, action: 'SEND_NOTIFICATION' });
    }
  };
})();
