# CEIT Campus Planner

ໂປຣເຈັກສາທິດສຳລັບ CEIT, ຄະນະວິສະວະກຳ, ມະຫາວິທະຍາໄລແຫ່ງຊາດລາວ (NUOL).
ໃຊ້ HTML5, Tailwind CSS CDN, custom CSS, Vanilla JavaScript ແລະ LocalStorage.
ເປັນ Multi-Page Application (MPA): ແຕ່ລະໜ້າເປັນໄຟລ໌ HTML ແລະປ່ຽນໜ້າດ້ວຍ `<a href>`.
ບໍ່ມີ backend, login, database, npm dependencies ຫຼື build step.

## ເປີດໃຊ້ງານ

ເປີດ PowerShell ໃນໂຟນເດີໂປຣເຈັກ ແລ້ວຮັນ:

```powershell
python -m http.server 8080
```

ເຂົ້າ `http://localhost:8080/index.html`. ກົດ `Ctrl+C` ເພື່ອຢຸດ server.
ໃຊ້ host ແລະ port ເດີມທຸກຄັ້ງ: `localhost:8080` ແລະ `127.0.0.1:8080`
ມີ LocalStorage ແຍກກັນ. ບໍ່ຄວນເປີດໂດຍ `file://` ຖ້າຕ້ອງການໃຊ້ຂໍ້ມູນຮ່ວມທັງ 4 ໜ້າ.
Tailwind CDN ແລະ Google Fonts (Noto Sans Lao) ຕ້ອງໃຊ້ internet.
CSS ທ້ອງຖິ່ນຮັກສາ layout ຫຼັກ, ແຕ່ utility classes ແລະ font ຈາກ CDN ອາດບໍ່ມີເມື່ອ offline.

## ໂຄງສ້າງ

```text
CEIT/                       # ຊື່ໂຟນເດີທ້ອງຖິ່ນອາດເປັນ campus-planner
├── index.html
├── schedule.html
├── rooms.html
├── calendar.html
├── css/
│   └── styles.css
├── js/
│   ├── app.js
│   ├── data.js
│   ├── storage.js
│   ├── dashboard.js
│   ├── schedule.js
│   ├── rooms.js
│   └── calendar.js
├── assets/
│   ├── images/             # .gitkeep ຮັກສາໂຟນເດີວ່າງໃນ Git
│   └── icons/
├── .gitignore
├── test.cjs
└── README.md
```

| ໄຟລ໌ | ໜ້າທີ່ |
| --- | --- |
| `index.html` | Dashboard: hero, ສະຖິຕິ, ຄາບຮຽນມື້ນີ້, ປະຕິທິນນ້ອຍ, ແຜນສ່ວນຕົວ |
| `schedule.html` | Toolbar ປ່ຽນອາທິດ ແລະ template ຄໍລຳຂອງແຕ່ລະມື້ |
| `rooms.html` | Form ຄົ້ນຫາ, ບັດຫ້ອງ, ສະຖານະ ແລະລາຍການຈອງ |
| `calendar.html` | Toolbar ປ່ຽນເດືອນ, ປະຕິທິນ ແລະລາຍການຂອງມື້ທີ່ເລືອກ |
| `css/styles.css` | ສີ navy/blue/cyan/gold, ສະຖານະຂຽວ/ແດງ, spacing, responsive, ປຸ່ມ ແລະ modal |
| `js/data.js` | ຂໍ້ມູນສາທິດ, ວັນທີ, ການກວດເວລາຊ້ອນ, occupancy ແລະການແກ້ໄຂຂໍ້ມູນ |
| `js/storage.js` | ອ່ານ/ບັນທຶກ LocalStorage ດ້ວຍ key `ceit-planner-v1` |
| `js/app.js` | Helpers ຄັດລອກ templates, modal, validation, ປຸ່ມຮ່ວມ, mobile menu ແລະ reset |
| `js/dashboard.js` | ຕື່ມຂໍ້ມູນໃນ Dashboard |
| `js/schedule.js` | ສະແດງ 7 ມື້ ແລະປ່ຽນອາທິດ |
| `js/rooms.js` | ກັ່ນຕອງຄວາມຈຸ, ສະແດງ occupancy ແລະການຈອງ |
| `js/calendar.js` | ປ່ຽນເດືອນ/ວັນ ແລະຮັບວັນທີຈາກ URL |
| `assets/images/`, `assets/icons/` | ບ່ອນເກັບຮູບ ແລະ icons ທີ່ຈະເພີ່ມ |
| `test.cjs` | Regression tests ແບບບໍ່ໃຊ້ dependencies; ອ່ານ HTML ແລະໃຊ້ DOM ຈຳລອງ |

## HTML, CSS ແລະ JavaScript ເຮັດວຽກຮ່ວມກັນ

1. HTML ມີ sidebar, header, footer, ຊື່ໜ້າ, ຂໍ້ຄວາມລາວ, buttons, forms, dialog ແລະ `<template>`.
2. CSS ກຳນົດຮູບແບບຮ່ວມ. Tailwind utility classes ຢູ່ໃນ HTML.
3. Scripts ໃຊ້ `defer` ແລະໂຫຼດຕາມລຳດັບ `data.js` → `storage.js` → `app.js` → script ຂອງໜ້າ.
4. `storage.js` ອ່ານຂໍ້ມູນເປັນ `db`. Script ຂອງໜ້າກຳນົດ `renderPage` ແລ້ວຕື່ມຂໍ້ມູນຜ່ານ `cloneNode()`, `textContent` ແລະ `classList`.
5. ເມື່ອ submit, `app.js` ກວດ form ແລະໃຊ້ logic ໃນ `data.js`. `save()` ບັນທຶກ JSON ແລະເອີ້ນ `renderPage()`.
6. ການເປີດໜ້າອື່ນຈະອ່ານ key ດຽວກັນ. ການກັບດ້ວຍ Back ຈາກ browser cache ກໍອ່ານ store ໃໝ່.

JavaScript ບໍ່ສ້າງໜ້າດ້ວຍ `innerHTML`. ຂໍ້ຄວາມຈາກຜູ້ໃຊ້ຖືກຕື່ມເປັນ text.
ບັດຄາບຮຽນ ແລະປະຕິທິນໃຊ້ helpers ຮ່ວມ; ການກວດ conflicts ມີບ່ອນດຽວ.
ຕາຕະລາງຮຽນຍັງໃຊ້ 7 ຄໍລຳແບບເກົ່າ; ມີຫົວຂໍ້ວັນໃນ template ແລະສາມາດເລື່ອນແນວນອນໃນກອບ.

## ແກ້ໄຂເວັບເອງ

- **ຂໍ້ຄວາມ/ໂຄງສ້າງ:** ເປີດ HTML ຂອງໜ້ານັ້ນໂດຍກົງ. ແກ້ heading, paragraph, label ຫຼື button.
- **ບັດຂໍ້ມູນ:** ແກ້ `<template id="room-template">`, `class-template`, `event-template` ຫຼື `day-template`.
- **ສີ/spacing:** ແກ້ `css/styles.css` ຫຼື utility classes ໃນ HTML. ສີຫຼັກຢູ່ `:root`.
- **ຂໍ້ຄວາມແຈ້ງເຕືອນ:** ແກ້ `<template id="messages">` ທ້າຍ HTML.
- **Logic:** ແກ້ JavaScript ຕາມໜ້າທີ່ໃນຕາຕະລາງຂ້າງເທິງ.

ຮັກສາ `id`, `name`, `data-field`, `data-action` ແລະ `data-mode` ທີ່ JS ໃຊ້ເຊື່ອມຕໍ່.
ຖ້າປ່ຽນຊື່ຕ້ອງແກ້ selector ໃນ JS ດ້ວຍ.
Sidebar, dialog ແລະ templates ຮ່ວມຖືກຂຽນໄວ້ໃນທັງ 4 HTML ເພື່ອໃຫ້ເຫັນໂຄງສ້າງແຕ່ລະໜ້າຄົບ.
ຖ້າແກ້ສ່ວນຮ່ວມໃຫ້ແກ້ທັງ 4 ໄຟລ໌. ບໍ່ມີ template engine ຫຼື build tool.

### ເພີ່ມຫ້ອງໃໝ່

ເພີ່ມ object ໃນ `rooms` ຂອງ `seed()` ຢູ່ `js/data.js`:

```javascript
{ id: 'CEIT 207', capacity: 60, type: 'CLASSROOM', occupancy: 'free' }
```

`id` ຕ້ອງບໍ່ຊ້ຳ. `occupancy` ໃຊ້ `free`, `occupied`, `unknown` ຫຼື `closed`.
`seed()` ເພີ່ມ `updated` ໃຫ້ແຕ່ລະຫ້ອງ. ການແກ້ seed ມີຜົນຕໍ່ browser ທີ່ຍັງບໍ່ມີຂໍ້ມູນ;
ມັນບໍ່ຂຽນທັບຂໍ້ມູນທີ່ບັນທຶກໄວ້.

ຖ້າຕ້ອງການເພີ່ມຫ້ອງໃນຂໍ້ມູນປັດຈຸບັນໂດຍບໍ່ reset, ເປີດ DevTools Console ຂອງໜ້າເວັບ ແລ້ວຮັນ:

```javascript
if (!preserveStoredData && !db.rooms.some(room => room.id === 'CEIT 207')) {
  db.rooms.push({
    id: 'CEIT 207', capacity: 60, type: 'CLASSROOM',
    occupancy: 'free', updated: new Date().toISOString()
  });
  save();
}
```

ຂັ້ນຕອນນີ້ເພີ່ມສະເພາະຫ້ອງ; ຄາບຮຽນ, ການຈອງ ແລະກິດຈະກຳເກົ່າຍັງຢູ່.

## ຂໍ້ມູນ ແລະພຶດຕິກຳທີ່ຮັກສາໄວ້

- Key ເດີມ: `ceit-planner-v1`; ໂຄງສ້າງເດີມ: `rooms`, `classes`, `events`, `bookings`, `changes`.
- ບໍ່ມີ migration ທີ່ລຶບຂໍ້ມູນ. ຖ້າ JSON ເສຍ ຫຼືອ່ານ storage ບໍ່ໄດ້, ສະແດງແຈ້ງເຕືອນ ແລະໃຊ້ demo ໃນ memory ໂດຍບໍ່ຂຽນທັບຂໍ້ມູນເກົ່າ.
- Reset ຕ້ອງຢືນຢັນ; ມັນຈຶ່ງຈະປ່ຽນຂໍ້ມູນເປັນ demo ໃໝ່.
- ຄາບຮຽນສາທິດມີ 4 ອາທິດ ອີງຕາມວັນເປີດຄັ້ງທຳອິດ/reset. ອາທິດວ່າງແມ່ນປົກກະຕິ; ບໍ່ແມ່ນຕາຕະລາງຊ້ຳບໍ່ຈຳກັດ.
- ຄາບ pending ຍັງຢູ່ໃນຕາຕະລາງ ແລະນັບເປັນ conflict. ຄາບ cancelled ບໍ່ຂັດຂວາງການຈອງ.
- Occupancy ເປັນຂໍ້ມູນຈຳລອງທີ່ມີ timestamp; ບໍ່ແມ່ນ sensor ຫຼືຂໍ້ມູນສົດ. ນອກວັນທີ່ສັງເກດຈະສະແດງ unknown.
- ຫ້ອງ closed ຈອງບໍ່ໄດ້; occupied ຈອງບໍ່ໄດ້ໃນວັນທີ່ສັງເກດ. ການຈອງບໍ່ປ່ຽນ occupancy.
- ເວລາຕໍ່ກັນພໍດີບໍ່ຖືວ່າຊ້ອນ. ກິດຈະກຳສ່ວນຕົວທີ່ຊ້ອນຄາບຮຽນມີ warning ແຕ່ບັນທຶກໄດ້.
- ຂໍ້ມູນຢູ່ໃນ browser/origin ນີ້ເທົ່ານັ້ນ; ບໍ່ມີການ sync ຫຼາຍອຸປະກອນ ຫຼືຈັດການຫຼາຍຜູ້ໃຊ້ພ້ອມກັນ.

## ການທົດສອບ

Node.js ໃຊ້ສະເພາະ tests, ບໍ່ແມ່ນ backend ຂອງເວັບ:

```powershell
node test.cjs
Get-ChildItem js/*.js | ForEach-Object { node --check $_.FullName }
```

ຜົນການກວດ refactor (2026-12-13):

- **PASS — Syntax:** `node --check` ຜ່ານທັງ 7 JavaScript files ແລະ `test.cjs`.
- **PASS — HTTP:** Python server ສົ່ງ HTTP 200 ໃຫ້ທັງ 4 HTML, `css/styles.css` ແລະທັງ 7 JavaScript files.
- **PASS — Node regression:** ອ່ານ HTML ແລະ render ທັງ 4 ໜ້າໃນ DOM harness; navigation, active links, file paths ແລະ IDs.
- **PASS — ຟັງຊັນ:** ຢືນຢັນ/ປັບເວລາ/ຍົກເລີກຄາບ, booking conflicts/cancellation, occupancy, personal CRUD/warnings, validation, pending classes, ອາທິດວ່າງ, ປ່ຽນເດືອນ/ວັນ.
- **PASS — Persistence:** ຂໍ້ມູນຂ້າມໜ້າ/ໂຫຼດໃໝ່, Back-cache refresh, reset ແບບຢືນຢັນ/ປະຕິເສດ, ບໍ່ຂຽນທັບຂໍ້ມູນເກົ່າ ຫຼື JSON ທີ່ເສຍ.
- **PASS — DOM interaction checks:** mobile menu, focus restoration ແລະ Tab wrapping ໃນ harness. ນີ້ບໍ່ແທນການກວດ accessibility ໃນ browser ຈິງ.
- **Browser automation ຍັງບໍ່ສຳເລັດ:** Chrome ບໍ່ເຊື່ອມຕໍ່ DevTools; Edge ເກີດ access-denied/crash ແລະບໍ່ໄດ້ລອງອີກຕາມຄຳຂໍ. ບໍ່ໄດ້ປ່ຽນ Windows security settings.

ຍັງຕ້ອງກວດໃນ browser ຈິງທີ່ **1440px, 768px ແລະ 390px**:

1. ເປີດທັງ 4 ໜ້າ, ກວດ console/network, Tailwind ແລະ Noto Sans Lao ໂຫຼດຄົບ.
2. ກວດຂໍ້ຄວາມລາວບໍ່ຖືກຕັດ, ບໍ່ມີ page overflow; ສະເພາະກອບຕາຕະລາງໃຫ້ເລື່ອນແນວນອນໄດ້.
3. ເປີດ/ປິດ mobile menu, ປ່ຽນໜ້າ ແລະກົດ Back.
4. ກວດ modal ຄວາມກວ້າງສູງສຸດ 800px, ການ scroll ໃນຈໍເຕ້ຍ, ປຸ່ມຈອງເຕັມຄວາມກວ້າງ ແລະຄວາມສູງປຸ່ມຢ່າງນ້ອຍ 48px.
5. ກວດ Tab/Shift+Tab, Escape, focus restoration ແລະ native dialog ກັ້ນພື້ນຫຼັງ.
6. ທົດລອງຊື່ກິດຈະກຳຍາວ, ຂໍ້ມູນວ່າງ, ເວລາຜິດ, booking conflict ແລະ reload ຫຼັງບັນທຶກ.

ຍັງບໍ່ຢືນຢັນວ່າ browser console ບໍ່ມີ errors, ບໍ່ມີ clipping ຫຼື visual layout ຜ່ານທຸກຂະໜາດ.
## Language Rules

- Always respond to me in Lao (ພາສາລາວ).
- Use English for programming terminology.
- Keep all website UI text in Lao.
- Keep explanations short and clear.
- Never switch languages unless explicitly requested.