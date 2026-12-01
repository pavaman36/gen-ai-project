import { googleEvents } from '../_google.js';
import { json, protectedRequest } from '../_lib.js';
export default async function handler(req, res) {
  if (!protectedRequest(req)) return json(res, 401, { error: 'Enter a valid workspace API key.' });
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed.' });
  try {
    const events = await googleEvents();
    if (!events) return json(res, 409, { error: 'Google Calendar is not connected.' });
    json(res, 200, { events });
  } catch (e) { json(res, 500, { error: e.message }); }
}
