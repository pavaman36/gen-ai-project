import { json, protectedRequest, redis } from '../_lib.js';
export default async function handler(req, res) {
  if (!protectedRequest(req)) return json(res, 401, { error: 'Enter a valid workspace API key.' });
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed.' });
  try {
    const [ids, profiles] = await Promise.all([redis('SMEMBERS', 'telegram:subscribers'), redis('HGETALL', 'telegram:profiles')]);
    const map = Array.isArray(profiles) ? Object.fromEntries(profiles.reduce((a,x,i)=>{ if(i%2===0)a.push([x,profiles[i+1]]);return a;},[])) : (profiles || {});
    const subscribers = (ids || []).map(id => {
      let p = {}; try { p = JSON.parse(map[id] || '{}'); } catch {}
      return { id: String(id), label: p.username ? `@${p.username}` : [p.first_name,p.last_name].filter(Boolean).join(' ') || `Telegram chat ${String(id).slice(-4)}` };
    });
    json(res, 200, { subscribers, count: subscribers.length, owner_linked: Boolean(await redis('GET', 'telegram:owner_chat_id')) });
  } catch (e) { json(res, 500, { error: e.message }); }
}
