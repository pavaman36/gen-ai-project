import { GoogleGenerativeAI } from '@google/generative-ai';
import { body, cronRequest, env, json, protectedRequest, recentMessages, redis, sendTelegram } from './_lib.js';

async function buildDigest() {
  if (!env('GEMINI_API_KEY')) throw new Error('Gemini is not configured. Set GEMINI_API_KEY.');
  const messages = await recentMessages();
  let events = [];
  try {
    const raw = await redis('GET', 'calendar:manual');
    if (raw) events = JSON.parse(raw).filter(e => !Number.isNaN(Date.parse(e.start)) && Date.parse(e.start) >= Date.now() && Date.parse(e.start) <= Date.now() + 86400000);
  } catch (e) { console.error('Calendar data:', e.message); }
  try {
    const raw = await redis('GET', 'google:token');
    if (raw) {
      let t = JSON.parse(raw);
      if (t.expires_at < Date.now() + 60000) {
        const rr = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ refresh_token: t.refresh_token, client_id: env('GOOGLE_CLIENT_ID'), client_secret: env('GOOGLE_CLIENT_SECRET'), grant_type: 'refresh_token' }) });
        const fresh = await rr.json();
        if (rr.ok) { t = { ...t, access_token: fresh.access_token, expires_at: Date.now() + (fresh.expires_in || 3600) * 1000 }; await redis('SET', 'google:token', JSON.stringify(t)); }
      }
      if (t.access_token) {
        const u = new URL('https://www.googleapis.com/calendar/v3/calendars/primary/events');
        u.searchParams.set('timeMin', new Date().toISOString()); u.searchParams.set('timeMax', new Date(Date.now() + 86400000).toISOString()); u.searchParams.set('singleEvents', 'true'); u.searchParams.set('orderBy', 'startTime');
        const r = await fetch(u, { headers: { Authorization: `Bearer ${t.access_token}` } }); const d = await r.json();
        if (r.ok) events.push(...(d.items || []).map(e => ({ title: e.summary || '(No title)', start: e.start?.dateTime || `${e.start?.date}T09:00:00`, location: e.location || '', source: 'Google Calendar' })));
      }
    }
  } catch (e) { console.error('Google Calendar fetch:', e.message); }
  if (!messages.length && !events.length) return 'Your daily briefing is ready. There are no new WhatsApp messages or upcoming calendar events.';
  const model = new GoogleGenerativeAI(env('GEMINI_API_KEY')).getGenerativeModel({ model: 'gemini-3.8-flash' });
  const prompt = `Create a concise, useful daily briefing from this JSON. Group calendar items by time and WhatsApp messages by useful topics. Highlight actions and deadlines. Do not invent information. Keep it under 1200 characters and readable in Telegram.\n\n${JSON.stringify({ calendar_events: events, whatsapp_messages: messages.slice(0, 60).map(m => ({ text: m.text, received: m.timestamp })) })}`;
  const result = await model.generateContent(prompt);
  return result.response.text();
}
export default async function handler(req, res) {
  if (!['POST', 'GET'].includes(req.method)) return json(res, 405, { error: 'Method not allowed' });
  const scheduled = cronRequest(req);
  if (!scheduled && !protectedRequest(req)) return json(res, 401, { error: 'Provide a valid Bearer API key.' });
  try {
    const digest = await buildDigest();
    const subs = await redis('SMEMBERS', 'telegram:subscribers');
    const requested = req.method === 'POST' ? (await body(req)).chat_ids : null;
    const recipients = Array.isArray(requested) ? requested.map(String) : (subs || []);
    const results = await Promise.allSettled(recipients.map(id => sendTelegram(id, digest)));
    const sent = results.filter(r => r.status === 'fulfilled').length;
    json(res, 200, { digest, recipients: recipients.length, sent, failed: recipients.length - sent });
  } catch (e) { json(res, 500, { error: e.message }); }
}
