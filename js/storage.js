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
      const valid = database && ['classes', 'events', 'changes']
        .every(key => Array.isArray(database[key]));
      if (!valid) throw new Error('Invalid saved data');
      delete database.rooms;
      delete database.bookings;
      if (database.classScheduleVersion !== classScheduleVersion) {
        database.classes = semesterClasses();
        database.classScheduleVersion = classScheduleVersion;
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
