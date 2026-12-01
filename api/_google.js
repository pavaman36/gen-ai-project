import { env, redis } from './_lib.js';

export async function googleAccessToken() {
  const raw = await redis('GET', 'google:token');
  if (!raw) return null;
  let token = JSON.parse(raw);
  if (token.expires_at > Date.now() + 60000) return token.access_token;
  if (!token.refresh_token) throw new Error('Reconnect Google Calendar to refresh access.');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      refresh_token: token.refresh_token,
      client_id: env('GOOGLE_CLIENT_ID'),
      client_secret: env('GOOGLE_CLIENT_SECRET'),
      grant_type: 'refresh_token'
    })
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error_description || 'Google token refresh failed.');
  token = { ...token, access_token: data.access_token, expires_at: Date.now() + (data.expires_in || 3600) * 1000 };
  await redis('SET', 'google:token', JSON.stringify(token));
  return token.access_token;
}

export async function googleEvents(timeMin = new Date(), timeMax = new Date(Date.now() + 7 * 86400000)) {
  const access = await googleAccessToken();
  if (!access) return null;
  const url = new URL('https://www.googleapis.com/calendar/v3/calendars/primary/events');
  url.searchParams.set('timeMin', timeMin.toISOString());
  url.searchParams.set('timeMax', timeMax.toISOString());
  url.searchParams.set('singleEvents', 'true');
  url.searchParams.set('orderBy', 'startTime');
  const r = await fetch(url, { headers: { Authorization: `Bearer ${access}` } });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error?.message || 'Google Calendar request failed.');
  return (data.items || []).map(e => ({
    id: e.id,
    title: e.summary || '(No title)',
    start: e.start?.dateTime || `${e.start?.date}T09:00:00`,
    end: e.end?.dateTime || e.end?.date,
    location: e.location || '',
    description: e.description || ''
  }));
}

export async function addCalendarReminder(reminder) {
  const access = await googleAccessToken();
  if (!access) return null;
  const start = new Date(reminder.due_at);
  const end = new Date(start.getTime() + 15 * 60000);
  const r = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      summary: `Reminder: ${reminder.title}`,
      description: reminder.details || 'Created in Dayline.',
      start: { dateTime: start.toISOString() },
      end: { dateTime: end.toISOString() },
      reminders: { useDefault: true }
    })
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error?.message || 'Could not add the reminder to Google Calendar.');
  return data.id;
}

export async function removeCalendarEvent(eventId) {
  if (!eventId) return;
  const access = await googleAccessToken();
  if (!access) return;
  const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`, {
    method: 'DELETE', headers: { Authorization: `Bearer ${access}` }
  });
  if (!r.ok && r.status !== 404 && r.status !== 410) throw new Error('Could not remove the linked Google Calendar event.');
}
