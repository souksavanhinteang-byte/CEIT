const eventFields = 'id,user_id,title,starts_at,ends_at';
const eventClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Vientiane', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});

function eventParts(timestamp) {
  const parts = Object.fromEntries(eventClock.formatToParts(new Date(timestamp)).map(p => [p.type, p.value]));
  return { date: parts.year + '-' + parts.month + '-' + parts.day, time: parts.hour + ':' + parts.minute };
}

function calendarEvent(row) {
  const start = eventParts(row.starts_at);
  return { id: row.id, title: row.title, date: start.date, start: start.time, end: eventParts(row.ends_at).time };
}

async function readPersonalEvents(client, user) {
  if (!client || !user) throw new Error('Session required');
  const events = [];
  const size = 500;
  while (true) {
    const { data, error } = await client.from('personal_events').select(eventFields)
      .eq('user_id', user).order('starts_at').order('id').range(events.length, events.length + size - 1);
    if (error) throw error;
    if (data.some(row => row.user_id !== user)) throw new Error('Unexpected event owner');
    events.push(...data.map(calendarEvent));
    if (data.length < size) return events;
  }
}

async function writePersonalEvent(client, user, id, values) {
  if (!client || !user) throw new Error('Session required');
  const table = client.from('personal_events');
  let query;
  if (values) {
    const stamp = time => values.date + 'T' + time + ':00+07:00';
    const payload = { title: values.title, starts_at: stamp(values.start), ends_at: stamp(values.end) };
    query = id === 'new' ? table.insert({ ...payload, user_id: user }) : table.update(payload);
  } else {
    query = table.delete();
  }
  if (id !== 'new') query = query.eq('user_id', user).eq('id', id);
  const { data, error } = await query.select(eventFields).single();
  if (error) throw error;
  if (!data || data.user_id !== user) throw new Error('Event unavailable');
  return calendarEvent(data);
}

let personalEvents = [];
let eventRevision = 0;
let eventSaving = false;

async function refreshPersonalEvents() {
  const revision = ++eventRevision;
  await ceitAuthReady;
  const user = globalThis.ceitUser;
  if (!user || !globalThis.ceitSupabase) return;
  try {
    const events = await readPersonalEvents(ceitSupabase, user);
    if (revision !== eventRevision || user !== globalThis.ceitUser) return;
    personalEvents = events;
  } catch {
    if (revision === eventRevision) notify('events-unavailable');
    return;
  }
  renderPage();
}

async function commitPersonalEvent(id, values) {
  if (eventSaving) return;
  eventSaving = true;
  const item = editorItem;
  try {
    await ceitAuthReady;
    const user = globalThis.ceitUser;
    const saved = await writePersonalEvent(globalThis.ceitSupabase, user, id, values);
    if (user !== globalThis.ceitUser) return;
    ++eventRevision;
    personalEvents = personalEvents.filter(event => event.id !== saved.id);
    if (values) personalEvents.push(saved);
  } catch {
    if (item === editorItem && $('#modal').open) {
      $('#editor-err-title').textContent = message('event-failed');
    } else notify('event-failed');
    return;
  } finally {
    eventSaving = false;
  }
  if (item === editorItem && $('#modal').open) $('#modal').close();
  notify('saved');
  renderPage();
  refreshPersonalEvents();
}

window.addEventListener('focus', refreshPersonalEvents);
window.addEventListener('pageshow', event => { if (event.persisted) refreshPersonalEvents(); });
