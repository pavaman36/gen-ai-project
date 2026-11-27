import { body, env, json, saveMessage, verifyHmac } from '../_lib.js';
export const config = { api: { bodyParser: false } };
export default async function handler(req, res) {
  if (req.method === 'GET') {
    const { 'hub.mode': mode, 'hub.verify_token': token, 'hub.challenge': challenge } = req.query || {};
    if (mode === 'subscribe' && token === env('WHATSAPP_VERIFY_TOKEN')) { res.statusCode = 200; res.end(challenge); return; }
    return json(res, 403, { error: 'Webhook verification failed.' });
  }
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
  try {
    let raw = ''; for await (const c of req) raw += c;
    if (env('WHATSAPP_APP_SECRET') && !verifyHmac(raw, req.headers['x-hub-signature-256'], env('WHATSAPP_APP_SECRET'))) return json(res, 401, { error: 'Invalid WhatsApp signature.' });
    const data = JSON.parse(raw || '{}');
    for (const entry of data.entry || []) for (const change of entry.changes || []) for (const m of change.value?.messages || []) {
      const text = m.text?.body || m.button?.text || m.interactive?.button_reply?.title || m.interactive?.list_reply?.title;
      if (text) await saveMessage({ from: m.from || '', text, timestamp: m.timestamp || new Date().toISOString(), type: m.type || 'text' });
    }
    json(res, 200, { received: true });
  } catch (e) { json(res, 400, { error: e.message }); }
}
