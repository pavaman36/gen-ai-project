import { randomBytes } from 'node:crypto';
import { env, json } from '../_lib.js';
export default function handler(req, res) {
  if (!env('GOOGLE_CLIENT_ID') || !env('GOOGLE_CLIENT_SECRET') || !env('GOOGLE_REDIRECT_URI')) return json(res, 503, { error: 'Google OAuth is not configured.' });
  const state = randomBytes(24).toString('hex');
  const secure = env('GOOGLE_REDIRECT_URI').startsWith('https://') ? '; Secure' : '';
  res.setHeader('Set-Cookie', `google_oauth_state=${state}; HttpOnly; SameSite=Lax; Path=/api/google; Max-Age=600${secure}`);
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.searchParams.set('client_id', env('GOOGLE_CLIENT_ID'));
  u.searchParams.set('redirect_uri', env('GOOGLE_REDIRECT_URI'));
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('scope', 'https://www.googleapis.com/auth/calendar.events');
  u.searchParams.set('access_type', 'offline');
  u.searchParams.set('prompt', 'consent');
  u.searchParams.set('include_granted_scopes', 'true');
  u.searchParams.set('state', state);
  res.statusCode = 302; res.setHeader('Location', u.toString()); res.end();
}
