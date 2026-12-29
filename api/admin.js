// Vercel /api/admin — Supabase Auth verifies the access token; a fresh profile
// determines privileges. Never authorize from user-editable JWT metadata.
import shared from './_public.js';

const limited = shared.rateLimit(60);
const broadcastLimited = shared.rateLimit(5);
const fields = 'id,email,full_name,phone,zalo,province,district,role,is_verified_seller,is_banned,sold_count,rating_avg,rating_count,created_at';

function invalid(res, error) {
  return res.status(400).json({ error });
}

async function notify(req, res, request, body) {
  const { userId, broadcast = false } = body;
  if (typeof broadcast !== 'boolean' || (broadcast ? userId != null : !shared.isUuid(userId))) {
    return invalid(res, 'Người nhận thông báo không hợp lệ.');
  }
  if (typeof body.title !== 'string' || !body.title.trim() || (body.body != null && typeof body.body !== 'string')) {
    return invalid(res, 'Vui lòng kiểm tra tiêu đề và nội dung thông báo.');
  }
  const title = body.title.trim().slice(0, 120);
  const message = (body.body || '').trim().slice(0, 500);
  const link = typeof body.link === 'string' ? body.link.trim() : '';
  if ((body.link != null && typeof body.link !== 'string') || link.length > 200 || (link && !shared.publicUrl(link))) {
    return invalid(res, 'Liên kết không hợp lệ. Hãy dùng đường dẫn nội bộ hoặc địa chỉ HTTP(S) tối đa 200 ký tự.');
  }

  let targetIds = [userId];
  if (broadcast) {
    if (broadcastLimited(req, res)) return;
    const all = await request('/rest/v1/profiles?select=id', { headers: { Prefer: 'count=exact' } });
    const users = all.ok ? await all.json() : null;
    const total = all.headers.get('content-range')?.match(/\/(\d+)$/)?.[1];
    if (!Array.isArray(users) || users.length !== Number(total) || users.some(u => !shared.isUuid(u?.id))) {
      return res.status(502).json({ error: 'Không tải đủ danh sách người nhận.' });
    }
    targetIds = users.map(u => u.id);
  }
  if (targetIds.length) {
    const rows = targetIds.map(user_id => ({ user_id, title, body: message, link: link || '#/', type: 'SYSTEM' }));
    const insert = await request('/rest/v1/notifications', { method: 'POST', body: JSON.stringify(rows) });
    if (!insert.ok) return res.status(502).json({ error: 'Không gửi được thông báo.' });
  }
  return res.status(200).json({ ok: true, sent: targetIds.length });
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }
  if (limited(req, res)) return;
  return withAdmin(req, res, (user, request) => handleAdmin(req, res, user, request));
}

export async function withAdmin(req, res, run) {
  const header = req.headers?.authorization;
  const token = typeof header === 'string' && /^Bearer +([\w.-]{1,8192})$/i.exec(header)?.[1];
  if (!token) return res.status(401).json({ error: 'Thiếu token đăng nhập hợp lệ.' });

  const base = shared.projectOrigin(process.env.SUPABASE_URL);
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!base || !serviceKey) return res.status(500).json({ error: 'Dịch vụ quản trị chưa sẵn sàng.' });
  const headers = { apikey: serviceKey, 'Content-Type': 'application/json' };
  if (!serviceKey.startsWith('sb_secret_')) headers.Authorization = `Bearer ${serviceKey}`;
  const request = (path, options = {}) => fetch(`${base}${path}`, {
    ...options, headers: { ...headers, ...options.headers }, redirect: 'error', signal: AbortSignal.timeout(5000)
  });

  try {
    const auth = await request('/auth/v1/user', { headers: { Authorization: `Bearer ${token}` } });
    if (!auth.ok) return res.status(auth.status >= 500 ? 502 : 401).json({ error: 'Không xác thực được phiên đăng nhập.' });
    const user = await auth.json();
    if (!shared.isUuid(user?.id) || user.is_anonymous === true) {
      return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ.' });
    }
    const profile = await request(`/rest/v1/profiles?id=eq.${user.id}&select=id,role,is_banned`);
    const rows = profile.ok ? await profile.json() : null;
    if (!Array.isArray(rows) || rows.length !== 1 || rows[0]?.id !== user.id ||
        rows[0].role !== 'ADMIN' || rows[0].is_banned !== false) {
      return res.status(403).json({ error: 'Chỉ tài khoản ADMIN mới có quyền thực hiện.' });
    }

    return await run(user, request);
  } catch {
    return res.status(502).json({ error: 'Không thể kết nối dịch vụ quản trị.' });
  }
}

async function handleAdmin(req, res, user, request) {
  if (req.method === 'GET') {
    const list = await request(`/rest/v1/profiles?select=${fields}&order=created_at.desc`);
    const users = list.ok ? await list.json() : null;
    if (!Array.isArray(users)) return res.status(502).json({ error: 'Không tải được danh sách thành viên.' });
    return res.status(200).json({ ok: true, users });
  }

  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) return invalid(res, 'Dữ liệu không hợp lệ.');
  const { action, userId } = body;
  if (action === 'SEND_NOTIFICATION') return await notify(req, res, request, body);
  if (!shared.isUuid(userId)) return invalid(res, 'Mã tài khoản không hợp lệ.');
  if (userId.toLowerCase() === user.id.toLowerCase() && ['SET_ROLE', 'SET_BANNED'].includes(action)) {
    return invalid(res, 'Không thể tự khóa hoặc đổi quyền tài khoản đang đăng nhập.');
  }
  let patch;
  if (action === 'SET_ROLE' && ['USER', 'ADMIN'].includes(body.role)) {
    patch = { role: body.role };
  } else if (action === 'SET_BANNED' && typeof body.isBanned === 'boolean') {
    patch = { is_banned: body.isBanned };
  } else if (action === 'SET_VERIFIED' && typeof body.isVerified === 'boolean') {
    patch = { is_verified_seller: body.isVerified };
  } else {
    return invalid(res, 'Thao tác hoặc giá trị không hợp lệ.');
  }
  const result = await request(`/rest/v1/profiles?id=eq.${userId}&select=id`, {
    method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(patch)
  });
  const changed = result.ok ? await result.json() : null;
  if (!Array.isArray(changed) || changed.length !== 1 || changed[0]?.id !== userId.toLowerCase()) {
    return res.status(502).json({ error: 'Không cập nhật được tài khoản.' });
  }
  return res.status(200).json({ ok: true, ...patch });
}
