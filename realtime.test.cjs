const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const source = require('node:fs').readFileSync('js/realtime.js','utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));

function fixture(page) {
  const window = new EventTarget();
  const document = new EventTarget();
  const admin = page === 'admin';
  const rooms = admin || page === 'rooms';
  document.getElementById = id => ({rooms:admin, 'room-list':rooms, modal:{open:true}})[id];
  const versions = {classes:'01', rooms:'01'};
  const calls = [], channels = [], timers = new Map();
  let authorize, next = 0;
  const client = {
    from(table) {
      assert.equal(table,'ceit_updates');
      return {select: () => ({in: (_, topics) => ({
        data:topics.map(topic=>({topic,changed_at:versions[topic]}))
      })})};
    },
    channel() {
      const ch = {
        on(type, options, callback) {
          assert.equal(type,'postgres_changes');
          assert.equal(options.table,'ceit_updates');
          assert.equal(options.event,'UPDATE');
          this.filter=options.filter;
          this.send=(topic,changed_at)=>callback({new:{topic,changed_at}});
          return this;
        },
        subscribe(callback){this.status=callback}
      };
      channels.push(ch);
      return ch;
    },
    async removeChannel(ch){ch.removed=true;ch.status('CLOSED')}
  };
  const ctx = vm.createContext({
    window,document,navigator:{onLine:true},ceitSupabase:client,ceitUser:'me',
    ceitAuthReady:new Promise(resolve=>{authorize=resolve}),
    setTimeout(fn,ms){timers.set(++next,{fn,ms});return next},
    clearTimeout(id){timers.delete(id)},
    async loadClassSessions(){calls.push('classes');return true},
    renderClassStatuses(){calls.push('statuses')},
    renderPage(){calls.push('render')},
    editorType:'event',updatePersonalWarning(){calls.push('warning')},
    async refreshRoomDisplay(topics){calls.push('display:'+Array.from(topics).sort())},
    async loadAdminSummary(topics){calls.push('counts:'+Array.from(topics).sort());return true}
  });
  vm.runInContext(source,ctx);
  async function run(ms) {
    for(const [id,timer] of [...timers]) if(timer.ms===ms && timers.delete(id)) await timer.fn();
    await tick();
  }
  return {ctx,channels,versions,calls,run,async login(){authorize();await tick();return channels[0]}};
}

test('auth gate, single channel, private calendar, debounce and cleanup',async()=>{
  const f=fixture('calendar');
  assert.equal(f.channels.length,0);
  const ch=await f.login();
  f.ctx.startCeitSync(f.ctx.ceitSupabase,'me');
  assert.equal(f.channels.length,1);
  assert.equal(ch.filter,'topic=eq.classes');
  ch.status('SUBSCRIBED');
  await f.run(300);await f.run(250);
  assert.deepEqual(f.calls,[]);
  for(const topic of ['news','personal_events','rooms']) ch.send(topic,'02');
  await f.run(250);
  assert.deepEqual(f.calls,[]);
  for(const v of ['02','03','04','03']) ch.send('classes',v);
  await f.run(250);
  assert.deepEqual(f.calls,['classes','render','warning']);
  ch.send('classes','05');
  f.ctx.ceitSync.stop();
  assert.ok(ch.removed);
  f.ctx.window.dispatchEvent(new Event('online'));
  await f.run(250);await f.run(1000);
  assert.equal(f.channels.length,1);
  assert.equal(f.calls.length,3);
});

test('admin routes booking signals separately and combines mixed bursts',async()=>{
  const f=fixture('admin'),ch=await f.login();
  assert.equal(ch.filter,'topic=in.(classes,rooms)');
  ch.send('rooms','02');await f.run(250);
  assert.deepEqual(f.calls.splice(0),['display:rooms','counts:rooms']);
  ch.send('rooms','03');ch.send('classes','03');await f.run(250);
  assert.deepEqual(f.calls,['classes','statuses','display:classes,rooms','counts:classes,rooms']);
});

test('hidden tab, missed versions, channel failure, offline and reconnect',async()=>{
  const f=fixture('rooms'),ch=await f.login();
  f.ctx.document.hidden=true;
  ch.send('rooms','02');await f.run(250);
  assert.deepEqual(f.calls,[]);
  f.versions.classes='02';
  f.ctx.document.hidden=false;
  f.ctx.document.dispatchEvent(new Event('visibilitychange'));
  await f.run(300);await f.run(250);
  assert.deepEqual(f.calls.splice(0),['classes','display:classes,rooms']);
  ch.status('CHANNEL_ERROR');await f.run(1000);
  assert.ok(ch.removed);
  f.versions.rooms='03';
  f.channels[1].status('SUBSCRIBED');
  ch.send('classes','09');
  await f.run(300);await f.run(250);
  assert.deepEqual(f.calls,['display:rooms']);
  f.ctx.navigator.onLine=false;
  f.ctx.window.dispatchEvent(new Event('offline'));
  assert.ok(f.channels[1].removed);
  f.ctx.navigator.onLine=true;
  f.ctx.window.dispatchEvent(new Event('online'));
  assert.equal(f.channels.length,3);
});

test('failed class fetch retries without losing subsequent signals',async()=>{
  const f=fixture('schedule'),ch=await f.login();
  f.ctx.loadClassSessions=async()=>false;
  ch.send('classes','02');await f.run(250);
  f.ctx.loadClassSessions=async()=>true;
  await f.run(15000);
  assert.deepEqual(f.calls,['render','warning']);
});
