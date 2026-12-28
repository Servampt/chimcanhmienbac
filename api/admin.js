// =========================================================
// Vercel Serverless Function: /api/admin (chimcanhmienbac)
// Bảo vệ bằng Supabase JWT + kiểm tra role === 'ADMIN'.
// Cho phép Admin xem danh sách user, khóa/mở khóa, tích uy tín,
// đổi quyền USER/ADMIN và gửi thông báo riêng hoặc toàn web.
// =========================================================

import shared from './_public.js';

function safeJsonParse(raw) {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  const supabaseUrl = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    return res.status(500).json({ error: 'Thiếu SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY trên Vercel.' });
  }

  const authHeader = String(req.headers['authorization'] || '');
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    return res.status(401).json({ error: 'Thiếu token đăng nhập.' });
  }

  try {
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${token}` }
    });
    if (!userRes.ok) {
      return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ.' });
    }
    const authUser = safeJsonParse(await userRes.text());
    if (!authUser?.id) {
      return res.status(401).json({ error: 'Không đọc được thông tin tài khoản.' });
    }

    const profRes = await fetch(
      `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(authUser.id)}&select=id,role,is_banned`,
      { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
    );
    const profs = safeJsonParse(await profRes.text());
    if (!profRes.ok || !Array.isArray(profs) || profs[0]?.role !== 'ADMIN' || profs[0]?.is_banned) {
      return res.status(403).json({ error: 'Chỉ tài khoản ADMIN mới có quyền thực hiện.' });
    }

    if (req.method === 'GET') {
      const usersRes = await fetch(
        `${supabaseUrl}/rest/v1/profiles?select=id,email,full_name,phone,zalo,province,district,role,is_verified_seller,is_banned,sold_count,rating_avg,rating_count,created_at&order=created_at.desc`,
        { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
      );
      const users = safeJsonParse(await usersRes.text());
      if (!usersRes.ok) {
        return res.status(500).json({ error: 'Không tải được danh sách thành viên.' });
      }
      return res.status(200).json({ ok: true, users: Array.isArray(users) ? users : [] });
    }

    if (req.method === 'POST') {
      const body = req.body || {};
      const { action, userId } = body;

      if (action === 'SET_ROLE') {
        if (!userId || !['USER', 'ADMIN'].includes(body.role)) {
          return res.status(400).json({ error: 'Thiếu userId hoặc role không hợp lệ.' });
        }
        const upd = await fetch(`${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
          body: JSON.stringify({ role: body.role })
        });
        if (!upd.ok) return res.status(500).json({ error: 'Không cập nhật được quyền.' });
        return res.status(200).json({ ok: true, role: body.role });
      }

      if (action === 'SET_BANNED') {
        if (!userId || userId === authUser.id) {
          return res.status(400).json({ error: 'Không thể tự khóa tài khoản đang đăng nhập.' });
        }
        const isBanned = Boolean(body.isBanned);
        const upd = await fetch(`${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
          body: JSON.stringify({ is_banned: isBanned })
        });
        if (!upd.ok) return res.status(500).json({ error: 'Không cập nhật được trạng thái khóa.' });
        return res.status(200).json({ ok: true, is_banned: isBanned });
      }

      if (action === 'SET_VERIFIED') {
        if (!userId) return res.status(400).json({ error: 'Thiếu userId.' });
        const verified = Boolean(body.isVerified);
        const upd = await fetch(`${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
          body: JSON.stringify({ is_verified_seller: verified })
        });
        if (!upd.ok) return res.status(500).json({ error: 'Không cập nhật được tích uy tín.' });
        return res.status(200).json({ ok: true, is_verified_seller: verified });
      }

      if (action === 'SEND_NOTIFICATION') {
        const title = String(body.title || '').trim().slice(0, 120);
        const msgBody = String(body.body || '').trim().slice(0, 500);
        const link = typeof body.link === 'string' ? body.link.trim() : '';
        if ((body.link != null && typeof body.link !== 'string') || link.length > 200 || (link && !shared.publicUrl(link))) {
          return res.status(400).json({ error: 'Liên kết không hợp lệ. Hãy dùng đường dẫn nội bộ hoặc địa chỉ HTTP(S) tối đa 200 ký tự.' });
        }
        if (!title) return res.status(400).json({ error: 'Vui lòng nhập tiêu đề thông báo.' });

        let targetIds = [];
        if (body.broadcast) {
          const allRes = await fetch(`${supabaseUrl}/rest/v1/profiles?select=id`, {
            headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` }
          });
          const allUsers = safeJsonParse(await allRes.text());
          targetIds = Array.isArray(allUsers) ? allUsers.map((u) => u.id) : [];
        } else if (userId) {
          targetIds = [userId];
        } else {
          return res.status(400).json({ error: 'Thiếu người nhận thông báo.' });
        }

        if (!targetIds.length) return res.status(200).json({ ok: true, sent: 0 });
        const rows = targetIds.map((uid) => ({
          user_id: uid,
          title,
          body: msgBody,
          link: link || '#/',
          type: 'SYSTEM'
        }));
        const ins = await fetch(`${supabaseUrl}/rest/v1/notifications`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
          body: JSON.stringify(rows)
        });
        if (!ins.ok) return res.status(500).json({ error: 'Không gửi được thông báo.' });
        return res.status(200).json({ ok: true, sent: rows.length });
      }

      return res.status(400).json({ error: 'Action không hợp lệ.' });
    }

    return res.status(405).json({ error: 'Method Not Allowed' });
  } catch (err) {
    console.error('Admin API error:', err);
    return res.status(500).json({ error: 'Lỗi máy chủ nội bộ.' });
  }
}
