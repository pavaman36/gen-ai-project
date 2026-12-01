import { json, redis } from './_lib.js';
export default async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed.' });
  try {
    const [notesRaw, remindersRaw, subscribers, google, owner] = await Promise.all([
      redis('GET', 'workspace:notes'), redis('GET', 'workspace:reminders'),
      redis('SCARD', 'telegram:subscribers'), redis('GET', 'google:token'), redis('GET', 'telegram:owner_chat_id')
    ]);
    const notes = notesRaw ? JSON.parse(notesRaw) : [];
    const reminders = remindersRaw ? JSON.parse(remindersRaw) : [];
    json(res, 200, {
      status: 'ok', notes: notes.length,
      reminders: reminders.filter(r => !r.completed && !r.sent_at).length,
      telegram_subscribers: subscribers || 0,
      telegram_linked: Boolean(owner),
      google_calendar_connected: Boolean(google)
    });
  } catch (e) { json(res, 503, { error: 'Redis is not configured or is unreachable.', detail: e.message }); }
}
