// ທົດສອບໂດຍບໍ່ໃຊ້ npm. DOM ຈຳລອງນີ້ບໍ່ວັດ layout ຂອງ browser.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const pages = ['index', 'schedule', 'rooms', 'calendar'];
const decode = text => text.replace(/&amp;/g, '&').replace(/&quot;/g, '"');
const TEST_NOW = new Date('2026-10-05T12:00:00+07:00'); // ວັນຈັນທີ່ຢູ່ໃນພາກຮຽນ.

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
  remove() {
    if (this.parent) this.parent.replaceChildren(...this.parent.children.filter(child => child !== this));
  }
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
  createElement(tag) { return new Element(tag); }
  get childElementCount() { return this.children.length; }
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

function loadPage(page, storage = new Map(), search = '', client = null, role = 'user') {
  const document = parseHTML(read(page + '.html'));
  const context = vm.createContext({
    document, window: new Element('window'), console, Date: FixedDate, URLSearchParams, location: { search },
    ceitAuthReady: Promise.resolve(), ceitRole: role, ceitSupabase: client, ceitUser: 'me',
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
  assert.deepEqual(links.map(link => link.getAttribute('href')),
    [...pages.map(name => name + '.html'), 'admin.html']);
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

async function main() {
const settle = () => new Promise(resolve => setImmediate(resolve));
const rows = [{id:'private',user_id:'another',title:'Private',starts_at:'2026-10-05T17:15:00Z',ends_at:'2026-10-05T18:00:00Z'}];
let offline = false;
const client = {
  from(table) {
    if (table !== 'personal_events') return { select: () => ({data:table==='schedules'?[{id:'thu',weekday:4,starts:'08:00:00',ends:'09:40:00'}]:[]}) };
    const filters = {};
    let operation, payload;
    return {
      select(){return this}, order(){return this},
      eq(key,value){filters[key]=value; return this},
      insert(value){operation='insert';payload=value;return this},
      update(value){operation='update';payload=value;return this},
      delete(){operation='delete';return this},
      range(start,end){
        return {data:rows.filter(row=>row.user_id===filters.user_id).slice(start,end+1)};
      },
      single(){
        if(offline) return {error:Error('offline')};
        let data = rows.find(row=>row.id===filters.id && row.user_id===filters.user_id);
        if(operation==='insert') {
          data={...payload,id:'cloud'};
          rows.push(data);
        } else if(data && operation==='update') Object.assign(data,payload);
        else if(data && operation==='delete') rows.splice(rows.indexOf(data),1);
        return {data,error:data?null:Error('missing')};
      }
    };
  }
};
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
assert.equal(app.run("overlap({date:today,start:'09:00',end:'10:00'},{date:today,start:'10:00',end:'11:00'})"), false);
assert.equal(app.run("overlap({date:today,start:'09:00',end:'10:01'},{date:today,start:'10:00',end:'11:00'})"), true);
assert.equal(app.run("overlap({date:today,start:'09:00',end:'11:00'},{date:add(today,1),start:'10:00',end:'11:00'})"), false);
assert.ok(app.run("db.classes.some(item => item.status === 'pending')"));

const initialDate = app.run('today');
const activityCard = app.query('#today-classes');
assert.equal(app.query('#today-classes').querySelectorAll('[data-action^="class:"]').length, 0,
  'Students can view classes but cannot open class editing actions');
assert.match(read('js/class-sessions.js'), /Asia\/Vientiane/);
for (const status of ['pending', 'confirmed', 'cancelled']) {
  assert.ok(read('js/class-sessions.js').includes(status), `Supports ${status} status`);
}
app = loadPage('calendar', storage, '?date=' + app.run('add(today,3)'), client);
await settle();
assert.equal(app.run('personalEvents.length'),0);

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
app.fill('#editor', { title: '<img src=x onerror=alert(1)>', date: app.run('add(today,3)'), start: '08:30', end: '09:00' });
assert.equal(app.query('#warning').hidden, false);
app.submit('#editor');
await settle();
assert.equal(rows.at(-1).starts_at,'2026-10-08T08:30:00+07:00');
assert.equal(rows.at(-1).user_id,'me');
const eventId = app.run('personalEvents.at(-1).id');
assert.equal(app.query('#selected-events').querySelector('img'), null, 'Titles render as text');
app.click(`[data-action="event:${eventId}"]`);
app.fill('#editor', { title: 'Edited personal event' });
offline = true;
app.submit('#editor');
await settle();
assert.ok(app.query('#modal').open);
assert.ok(app.query('#editor-err-title').textContent);
assert.notEqual(rows.at(-1).title,'Edited personal event');
offline = false;
app.submit('#editor');
assert.equal(app.run('JSON.stringify(db.classes)'), classSnapshot);
await settle();
assert.equal(rows.at(-1).title,'Edited personal event');
assert.deepEqual(JSON.parse(storage.get('ceit-planner-v1')).events,[]);
app = loadPage('index', new Map(), '', client);
await settle();
assert.ok(app.query('#upcoming-events').textContent.includes('Edited personal event'));
app.click(`[data-action="event:${eventId}"]`);
app.click('#delete-event');
await settle();
assert.deepEqual(rows.map(row=>row.id),['private']);
const other = await app.run("readPersonalEvents(ceitSupabase,'another')");
assert.equal(other[0].date,'2026-10-06');
assert.equal(other[0].start,'00:15');
await assert.rejects(app.run("writePersonalEvent(ceitSupabase,'me','private')"));
await assert.rejects(app.run("readPersonalEvents(ceitSupabase,null)"));
assert.equal(rows.length,1);
assert.equal(app.run(`personalEvents.some(item => item.id === '${eventId}')`), false);

// ການຈອງ: ກວດຫ້ອງປິດ, occupancy ແລະເວລາຊ້ອນ.
async function testRooms() {
  const tables = {
    rooms: [{code:'A204',status:'free'}, {code:'A301',status:'closed'}, {code:'A308',status:'occupied'}],
    bookings: [], subjects:[{id:'ma',name:'Math'}], class_sessions:[],
    schedules:[{id:'s',weekday:1,subject_id:'ma',starts:'08:00:00',ends:'09:40:00',room:'A204'}]
  };
  let offline = false, race = false, bookingQueries = 0;
  const calls = [];
  const mock = {
    from(table) {
      if (table === 'bookings') bookingQueries++;
      assert.ok(Object.hasOwn(tables,table),table);
      const filters = [];
      let insert, update, single = false;
      return {
        select(){return this}, order(){return this}, range(){return this},
        eq(key,value){filters.push(row=>row[key]===value);return this},
        insert(row){insert=row;return this}, update(row){update=row;return this},
        single(){single=true;return this},
        then(resolve,reject) {
          try {
            let rows=tables[table].filter(row=>filters.every(fn=>fn(row)));
            if(insert){
              if(race) return resolve({error:{code:'23P01'}});
              const row={status:'pending',...insert,id:'new',user_id:'me'};
              tables[table].push(row);
              rows=[row];
            }
            if(update) rows.forEach(row=>Object.assign(row,update));
            if(single && rows.length!==1) return resolve({error:{code:'missing'}});
            resolve({data:structuredClone(single?rows[0]:rows),error:null});
          } catch(error){reject(error)}
        }
      };
    },
    async rpc(name,{p_from,p_to}) {
      calls.push([name,p_from,p_to]);
      if(offline) return {error:{code:'offline'}};
      const data=tables.bookings.filter(b=>['pending','approved'].includes(b.status) &&
        Date.parse(b.starts_at)<Date.parse(p_to) && Date.parse(p_from)<Date.parse(b.ends_at))
        .map(({room,starts_at,ends_at})=>({room,starts_at,ends_at}));
      return {data,error:null};
    }
  };
  const submit="submitBooking({date:today,start:'10:30',end:'11:30',title:'Test'},'A204')";
  tables.bookings.push({room:'A204',id:'legacy',user_id:'me',purpose:'private',status:'pending',
    starts_at:initialDate+'T10:30:00+07:00',ends_at:initialDate+'T11:30:00+07:00'});
  const student=loadPage('rooms',new Map(),'',mock,'user');
  await settle();
  assert.equal(student.query('#room-list').children.length,3);
  assert.ok(student.query('#filters'));
  for(const selector of ['#modal','#editor','#booking-list','[data-field="book"]']) {
    assert.equal(student.query(selector),null,selector);
  }
  await student.run("roomFilter={date:today,start:'10:30',end:'11:30',availability:'available'};roomAction()");
  assert.equal(student.query('#room-list').children.length,1);
  await student.run(submit);
  await student.run("refreshRoomDisplay(new Set(['rooms']))");
  assert.equal(bookingQueries,0,'Students never read or write booking rows');
  assert.equal(tables.bookings.length,1);
  tables.bookings.length=0;
  const page=loadPage('rooms',new Map(),'',mock,'admin');
  const {query,run}=page;
  await new Promise(resolve=>setImmediate(resolve));
  const list=query('#room-list');
  const notice=query('#room-message');
  assert.equal(notice.textContent,'');
  assert.equal(list.children.length,3);
  assert.equal(run("roomLabels.occupied !== roomLabels.free"),true);
  page.fill('#filters',{start:'11:00',end:'10:00'});
  query('#filters').onsubmit({target:query('#filters'),preventDefault(){}});
  assert.equal(query('#filter-end').getAttribute('aria-invalid'),'true');
  const book=code=>query('[data-action="book:'+code+'"]');
  assert.ok(book('A301').disabled);
  const slot=(start,end,room='A204')=>({room,starts_at:initialDate+'T'+start+':00+07:00',ends_at:initialDate+'T'+end+':00+07:00'});
  const check=value=>run('checkSlot('+JSON.stringify(value)+')');
  const blocked=e=>Boolean(e.notice);
  await assert.rejects(check(slot('10:00','11:00','A301')),blocked);
  await assert.rejects(check(slot('08:30','09:00')),blocked);
  const other={...slot('10:00','11:00'),id:'other',user_id:'other',status:'pending',purpose:'private'};
  tables.bookings.push(other);
  await run("roomFilter={date:today,start:'10:30',end:'11:30',availability:'all'};roomAction()");
  assert.ok(book('A204').disabled);
  assert.ok(!query('#booking-list').textContent.includes('private'));
  await run("roomFilter.availability='available';roomAction()");
  assert.equal(book('A204'),null);
  await assert.rejects(check(slot('10:30','11:30')),blocked);
  await check(slot('11:00','11:40'));
  await check(other);
  other.status='approved';
  await assert.rejects(check(slot('10:30','11:30')),blocked);
  other.status='rejected';
  await run('roomAction()');
  assert.equal(book('A204').disabled,false);
  race=true;
  await run(submit);
  assert.match(notice.textContent,/ຖືກຈອງ/);
  race=false;
  await run(submit);
  assert.equal(tables.bookings.at(-1).status,'approved');
  assert.match(query('#booking-list').textContent,/ຈອງພາຍໃນຫ້ອງ/);
  assert.equal(book('A204'),null);
  await query('#booking-list').querySelector('button').onclick();
  assert.equal(tables.bookings.at(-1).status,'cancelled');
  assert.ok(book('A204'));
  tables.bookings.length=0;
  const owner=loadPage('rooms',new Map(),'',mock,'owner');
  await settle();
  await owner.run(submit);
  assert.equal(tables.bookings[0].status,'approved');
  await owner.query('#booking-list').querySelector('button').onclick();
  assert.equal(tables.bookings[0].status,'cancelled');
  offline=true;
  await run('roomAction()');
  assert.ok(notice.textContent);
  assert.equal(book('A204'),null);
  assert.ok(calls.length && calls.every(([name])=>name==='busy_room_slots'));
  assert.ok(calls.some(([,a,b])=>Date.parse(a)===Date.parse(other.starts_at)+1800000 && Date.parse(b)===Date.parse(other.ends_at)+1800000));
}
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
assert.equal(app.run('personalEvents.length'), 0);

// ຂໍ້ມູນເກົ່າຕ້ອງຄົງຢູ່ ເຖິງແມ່ນອ່ານ JSON ບໍ່ໄດ້.
const badStorage = new Map([['ceit-planner-v1', '{broken data']]);
const broken = loadPage('index', badStorage);
broken.run('save()');
assert.equal(badStorage.get('ceit-planner-v1'), '{broken data');
assert.equal(broken.query('#storage-notice').hidden, false);
const badSchemaStorage = new Map([['ceit-planner-v1', '{"rooms":[]}']]);
loadPage('rooms', badSchemaStorage).run('save()');
assert.equal(badSchemaStorage.get('ceit-planner-v1'), '{"rooms":[]}');
const legacyStorage = new Map([['ceit-planner-v1', JSON.stringify({...JSON.parse(beforeReset),events:[{id:'legacy1'},{id:'legacy2'}],classScheduleVersion:'old',rooms:[{}],bookings:[{}]})]]);
pages.forEach(page => loadPage(page, legacyStorage));
const migrated = JSON.parse(legacyStorage.get('ceit-planner-v1'));
assert.equal(migrated.classScheduleVersion, 'ceit-y2-s2-sem1-2026-2027-v1');
assert.equal(migrated.classes.length, app.run('semesterClasses().length'));
assert.equal(migrated.events.length, 2, 'Migration preserves personal events');
assert.equal('bookings' in migrated,false);
assert.equal('rooms' in migrated,false);
const backPage = loadPage('index', legacyStorage, '', client);
await settle();
assert.equal(backPage.run('personalEvents.length'),0);
backPage.click('#reset');
assert.equal(JSON.parse(legacyStorage.get('ceit-planner-v1')).events.length,2);
assert.equal(rows.length,1,'No automatic import');
const updatedData = JSON.parse(legacyStorage.get('ceit-planner-v1'));
updatedData.events.push({ id: 'from-other-page', title: 'Persisted elsewhere', date: initialDate, start: '22:00', end: '23:00' });
legacyStorage.set('ceit-planner-v1', JSON.stringify(updatedData));
rows.push({...rows[0],id:'remote',user_id:'me'});
backPage.context.window.dispatch('pageshow', { persisted: true });
await settle();
assert.equal(backPage.run('personalEvents.length'),1);
assert.equal(backPage.run('personalEvents[0].id'),'remote');
assert.equal(backPage.run("db.events.at(-1).id"), 'from-other-page', 'Back navigation refreshes data');
assert.match(read('css/styles.css'), /@media\s*\(max-width:\s*700px\)/);
assert.ok(read('css/styles.css').includes('800px'));
assert.ok(read('css/styles.css').includes('48px'));
for (const selector of read('css/styles.css').split('\n').filter(line => line.trim().endsWith('{'))) {
  assert.doesNotMatch(selector, /:\s+/, 'CSS pseudo-classes have no whitespace after colon');
}
assert.ok(read('css/styles.css').includes('dialog::backdrop'));
assert.ok(read('css/styles.css').includes('button:focus-visible'));

const adminHtml = read('admin.html');
const adminIds = new Set([...adminHtml.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => id));
const adminFragments = [...adminHtml.matchAll(/href="#([^"]+)"/g)].map(([, id]) => id);
adminFragments.forEach(id => assert.ok(adminIds.has(id), `Admin fragment #${id} has a target`));
assert.match(adminHtml, /<section id="member-management"[^>]*>[\s\S]*?<h2 id="members-heading">ຈັດການສະມາຊິກ/);
assert.match(adminHtml, /<h3 id="roles" data-owner-only hidden>ຈັດການສິດສະມາຊິກ<\/h3>/);
assert.doesNotMatch(adminHtml, /href="#subjects"|href="#members"|href="#management-heading"|ຈັດການວິຊາຮຽນ/);
assert.doesNotMatch(adminHtml, /ສ່ວນຈັດການຈະເພີ່ມໃນໄລຍະຕໍ່ໄປ/);
for (const page of pages.concat('rooms')) {
  const html = read(`${page}.html`);
  assert.doesNotMatch(html, /data-mode="class"|id="class-title"|id="confirm-class"|id="cancel-class"|id="class-status"/);
}
assert.doesNotMatch(read('js/app.js'), /cancelclass|setClassStatus|rescheduleClass|bookingIssue/);

await testRooms();
console.log('PASS: mocked Supabase and busy_room_slots; JS syntax; four HTML pages, templates and renders; navigation/paths; mobile menu; validation; timetable, activity and read-only class views; booking conflicts/cancellation; personal CRUD/warnings; cross-page persistence; reset; existing-data protection.');
console.log('DOM harness only: actual browser layout, console, fonts, Tab/Escape behavior and 1440/768/390px visual checks still require a browser.');

}
main().catch(error => { console.error(error); process.exitCode = 1; });
