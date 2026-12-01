const $ = id => document.getElementById(id);
let cachedNotes = [], cachedReminders = [], cachedEvents = [];
const keyStore = 'dayline-api-key';
function getKey() {
  let key = localStorage.getItem(keyStore);
  if (!key) {
    key = prompt('Enter your workspace API key (API_KEY from Vercel).');
    if (key) localStorage.setItem(keyStore, key.trim());
  }
  return key ? key.trim() : '';
}
function toast(message, bad=false) {
  const node = $('toast'); node.textContent = message; node.className = 'toast show' + (bad ? ' bad' : '');
  setTimeout(() => node.className = 'toast', 3800);
}
async function api(path, options={}) {
  const key = getKey(); if (!key) throw new Error('Workspace key is required.');
  const headers = { Authorization: `Bearer ${key}`, ...(options.body ? { 'Content-Type':'application/json' } : {}), ...(options.headers || {}) };
  const r = await fetch(path, { ...options, headers });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401) { localStorage.removeItem(keyStore); }
    throw new Error(data.error || `Request failed (${r.status}).`);
  }
  return data;
}
function when(value) { return new Date(value).toLocaleString([], { dateStyle:'medium', timeStyle:'short' }); }
function element(tag, className, text) { const n=document.createElement(tag); if(className)n.className=className; if(text!==undefined)n.textContent=text; return n; }
async function loadStats() {
  try {
    const r=await fetch('/api/stats'), d=await r.json();
    if(!r.ok) throw new Error(d.error);
    $('notes-total').textContent=d.notes;
    $('reminders-total').textContent=d.reminders;
    $('telegram-total').textContent=d.telegram_subscribers;
    $('telegram-link-status').textContent=d.telegram_linked?'Your chat is linked':'Telegram not linked';
    $('telegram-link-status').classList.toggle('linked',d.telegram_linked);
    $('google-connect').textContent=d.google_calendar_connected?'Reconnect Google':'Connect Google';
    $('calendar-sync-label').textContent=d.google_calendar_connected?'Reminder will also be added to Calendar.':'Connect Calendar to sync reminders.';
    $('connection-status').textContent=d.google_calendar_connected&&d.telegram_linked?'Calendar and Telegram connected':'Workspace ready';
  } catch { $('connection-status').textContent='Storage needs setup'; }
}
function renderNotes() {
  const list=$('notes-list'); list.replaceChildren(); $('note-count-label').textContent=cachedNotes.length;
  if(!cachedNotes.length){ list.append(element('div','empty','No notes yet. Add one above.')); return; }
  for(const note of cachedNotes) {
    const card=element('article','note-card'), top=element('div','note-card-top'), title=element('h3','',note.title);
    const actions=element('div','row-actions'), edit=element('button','icon-action','Edit'), del=element('button','icon-action danger','Delete');
    edit.onclick=async()=>{ const titleValue=prompt('Edit note title:',note.title); if(titleValue===null)return; const contentValue=prompt('Edit note text:',note.content||''); if(contentValue===null)return; try{await api(`/api/notes?id=${encodeURIComponent(note.id)}`,{method:'PATCH',body:JSON.stringify({title:titleValue,content:contentValue})}); await loadWorkspace();}catch(e){toast(e.message,true);} };
    del.onclick=async()=>{if(!confirm('Delete this note?'))return; try{await api(`/api/notes?id=${encodeURIComponent(note.id)}`,{method:'DELETE'});await loadWorkspace();toast('Note deleted.');}catch(e){toast(e.message,true);}};
    actions.append(edit,del); top.append(title,actions); card.append(top);
    if(note.content) card.append(element('p','note-body',note.content));
    card.append(element('small','timestamp',`Updated ${when(note.updated_at)}`)); list.append(card);
  }
}
function renderReminders() {
  const list=$('reminders-list'); list.replaceChildren();
  const open=cachedReminders.filter(r=>!r.completed&&!r.sent_at), done=cachedReminders.filter(r=>r.completed||r.sent_at);
  $('reminder-count-label').textContent=open.length;
  if(!cachedReminders.length){list.append(element('div','empty','Nothing scheduled. Set a reminder above.'));return;}
  for(const r of [...open,...done]) {
    const row=element('article','reminder-item'+(r.completed||r.sent_at?' is-done':'')), check=element('button','check-button',r.completed||r.sent_at?'✓':'○');
    check.setAttribute('aria-label',r.completed?'Mark incomplete':'Mark complete');
    if(!r.sent_at) check.onclick=async()=>{try{await api(`/api/reminders?id=${encodeURIComponent(r.id)}`,{method:'PATCH',body:JSON.stringify({completed:!r.completed})});await loadWorkspace();}catch(e){toast(e.message,true);}};
    const info=element('div','reminder-info'), title=element('b','',r.title), date=element('small','',when(r.due_at));
    info.append(title,date);
    if(r.details) info.append(element('span','reminder-details',r.details));
    const badges=element('div','reminder-badges');
    if(r.calendar_synced) badges.append(element('span','mini-badge','Calendar synced'));
    if(r.sent_at) badges.append(element('span','mini-badge sent','Sent to you'));
    const del=element('button','icon-action danger','Delete');
    del.onclick=async()=>{if(!confirm('Delete this reminder?'))return;try{await api(`/api/reminders?id=${encodeURIComponent(r.id)}`,{method:'DELETE'});await loadWorkspace();toast('Reminder deleted.');}catch(e){toast(e.message,true);}};
    row.append(check,info,badges,del); list.append(row);
  }
}
function renderCalendar() {
  const list=$('calendar-list'); list.replaceChildren();
  if(!cachedEvents.length){list.append(element('div','empty','No upcoming events in the next 7 days.'));return;}
  for(const e of cachedEvents) {
    const row=element('div','calendar-item'), date=element('time','calendar-date',when(e.start)), info=element('div','calendar-info');
    info.append(element('b','',e.title));
    if(e.location) info.append(element('small','',e.location));
    row.append(date,info);list.append(row);
  }
}
async function loadWorkspace() {
  try {
    const [n,r,s] = await Promise.all([api('/api/notes'),api('/api/reminders'),api('/api/telegram/subscribers')]);
    cachedNotes=n.notes||[]; cachedReminders=r.reminders||[];
    $('telegram-total').textContent=s.count;
    if(!s.owner_linked) $('telegram-link-status').textContent='Telegram not linked';
    try {
      const g=await api('/api/google/events'); cachedEvents=g.events||[]; renderCalendar();
    } catch(e) {
      cachedEvents=[]; renderCalendar();
      if(e.message.includes('not connected')) $('calendar-sync-label').textContent='Connect Google Calendar to sync reminders.';
      else toast(e.message,true);
    }
    renderNotes();renderReminders();loadStats();
  } catch(e) { toast(e.message,true); }
}
$('unlock').onclick=async()=>{if(!getKey())return;try{await loadWorkspace();$('unlock').textContent='Workspace unlocked';}catch(e){toast(e.message,true);}};
$('note-form').onsubmit=async e=>{e.preventDefault();try{await api('/api/notes',{method:'POST',body:JSON.stringify({title:$('note-title').value,content:$('note-content').value})});$('note-form').reset();await loadWorkspace();toast('Note saved in Redis.');}catch(err){toast(err.message,true);}};
$('reminder-form').onsubmit=async e=>{e.preventDefault();try{const due=new Date($('reminder-time').value);if(!Number.isFinite(due.getTime()))throw new Error('Choose a valid date and time.');await api('/api/reminders',{method:'POST',body:JSON.stringify({title:$('reminder-title').value,details:$('reminder-details').value,due_at:due.toISOString()})});$('reminder-form').reset();await loadWorkspace();toast('Reminder saved. It will go only to your linked Telegram chat.');}catch(err){toast(err.message,true);}};
$('link-telegram').onclick=async()=>{try{const d=await api('/api/telegram/link',{method:'POST'});$('telegram-deeplink').href=d.link;$('telegram-deeplink').hidden=false;$('telegram-deeplink').textContent=`Open @${d.username} in Telegram to link this chat →`;toast('Link expires in 10 minutes. Open it in Telegram.');}catch(e){toast(e.message,true);}};
$('digest-button').onclick=async()=>{try{$('digest-button').disabled=true;$('digest-button').textContent='Working…';const d=await api('/api/digest',{method:'POST',body:JSON.stringify({})});const box=$('summary-box');box.replaceChildren();box.hidden=false;box.append(element('p','summary-text',d.summary));toast('Private summary ready.');}catch(e){toast(e.message,true);}finally{$('digest-button').disabled=false;$('digest-button').textContent='Create AI summary';}};
$('notes-total').textContent='—';$('reminders-total').textContent='—';$('telegram-total').textContent='—';
loadStats();
if(localStorage.getItem(keyStore)) loadWorkspace();
