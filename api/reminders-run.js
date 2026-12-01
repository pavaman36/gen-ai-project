import { cronRequest, json, protectedRequest, redis, sendTelegram } from './_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed.' });
  if (!cronRequest(req)) return json(res, 401, { error: 'Invalid reminder scheduler secret.' });
  let locked = false;
  try {
    const lock = await redis('SET', 'workspace:reminders:dispatch-lock', String(Date.now()), 'NX', 'EX', 50);
    if (lock !== 'OK') return json(res, 200, { skipped: true, reason: 'Another reminder run is active.' });
    locked = true;
    const raw = await redis('GET', 'workspace:reminders');
    const reminders = raw ? JSON.parse(raw) : [];
    const owner = await redis('GET', 'telegram:owner_chat_id');
    if (!owner) return json(res, 409, { error: 'No Telegram reminder chat is linked.' });
    let sent = 0, failed = 0;
    for (const reminder of reminders) {
      if (reminder.completed || reminder.sent_at || Date.parse(reminder.due_at) > Date.now()) continue;
      try {
        const body = reminder.details ? `Reminder: ${reminder.title}\n\n${reminder.details}` : `Reminder: ${reminder.title}`;
        await sendTelegram(owner, body);
        reminder.sent_at = new Date().toISOString();
        sent++;
      } catch { reminder.delivery_attempts = (reminder.delivery_attempts || 0) + 1; failed++; }
    }
    await redis('SET', 'workspace:reminders', JSON.stringify(reminders));
    json(res, 200, { sent, failed });
  } catch (e) { json(res, 500, { error: e.message }); }
  finally { if (locked) { try { await redis('DEL', 'workspace:reminders:dispatch-lock'); } catch {} } }
}
