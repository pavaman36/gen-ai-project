const $ = (id) => document.getElementById(id);
const toast = (msg, bad = false) => { const el = $('toast'); el.textContent = msg; el.className = `toast show${bad ? ' bad' : ''}`; setTimeout(() => el.className = 'toast', 3600); };
const modal = (title, copy) => { $('modal-title').textContent = title; $('modal-copy').textContent = copy; $('modal').classList.add('open'); };
const apiKey = () => localStorage.getItem('dayline-api-key') || (() => { const k = prompt('Enter your API key:'); if (k) localStorage.setItem('dayline-api-key', k); return k; })();
let calendarEvents = [];
$('date-label').textContent = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date());
async function loadStats() {
  try {
    const r = await fetch('/api/stats'), d = await r.json();
    if (!r.ok) throw new Error(d.error || 'Could not load stats');
    $('message-count').textContent = d.whatsapp_messages;
    $('subscriber-count').textContent = d.telegram_subscribers;
    $('event-count').textContent = d.calendar_events || 0;
    $('calendar-link').textContent = d.google_calendar_connected ? 'Google connected ✓' : 'Connect Google ↗';
    $('calendar-link').classList.toggle('connected', d.google_calendar_connected);
    $('gcal-connect').textContent = d.google_calendar_connected ? 'Reconnect' : 'Connect';
    $('wa-status').textContent = d.whatsapp_messages ? 'Receiving messages' : 'Waiting for messages';
    $('connected-count').textContent = `${Number((d.calendar_events || 0) > 0) + Number(d.google_calendar_connected) + Number(d.whatsapp_messages > 0)} of 3`;
  } catch { $('wa-status').textContent = 'Storage not configured'; }
}
loadStats();
if (new URLSearchParams(location.search).has('calendar')) toast('Google Calendar connected.');
$('generate').addEventListener('click', async () => {
  const key = apiKey();
  if (!key) return;
  localStorage.setItem('dayline-api-key', key);
  const btn = $('generate'); btn.disabled = true; btn.innerHTML = '◌ &nbsp;Building your briefing…';
  try {
    const r = await fetch('/api/digest', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: '{}' }), d = await r.json();
    if (!r.ok) throw new Error(d.error || 'Could not generate briefing');
    $('briefing-content').className = 'briefing-result'; $('briefing-content').innerHTML = `<div class="result-spark">✦</div><p></p>`; $('briefing-content').querySelector('p').textContent = d.digest;
    toast(`Briefing delivered to ${d.sent} of ${d.recipients} subscribers.`);
    loadStats();
  } catch (e) { toast(e.message, true); }
  finally { btn.disabled = false; btn.innerHTML = '✦ &nbsp;Generate briefing <span>→</span>'; }
});
$('wa-connect').onclick = () => modal('Connect WhatsApp', 'Add a Meta WhatsApp Cloud API app. Set its webhook URL to https://YOUR_DOMAIN/api/whatsapp/webhook and subscribe to the messages field. Set WHATSAPP_VERIFY_TOKEN to the same verify token in your environment. Incoming text messages are kept for 7 days.');
$('tg-connect').onclick = () => modal('Connect Telegram', 'Create a bot with @BotFather. Set TELEGRAM_BOT_TOKEN, then configure its webhook at https://YOUR_DOMAIN/api/telegram/webhook with the secret_token matching TELEGRAM_WEBHOOK_SECRET. Users subscribe by messaging /start and can opt out with /unsubscribe.');
$('calendar-add').onclick = async () => {
  $('calendar-tools').classList.toggle('open');
  const key = apiKey(); if (!key) return;
  try { const r = await fetch('/api/calendar/events', { headers: { Authorization: `Bearer ${key}` } }); const d = await r.json(); if (!r.ok) throw new Error(d.error); calendarEvents = d.events || []; renderEvents(); }
  catch (e) { toast(e.message, true); }
};
function renderEvents() {
  const list = $('event-list'); list.replaceChildren();
  calendarEvents.sort((a,b) => Date.parse(a.start)-Date.parse(b.start)).forEach((event, index) => {
    const row = document.createElement('div'); row.className = 'event-item';
    const label = document.createElement('span'); label.textContent = `${new Date(event.start).toLocaleString()} · ${event.title}${event.location ? ` · ${event.location}` : ''}`;
    const remove = document.createElement('button'); remove.className = 'remove-event'; remove.textContent = '×'; remove.title = 'Remove event'; remove.onclick = () => { calendarEvents.splice(index, 1); persistEvents(); };
    row.append(label, remove); list.append(row);
  });
}
async function persistEvents() {
  const key = apiKey(); if (!key) return;
  try { const r = await fetch('/api/calendar/events', { method:'POST', headers:{'Content-Type':'application/json', Authorization:`Bearer ${key}`}, body:JSON.stringify({events:calendarEvents}) }); const d = await r.json(); if (!r.ok) throw new Error(d.error); calendarEvents = d.events; renderEvents(); loadStats(); toast(`${d.saved} calendar events saved.`); }
  catch(e) { toast(e.message, true); }
}
$('event-form').onsubmit = e => { e.preventDefault(); calendarEvents.push({ title:$('event-title').value.trim(), start:new Date($('event-time').value).toISOString(), location:$('event-location').value.trim() }); $('event-form').reset(); persistEvents(); };
function parseIcsDate(value) {
  if (/^\d{8}$/.test(value)) return new Date(`${value.slice(0,4)}-${value.slice(4,6)}-${value.slice(6,8)}T09:00:00`).toISOString();
  const m = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/); if (!m) return null;
  const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] || '00'}${m[7] ? 'Z' : ''}`;
  const d = new Date(iso); return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
$('ics-file').onchange = async e => {
  const file = e.target.files[0]; if (!file) return;
  try {
    const text = await file.text(), lines = text.replace(/\r?\n[ \t]/g,'').split(/\r?\n/); let current = null, added = 0;
    for (const line of lines) {
      if (line === 'BEGIN:VEVENT') { current = {}; continue; }
      if (line === 'END:VEVENT' && current) { if (current.title && current.start) { calendarEvents.push(current); added++; } current = null; continue; }
      if (!current) continue;
      const idx = line.indexOf(':'); if (idx < 0) continue;
      const key = line.slice(0,idx).split(';')[0].toUpperCase(), value = line.slice(idx+1).replace(/\\n/gi,' ').replace(/\\,/g,',').replace(/\\;/g,';').replace(/\\\\/g,'\\');
      if (key === 'SUMMARY') current.title = value;
      if (key === 'LOCATION') current.location = value;
      if (key === 'DTSTART') current.start = parseIcsDate(value);
    }
    if (!added) throw new Error('No calendar events found in that .ics file.');
    await persistEvents(); toast(`${added} events imported.`);
  } catch (err) { toast(err.message, true); }
  e.target.value = '';
};
$('delivery-action').onclick = () => modal('Telegram delivery', 'Automatic daily delivery runs at 7:00 AM UTC (Vercel Cron). Add the Telegram bot to your group or share its username, then ask each person to send /start. The bot cannot message people who have not started it.');
$('close-modal').onclick = () => $('modal').classList.remove('open');
$('modal').onclick = e => { if (e.target === $('modal')) $('modal').classList.remove('open'); };
