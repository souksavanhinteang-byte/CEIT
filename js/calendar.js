// ລິ້ງຈາກປະຕິທິນນ້ອຍສົ່ງວັນທີມາຜ່ານ URL.
const requestedDate = new URLSearchParams(location.search).get('date');
if (requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate)
    && iso(new Date(requestedDate + 'T12:00:00')) === requestedDate) {
  selectedDate = requestedDate;
}
let month = selectedDate.slice(0, 7) + '-01';

function renderCalendarPage() {
  $('#month-heading').textContent = fmt(month);
  $('#selected-heading').textContent = fmt(selectedDate);
  renderCalendar(month);
  renderClasses($('#selected-classes'), selectedDate);
  renderEvents($('#selected-events'), personalEvents.filter(item => item.date === selectedDate));
}

document.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const [action, value] = button.dataset.action.split(':');
  if (action === 'day') {
    selectedDate = value;
    month = value.slice(0, 7) + '-01';
    renderCalendarPage();
    // ຮັກສາ keyboard focus ຫຼັງຈາກປ່ຽນລາຍການວັນ.
    $(`[data-action="day:${value}"]`)?.focus();
  }
  if (action === 'month') {
    const date = new Date(month + 'T12:00:00');
    date.setMonth(date.getMonth() + Number(value));
    month = Number(value) ? iso(date) : today.slice(0, 7) + '-01';
    if (!Number(value)) selectedDate = today;
    renderCalendarPage();
  }
});

renderPage = renderCalendarPage;
renderPage();

// Sync class statuses from Supabase once the verified session is ready.
loadClassSessions().then(loaded => { if (loaded) renderPage(); });

refreshPersonalEvents();
