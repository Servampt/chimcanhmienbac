// Only a validated public Supabase key may reach the browser.
import shared from './_public.js';

export default function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }
  const config = shared.publicConfig();
  res.setHeader('Cache-Control', config.configured ? 'public, max-age=60, s-maxage=300' : 'no-store');
  return res.status(200).json(config);
}
