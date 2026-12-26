// =========================================================
// Vercel Serverless Function: /api/public-config
// Trả về CHỈ các biến công khai an toàn cho trình duyệt
// (SUPABASE_URL và SUPABASE_ANON_KEY).
// TUYỆT ĐỐI KHÔNG bao giờ trả SUPABASE_SERVICE_ROLE_KEY!
// =========================================================

export default function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }
  const url = String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = String(process.env.SUPABASE_ANON_KEY || '').trim();
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300');
  return res.status(200).json({ url, key, configured: Boolean(url && key) });
}
