import { randomUUID } from 'node:crypto';
import { body, json, protectedRequest, redis } from './_lib.js';

const KEY = 'workspace:notes';
async function readNotes() {
  const raw = await redis('GET', KEY);
  return raw ? JSON.parse(raw) : [];
}
async function writeNotes(notes) {
  await redis('SET', KEY, JSON.stringify(notes));
}
export default async function handler(req, res) {
  if (!protectedRequest(req)) return json(res, 401, { error: 'Enter a valid workspace API key.' });
  try {
    const notes = await readNotes();
    if (req.method === 'GET') return json(res, 200, { notes: notes.sort((a,b) => b.updated_at.localeCompare(a.updated_at)) });
    if (req.method === 'POST') {
      const data = await body(req);
      const title = String(data.title || '').trim();
      const content = String(data.content || '').trim();
      if (!title) return json(res, 400, { error: 'A note title is required.' });
      if (title.length > 160 || content.length > 12000) return json(res, 400, { error: 'Note is too long.' });
      const now = new Date().toISOString();
      const note = { id: randomUUID(), title, content, created_at: now, updated_at: now };
      notes.unshift(note);
      await writeNotes(notes.slice(0, 500));
      return json(res, 201, { note });
    }
    const id = req.query?.id;
    if (req.method === 'PATCH') {
      const data = await body(req), index = notes.findIndex(n => n.id === id);
      if (index < 0) return json(res, 404, { error: 'Note not found.' });
      const title = data.title === undefined ? notes[index].title : String(data.title).trim();
      const content = data.content === undefined ? notes[index].content : String(data.content).trim();
      if (!title) return json(res, 400, { error: 'A note title is required.' });
      if (title.length > 160 || content.length > 12000) return json(res, 400, { error: 'Note is too long.' });
      notes[index] = { ...notes[index], title, content, updated_at: new Date().toISOString() };
      await writeNotes(notes);
      return json(res, 200, { note: notes[index] });
    }
    if (req.method === 'DELETE') {
      const next = notes.filter(n => n.id !== id);
      if (next.length === notes.length) return json(res, 404, { error: 'Note not found.' });
      await writeNotes(next);
      return json(res, 200, { deleted: true });
    }
    json(res, 405, { error: 'Method not allowed.' });
  } catch (e) { json(res, 500, { error: e.message }); }
}
