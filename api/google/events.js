import { env, json, protectedRequest, redis } from '../_lib.js';
export default async function handler(req, res) {
  if (!protectedRequest(req)) return json(res, 401, { error: 'Provide a valid Bearer API key.' });
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
  try {
    const raw = await redis('GET', 'google:token');
    if (!raw) return json(res, 409, { error: 'Google Calendar is not connected. Visit /api/google/login.' });
    let t = JSON.parse(raw);
    if (t.expires_at < Date.now() + 60000) {
      const rr = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ refresh_token: t.refresh_token, client_id: env('GOOGLE_CLIENT_ID'), client_secret: env('GOOGLE_CLIENT_SECRET'), grant_type: 'refresh_token' }) });
      const fresh = await rr.json();
      if (!rr.ok) return json(res, 401, { error: 'Google token refresh failed. Reconnect Calendar.', details: fresh.error });
      t = { ...t, access_token: fresh.access_token, expires_at: Date.now() + (fresh.expires_in || 3600) * 1000 };
      await redis('SET', 'google:token', JSON.stringify(t));
    }
    const now = new Date(), end = new Date(now.getTime() + 86400000);
    const u = new URL('https://www.googleapis.com/calendar/v3/calendars/primary/events');
    u.searchParams.set('timeMin', now.toISOString()); u.searchParams.set('timeMax', end.toISOString()); u.searchParams.set('singleEvents', 'true'); u.searchParams.set('orderBy', 'startTime');
    const r = await fetch(u, { headers: { Authorization: `Bearer ${t.access_token}` } }); const data = await r.json();
    if (!r.ok) return json(res, r.status, { error: data.error?.message || 'Calendar API request failed.' });
    json(res, 200, { events: (data.items || []).map(e => ({ title: e.summary || '(No title)', start: e.start?.dateTime || `${e.start?.date}T09:00:00`, end: e.end?.dateTime || e.end?.date, location: e.location || '', description: e.description || '', source: 'google' })) });
  } catch (e) { json(res, 500, { error: e.message }); }
}
