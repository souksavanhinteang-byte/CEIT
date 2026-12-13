const managingRooms = !!document.getElementById('rooms');
const roomNotice = document.getElementById('room-message');
function canBookRooms() {
  return Boolean(globalThis.ceitUser) && ['owner', 'admin'].includes(globalThis.ceitRole);
}

const roomLabels = { free: 'ວ່າງ', occupied: 'ກຳລັງໃຊ້', unknown: 'ບໍ່ຮູ້', closed: 'ປິດ' };
const requestLabels = {
  pending: ['yellow', 'ລໍຖ້າ'], approved: ['green', 'ຈອງພາຍໃນຫ້ອງ'],
  rejected: ['red', 'ປະຕິເສດ'], cancelled: ['gray', 'ຍົກເລີກ']
};
const localStamp = value => value ? new Date(value).toLocaleString('lo-LA', { timeZone: classTimeZone }) : '—';
const slotTime = (date, time) => date + 'T' + time + '+07:00';
let roomBusy = false;
let roomSnapshot;
let roomRevision = 0;
const roomDrafts = new Map();

async function refreshRoomDisplay(topics) {
  if (managingRooms && !topics.has('rooms')) return;
  if (roomBusy) throw new Error('Room action pending');
  const revision = ++roomRevision;
  let data = roomSnapshot;
  if (topics.has('rooms') || !data) {
    const slots = managingRooms ? [] : busyRoomSlots(slotTime(roomFilter.date, roomFilter.start),
      slotTime(roomFilter.date, roomFilter.end));
    const [records, busySlots] = await Promise.all([readRooms(), slots]);
    data = { ...records, busySlots };
  }
  if (revision === roomRevision) displayRooms(data);
}

function reserved(slot, bookings, classes) {
  const overlaps = (room, start, end) => room === slot.room &&
    Date.parse(start) < Date.parse(slot.ends_at) && Date.parse(slot.starts_at) < Date.parse(end);
  return bookings.some(b => b.id !== slot.id && (b.status === 'approved' ||
    (!slot.id && b.status === 'pending')) && overlaps(b.room, b.starts_at, b.ends_at)) ||
    classes.some(c => c.status !== 'cancelled' && overlaps(c.room,
      slotTime(c.date, c.start), slotTime(c.date, c.end)));
}

async function busyRoomSlots(startISO, endISO) {
  return checked(ceitSupabase.rpc('busy_room_slots', { p_from: startISO, p_to: endISO }));
}

async function checked(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

async function readRooms() {
  const bookings = [];
  while (canBookRooms()) {
    let query = ceitSupabase.from('bookings').select('id,user_id,room,starts_at,ends_at,purpose,status')
      .order('starts_at', { ascending: false }).order('id');
    if (!managingRooms) query = query.eq('user_id', ceitUser);
    const rows = await checked(query.range(bookings.length, bookings.length + 499));
    bookings.push(...rows);
    if (rows.length < 500) break;
  }
  const rooms = await checked(ceitSupabase.from('rooms').select('code,status,observed_at').order('code'));
  return { rooms, bookings };
}

async function refreshRooms(target) {
  const { rooms, bookings } = await readRooms();
  const start = target?.starts_at ?? (managingRooms ? new Date().toISOString() : slotTime(roomFilter.date, roomFilter.start));
  const end = target?.ends_at ?? (managingRooms ? new Date(Date.now() + 366 * 86400000).toISOString() : slotTime(roomFilter.date, roomFilter.end));
  const [busySlots, loaded] = await Promise.all([busyRoomSlots(start, end), loadClassSessions()]);
  if (!loaded) throw new Error('schedule');
  return { rooms, bookings, busySlots };
}

async function roomAction(change, dialog = false) {
  if (roomBusy || (change && !canBookRooms())) return;
  roomBusy = true;
  ++roomRevision;
  roomNotice.textContent = 'ກຳລັງໂຫຼດ…';
  let saved = false;
  try {
    if (change) {
      await change();
      saved = true;
      if (dialog) $('#modal').close();
      if (managingRooms) await loadAdminSummary(new Set(['rooms']));
    }
    const data = await refreshRooms();
    displayRooms(data);
    roomNotice.textContent = saved ? 'ບັນທຶກແລ້ວ' : '';
  } catch (error) {
    if (!managingRooms && (!change || saved || error.code === '23P01' || !error.notice)) {
      document.getElementById('room-list').replaceChildren();
    }
    const reason = error.code === '23P01' ? 'ຫ້ອງນີ້ຖືກຈອງໃນເວລາດັ່ງກ່າວແລ້ວ' : error.notice ||
      'ດຳເນີນການບໍ່ສຳເລັດ. ກວດສິດ RLS ຫຼື ໂຫຼດໃໝ່.';
    roomNotice.textContent = saved ? 'ບັນທຶກແລ້ວ ແຕ່ໂຫຼດໃໝ່ບໍ່ສຳເລັດ' : reason;
    if (dialog && !saved) $('#conflict').textContent = reason;
  } finally {
    roomBusy = false;
  }
}

async function checkSlot(slot) {
  const { rooms, busySlots } = await refreshRooms(slot);
  const room = rooms.find(r => r.code === slot.room);
  if (!room || room.status === 'closed') throw { notice: 'ຫ້ອງນີ້ປິດ ຫຼື ບໍ່ພົບຫ້ອງ' };
  if (busySlots.some(b => b.room === slot.room && !(slot.id && slot.status === 'pending' &&
      Date.parse(b.starts_at) === Date.parse(slot.starts_at) &&
      Date.parse(b.ends_at) === Date.parse(slot.ends_at)) &&
      Date.parse(b.starts_at) < Date.parse(slot.ends_at) && Date.parse(slot.starts_at) < Date.parse(b.ends_at)) ||
      reserved(slot, [], db.classes)) throw { notice: 'ເວລາຊ້ອນກັບຄາບຮຽນ ຫຼື ການຈອງ' };
}

function submitBooking({ date, start, end, title }, room) {
  return roomAction(async () => {
    // Use the authenticated user default. Never fall back to a pending request.
    const slot = { room, status: 'approved', purpose: title, starts_at: slotTime(date, start), ends_at: slotTime(date, end) };
    await checkSlot(slot);
    await checked(ceitSupabase.from('bookings').insert(slot).select('id').single());
  }, true);
}

function roomButton(label, change) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'action-button';
  button.textContent = label;
  button.onclick = () => roomAction(change);
  return button;
}

function roomCard(title, details) {
  const card = document.createElement('article');
  card.className = 'card';
  card.style.overflowWrap = 'anywhere';
  const heading = document.createElement('h3');
  heading.textContent = title;
  const info = document.createElement('p');
  info.textContent = details;
  card.append(heading, info);
  return card;
}

function manageRoom(room) {
  const card = roomCard(room.code, localStamp(room.observed_at));
  const select = document.createElement('select');
  select.setAttribute('aria-label', 'ສະຖານະ ' + room.code);
  for (const [key, label] of Object.entries(roomLabels)) select.add(new Option(label, key));
  select.value = roomDrafts.get(room.code) ?? room.status;
  select.addEventListener('change', () => {
    if (select.value === room.status) roomDrafts.delete(room.code);
    else roomDrafts.set(room.code, select.value);
  });
  card.append(select, roomButton('ບັນທຶກ', () => checked(ceitSupabase.from('rooms')
    .update({ status: select.value, observed_at: new Date().toISOString() })
    .eq('code', room.code).select('code').single()).then(() => roomDrafts.delete(room.code))));
  return card;
}

function requestCard(b) {
  const card = roomCard(b.room + ' · ' + b.purpose, localStamp(b.starts_at) + ' – ' + localStamp(b.ends_at));
  const badge = document.createElement('span');
  const [color, label] = requestLabels[b.status];
  badge.className = 'badge ' + color;
  badge.textContent = label;
  card.append(badge);
  function action(status) {
    card.append(roomButton(requestLabels[status][1], async () => {
      if (status === 'approved') await checkSlot(b);
      let query = ceitSupabase.from('bookings').update({ status }).eq('id', b.id).eq('status', b.status);
      if (!managingRooms && status === 'cancelled') query = query.eq('user_id', ceitUser);
      await checked(query.select('id').single());
    }));
  }
  if (managingRooms) {
    const user = document.createElement('p');
    user.textContent = b.user_id;
    card.append(user);
    if (b.status === 'pending') {
      action('approved');
      action('rejected');
    }
  }
  if (['pending', 'approved'].includes(b.status)) action('cancelled');
  return card;
}

function displayRooms(data) {
  roomSnapshot = data;
  const { rooms, bookings, busySlots } = data;
  const list = document.getElementById('room-list');
  const requests = document.getElementById('booking-list');
  list.replaceChildren();
  for (const room of rooms) {
    if (managingRooms) {
      list.append(manageRoom(room));
      continue;
    }
    const { date, start, end, availability } = roomFilter;
    const slot = { room: room.code, starts_at: slotTime(date, start), ends_at: slotTime(date, end) };
    const busy = busySlots.some(b => b.room === room.code &&
      Date.parse(b.starts_at) < Date.parse(slot.ends_at) && Date.parse(slot.starts_at) < Date.parse(b.ends_at)) ||
      reserved(slot, [], db.classes);
    const blocked = busy || room.status === 'closed';
    if (blocked && availability === 'available') continue;
    const card = cloneTemplate('room-template');
    fieldIn(card, 'name').textContent = room.code;
    fieldIn(card, 'updated').textContent = localStamp(room.observed_at);
    fieldIn(card, 'occupancy').append(statusBadge(room.status));
    fieldIn(card, 'reservation').append(statusBadge(busy ? 'reserved' : 'unreserved'));
    if (canBookRooms()) {
      const button = fieldIn(card, 'book');
      button.disabled = blocked;
      button.dataset.action = 'book:' + room.code;
    } else card.querySelector('.room-actions').remove();
    list.append(card);
  }
  if (!list.childElementCount) list.textContent = 'ບໍ່ພົບຫ້ອງ';
  if (!canBookRooms()) return;
  const visible = managingRooms ? bookings.sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending')) : bookings.filter(b => b.user_id === ceitUser);
  requests.replaceChildren(...visible.map(requestCard));
  if (!visible.length) requests.textContent = 'ບໍ່ມີການຈອງ';
}

ceitAuthReady.then(() => {
  if (!globalThis.ceitSupabase) return;
  if (managingRooms) {
    if (!canBookRooms()) return;
  } else {
    if (canBookRooms()) {
      $('#my-bookings').hidden = false;
    } else {
      $('#my-bookings').remove();
      $('#modal').remove();
    }
    for (const [key, value] of Object.entries(roomFilter)) $('#filters').elements.namedItem(key).value = value;
    renderPage = () => roomAction();
    $('#filters').onsubmit = event => {
      event.preventDefault();
      const values = validate(event.target);
      if (!values) return;
      roomFilter = values;
      renderPage();
    };
  }
  roomAction();
});
