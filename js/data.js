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
    timeZone: 'Asia/Vientiane', day: 'numeric', month: 'long', year: 'numeric'
  });
}

function semesterClasses() {
  const lessons = [];
  for (let date = semester.start, index = 0; date <= semester.end; date = add(date, 1)) {
    const weekday = new Date(date + 'T12:00:00+07:00').getUTCDay();
    weeklyLessons.filter(lesson => lesson.weekday === weekday).forEach(lesson => {
      lessons.push({ ...lesson, id: `ceit-y2-s2-${index++}`, date, teacher: '', status: 'pending' });
    });
  }
  return lessons;
}

// ຂໍ້ມູນນີ້ໃຊ້ສະເພາະຄັ້ງທຳອິດ ຫຼື ເມື່ອຢືນຢັນ reset.
function seed() {
  return {
    classes: semesterClasses(), classScheduleVersion,
    events: [],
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
