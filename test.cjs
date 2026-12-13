// Dependency-free checks of the same application code using a minimal DOM harness.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const nodes=new Map(),storage=new Map();
function node(s){if(!nodes.has(s))nodes.set(s,{innerHTML:'',textContent:'',style:{},addEventListener(){},setAttribute(){},classList:{remove(){},toggle(){return true}},close(){},showModal(){}});return nodes.get(s)}
const context=vm.createContext({document:{querySelector:node,addEventListener(){}},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},Date,console,setTimeout:()=>0,clearTimeout(){},confirm:()=>true,crypto:require('node:crypto').webcrypto});
vm.runInContext(fs.readFileSync(__dirname+'/app.js','utf8'),context);
const run=s=>vm.runInContext(s,context);
assert.ok(run('classesOn(today).length')>=3);
for(const view of ['today','timetable','rooms','calendar']){run(`view='${view}';render()`);assert.ok(node('#content').innerHTML.length>500)}
assert.equal(run("overlap({date:today,start:'09:00',end:'10:00'},{date:today,start:'10:00',end:'11:00'})"),false);
assert.equal(run("overlap({date:today,start:'09:00',end:'10:01'},{date:today,start:'10:00',end:'11:00'})"),true);
run("db.bookings.push({id:'test',room:'CEIT 206',date:today,start:'18:00',end:'19:00'})");
assert.equal(run("conflicts({room:'CEIT 206',date:today,start:'18:30',end:'19:30'}).length"),1);
run("db.bookings=db.bookings.filter(b=>b.id!=='test')");
assert.equal(run("conflicts({room:'CEIT 206',date:today,start:'18:30',end:'19:30'}).length"),0);
run("var target=classesOn(today)[0];var cid=target.id;target.date=add(today,2);target.start='19:00';target.end='20:00';target.status='rescheduled';save()");
assert.equal(run('classesOn(today).some(c=>c.id===cid)'),false);
assert.equal(run('classesOn(add(today,2)).some(c=>c.id===cid)'),true);
const snapshot=run('JSON.stringify(db.classes)');run("db.events[0].title='Edited personal event';save()");assert.equal(run('JSON.stringify(db.classes)'),snapshot);
assert.equal(JSON.parse(storage.get('ceit-planner-v1')).events[0].title,'Edited personal event');
assert.ok(run("db.classes.some(c=>c.status==='pending')"));
assert.ok(fs.readFileSync(__dirname+'/styles.css','utf8').includes('@media(max-width:700px)'));
console.log('PASS: four view renders, adjacent/overlapping intervals, booking cancellation, schedule propagation, personal event isolation, saved data, pending classes, mobile breakpoint.');
console.log('DOM harness only; browser interactions and visual mobile layout require manual checks.');
