// ຟັງຊັນ DOM ສ່ວນກາງ: ໂຄງສ້າງແລະຂໍ້ຄວາມຢູ່ໃນ HTML.
const $ = selector => document.querySelector(selector);
const fieldIn = (element, name) => element.querySelector(`[data-field="${name}"]`);
let renderPage = () => {};
let selectedDate = today;
let roomFilter = { date: today, start: '16:00', end: '17:00', capacity: 20 };

function cloneTemplate(id) {
  return document.getElementById(id).content.firstElementChild.cloneNode(true);
}

function message(key) {
  return $('#messages').content.querySelector(`[data-message="${key}"]`).textContent;
}

function statusBadge(status) {
  return cloneTemplate('status-' + status);
}

function renderList(container, items, makeElement) {
  container.replaceChildren();
  if (!items.length) container.append(cloneTemplate('empty-template'));
  else items.forEach(item => container.append(makeElement(item)));
}

function classCard(item) {
  const card = cloneTemplate('class-template');
  card.disabled = true;
  fieldIn(card, 'title').textContent = item.title;
  const status = fieldIn(card, 'status');
  status.hidden = !item.status;
  if (item.status) status.append(statusBadge(item.status));
  fieldIn(card, 'details').textContent = `${item.start}–${item.end}${item.room ? ` · ${item.room}` : ''}`;
  return card;
}

function renderClasses(container, date) {
  renderList(container, classesOn(date), classCard);
}

function renderEvents(container, items) {
  renderList(container, items, item => {
    const card = cloneTemplate('event-template');
    fieldIn(card, 'title').textContent = item.title;
    fieldIn(card, 'details').textContent = `${fmt(item.date)} · ${item.start}–${item.end}`;
    fieldIn(card, 'edit').dataset.action = 'event:' + item.id;
    return card;
  });
}

// ປະຕິທິນນ້ອຍແລະໃຫຍ່ໃຊ້ການຄຳນວນວັນຮ່ວມກັນ.
function renderCalendar(month, mini = false) {
  const start = monday(month);
  const offset = (new Date(month + 'T12:00:00').getDay() + 6) % 7;
  const daysInMonth = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
  const count = Math.ceil((offset + daysInMonth) / 7) * 7;
  const container = $('#calendar-days');
  container.replaceChildren();
  for (let index = 0; index < count; index++) {
    const date = add(start, index);
    const day = cloneTemplate('day-template');
    if (mini) day.href = 'calendar.html?date=' + date;
    else {
      day.dataset.action = 'day:' + date;
      day.setAttribute('aria-pressed', String(date === selectedDate));
    }
    day.classList.toggle('today', date === today);
    day.classList.toggle('selected', !mini && date === selectedDate);
    day.setAttribute('aria-label', fmt(date));
    fieldIn(day, 'number').textContent = Number(date.slice(8));
    const lessons = classesOn(date);
    fieldIn(day, 'count').textContent = lessons.length;
    fieldIn(day, 'classes').hidden = !lessons.length;
    fieldIn(day, 'personal').hidden = !db.events.some(event => event.date === date);
    container.append(day);
  }
}

function notify(key = 'saved') {
  $('#toast').textContent = message(key);
  $('#toast').style.display = 'block';
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => { $('#toast').style.display = 'none'; }, 4000);
}

function save() {
  const saved = persistDatabase();
  notify(saved ? 'saved' : 'save-failed');
  if (saved) $('#storage-notice').hidden = true;
  renderPage();
}

function clearErrors(form) {
  form.querySelectorAll('.error').forEach(element => { element.textContent = ''; });
  form.querySelectorAll('input').forEach(input => input.removeAttribute('aria-invalid'));
}

function validate(form) {
  clearErrors(form);
  const values = Object.fromEntries(new FormData(form));
  let valid = true;
  function error(name, key) {
    form.querySelector(`[data-error="${name}"]`).textContent = message(key);
    form.elements.namedItem(name).setAttribute('aria-invalid', 'true');
    valid = false;
  }
  for (const [name, value] of Object.entries(values)) {
    values[name] = value.trim();
    if (!values[name]) error(name, 'required');
  }
  if (values.start && values.end && values.end <= values.start) error('end', 'end-time');
  if ('capacity' in values && (!Number.isInteger(Number(values.capacity)) || Number(values.capacity) < 1)) {
    error('capacity', 'capacity');
  }
  if (!valid) form.querySelector('[aria-invalid="true"]')?.focus();
  return valid ? values : null;
}

// dialog ພື້ນຖານຂອງ browser ຮອງຮັບ Escape ແລະກັ້ນພື້ນຫຼັງ.
let modalTrigger;
let modalTriggerAction;
let editorType;
let editorId;
let editorItem;

function editor(type, id) {
  editorType = type;
  editorId = id;
  const existing = type === 'class'
    ? db.classes.find(item => item.id === id)
    : db.events.find(item => item.id === id);
  if (type === 'class' && !existing) return;
  editorItem = type === 'book'
    ? { ...roomFilter, title: '', room: id }
    : existing || { title: '', date: selectedDate, start: '17:00', end: '18:00' };
  const form = $('#editor');
  clearErrors(form);
  $('#modal').querySelectorAll('[data-mode]').forEach(element => {
    element.hidden = !element.dataset.mode.split(' ').includes(type);
  });
  $('#title-field').hidden = type === 'class';
  form.elements.namedItem('title').disabled = type === 'class';
  for (const name of ['title', 'date', 'start', 'end']) {
    form.elements.namedItem(name).value = editorItem[name];
  }
  $('#delete-event').hidden = type !== 'event' || !existing;
  $('#delete-event').dataset.action = 'delete:' + id;
  $('#booking-room').textContent = type === 'book' ? id : '';
  if (type === 'class') {
    $('#class-title').textContent = editorItem.title;
    $('#class-details').textContent = `${editorItem.room} · ${editorItem.teacher}`;
    $('#class-status').replaceChildren(statusBadge(editorItem.status));
    $('#confirm-class').dataset.action = 'confirm:' + id;
    $('#cancel-class').dataset.action = 'cancelclass:' + id;
  }
  updatePersonalWarning();
  modalTrigger = document.activeElement;
  modalTriggerAction = modalTrigger?.dataset?.action;
  document.body.classList.add('modal-open');
  $('#modal').showModal();
  form.querySelector('input:not(:disabled)').focus();
}

function updatePersonalWarning() {
  const values = Object.fromEntries(new FormData($('#editor')));
  const matches = editorType === 'event'
    ? db.classes.filter(item => !item.activity && item.status !== 'cancelled' && overlap(item, values)) : [];
  $('#warning').hidden = !matches.length;
  $('#warning-classes').textContent = matches.map(item => item.title).join(', ');
}

$('#editor').addEventListener('input', updatePersonalWarning);
$('#editor').addEventListener('submit', event => {
  event.preventDefault();
  const values = validate(event.target);
  if (!values) return;
  if (editorType === 'book' || editorType === 'class') {
    values.room = editorItem.room;
    const issue = bookingIssue(values, editorType === 'class' ? editorId : null, editorType === 'book');
    if (issue) {
      $('#conflict').textContent = message(issue);
      return;
    }
  }
  if (editorType === 'class') rescheduleClass(editorItem, values);
  else if (editorType === 'book') db.bookings.push({ ...values, id: crypto.randomUUID() });
  else savePersonalEvent(editorId, values);
  save();
  $('#modal').close();
});

$('#modal').addEventListener('close', () => {
  document.body.classList.remove('modal-open');
  const replacement = [...document.querySelectorAll('[data-action]')]
    .find(button => button.dataset.action === modalTriggerAction);
  (modalTrigger?.isConnected ? modalTrigger : replacement || $('nav a.active'))?.focus();
});

$('#modal').addEventListener('keydown', event => {
  if (event.key !== 'Tab') return;
  const focusable = [...$('#modal').querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]')]
    .filter(element => element.getClientRects().length);
  const first = focusable[0];
  const last = focusable.at(-1);
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});

// ປຸ່ມທີ່ຄັດລອກຈາກ template ໃຊ້ click listener ຮ່ວມກັນ.
document.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const [action, id] = button.dataset.action.split(':');
  if (action === 'dismiss') $('#modal').close();
  if (['class', 'event', 'book'].includes(action)) editor(action, id);
  if (action === 'confirm' || action === 'cancelclass') {
    if (action === 'cancelclass' && !confirm(message('confirm-cancel'))) return;
    const status = action === 'confirm' ? 'confirmed' : 'cancelled';
    setClassStatus(id, status, statusBadge(status).textContent);
    save();
    $('#modal').close();
  }
  if (['delete', 'cancelbooking'].includes(action) && confirm(message('confirm-delete'))) {
    removeItem(action === 'delete' ? 'events' : 'bookings', id);
    save();
    if ($('#modal').open) $('#modal').close();
  }
});

$('#close').addEventListener('click', () => $('#modal').close());
$('#menu').addEventListener('click', () => {
  const open = $('#sidebar').classList.toggle('open');
  $('#menu').setAttribute('aria-expanded', String(open));
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && $('#sidebar').classList.contains('open') && !$('#modal').open) {
    $('#sidebar').classList.remove('open');
    $('#menu').setAttribute('aria-expanded', 'false');
    $('#menu').focus();
  }
});
$('#reset').addEventListener('click', () => {
  if (!confirm(message('confirm-reset'))) return;
  db = seed();
  preserveStoredData = false;
  save();
});

$('#date').textContent = fmt(today);
function showStorageNotice() {
  $('#storage-notice').hidden = !storageProblem;
  $('#storage-notice').textContent = storageProblem ? message(storageProblem) : '';
}
showStorageNotice();

// ເມື່ອກົດ Back ແລ້ວ browser ນຳໜ້າເກົ່າກັບມາ ໃຫ້ອ່ານ store ໃໝ່.
window.addEventListener('pageshow', event => {
  if (!event.persisted) return;
  db = loadDatabase();
  showStorageNotice();
  renderPage();
});
