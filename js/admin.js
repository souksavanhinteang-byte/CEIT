// ອ່ານພຽງຈຳນວນ row; RLS ຂອງ Supabase ຍັງເປັນຕົວກຳນົດຂໍ້ມູນທີ່ເຫັນ.
async function loadAdminSummary(topics) {
  await ceitAuthReady;
  if (!['owner', 'admin'].includes(globalThis.ceitRole) || !globalThis.ceitSupabase) return;
  const tables = [
    ['members', 'profiles'],
    ['subjects', 'subjects'],
    ['rooms', 'rooms'],
    ['pendingBookings', 'bookings', query => query.eq('status', 'pending')]
  ].filter(([, table]) => !topics || (table === 'subjects' ? topics.has('classes') :
    table !== 'profiles' && topics.has('rooms')));
  const results = await Promise.all(tables.map(async ([key, table, filter]) => {
    let query = ceitSupabase.from(table).select('*', { count: 'exact', head: true });
    if (filter) query = filter(query);
    const { count, error } = await query;
    return { key, count, error };
  }));

  let failed = false;
  results.forEach(({ key, count, error }) => {
    const card = document.querySelector(`[data-count="${key}"]`);
    card.textContent = error ? '—' : new Intl.NumberFormat('lo-LA').format(count || 0);
    if (error) {
      failed = true;
      card.setAttribute('aria-label', 'ບໍ່ມີສິດເບິ່ງ ຫຼື ໂຫຼດຂໍ້ມູນບໍ່ສຳເລັດ');
    }
  });
  document.querySelector('#admin-message').textContent = failed
    ? 'ບາງສະຖິຕິໂຫຼດບໍ່ໄດ້. ກວດ RLS policies ແລະຕາຕະລາງ Supabase.'
    : 'ສະຖິຕິອັບເດດຈາກຂໍ້ມູນທີ່ບັນຊີນີ້ມີສິດເຫັນ.';
  return !failed;
}

let memberRows = [];
let allowedRows = [];
let roleByUser = new Map();

function displayProfile(profile) {
  return [profile.display_name, profile.student_id, profile.major]
    .filter(value => typeof value === 'string' && value.trim()).join(' · ') || '—';
}

function renderMembers() {
  const search = document.querySelector('#member-search').value.trim().toLocaleLowerCase();
  const list = document.querySelector('#member-list');
  list.replaceChildren();
  const matches = memberRows.filter(profile => [profile.display_name, profile.student_id]
    .some(value => String(value ?? '').toLocaleLowerCase().includes(search)));
  matches.forEach(profile => {
    const card = document.createElement('article');
    card.className = 'card admin-card';
    const details = document.createElement('p');
    details.textContent = displayProfile(profile);
    const userId = profile.id;
    const role = roleByUser.get(userId) || 'user';
    const label = document.createElement('p');
    label.textContent = `ບົດບາດ: ${role}`;
    card.append(details, label);
    if (ceitRole === 'owner' && role !== 'owner' && userId) {
      const action = document.createElement('button');
      action.type = 'button';
      action.className = 'action-button';
      action.textContent = role === 'admin' ? 'ປ່ຽນເປັນຜູ້ໃຊ້' : 'ແຕ່ງຕັ້ງເປັນ Admin';
      action.addEventListener('click', () => updateMemberRole(userId, role === 'admin' ? 'user' : 'admin'));
      card.append(action);
    }
    list.append(card);
  });
  document.querySelector('#member-message').textContent = matches.length
    ? `ສະແດງ ${matches.length} ບັນຊີ` : 'ບໍ່ພົບສະມາຊິກ.';
}

async function loadMembers() {
  const [profilesResult, rolesResult, allowedResult] = await Promise.all([
    ceitSupabase.from('profiles').select('id, display_name, student_id, major'),
    ceitSupabase.from('user_roles').select('user_id, role'),
    ceitSupabase.from('allowed_emails').select('email, added_at')
  ]);
  if (profilesResult.error) {
    document.querySelector('#member-message').textContent = 'ອ່ານລາຍຊື່ສະມາຊິກບໍ່ໄດ້. ກວດ RLS.';
    throw profilesResult.error;
  }
  if (rolesResult.error) {
    document.querySelector('#member-message').textContent = 'ອ່ານບົດບາດສະມາຊິກບໍ່ໄດ້. ກວດ RLS.';
    throw rolesResult.error;
  }
  if (allowedResult.error) {
    document.querySelector('#allow-email-message').textContent = 'ອ່ານລາຍການອີເມວບໍ່ໄດ້. ກວດ RLS.';
    throw allowedResult.error;
  }
  memberRows = profilesResult.data || [];
  allowedRows = allowedResult.data || [];
  roleByUser = new Map((rolesResult.data || []).map(row => [row.user_id, row.role]));
  renderMembers();
  renderAllowedEmails();
  if (!memberRows.length) document.querySelector('#member-message').textContent = 'ຍັງບໍ່ມີສະມາຊິກ.';
  if (!allowedRows.length) document.querySelector('#allow-email-message').textContent = 'ຍັງບໍ່ມີອີເມວທີ່ອະນຸຍາດ.';
}

function renderAllowedEmails() {
  const list = document.querySelector('#allowed-email-list');
  list.replaceChildren();
  allowedRows.forEach(row => {
    const item = document.createElement('li');
    item.textContent = row.email;
    list.append(item);
  });
}

async function updateMemberRole(userId, nextRole) {
  if (ceitRole !== 'owner' || !confirm(`ຢືນຢັນປ່ຽນບົດບາດເປັນ ${nextRole}?`)) return;
  const { error } = await ceitSupabase.from('user_roles').update({ role: nextRole }).eq('user_id', userId);
  if (error) {
    document.querySelector('#member-message').textContent = 'ປ່ຽນບົດບາດບໍ່ສຳເລັດ. ກວດ RLS permissions.';
    return;
  }
  document.querySelector('#member-message').textContent = 'ປ່ຽນບົດບາດສຳເລັດ.';
  await refreshMembers();
}

async function refreshMembers() {
  await Promise.all([loadMembers(), loadAdminSummary()]);
}

function renderClassStatuses() {
  const date = document.querySelector('#class-status-date').value;
  const list = document.querySelector('#class-status-list');
  list.replaceChildren();
  const classes = db.classes.filter(item => item.date === date && !item.activity);
  if (!classes.length) {
    document.querySelector('#class-status-message').textContent = 'ບໍ່ມີຄາບຮຽນໃນວັນທີນີ້.';
    return;
  }
  classes.forEach(occurrence => {
    const card = document.querySelector('#class-status-template').content.firstElementChild.cloneNode(true);
    card.querySelector('[data-field="title"]').textContent = occurrence.title;
    card.querySelector('[data-field="details"]').textContent = `${occurrence.start}–${occurrence.end}${occurrence.room ? ` · ${occurrence.room}` : ''}`;
    const badge = card.querySelector('[data-field="badge"]');
    badge.className = `badge ${classStatusLabels[occurrence.status][0]}`;
    badge.textContent = classStatusLabels[occurrence.status][1];
    const select = card.querySelector('[data-field="select"]');
    select.value = occurrence.status;
    select.addEventListener('change', async () => {
      const nextStatus = select.value;
      if (!confirm(`ຢືນຢັນປ່ຽນສະຖານະຄາບນີ້ເປັນ “${classStatusLabels[nextStatus][1]}”?`)) {
        select.value = occurrence.status;
        return;
      }
      select.disabled = true;
      const result = await saveOccurrenceStatus(occurrence, nextStatus);
      select.disabled = false;
      document.querySelector('#class-status-message').textContent = result.error
        ? 'ບັນທຶກສະຖານະບໍ່ສຳເລັດ. ກວດ RLS permissions.'
        : 'ບັນທຶກສະຖານະຄາບຮຽນແລ້ວ.';
      if (!result.error) {
        badge.className = `badge ${classStatusLabels[nextStatus][0]}`;
        badge.textContent = classStatusLabels[nextStatus][1];
      } else select.value = occurrence.status;
    });
    list.append(card);
  });
  document.querySelector('#class-status-message').textContent = `ສະແດງ ${classes.length} ຄາບຮຽນ.`;
}

async function initializeClassStatusManagement() {
  await ceitAuthReady;
  if (!await loadClassSessions()) return;
  const dateInput = document.querySelector('#class-status-date');
  dateInput.value = vientianeDate();
  dateInput.addEventListener('change', renderClassStatuses);
  renderClassStatuses();
}

initializeClassStatusManagement();

function parseEmails(input) {
  const emails = input.split(/[\s,;]+/).map(email => email.trim().toLowerCase()).filter(Boolean);
  const valid = emails.filter(email => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
  return { valid: [...new Set(valid)], invalid: emails.length - valid.length };
}

document.querySelector('#member-search').addEventListener('input', renderMembers);
document.querySelector('#allow-email-form').addEventListener('submit', async event => {
  event.preventDefault();
  const message = document.querySelector('#allow-email-message');
  const { valid, invalid } = parseEmails(document.querySelector('#allowed-email').value);
  const existingValues = new Set(allowedRows.map(row => String(row.email || '').trim().toLowerCase()));
  const unique = valid.filter(email => !existingValues.has(email));
  if (!unique.length) {
    message.textContent = invalid ? 'ກະລຸນາກວດຮູບແບບອີເມວ.' : 'ບໍ່ມີອີເມວໃໝ່ທີ່ຈະເພີ່ມ.';
    return;
  }
  if (!confirm(`ຢືນຢັນເພີ່ມອີເມວ ${unique.length} ລາຍການ?`)) return;
  const payload = unique.map(email => ({ email }));
  const { error } = await ceitSupabase.from('allowed_emails').insert(payload);
  if (error) {
    message.textContent = 'ເພີ່ມອີເມວບໍ່ສຳເລັດ. ອາດຊ້ຳ ຫຼື RLS ບໍ່ອະນຸຍາດ.';
    return;
  }
  message.textContent = `ເພີ່ມ ${unique.length} ອີເມວແລ້ວ${invalid ? ` · ຂ້າມ ${invalid} ອີເມວທີ່ບໍ່ຖືກ` : ''}${valid.length > unique.length ? ' · ຂ້າມອີເມວຊ້ຳ' : ''}.`;
  document.querySelector('#allowed-email').value = '';
  await refreshMembers();
});

loadAdminSummary().catch(() => {
  document.querySelector('#admin-message').textContent = 'ໂຫຼດສະຖິຕິບໍ່ສຳເລັດ.';
  document.querySelectorAll('[data-count]').forEach(card => { card.textContent = '—'; });
});

loadMembers().catch(() => {
  // ຂໍ້ຄວາມລະບຸ RLS ຂອງ query ທີ່ຜິດພາດໄດ້ຖືກສະແດງໃນ loadMembers().
});
