// ສ້າງ occurrence ຕາມວັນເວລາ Vientiane ແລະນຳ status ຈາກ Supabase ມາທັບ.
const classTimeZone = 'Asia/Vientiane';
const classStatusLabels = {
  pending: ['yellow', 'ລໍຖ້າຢືນຢັນ'],
  confirmed: ['green', 'ຢືນຢັນການຮຽນ'],
  cancelled: ['red', 'ຍົກເລີກການຮຽນ']
};
let sessionByOccurrence = new Map();

function vientianeDate(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: classTimeZone, year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(date);
}

function weekdayInVientiane(date) {
  return new Date(`${date}T12:00:00+07:00`).getUTCDay();
}

async function loadClassSessions() {
  await ceitAuthReady;
  if (!globalThis.ceitSupabase) return false;
  const [schedulesResult, subjectsResult, sessionsResult] = await Promise.all([
    ceitSupabase.from('schedules').select('id, subject_id, weekday, starts, ends, room, activity'),
    ceitSupabase.from('subjects').select('id, name'),
    ceitSupabase.from('class_sessions').select('id, schedule_id, original_date, session_date, starts, ends, room, status')
  ]);
  if (schedulesResult.error || subjectsResult.error || sessionsResult.error) {
    if (globalThis.ceitRole === 'owner' || globalThis.ceitRole === 'admin') {
      const message = document.querySelector('#class-status-message');
      if (message) message.textContent = 'ອ່ານຕາຕະລາງ ຫຼື ສະຖານະບໍ່ສຳເລັດ. ກວດ Supabase RLS permissions.';
    }
    return false;
  }
  const subjects = new Map(subjectsResult.data.map(subject => [subject.id, subject.name]));
  const sessions = new Map();
  for (const session of sessionsResult.data) {
    const key = `${session.schedule_id}:${session.original_date}`;
    if (sessions.has(key)) {
      const message = document.querySelector('#class-status-message');
      if (message) message.textContent = 'ພົບ session ຊ້ຳໃນວັນດຽວກັນ. ກະລຸນາກວດກ່ອນປ່ຽນສະຖານະ.';
      return false;
    }
    sessions.set(key, session);
  }
  sessionByOccurrence = sessions;
  const occurrences = [];
  for (let date = semester.start; date <= semester.end; date = add(date, 1)) {
    for (const schedule of schedulesResult.data) {
      if (Number(schedule.weekday) !== weekdayInVientiane(date)) continue;
      if (schedule.activity) {
        occurrences.push({ id: `activity-${schedule.id}-${date}`, title: schedule.activity, date,
          start: schedule.starts, end: schedule.ends, room: schedule.room || null, activity: true, status: null });
        continue;
      }
      const saved = sessions.get(`${schedule.id}:${date}`);
      occurrences.push({
        id: saved?.id || `${schedule.id}:${date}`, scheduleId: schedule.id, originalDate: date,
        title: subjects.get(schedule.subject_id) || '—', date: saved?.session_date || date,
        start: saved?.starts || schedule.starts, end: saved?.ends || schedule.ends,
        room: saved?.room || schedule.room || null,
        status: classStatusLabels[saved?.status] ? saved.status : 'pending'
      });
    }
  }
  db.classes = occurrences;
  return true;
}

async function saveOccurrenceStatus(occurrence, status) {
  if (!['owner', 'admin'].includes(globalThis.ceitRole)) return { error: new Error('Not authorized') };
  if (!classStatusLabels[status] || occurrence.activity) return { error: new Error('Invalid status') };
  const key = `${occurrence.scheduleId}:${occurrence.originalDate}`;
  const existing = sessionByOccurrence.get(key);
  let result;
  if (existing) {
    result = await ceitSupabase.from('class_sessions').update({ status })
      .eq('id', existing.id).select('id');
    if (!result.error && result.data?.length !== 1) return { error: new Error('Session update was not permitted') };
  } else {
    const { data, error } = await ceitSupabase.from('class_sessions').insert({
      schedule_id: occurrence.scheduleId,
      original_date: occurrence.originalDate,
      session_date: occurrence.originalDate,
      starts: occurrence.start,
      ends: occurrence.end,
      room: occurrence.room,
      status
    }).select('id, schedule_id, original_date, session_date, starts, ends, room, status').single();
    result = { data, error };
    if (!error) sessionByOccurrence.set(key, data);
  }
  if (!result.error) occurrence.status = status;
  return result;
}
