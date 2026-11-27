import { body, json, protectedRequest, redis } from '../_lib.js';
export default async function handler(req, res) {
  if (!protectedRequest(req)) return json(res, 401, { error: 'Provide a valid Bearer API key.' });
  try {
    if (req.method === 'GET') {
      const raw = await redis('GET', 'calendar:manual');
      return json(res, 200, { events: raw ? JSON.parse(raw) : [] });
    }
    if (req.method === 'POST') {
      const data = await body(req);
      if (!Array.isArray(data.events) || data.events.length > 100) return json(res, 400, { error: 'events must be a list of at most 100 items.' });
      const events = data.events.filter(e => typeof e.title === 'string' && e.title.trim() && typeof e.start === 'string').map(e => ({ title: e.title.trim().slice(0, 160), start: e.start, location: String(e.location || '').slice(0, 200) }));
      await redis('SET', 'calendar:manual', JSON.stringify(events));
      return json(res, 200, { saved: events.length, events });
    }
    json(res, 405, { error: 'Method not allowed' });
  } catch (e) { json(res, 500, { error: e.message }); }
}
