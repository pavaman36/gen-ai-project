import { body, env, json, redis, sendTelegram } from '../_lib.js';
export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
  if (env('TELEGRAM_WEBHOOK_SECRET') && req.headers['x-telegram-bot-api-secret-token'] !== env('TELEGRAM_WEBHOOK_SECRET')) return json(res, 401, { error: 'Invalid webhook secret.' });
  try {
    const update = await body(req), msg = update.message;
    if (!msg?.chat?.id || !msg.text) return json(res, 200, { ok: true });
    const id = String(msg.chat.id), command = msg.text.trim().split(/\s+/)[0].split('@')[0].toLowerCase();
    if (command === '/start' || command === '/subscribe') {
      await redis('SADD', 'telegram:subscribers', id);
      await sendTelegram(id, 'You are subscribed to the daily briefing. Use /unsubscribe to stop.');
    } else if (command === '/unsubscribe' || command === '/stop') {
      await redis('SREM', 'telegram:subscribers', id);
      await sendTelegram(id, 'You have been unsubscribed. Send /start to subscribe again.');
    } else if (command === '/help') {
      await sendTelegram(id, 'Daily briefing bot. Send /start to subscribe or /unsubscribe to stop.');
    }
    json(res, 200, { ok: true });
  } catch (e) { json(res, 500, { error: e.message }); }
}
