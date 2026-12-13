const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const rows = {
  schedules: [{ id: 1, weekday: 2, room: 'A', starts: '10:00:00', ends: '11:00:00' }],
  subjects: [], rooms: [{ code: 'A', status: 'occupied' }], bookings: [],
  class_sessions: [{ schedule_id: 1, original_date: '2026-09-01', session_date: '2026-09-02' }]
};
let rpcError = null;
const context = vm.createContext({
  document: { getElementById: () => null },
  localStorage: { getItem: () => JSON.stringify({ events: [{ title: 'keep' }], classes: [], changes: [] }), setItem() {} },
  ceitAuthReady: { then() {} }
});
for (const file of ['data', 'storage', 'class-sessions', 'rooms']) {
  vm.runInContext(fs.readFileSync('js/' + file + '.js', 'utf8'), context);
}
context.ceitAuthReady = Promise.resolve();
context.ceitRole = 'student';
context.ceitUser = 'self';
context.ceitSupabase = { from(table) {
  return { data: rows[table], select() { return this; }, order() { return this; },
    eq(key, value) { assert.equal(key, 'user_id'); assert.equal(value, 'self'); return this; },
    range() { return this; } };
}, rpc(name, args) {
  assert.equal(name, 'busy_room_slots');
  assert.ok(Date.parse(args.p_from) < Date.parse(args.p_to));
  if (rpcError) return Promise.resolve({ data: null, error: rpcError });
  const data = rows.bookings
    .filter(booking => ['pending', 'approved'].includes(booking.status) &&
      Date.parse(booking.starts_at) < Date.parse(args.p_to) &&
      Date.parse(args.p_from) < Date.parse(booking.ends_at))
    .map(({ room, starts_at, ends_at }) => ({ room, starts_at, ends_at }));
  return Promise.resolve({ data, error: null });
} };

require('node:test')('Vientiane booking rules and event migration', async () => {
  assert.equal(vm.runInContext('db.events[0].title', context), 'keep');
  const slot = { room: 'A', starts_at: '2026-09-01T03:00:00Z', ends_at: '2026-09-01T04:00:00Z' };
  const check = () => context.checkSlot(slot);
  await check();
  const moved = { room: 'A', starts_at: '2026-09-02T10:00:00+07:00', ends_at: '2026-09-02T11:00:00+07:00' };
  await assert.rejects(context.checkSlot(moved));
  rows.class_sessions[0].status = 'cancelled';
  await context.checkSlot(moved);
  const other = { ...slot, status: 'approved', id: 'other' };
  rows.bookings.push(other);
  await assert.rejects(check());
  await assert.rejects(context.checkSlot({ ...slot, id: 'request' }));
  other.starts_at = slot.ends_at;
  other.ends_at = '2026-09-01T05:00:00Z';
  await check();
  other.starts_at = slot.starts_at;
  other.status = 'pending';
  await assert.rejects(check());
  await context.checkSlot(other);
  for (other.status of ['rejected', 'cancelled']) await check();
  rows.rooms[0].status = 'closed';
  await assert.rejects(check());
  rows.rooms[0].status = 'occupied';
  rpcError = { code: 'OFFLINE', message: 'busy_room_slots unavailable' };
  await assert.rejects(context.checkSlot(slot), error => error.code === 'OFFLINE');
});
