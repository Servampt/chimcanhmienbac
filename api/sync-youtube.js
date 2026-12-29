// Admin-only, read-only preview. Never forward Supabase credentials to YouTube.
import { withAdmin } from './admin.js';
import shared from './_public.js';

const limited = shared.rateLimit(15);
const entities = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' };

function plainTitle(text) {
  return text.replace(/&(amp|quot|apos|lt|gt|#\d{1,7}|#x[\da-fA-F]{1,6});/g, (_, key) => {
    if (key in entities) return entities[key];
    const n = key[1] === 'x' ? parseInt(key.slice(2), 16) : Number(key.slice(1));
    return n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : '';
  }).replace(/[<>\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);
}

function videoFrom(entry) {
  const videoId = entry['yt:videoId'];
  const title = plainTitle(entry.title || '');
  const date = entry.published || '';
  if (!/^[\w-]{11}$/.test(videoId || '') || !title ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(date) || !Number.isFinite(Date.parse(date))) return null;
  return {
    videoId, url: `https://www.youtube.com/watch?v=${videoId}`,
    thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`, title,
    published: new Date(date).toISOString(), code: title.match(/\[([a-zA-Z0-9][\w-]{0,63})\]/)?.[1].toUpperCase() || ''
  };
}

function normalizeXml(xml) {
  // Scan once; repeated unterminated comment/CDATA openers must not cause backtracking.
  const opener = /<!--|<!\[CDATA\[/g;
  let source = '', offset = 0, match;
  while ((match = opener.exec(xml))) {
    source += xml.slice(offset, match.index);
    const literal = match[0] !== '<!--';
    const end = xml.indexOf(literal ? ']]>' : '-->', opener.lastIndex);
    if (end < 0) throw Error('Unterminated XML section');
    if (literal) {
      source += xml.slice(opener.lastIndex, end).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    }
    opener.lastIndex = offset = end + 3;
  }
  return (source + xml.slice(offset)).trim().replace(/^<\?xml\s[^<>]*\?>\s*/, '');
}

// Restricted Atom reader: no DTDs, external entities, attributes or embedded markup as data.
function parseFeed(xml) {
  const source = normalizeXml(xml);
  const stack = [], videos = new Map();
  const invalid = () => { throw Error('Invalid feed'); };
  let entry, offset = 0, closed = false;
  const tag = /<(\/?)([\w:.-]+)(?:\s+[\w:.-]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*\s*(\/?)>/y;
  while (offset < source.length) {
    const start = source.indexOf('<', offset);
    if (start < 0 || closed) invalid();
    const text = source.slice(offset, start);
    tag.lastIndex = start;
    const match = tag.exec(source);
    if (!match) invalid();
    offset = tag.lastIndex;
    if (stack.length < 2 && text.trim()) invalid();
    const [, end, name, selfClosing] = match;
    if (end) {
      if (stack.pop() !== name || match[0] !== `</${name}>`) invalid();
      if (entry && stack.length === 2 && ['yt:videoId', 'title', 'published'].includes(name)) {
        if (name in entry) invalid();
        entry[name] = text.trim();
      } else if (name === 'entry' && stack.length === 1) {
        const video = videoFrom(entry);
        if (video) videos.set(video.videoId, video);
        entry = null;
      } else if (!stack.length) closed = true;
    } else {
      if (!stack.length && name !== 'feed') invalid();
      if (!stack.length && selfClosing) closed = true;
      if (stack.length >= 32 || (entry && stack.length === 3 && ['yt:videoId', 'title', 'published'].includes(stack[2]))) invalid();
      if (name === 'entry') {
        if (stack.length !== 1 || selfClosing) invalid();
        entry = {};
      }
      if (!selfClosing) stack.push(name);
    }
  }
  if (!closed) invalid();
  return [...videos.values()].sort((a, b) => b.published.localeCompare(a.published)).slice(0, 15);
}

async function readFeed(channelId) {
  const response = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`, {
    redirect: 'error', signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw Error('Feed unavailable');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let xml = '', bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > 1024 * 1024) throw Error('Feed too large');
    xml += decoder.decode(chunk, { stream: true });
  }
  return parseFeed(xml + decoder.decode());
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (limited(req, res)) return;
  return withAdmin(req, res, async () => {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ error: 'Vui lòng dùng POST.' });
    }
    const channelId = req.body?.channelId;
    if (typeof channelId !== 'string' || !/^UC[a-zA-Z0-9_-]{22}$/.test(channelId)) {
      return res.status(400).json({ error: 'Mã kênh YouTube không hợp lệ.' });
    }
    try {
      return res.status(200).json({ videos: await readFeed(channelId) });
    } catch {
      return res.status(502).json({ error: 'Không đọc được danh sách clip YouTube. Hãy kiểm tra mã kênh và thử lại.' });
    }
  });
}
