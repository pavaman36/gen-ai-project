import { json, redis } from './_lib.js';
export default async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
  try {
    const [messages, subscribers, calendar, google] = await Promise.all([redis('LRANGE', 'wa:recent', 0, 99), redis('SCARD', 'telegram:subscribers'), redis('GET', 'calendar:manual'), redis('GET', 'google:token')]);
    let eventCount = 0; try { eventCount = calendar ? JSON.parse(calendar).length : 0; } catch {}
    json(res, 200, { whatsapp_messages: messages?.length || 0, telegram_subscribers: subscribers || 0, calendar_events: eventCount, google_calendar_connected: !!google });
  } catch (e) { json(res, 503, { error: 'Storage is not configured.', detail: e.message }); }
}
