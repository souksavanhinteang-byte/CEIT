const KEY = 'ceit-planner-v1';
let storageProblem = '';
let preserveStoredData = false;

// ຮັກສາ key ແລະໂຄງສ້າງເກົ່າ; ບໍ່ຂຽນທັບຂໍ້ມູນທີ່ອ່ານບໍ່ໄດ້.
function loadDatabase() {
  storageProblem = '';
  preserveStoredData = false;
  try {
    const stored = localStorage.getItem(KEY);
    if (stored !== null) {
      const database = JSON.parse(stored);
      const valid = database && ['rooms', 'classes', 'events', 'bookings', 'changes']
        .every(key => Array.isArray(database[key]));
      if (!valid) throw new Error('Invalid saved data');
      // ອັບສະເພາະຄາບຮຽນເກົ່າ; ຮັກສາ event ແລະ booking ທີ່ຜູ້ໃຊ້ມີ.
      if (database.classScheduleVersion !== classScheduleVersion) {
        database.classes = semesterClasses();
        database.classScheduleVersion = classScheduleVersion;
        const roomIds = new Set(database.rooms.map(room => room.id));
        ['A204', 'A213', 'A301', 'A304', 'A308'].forEach(id => {
          if (!roomIds.has(id)) database.rooms.push({ id, capacity: 30, type: 'CLASSROOM', occupancy: 'unknown', updated: new Date().toISOString() });
        });
        localStorage.setItem(KEY, JSON.stringify(database));
      }
      return database;
    }
    const database = seed();
    localStorage.setItem(KEY, JSON.stringify(database));
    return database;
  } catch {
    storageProblem = 'storage-unavailable';
    preserveStoredData = true;
    return seed();
  }
}

let db = loadDatabase();

function persistDatabase() {
  if (preserveStoredData) return false;
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
    storageProblem = '';
    return true;
  } catch {
    return false;
  }
}
