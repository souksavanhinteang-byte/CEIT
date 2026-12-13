# CEIT Campus Planner

ເວັບແອັບສຳລັບຕາຕະລາງຮຽນ, ຄົ້ນຫາ/ຈອງຫ້ອງ, ປະຕິທິນສ່ວນຕົວ ແລະວຽກຈັດການຂອງ CEIT, NUOL.

ໂຄງການໃຊ້ HTML/CSS/Vanilla JavaScript ແບບ multi-page. Supabase ຈັດການ authentication ແລະຂໍ້ມູນຮ່ວມ (profiles, roles, schedules, class sessions, rooms, bookings ແລະ allowed emails). Personal events ເກັບໃນ Supabase ຕາຕະລາງ `personal_events`. ໜ້າຫຼັກຕ້ອງເປີດຜ່ານ HTTP(S), ບໍ່ແມ່ນ `file://`.

## ເລີ່ມໃຊ້

ເປີດ PowerShell ໃນ project folder ແລ້ວຮັນ:

```powershell
python -m http.server 8080
```

ເປີດ `http://localhost:8080/index.html`. ຕ້ອງໃຊ້ internet ເພື່ອໂຫຼດ Supabase JS, Tailwind CDN ແລະ Google Fonts. ຂໍ້ມູນ LocalStorage ແຍກຕາມ browser origin; ໃຊ້ host/port ເດີມເພື່ອເຫັນຂໍ້ມູນເກົ່າ.

## ໜ້າໃນແອັບ

| ໄຟລ໌ | ໜ້າທີ່ |
| --- | --- |
| `auth.html` | ເຂົ້າລະບົບ, ສະໝັກ, ກູ້ ແລະປ່ຽນລະຫັດຜ່ານຜ່ານ Supabase Auth |
| `index.html` | Dashboard, ຄາບມື້ນີ້, ປະຕິທິນຫຍໍ້ ແລະ personal events |
| `schedule.html` | ຕາຕະລາງຮຽນລາຍອາທິດ |
| `rooms.html` | ກວດເວລາວ່າງ, ຈອງພາຍໃນຫ້ອງ (owner/admin) |
| `calendar.html` | ປະຕິທິນ ແລະ personal events |
| `admin.html` | ສະຖິຕິ, ຈັດການຫ້ອງ/ການຈອງ, ສະຖານະຄາບ, ສະມາຊິກ, role ແລະ allowed email |

## Data ແລະ Supabase

- `js/auth.js` ສ້າງ Supabase client, ກວດ session/role ແລະປິດກັ້ນ Admin page ສຳລັບ role ທີ່ບໍ່ອະນຸຍາດ. ສິດຂອງ database ຕ້ອງຖືກກຳນົດດ້ວຍ RLS ຢູ່ Supabase.
- `js/class-sessions.js` ສ້າງລາຍການ class ຈາກ `schedules`/`subjects` ແລະນຳການປ່ຽນສະເພາະວັນຈາກ `class_sessions` ມາສະແດງ. Admin ປ່ຽນສະຖານະ class ຈາກໜ້າຈັດການ.
- `js/rooms.js` ໃຊ້ `busy_room_slots` ເພື່ອກວດເວລາວ່າງ. ສະເພາະ owner/admin ຈຶ່ງຈອງພາຍໃນຫ້ອງ (`approved`) ແລະຍົກເລີກໄດ້. ຄຳຂໍເກົ່າ (`pending`) ຍັງຈັດການໄດ້ໃນໜ້າ Admin. ຕ້ອງໃຊ້ສິດຖານຂໍ້ມູນຕາມ `sql/phase-2c1-bookings.sql`.
- `js/admin.js` ອ່ານສະຖິຕິ/ສະມາຊິກ ແລະຈັດການ role/allowed emails ຕາມສິດທີ່ Supabase ກຳນົດ.
- `js/data.js` ມີ date helpers ແລະຕາຕະລາງຮຽນ. `js/personal-events.js` ຈັດການກິດຈະກຳສ່ວນຕົວຕາມເວລາ Asia/Vientiane.
- ວັນເວລາການຈອງ ແລະການສະແດງວັນທີໃຊ້ Asia/Vientiane (UTC+07:00). ເວລາເລີ່ມ/ສິ້ນສຸດທີ່ແຕະກັນພໍດີບໍ່ນັບວ່າຊ້ອນ.
- ກິດຈະກຳສ່ວນຕົວຈະໂຫຼດຈາກ Supabase ເມື່ອເປີດໜ້າ ຫຼື ກັບມາທີ່ໜ້ານັ້ນ. ໃຊ້ບັນຊີດຽວກັນໃນອຸປະກອນອື່ນເພື່ອເບິ່ງຂໍ້ມູນ. ກິດຈະກຳເກົ່າໃນ LocalStorage (`ceit-planner-v1`) ຍັງຄົງຢູ່ ແລະບໍ່ຖືກນຳເຂົ້າ ຫຼື ສະແດງອັດຕະໂນມັດ.

## Tests ແລະການກວດ

ຕ້ອງມີ Node.js; ບໍ່ຕ້ອງຕິດຕັ້ງ npm dependencies. ຈາກ PowerShell ໃນ project folder:

```powershell
node test.cjs
node rooms.test.cjs
Get-ChildItem js/*.js | ForEach-Object { node --check $_.FullName }
```

`test.cjs` ໃຊ້ DOM harness ຈຳລອງ HTML/interaction ແລະກວດ navigation fragments ຂອງ Admin. `rooms.test.cjs` ຈຳລອງ Supabase queries ແລະ `busy_room_slots` RPC ທັງກໍລະນີສຳເລັດ ແລະຜິດພາດ; ມັນບໍ່ເຊື່ອມຕໍ່ production database. `node --check` ກວດ syntax ຂອງ JavaScript files.

DOM harness ບໍ່ທົດແທນ browser ຈິງ. ກ່ອນ release ຄວນເປີດທຸກໜ້າ, ກວດ browser console/network, login ແລະ RLS ກັບ Supabase environment ທີ່ຕັ້ງໃຈໃຊ້, ທົດສອບ booking overlap ພ້ອມກັນ, ແລະກວດ mobile layout ຢ່າງໜ້ອຍທີ່ 390px, 768px ແລະ 1440px.

## ໂຄງສ້າງຫຼັກ

```text
auth.html, index.html, schedule.html, rooms.html, calendar.html, admin.html
css/styles.css
js/auth.js, data.js, storage.js, app.js
js/dashboard.js, schedule.js, rooms.js, calendar.js
js/class-sessions.js, admin.js
test.cjs, rooms.test.cjs
```
