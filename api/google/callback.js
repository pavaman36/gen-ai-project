import { timingSafeEqual } from 'node:crypto';
import { env, json, redis } from '../_lib.js';
export default async function handler(req, res) {
  const cookies = Object.fromEntries((req.headers.cookie || '').split(';').map(x => x.trim().split('=').map(decodeURIComponent)).filter(x => x.length === 2));
  const expected = cookies.google_oauth_state || '', received = req.query?.state || '';
  res.setHeader('Set-Cookie', 'google_oauth_state=; HttpOnly; SameSite=Lax; Path=/api/google; Max-Age=0');
  if (!expected || !received || expected.length !== received.length || !timingSafeEqual(Buffer.from(expected), Buffer.from(received))) return json(res, 400, { error: 'Google OAuth state check failed. Start the connection again.' });
  if (req.query?.error) return json(res, 400, { error: `Google authorization was not completed: ${req.query.error}` });
  if (!req.query?.code) return json(res, 400, { error: 'Google authorization code is missing.' });
  try {
    const response = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code: req.query.code, client_id: env('GOOGLE_CLIENT_ID'), client_secret: env('GOOGLE_CLIENT_SECRET'), redirect_uri: env('GOOGLE_REDIRECT_URI'), grant_type: 'authorization_code' }) });
    const token = await response.json();
    if (!response.ok) return json(res, 400, { error: 'Google token exchange failed.', details: token.error_description || token.error });
    const previous = await redis('GET', 'google:token');
    const oldRefresh = previous ? JSON.parse(previous).refresh_token : '';
    await redis('SET', 'google:token', JSON.stringify({ access_token: token.access_token, refresh_token: token.refresh_token || oldRefresh, expires_at: Date.now() + (token.expires_in || 3600) * 1000 }));
    res.statusCode = 302; res.setHeader('Location', '/?calendar=connected'); res.end();
  } catch (e) { json(res, 500, { error: e.message }); }
}
