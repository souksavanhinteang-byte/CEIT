let week = monday(today);

// ປ່ຽນສະເພາະລາຍການ 7 ມື້; toolbar ຍັງຢູ່ໃນ HTML.
function renderSchedule() {
  $('#week-heading').textContent = `${fmt(week)} – ${fmt(add(week, 6))}`;
  $('#week-days').replaceChildren();
  for (let index = 0; index < 7; index++) {
    const date = add(week, index);
    const column = cloneTemplate('week-day-template');
    fieldIn(column, 'date').textContent = fmt(date);
    renderClasses(fieldIn(column, 'classes'), date);
    $('#week-days').append(column);
  }
}

document.addEventListener('click', event => {
  const button = event.target.closest('[data-action^="week:"]');
  if (!button) return;
  const days = Number(button.dataset.action.split(':')[1]);
  week = days ? add(week, days) : monday(today);
  renderSchedule();
});

renderPage = renderSchedule;
renderPage();

// Sync class statuses from Supabase once the verified session is ready.
loadClassSessions().then(loaded => { if (loaded) renderPage(); });
