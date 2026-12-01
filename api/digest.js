import { GoogleGenerativeAI } from '@google/generative-ai';
import { body, json, protectedRequest, redis } from './_lib.js';
import { googleEvents } from './_google.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed.' });
  if (!protectedRequest(req)) return json(res, 401, { error: 'Enter a valid workspace API key.' });
  try {
    if (!process.env.GEMINI_API_KEY) return json(res, 503, { error: 'Add GEMINI_API_KEY in Vercel environment variables.' });
    const [notesRaw, remindersRaw] = await Promise.all([redis('GET', 'workspace:notes'), redis('GET', 'workspace:reminders')]);
    const notes = notesRaw ? JSON.parse(notesRaw) : [];
    const reminders = remindersRaw ? JSON.parse(remindersRaw).filter(r => !r.completed && !r.sent_at) : [];
    let events = [];
    try { events = await googleEvents() || []; } catch (e) { console.error('Calendar summary source:', e.message); }
    const model = new GoogleGenerativeAI(process.env.GEMINI_API_KEY).getGenerativeModel({ model: 'gemini-3.8-flash' });
    const prompt = [
      'Write a concise personal daily summary using only these notes, reminders, and calendar events.',
      'Group by Today, Upcoming, and Notes. Surface urgent deadlines and clear next actions.',
      'Do not invent facts. Keep it under 1200 characters and suitable for Telegram.',
      JSON.stringify({
        notes: notes.map(n => ({ title: n.title, content: n.content })),
        reminders: reminders.map(r => ({ title: r.title, details: r.details, due_at: r.due_at })),
        calendar_events: events.map(e => ({ title: e.title, start: e.start, location: e.location }))
      })
    ].join('\n\n');
    const result = await model.generateContent(prompt);
    const summary = result.response.text();
    await body(req);
    json(res, 200, { summary });
  } catch (e) { json(res, 500, { error: e.message }); }
}
