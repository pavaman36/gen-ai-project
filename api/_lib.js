import { createHmac, timingSafeEqual } from 'node:crypto';

export function json(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}
export async function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  let raw = '';
  for await (const chunk of req) raw += chunk;
  try { return JSON.parse(raw || '{}'); } catch { return {}; }
}
export function env(name) { return process.env[name] || ''; }
export function protectedRequest(req) {
  const h = req.headers.authorization || '';
  const supplied = h.startsWith('Bearer ') ? h.slice(7) : '';
  const expected = env('API_KEY');
  return !!expected && supplied.length === expected.length && timingSafeEqual(Buffer.from(supplied), Buffer.from(expected));
}
export function cronRequest(req) {
  const h = req.headers.authorization || '';
  return !!env('CRON_SECRET') && h === `Bearer ${env('CRON_SECRET')}`;
}
export async function redis(command, ...args) {
  const url = env('UPSTASH_REDIS_REST_URL'), token = env('UPSTASH_REDIS_REST_TOKEN');
  if (!url || !token) throw new Error('Redis is not configured. Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.');
  const r = await fetch(`${url}/${[command, ...args].map(x => encodeURIComponent(x)).join('/')}`, { headers: { Authorization: `Bearer ${token}` } });
  const data = await r.json();
  if (!r.ok || data.error) throw new Error(data.error || `Redis returned ${r.status}`);
  return data.result;
}
export async function saveMessage(item) {
  const key = `wa:${Date.now()}:${Math.random().toString(36).slice(2)}`;
  await redis('SET', key, JSON.stringify(item), 'EX', 604800);
  await redis('LPUSH', 'wa:recent', key);
  await redis('LTRIM', 'wa:recent', 0, 499);
}
export async function recentMessages() {
  const keys = await redis('LRANGE', 'wa:recent', 0, 99);
  if (!keys?.length) return [];
  const rows = await Promise.all(keys.map(k => redis('GET', k)));
  return rows.filter(Boolean).map(x => JSON.parse(x));
}
export async function sendTelegram(chatId, text) {
  const r = await fetch(`https://api.telegram.org/bot${env('TELEGRAM_BOT_TOKEN')}/sendMessage`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true })
  });
  const data = await r.json();
  if (!r.ok || !data.ok) throw new Error('Telegram delivery failed. Check the bot token and recipient chat.');
  return data;
}
export function verifyHmac(raw, signature, secret) {
  if (!secret || !signature?.startsWith('sha256=')) return false;
  const actual = Buffer.from(signature.slice(7), 'hex');
  const expected = createHmac('sha256', secret).update(raw).digest();
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
