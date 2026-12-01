import { json } from './_lib.js';
export default function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed.' });
  json(res, 200, { status: 'ok', app: 'Dayline Notes & Reminders', integrations: ['Upstash Redis', 'Google Calendar', 'Telegram', 'Gemini'] });
}
