import { randomBytes } from 'node:crypto';
import { env, json, protectedRequest, redis } from '../_lib.js';
export default async function handler(req, res) {
  if (!protectedRequest(req)) return json(res, 401, { error: 'Enter a valid workspace API key.' });
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed.' });
  if (!env('TELEGRAM_BOT_TOKEN')) return json(res, 503, { error: 'Telegram bot is not configured.' });
  try {
    const r = await fetch(`https://api.telegram.org/bot${env('TELEGRAM_BOT_TOKEN')}/getMe`);
    const data = await r.json();
    if (!r.ok || !data.ok || !data.result?.username) return json(res, 502, { error: 'Could not verify the Telegram bot token.' });
    const code = randomBytes(16).toString('hex');
    await redis('SET', `telegram:owner-link:${code}`, 'owner', 'EX', 600);
    json(res, 200, { link: `https://t.me/${data.result.username}?start=${code}`, username: data.result.username, expires_in: 600 });
  } catch (e) { json(res, 500, { error: e.message }); }
}
