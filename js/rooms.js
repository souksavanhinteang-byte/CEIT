// ກັ່ນຕອງຫ້ອງຕາມຄວາມຈຸ ແລະກວດການຈອງໃນເວລາທີ່ເລືອກ.
function renderRooms() {
  renderList($('#room-list'), db.rooms.filter(room => room.capacity >= Number(roomFilter.capacity)), room => {
    const card = cloneTemplate('room-template');
    fieldIn(card, 'name').textContent = room.id;
    fieldIn(card, 'type').textContent = room.type;
    fieldIn(card, 'capacity').textContent = room.capacity;
    fieldIn(card, 'updated').textContent = new Date(room.updated).toLocaleString('lo-LA');
    fieldIn(card, 'occupancy').append(statusBadge(occupancyState(room, roomFilter.date)));
    const reserved = conflicts({ ...roomFilter, room: room.id }).length > 0;
    fieldIn(card, 'reservation').append(statusBadge(reserved ? 'reserved' : 'unreserved'));
    fieldIn(card, 'book').dataset.action = 'book:' + room.id;
    return card;
  });
  renderList($('#booking-list'), db.bookings, booking => {
    const element = cloneTemplate('booking-template');
    fieldIn(element, 'details').textContent = `${booking.title} · ${booking.room} · ${fmt(booking.date)} · ${booking.start}–${booking.end}`;
    fieldIn(element, 'cancel').dataset.action = 'cancelbooking:' + booking.id;
    return element;
  });
}

for (const [name, value] of Object.entries(roomFilter)) {
  $('#filters').elements.namedItem(name).value = value;
}
$('#filters').addEventListener('submit', event => {
  event.preventDefault();
  const values = validate(event.target);
  if (!values) return;
  roomFilter = values;
  renderRooms();
});

renderPage = renderRooms;
renderPage();
