import { body, env, json, redis, sendTelegram } from '../_lib.js';
export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed.' });
  if (env('TELEGRAM_WEBHOOK_SECRET') && req.headers['x-telegram-bot-api-secret-token'] !== env('TELEGRAM_WEBHOOK_SECRET')) return json(res, 401, { error: 'Invalid webhook secret.' });
  try {
    const update = await body(req), msg = update.message;
    if (!msg?.chat?.id || !msg.text) return json(res, 200, { ok: true });
    const id = String(msg.chat.id), parts = msg.text.trim().split(/\s+/);
    const command = parts[0].split('@')[0].toLowerCase();
    if (command === '/start' || command === '/subscribe') {
      const user = msg.from || {};
      await redis('SADD', 'telegram:subscribers', id);
      await redis('HSET', 'telegram:profiles', id, JSON.stringify({ username: user.username || '', first_name: user.first_name || '', last_name: user.last_name || '' }));
      const code = parts[1] || '';
      const linkKey = code ? `telegram:owner-link:${code}` : '';
      const linkState = linkKey ? await redis('GET', linkKey) : null;
      if (linkState === 'owner') {
        await redis('SET', 'telegram:owner_chat_id', id);
        await redis('DEL', linkKey);
        await sendTelegram(id, 'Your Dayline account is linked. Private reminders will be sent to this chat. Use /unsubscribe to stop bot messages.');
      } else {
        await sendTelegram(id, 'You are subscribed to Dayline. Link this chat from the website to receive your private reminders. Use /unsubscribe to stop.');
      }
    } else if (command === '/unsubscribe' || command === '/stop') {
      await redis('SREM', 'telegram:subscribers', id);
      await redis('HDEL', 'telegram:profiles', id);
      const owner = await redis('GET', 'telegram:owner_chat_id');
      if (String(owner || '') === id) await redis('DEL', 'telegram:owner_chat_id');
      await sendTelegram(id, 'You have been unsubscribed and unlinked. Send /start to subscribe again.');
    } else if (command === '/help') {
      await sendTelegram(id, 'Use /start to subscribe. Link your chat from the Dayline website to receive your private reminders. Use /unsubscribe to stop.');
    }
    json(res, 200, { ok: true });
  } catch (e) { json(res, 500, { error: e.message }); }
}
