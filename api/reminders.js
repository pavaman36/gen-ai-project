import { randomUUID } from 'node:crypto';
import { addCalendarReminder, removeCalendarEvent } from './_google.js';
import { body, json, protectedRequest, redis } from './_lib.js';

const KEY = 'workspace:reminders';
async function readReminders() {
  const raw = await redis('GET', KEY);
  return raw ? JSON.parse(raw) : [];
}
async function writeReminders(reminders) {
  await redis('SET', KEY, JSON.stringify(reminders));
}
export default async function handler(req, res) {
  if (!protectedRequest(req)) return json(res, 401, { error: 'Enter a valid workspace API key.' });
  try {
    const reminders = await readReminders();
    if (req.method === 'GET') return json(res, 200, { reminders: reminders.sort((a,b) => a.due_at.localeCompare(b.due_at)) });
    if (req.method === 'POST') {
      const data = await body(req);
      const title = String(data.title || '').trim();
      const details = String(data.details || '').trim();
      const due = Date.parse(data.due_at);
      if (!title) return json(res, 400, { error: 'A reminder title is required.' });
      if (!Number.isFinite(due) || due < Date.now() - 30000) return json(res, 400, { error: 'Choose a future reminder date and time.' });
      if (title.length > 160 || details.length > 2000) return json(res, 400, { error: 'Reminder text is too long.' });
      const linkedChat = await redis('GET', 'telegram:owner_chat_id');
      if (!linkedChat) return json(res, 409, { error: 'Link your Telegram chat before creating reminders.' });
      const reminder = {
        id: randomUUID(), title, details, due_at: new Date(due).toISOString(),
        completed: false, sent_at: null, calendar_event_id: null, calendar_synced: false,
        created_at: new Date().toISOString()
      };
      try {
        reminder.calendar_event_id = await addCalendarReminder(reminder);
        reminder.calendar_synced = Boolean(reminder.calendar_event_id);
      } catch (e) { reminder.calendar_sync_error = e.message; }
      reminders.push(reminder);
      await writeReminders(reminders.slice(-500));
      return json(res, 201, { reminder });
    }
    const id = req.query?.id, index = reminders.findIndex(r => r.id === id);
    if (index < 0) return json(res, 404, { error: 'Reminder not found.' });
    if (req.method === 'PATCH') {
      const data = await body(req);
      if (typeof data.completed !== 'boolean') return json(res, 400, { error: 'Send completed as true or false.' });
      reminders[index].completed = data.completed;
      await writeReminders(reminders);
      return json(res, 200, { reminder: reminders[index] });
    }
    if (req.method === 'DELETE') {
      const reminder = reminders[index];
      reminders.splice(index, 1);
      await writeReminders(reminders);
      try { await removeCalendarEvent(reminder.calendar_event_id); } catch {}
      return json(res, 200, { deleted: true });
    }
    json(res, 405, { error: 'Method not allowed.' });
  } catch (e) { json(res, 500, { error: e.message }); }
}
