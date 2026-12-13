// ໜ້າຫຼັກສະແດງຂໍ້ມູນຈາກ store ດຽວກັບໜ້າອື່ນ.
function renderDashboard() {
  const lessons = classesOn(today);
  const upcoming = personalEvents.filter(item => item.date >= today)
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  $('#active-count').textContent = lessons.filter(item => item.status !== 'cancelled').length;
  $('#pending-count').textContent = lessons.filter(item => item.status === 'pending').length;
  $('#class-count').textContent = String(lessons.length).padStart(2, '0');
  $('#confirmed-count').textContent = String(lessons.filter(item => item.status === 'confirmed').length).padStart(2, '0');
  $('#event-count').textContent = String(upcoming.length).padStart(2, '0');
  renderClasses($('#today-classes'), today);
  const month = today.slice(0, 7) + '-01';
  $('#month-heading').textContent = new Date(month + 'T12:00:00')
    .toLocaleDateString('lo-LA', { month: 'long', year: 'numeric' });
  renderCalendar(month, true);
  renderList($('#recent-changes'), db.changes.slice(0, 4), change => {
    const element = cloneTemplate('change-template');
    fieldIn(element, 'text').textContent = change;
    return element;
  });
  renderEvents($('#upcoming-events'), upcoming.slice(0, 3));
}

renderPage = renderDashboard;
renderPage();

// Sync class statuses from Supabase once the verified session is ready.
loadClassSessions().then(loaded => { if (loaded) renderPage(); });

refreshPersonalEvents();
