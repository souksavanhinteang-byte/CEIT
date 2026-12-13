async function refreshSharedData(topics) {
  const admin = !!document.getElementById('rooms');
  const rooms = !!document.getElementById('room-list');
  if (topics.has('classes')) {
    if (!await loadClassSessions()) throw new Error('Class refresh failed');
    if (admin) renderClassStatuses();
    else if (!rooms) {
      renderPage();
      if (document.getElementById('modal')?.open && editorType === 'event') updatePersonalWarning();
    }
  }
  if (rooms) await refreshRoomDisplay(topics);
  if (admin && !await loadAdminSummary(topics)) throw new Error('Summary refresh failed');
}

// Compare the small signal rows on return, instead of reloading every dataset.
function startCeitSync(client, user) {
  if (!client?.channel || !user || globalThis.ceitSync) return;
  const topics = document.getElementById('room-list') ? ['classes', 'rooms'] : ['classes'];
  const versions = new Map();
  const pending = new Set();
  let channel, timer, retry, probeTimer, stopped = false, running = false;
  let delay = 1000;
  const online = () => navigator.onLine !== false;
  const active = () => !stopped && globalThis.ceitUser === user;

  function schedule(ms = 250) {
    clearTimeout(timer);
    if (active() && online() && !document.hidden && pending.size && !running)
      timer = setTimeout(flush, ms);
  }

  async function flush() {
    if (!active() || document.hidden || !online() || running) return;
    running = true;
    const batch = new Set(pending);
    pending.clear();
    let failed = false;
    try {
      await refreshSharedData(batch);
    } catch {
      failed = true;
      for (const topic of batch) pending.add(topic);
    } finally {
      running = false;
      schedule(failed ? 15000 : 250);
    }
  }

  function signal(row) {
    if (!active() || !topics.includes(row?.topic) || !row.changed_at) return;
    const previous = versions.get(row.topic);
    if (previous && previous >= row.changed_at) return;
    versions.set(row.topic, row.changed_at);
    pending.add(row.topic);
    schedule();
  }

  async function probe(baseline = false) {
    if (!active() || !online() || document.hidden) return;
    try {
      const { data, error } = await client.from('ceit_updates').select('topic,changed_at').in('topic', topics);
      if (error) throw error;
      for (const row of data) {
        if (baseline && !versions.has(row.topic)) versions.set(row.topic, row.changed_at);
        else signal(row);
      }
      schedule();
    } catch {
      if (active()) checkLater(15000);
    }
  }

  function checkLater(ms = 300) {
    clearTimeout(probeTimer);
    probeTimer = setTimeout(probe, ms);
  }

  function disconnect() {
    const old = channel;
    channel = null;
    if (old) client.removeChannel(old).catch(() => {});
  }

  function connect() {
    if (!active() || !online() || channel) return;
    clearTimeout(retry);
    const current = channel = client.channel('ceit-updates-' + user);
    current.on('postgres_changes', {
      event: 'UPDATE', schema: 'public', table: 'ceit_updates',
      filter: topics.length === 1 ? 'topic=eq.classes' : 'topic=in.(classes,rooms)'
    }, payload => {
      if (channel === current) signal(payload.new);
    }).subscribe(status => {
      if (!active() || current !== channel) return;
      if (status === 'SUBSCRIBED') {
        delay = 1000;
        checkLater();
      } else if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) {
        disconnect();
        retry = setTimeout(connect, delay);
        delay = Math.min(delay * 2, 30000);
      }
    });
  }

  function resume() {
    if (!active() || document.hidden || !online()) return;
    if (!channel) connect();
    else checkLater();
    schedule();
  }

  function suspend() {
    clearTimeout(retry);
    disconnect();
  }

  function stop() {
    stopped = true;
    suspend();
    clearTimeout(timer);
    clearTimeout(probeTimer);
    document.removeEventListener('visibilitychange', resume);
    for (const [name, handler] of listeners) window.removeEventListener(name, handler);
    delete globalThis.ceitSync;
  }

  const listeners = Object.entries({ focus: resume, online: resume, offline: suspend, pagehide: suspend, pageshow: resume });
  globalThis.ceitSync = { stop };
  for (const [name, handler] of listeners) window.addEventListener(name, handler);
  document.addEventListener('visibilitychange', resume);
  // Start the watermark read before the page's initial data queries. The
  // post-join probe closes the gap between those queries and subscribing.
  probe(true);
  connect();
}

ceitAuthReady.then(() => startCeitSync(globalThis.ceitSupabase, globalThis.ceitUser));
