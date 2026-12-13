// ວັນທີໃຊ້ເວລາທ້ອງຖິ່ນ ເພື່ອບໍ່ໃຫ້ປ່ຽນມື້ຕາມ UTC.
function iso(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

const today = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Vientiane', year: 'numeric', month: '2-digit', day: '2-digit'
}).format(new Date());

// ປັບວັນເລີ່ມ/ສິ້ນສຸດພາກຮຽນໄດ້ທີ່ນີ້.
const semester = { start: '2026-09-01', end: '2027-05-31' };
const classScheduleVersion = 'ceit-y2-s2-sem1-2026-2027-v1';
const weeklyLessons = [
  { weekday: 1, start: '08:00', end: '09:40', title: 'ພາສາອັງກິດສຳລັບວິສະວະກຳ', room: 'A304' },
  { weekday: 1, start: '13:00', end: '14:40', title: 'ສື່ປະສົມສິ່ງພິມ', room: 'A204' },
  { weekday: 2, start: '08:00', end: '09:40', title: 'ການອອກແບບວົງຈອນດິຈິຕອນ ແລະ ວົງຈອນໂລຈິກ', room: 'A301' },
  { weekday: 2, start: '13:00', end: '14:40', title: 'ພື້ນຖານລະບົບສື່ສານ', room: 'A308' },
  { weekday: 3, start: '13:00', end: '14:40', title: 'ກິດຈະກຳ', room: null },
  { weekday: 4, start: '08:00', end: '09:40', title: 'ຄະນິດສາດ 3', room: 'A308' },
  { weekday: 4, start: '13:00', end: '14:40', title: 'ການອອກແບບເວັບໄຊ', room: 'A213' },
  { weekday: 5, start: '13:00', end: '14:40', title: 'ໂປຣແກຣມຄອມພິວເຕີ 2 (Python)', room: 'A204' }
];

function add(date, days) {
  const result = new Date(date + 'T12:00:00');
  result.setDate(result.getDate() + days);
  return iso(result);
}

function monday(date) {
  return add(date, -((new Date(date + 'T12:00:00').getDay() + 6) % 7));
}

function fmt(date) {
  return new Date(date + 'T12:00:00+07:00').toLocaleDateString('lo-LA', {
    day: 'numeric', month: 'long', year: 'numeric'
  });
}

function semesterClasses() {
  const lessons = [];
  for (let date = semester.start, index = 0; date <= semester.end; date = add(date, 1)) {
    const weekday = new Date(date + 'T12:00:00+07:00').getDay();
    weeklyLessons.filter(lesson => lesson.weekday === weekday).forEach(lesson => {
      lessons.push({ ...lesson, id: `ceit-y2-s2-${index++}`, date, teacher: '', status: 'pending' });
    });
  }
  return lessons;
}

// ຂໍ້ມູນນີ້ໃຊ້ສະເພາະຄັ້ງທຳອິດ ຫຼື ເມື່ອຢືນຢັນ reset.
function seed() {
  const rooms = [
    { id: 'CEIT 201', capacity: 30, type: 'CLASSROOM', occupancy: 'free' },
    { id: 'CEIT 202', capacity: 35, type: 'COMPUTER LAB', occupancy: 'occupied' },
    { id: 'CEIT 203', capacity: 40, type: 'CLASSROOM', occupancy: 'unknown' },
    { id: 'CEIT 204', capacity: 45, type: 'COMPUTER LAB', occupancy: 'free' },
    { id: 'CEIT 205', capacity: 50, type: 'CLASSROOM', occupancy: 'closed' },
    { id: 'CEIT 206', capacity: 55, type: 'COMPUTER LAB', occupancy: 'free' }
  ];
  ['A204', 'A213', 'A301', 'A304', 'A308'].forEach((id, index) => {
    rooms.push({ id, capacity: 30, type: 'CLASSROOM', occupancy: 'unknown' });
  });
  rooms.forEach(room => { room.updated = new Date().toISOString(); });
  return {
    rooms, classes: semesterClasses(), classScheduleVersion,
    events: [
      { id: 'e1', title: 'ອ່ານບົດຮຽນ', date: today, start: '16:30', end: '17:30' },
      { id: 'e2', title: 'ປະຊຸມວຽກກຸ່ມ', date: add(today, 1), start: '18:00', end: '19:00' }
    ],
    bookings: [{ id: 'b1', title: 'ກຸ່ມສຶກສາ CEIT', room: 'CEIT 203', date: today, start: '16:00', end: '17:00' }],
    changes: []
  };
}

function classesOn(date) {
  return db.classes.filter(item => item.date === date).sort((a, b) => a.start.localeCompare(b.start));
}

// ເວລາທີ່ຕໍ່ກັນພໍດີບໍ່ຖືວ່າຊ້ອນກັນ.
function overlap(first, second) {
  return first.date === second.date && first.start < second.end && second.start < first.end;
}

function conflicts(item, ignoreId) {
  return [...db.classes.filter(lesson => lesson.status !== 'cancelled'), ...db.bookings]
    .filter(other => item.room && other.id !== ignoreId && other.room === item.room && overlap(other, item));
}

function occupancyState(room, date) {
  return date === iso(new Date(room.updated)) ? room.occupancy : 'unknown';
}

function bookingIssue(item, ignoreId, isBooking = true) {
  if (conflicts(item, ignoreId).length) return 'conflict';
  const room = db.rooms.find(room => room.id === item.room);
  if (!room) return 'room-unavailable';
  if (isBooking && (room.occupancy === 'closed' || occupancyState(room, item.date) === 'occupied')) {
    return 'room-unavailable';
  }
  return null;
}

function rescheduleClass(item, values) {
  db.changes.unshift(`${item.title}: ${item.date} ${item.start}–${item.end} → ${values.date} ${values.start}–${values.end}`);
  Object.assign(item, values, { status: 'rescheduled' });
}

function setClassStatus(id, status, label) {
  const item = db.classes.find(item => item.id === id);
  if (!item) return;
  item.status = status;
  db.changes.unshift(`${item.title} · ${item.date} · ${label}`);
}

function savePersonalEvent(id, values) {
  const existing = db.events.find(item => item.id === id);
  if (existing) Object.assign(existing, values);
  else db.events.push({ ...values, id: crypto.randomUUID() });
}

function removeItem(collection, id) {
  db[collection] = db[collection].filter(item => item.id !== id);
}
