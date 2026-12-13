// ທົດສອບໂດຍບໍ່ໃຊ້ npm. DOM ຈຳລອງນີ້ບໍ່ວັດ layout ຂອງ browser.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const pages = ['index', 'schedule', 'rooms', 'calendar'];
const decode = text => text.replace(/&amp;/g, '&').replace(/&quot;/g, '"');
const TEST_NOW = new Date('2026-10-05T12:00:00'); // ວັນຈັນທີ່ຢູ່ໃນພາກຮຽນ.

class FixedDate extends Date {
  constructor(...args) { super(...(args.length ? args : [TEST_NOW])); }
  static now() { return TEST_NOW.getTime(); }
}

// ອ່ານ templates ຈາກ HTML ຈິງ; ຈຳລອງສະເພາະ DOM API ທີ່ແອັບໃຊ້.
class Element {
  constructor(tag = 'fragment', attributes = {}, text = '') {
    this.tagName = tag;
    this.attributes = { ...attributes };
    this.children = [];
    this.parent = null;
    this.text = text;
    this.listeners = {};
    this.style = {};
    this.value = attributes.value || '';
    if (tag === 'template') this.content = new Element();
    this.dataset = new Proxy({}, {
      get: (_, name) => this.attributes['data-' + name],
      set: (_, name, value) => { this.attributes['data-' + name] = String(value); return true; }
    });
    this.classList = {
      contains: name => (this.attributes.class || '').split(/\s+/).includes(name),
      toggle: (name, force) => {
        const names = new Set((this.attributes.class || '').split(/\s+/).filter(Boolean));
        const add = force === undefined ? !names.has(name) : force;
        if (add) names.add(name); else names.delete(name);
        this.attributes.class = [...names].join(' ');
        return add;
      },
      add: name => this.classList.toggle(name, true),
      remove: name => this.classList.toggle(name, false)
    };
  }
  get textContent() { return this.text + this.children.map(child => child.textContent).join(''); }
  set textContent(value) { this.replaceChildren(); this.text = String(value); }
  get firstElementChild() { return this.children.find(child => child.tagName !== 'text'); }
  get hidden() { return 'hidden' in this.attributes; }
  set hidden(value) { if (value) this.attributes.hidden = ''; else delete this.attributes.hidden; }
  get disabled() { return 'disabled' in this.attributes; }
  set disabled(value) { if (value) this.attributes.disabled = ''; else delete this.attributes.disabled; }
  get isConnected() { return this.tagName === 'document' || Boolean(this.parent?.isConnected); }
  get elements() { return { namedItem: name => this.querySelector(`[name="${name}"]`) }; }
  append(...nodes) { nodes.forEach(node => { node.parent = this; this.children.push(node); }); }
  replaceChildren(...nodes) {
    this.children.forEach(node => { node.parent = null; });
    this.children = [];
    this.text = '';
    this.append(...nodes);
  }
  cloneNode(deep) {
    const clone = new Element(this.tagName, this.attributes, this.text);
    if (deep) this.children.forEach(child => clone.append(child.cloneNode(true)));
    return clone;
  }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  removeAttribute(name) { delete this.attributes[name]; }
  matches(selector) {
    if (selector.includes(':not(:disabled)')) {
      if (this.disabled) return false;
      selector = selector.replace(':not(:disabled)', '');
    }
    for (const [, name, operator, value] of selector.matchAll(/\[([\w-]+)(\^?=)?(?:"([^"]*)")?\]/g)) {
      if (!(name in this.attributes)) return false;
      if (operator === '=' && this.attributes[name] !== value) return false;
      if (operator === '^=' && !this.attributes[name].startsWith(value)) return false;
    }
    selector = selector.replace(/\[[^\]]*\]/g, '');
    const id = selector.match(/#([\w-]+)/)?.[1];
    if (id && this.attributes.id !== id) return false;
    for (const [, name] of selector.matchAll(/\.([\w-]+)/g)) {
      if (!this.classList.contains(name)) return false;
    }
    const tag = selector.match(/^[\w-]+/)?.[0];
    return !tag || this.tagName === tag;
  }
  querySelectorAll(selector) {
    const matches = [];
    const selectors = selector.split(',').map(part => part.trim());
    function visit(node) {
      for (const child of node.children) {
        if (child.tagName === 'text') continue;
        const matched = selectors.some(part => {
          // ແຍກ descendant selector ແຕ່ບໍ່ແຍກຊ່ອງວ່າງໃນ attribute.
          const pieces = part.match(/(?:\[[^\]]*\]|[^\s\[])+/g);
          if (!child.matches(pieces.pop())) return false;
          let ancestor = child.parent;
          while (pieces.length) {
            const previous = pieces.pop();
            while (ancestor && !ancestor.matches(previous)) ancestor = ancestor.parent;
            if (!ancestor) return false;
            ancestor = ancestor.parent;
          }
          return true;
        });
        if (matched) matches.push(child);
        visit(child);
      }
    }
    visit(this);
    return matches;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  getElementById(id) { return this.querySelector('#' + id); }
  closest(selector) { return this.matches(selector) ? this : this.parent?.closest(selector) || null; }
  addEventListener(type, callback) { (this.listeners[type] ||= []).push(callback); }
  dispatch(type, options = {}) {
    const event = { target: this, preventDefault() {}, ...options };
    let node = this;
    do {
      (node.listeners[type] || []).forEach(listener => listener(event));
      node = type === 'close' ? null : node.parent;
    } while (node);
  }
  focus() {
    let root = this;
    while (root.parent) root = root.parent;
    root.activeElement = this;
  }
  getClientRects() { return this.hidden || this.parent?.getClientRects().length === 0 ? [] : [{}]; }
  showModal() { this.open = true; }
  close() { this.open = false; this.dispatch('close'); }
}

function parseHTML(html) {
  const document = new Element('document');
  const stack = [document];
  const voidTags = new Set(['meta', 'link', 'input', 'br', 'img', 'hr']);
  for (const token of html.match(/<!--[\s\S]*?-->|<![^>]*>|<[^>]+>|[^<]+/g)) {
    if (token.startsWith('<!')) continue;
    if (token.startsWith('</')) { stack.pop(); continue; }
    if (!token.startsWith('<')) {
      stack.at(-1).append(new Element('text', {}, decode(token)));
      continue;
    }
    const tag = token.match(/^<([\w-]+)/)[1];
    const attributes = {};
    for (const [, name, value] of token.slice(tag.length + 1, -1).matchAll(/([\w-]+)(?:="([^"]*)")?/g)) {
      attributes[name] = decode(value ?? '');
    }
    const element = new Element(tag, attributes);
    stack.at(-1).append(element);
    if (!voidTags.has(tag)) stack.push(element.content || element);
  }
  document.body = document.querySelector('body');
  return document;
}

function loadPage(page, storage = new Map(), search = '') {
  const document = parseHTML(read(page + '.html'));
  const context = vm.createContext({
    document, window: new Element('window'), console, Date: FixedDate, URLSearchParams, location: { search },
    setTimeout: () => 0, clearTimeout() {}, confirm: () => true,
    crypto: require('node:crypto').webcrypto,
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    FormData: class {
      constructor(form) { this.entries = form.querySelectorAll('input').filter(input => !input.disabled)
        .map(input => [input.attributes.name, input.value]); }
      [Symbol.iterator]() { return this.entries[Symbol.iterator](); }
    }
  });
  for (const script of document.querySelectorAll('script[src]')) {
    const file = script.getAttribute('src');
    // Auth.js жинхэнэ Supabase SDK болон browser redirect шаарддаг; integration-ийг browser дээр шалгана.
    if (!file.startsWith('https:') && file !== 'js/auth.js') {
      vm.runInContext(read(file), context, { filename: file });
    }
  }
  const run = source => vm.runInContext(source, context);
  const query = selector => document.querySelector(selector);
  const click = selector => { assert.ok(query(selector), selector); query(selector).focus(); query(selector).dispatch('click'); };
  const fill = (selector, values) => {
    const form = query(selector);
    for (const [key, value] of Object.entries(values)) form.elements.namedItem(key).value = value;
    form.dispatch('input');
  };
  const submit = selector => query(selector).dispatch('submit');
  return { document, context, run, query, click, fill, submit, storage };
}

// ກວດ syntax, ເສັ້ນທາງ, navigation ແລະການ render ທັງ 4 ໜ້າ.
for (const file of fs.readdirSync(path.join(__dirname, 'js'))) {
  new vm.Script(read('js/' + file), { filename: file });
  assert.doesNotMatch(read('js/' + file), /innerHTML|insertAdjacentHTML/, file);
}
for (const page of pages) {
  const app = loadPage(page);
  const links = app.document.querySelectorAll('nav a');
  assert.deepEqual(links.map(link => link.getAttribute('href')), pages.map(name => name + '.html'));
  assert.equal(app.query('nav a.active').getAttribute('href'), page + '.html');
  const ids = app.document.querySelectorAll('[id]').map(element => element.getAttribute('id'));
  assert.equal(ids.length, new Set(ids).size, 'Unique IDs: ' + page);
  for (const label of app.document.querySelectorAll('label[for]')) {
    assert.ok(app.query('#' + label.getAttribute('for')), 'Label has an input');
  }
  for (const element of app.document.querySelectorAll('[aria-describedby], [aria-labelledby]')) {
    const references = element.getAttribute('aria-describedby') || element.getAttribute('aria-labelledby');
    references.split(' ').forEach(id => assert.ok(app.query('#' + id), 'Accessible reference: ' + id));
  }
  for (const element of app.document.querySelectorAll('[src], [href]')) {
    const target = element.getAttribute('src') || element.getAttribute('href');
    if (!target || target.startsWith('https:')) continue;
    assert.ok(fs.existsSync(path.join(__dirname, target.split('?')[0])), target);
  }
  assert.ok(app.query('#content').textContent.length > 200, page + ' renders dynamic content');
  app.click('#menu');
  assert.equal(app.query('#menu').getAttribute('aria-expanded'), 'true');
  app.document.dispatch('keydown', { key: 'Escape' });
  assert.equal(app.query('#menu').getAttribute('aria-expanded'), 'false');
}

const storage = new Map();
let app = loadPage('index', storage);
assert.equal(app.run('today'), '2026-10-05');
assert.equal(app.run('classesOn(today).length'), 2, 'Monday has two scheduled classes');
assert.equal(app.query('#today-classes').querySelectorAll('.class-card').length, 2);
assert.equal(app.run("classesOn(today).every(item => item.status === 'pending')"), true);
assert.equal(app.run("classesOn(today).map(item => item.room).join(',')"), 'A304,A204');
assert.equal(app.run("classesOn(add(today,2)).length"), 1, 'Wednesday has one activity');
assert.equal(app.run("classesOn(add(today,2))[0].room"), null, 'Wednesday activity has no room');
assert.equal(app.run("classesOn(add(today,5)).length"), 0, 'Saturday stays free');
assert.equal(app.run('db.classes.length'), app.run('semesterClasses().length'), 'Classes repeat throughout semester dates');
assert.ok(app.run("db.classes.every(item => item.date >= semester.start && item.date <= semester.end)"));
for (const room of ['A204', 'A213', 'A301', 'A304', 'A308']) {
  assert.ok(app.run(`db.rooms.some(item => item.id === '${room}')`), `Room ${room} exists`);
}
assert.equal(app.run("overlap({date:today,start:'09:00',end:'10:00'},{date:today,start:'10:00',end:'11:00'})"), false);
assert.equal(app.run("overlap({date:today,start:'09:00',end:'10:01'},{date:today,start:'10:00',end:'11:00'})"), true);
assert.equal(app.run("overlap({date:today,start:'09:00',end:'11:00'},{date:add(today,1),start:'10:00',end:'11:00'})"), false);
assert.ok(app.run("db.classes.some(item => item.status === 'pending')"));

const classId = app.run('classesOn(today)[0].id');
const initialDate = app.run('today');
const movedDate = app.run('add(today, 2)');
app.click(`[data-action="class:${classId}"]`);
assert.equal(app.query('#modal').open, true);
assert.equal(app.query('#editor-title').disabled, true);
app.fill('#editor', { date: movedDate, start: '19:00', end: '20:00' });
app.submit('#editor');
assert.equal(app.run(`classesOn(today).some(item => item.id === '${classId}')`), false);
assert.equal(app.run(`classesOn(add(today, 2)).find(item => item.id === '${classId}').status`), 'rescheduled');
assert.equal(app.query('#modal').open, false);
assert.equal(app.document.body.classList.contains('modal-open'), false);
assert.equal(app.document.activeElement, app.query('nav a.active'), 'Restore focus when original class moved away');

app = loadPage('calendar', storage, '?date=' + movedDate);
assert.equal(app.run('selectedDate'), movedDate);
assert.ok(app.query(`[data-action="class:${classId}"]`), 'Reschedule propagates to another page');
app.click(`[data-action="class:${classId}"]`);
app.click('#confirm-class');
assert.equal(app.run(`db.classes.find(item => item.id === '${classId}').status`), 'confirmed');
app.click(`[data-action="class:${classId}"]`);
app.context.confirm = () => false;
app.click('#cancel-class');
assert.equal(app.query('#modal').open, true);
app.context.confirm = () => true;
app.click('#cancel-class');
assert.equal(app.run(`db.classes.find(item => item.id === '${classId}').status`), 'cancelled');
assert.equal(app.run(`conflicts({room:'CEIT 201',date:'${movedDate}',start:'19:00',end:'20:00'}).length`), 0);

// ກິດຈະກຳສ່ວນຕົວ: ເພີ່ມ, ແກ້ໄຂ, ເຕືອນເວລາຊ້ອນ ແລະລຶບ.
const classSnapshot = app.run('JSON.stringify(db.classes)');
app.click('[data-action="event:new"]');
const modalButtons = app.query('#modal').querySelectorAll('button:not(:disabled), input:not(:disabled)')
  .filter(element => element.getClientRects().length);
modalButtons[0].focus();
app.query('#modal').dispatch('keydown', { key: 'Tab', shiftKey: true });
assert.equal(app.document.activeElement, modalButtons.at(-1), 'Shift+Tab wraps inside modal');
app.query('#modal').dispatch('keydown', { key: 'Tab', shiftKey: false });
assert.equal(app.document.activeElement, modalButtons[0], 'Tab wraps inside modal');
app.fill('#editor', { title: '  ', start: '20:00', end: '19:00' });
app.submit('#editor');
assert.equal(app.query('#editor-title').getAttribute('aria-invalid'), 'true');
assert.ok(app.query('#editor-err-end').textContent.length > 0);
app.fill('#editor', { title: '<img src=x onerror=alert(1)>', date: movedDate, start: '13:30', end: '14:00' });
assert.equal(app.query('#warning').hidden, false);
app.submit('#editor');
const eventId = app.run('db.events.at(-1).id');
assert.equal(app.query('#selected-events').querySelector('img'), null, 'Titles render as text');
app.click(`[data-action="event:${eventId}"]`);
app.fill('#editor', { title: 'Edited personal event' });
app.submit('#editor');
assert.equal(app.run('JSON.stringify(db.classes)'), classSnapshot);
assert.equal(JSON.parse(storage.get('ceit-planner-v1')).events.at(-1).title, 'Edited personal event');
app = loadPage('index', storage);
assert.ok(app.query('#upcoming-events').textContent.includes('Edited personal event'));
app.click(`[data-action="event:${eventId}"]`);
app.click('#delete-event');
assert.equal(app.run(`db.events.some(item => item.id === '${eventId}')`), false);

// ການຈອງ: ກວດຫ້ອງປິດ, occupancy ແລະເວລາຊ້ອນ.
app = loadPage('rooms', storage);
app.fill('#filters', { capacity: '0' });
app.submit('#filters');
assert.equal(app.query('#filter-capacity').getAttribute('aria-invalid'), 'true');
app.fill('#filters', { date: initialDate, start: '18:00', end: '19:00', capacity: '50' });
app.submit('#filters');
assert.equal(app.query('#room-list').querySelectorAll('.card').length, 2);
app.click('[data-action="book:CEIT 206"]');
app.fill('#editor', { title: 'Test booking' });
app.submit('#editor');
const bookingId = app.run('db.bookings.at(-1).id');
assert.equal(app.run("conflicts({room:'CEIT 206',date:today,start:'18:30',end:'19:30'}).length"), 1);
app.click('[data-action="book:CEIT 206"]');
app.fill('#editor', { title: 'Overlap', start: '18:30', end: '19:30' });
app.submit('#editor');
assert.ok(app.query('#conflict').textContent.includes('ຊ້ອນເວລາ'));
app.click('#close');
app.click('[data-action="book:CEIT 205"]');
app.fill('#editor', { title: 'Closed', date: movedDate });
app.submit('#editor');
assert.ok(app.query('#conflict').textContent.includes('ຫ້ອງປິດ'));
app.click('#close');
assert.equal(app.run("bookingIssue({room:'CEIT 202',date:today,start:'18:00',end:'19:00'})"), 'room-unavailable');
assert.equal(app.run("bookingIssue({room:'CEIT 202',date:add(today,1),start:'18:00',end:'19:00'})"), null);
assert.equal(app.run("bookingIssue({room:'A308',date:add(today,1),start:'13:30',end:'14:00'},null,false)"), 'conflict', 'Pending class blocks rescheduling');
assert.equal(app.run("occupancyState(db.rooms[0],add(today,1))"), 'unknown');
app.click(`[data-action="cancelbooking:${bookingId}"]`);
assert.equal(app.run("conflicts({room:'CEIT 206',date:today,start:'18:30',end:'19:30'}).length"), 0);

app = loadPage('schedule', storage);
assert.equal(app.query('#week-days').children.length, 7);
app.click('[data-action="week:7"]');
assert.equal(app.run('week'), app.run('add(monday(today),7)'));
app.run('week = add(today, 365); renderPage()');
assert.equal(app.query('#week-days').querySelectorAll('.empty').length, 7);
app.click('[data-action="week:0"]');
assert.equal(app.run('week'), app.run('monday(today)'));
app = loadPage('calendar', storage, '?date=invalid');
assert.equal(app.run('selectedDate'), initialDate);
app.click('[data-action="month:1"]');
assert.notEqual(app.run('month'), initialDate.slice(0, 7) + '-01');
app.click('[data-action="month:0"]');
assert.equal(app.run('month'), initialDate.slice(0, 7) + '-01');
app.click(`[data-action="day:${initialDate}"]`);
assert.equal(app.document.activeElement.dataset.action, 'day:' + initialDate);

const beforeReset = storage.get('ceit-planner-v1');
app.context.confirm = () => false;
app.click('#reset');
assert.equal(storage.get('ceit-planner-v1'), beforeReset);
app.context.confirm = () => true;
app.click('#reset');
assert.equal(app.run('db.changes.length'), 0);
assert.equal(app.run('db.events.length'), 2);

// ຂໍ້ມູນເກົ່າຕ້ອງຄົງຢູ່ ເຖິງແມ່ນອ່ານ JSON ບໍ່ໄດ້.
const badStorage = new Map([['ceit-planner-v1', '{broken data']]);
const broken = loadPage('index', badStorage);
broken.run('save()');
assert.equal(badStorage.get('ceit-planner-v1'), '{broken data');
assert.equal(broken.query('#storage-notice').hidden, false);
const badSchemaStorage = new Map([['ceit-planner-v1', '{"rooms":[]}']]);
loadPage('rooms', badSchemaStorage).run('save()');
assert.equal(badSchemaStorage.get('ceit-planner-v1'), '{"rooms":[]}');
const legacyStorage = new Map([['ceit-planner-v1', beforeReset]]);
pages.forEach(page => loadPage(page, legacyStorage));
const migrated = JSON.parse(legacyStorage.get('ceit-planner-v1'));
assert.equal(migrated.classScheduleVersion, 'ceit-y2-s2-sem1-2026-2027-v1');
assert.equal(migrated.classes.length, app.run('semesterClasses().length'));
assert.equal(migrated.events.length, 2, 'Migration preserves personal events');
assert.equal(migrated.bookings.length, 1, 'Migration preserves room bookings');
assert.ok(migrated.rooms.some(room => room.id === 'A304'), 'Migration adds timetable rooms');
const backPage = loadPage('index', legacyStorage);
const updatedData = JSON.parse(legacyStorage.get('ceit-planner-v1'));
updatedData.events.push({ id: 'from-other-page', title: 'Persisted elsewhere', date: initialDate, start: '22:00', end: '23:00' });
legacyStorage.set('ceit-planner-v1', JSON.stringify(updatedData));
backPage.context.window.dispatch('pageshow', { persisted: true });
assert.equal(backPage.run("db.events.at(-1).id"), 'from-other-page', 'Back navigation refreshes data');
assert.match(read('css/styles.css'), /@media\s*\(max-width:\s*700px\)/);
assert.ok(read('css/styles.css').includes('800px'));
assert.ok(read('css/styles.css').includes('48px'));
for (const selector of read('css/styles.css').split('\n').filter(line => line.trim().endsWith('{'))) {
  assert.doesNotMatch(selector, /:\s+/, 'CSS pseudo-classes have no whitespace after colon');
}
assert.ok(read('css/styles.css').includes('dialog::backdrop'));
assert.ok(read('css/styles.css').includes('button:focus-visible'));

console.log('PASS: JS syntax; four HTML pages, templates and renders; navigation/paths; mobile menu; validation; class confirmation/reschedule/cancellation; booking conflicts/cancellation; occupancy; personal CRUD/warnings; cross-page persistence; reset; existing-data protection.');
console.log('DOM harness only: actual browser layout, console, fonts, Tab/Escape behavior and 1440/768/390px visual checks still require a browser.');
