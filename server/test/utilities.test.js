import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../test-support/app.js';
import { makeFactories, period } from '../test-support/factories.js';

let server;
let factory;
let api;
let landlordToken;

before(async () => {
  server = await startTestServer();
  api = server.api;
  factory = makeFactories(server.prisma);
  const landlord = await factory.landlord();
  landlordToken = await server.login(landlord.email);
});
after(() => server.close());

const record = (body) => api.post('/api/utilities/record', body, { token: landlordToken });

test('kỳ đầu tiên của phòng phải nhập số cũ, ghi được số điện nước', async () => {
  const { room } = await factory.rented();
  const { month, year } = period(-1);

  const missingOld = await record({ roomId: room.id, month, year, electricityNew: 150, waterNew: 15 });
  assert.equal(missingOld.status, 400);

  const ok = await record({ roomId: room.id, month, year, electricityOld: 100, electricityNew: 150, waterOld: 10, waterNew: 15 });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.reading.electricityOld, 100);
  assert.deepEqual(ok.body.consumption, { electricityKwh: 50, waterM3: 5 });
});

test('số cũ lấy từ kỳ ngay trước, bỏ qua số cũ do người gửi lên', async () => {
  const { room } = await factory.rented();
  const before = period(-2);
  await factory.reading({ room, ...before, electricityOld: 1320, electricityNew: 1455, waterOld: 52, waterNew: 60 });

  const next = period(-1);
  const res = await record({ roomId: room.id, ...next, electricityOld: 0, electricityNew: 1500, waterOld: 0, waterNew: 64 });
  assert.equal(res.status, 201);
  assert.equal(res.body.reading.electricityOld, 1455);
  assert.equal(res.body.reading.waterOld, 60);
  assert.deepEqual(res.body.consumption, { electricityKwh: 45, waterM3: 4 });

  // Gửi thiếu số cũ vẫn được vì máy chủ tự lấy
  const third = period(0);
  const ok = await record({ roomId: room.id, ...third, electricityNew: 1560, waterNew: 70 });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.reading.electricityOld, 1500);
});

test('số mới không được nhỏ hơn số cũ', async () => {
  const { room } = await factory.rented();
  await factory.reading({ room, ...period(-2), electricityOld: 100, electricityNew: 200, waterOld: 10, waterNew: 20 });
  const res = await record({ roomId: room.id, ...period(-1), electricityNew: 199, waterNew: 25 });
  assert.equal(res.status, 400);
  const water = await record({ roomId: room.id, ...period(-1), electricityNew: 250, waterNew: 19 });
  assert.equal(water.status, 400);
});

test('thay đồng hồ: nhận số cũ do người dùng nhập và đánh dấu kỳ đó', async () => {
  const { room } = await factory.rented();
  await factory.reading({ room, ...period(-2), electricityOld: 9000, electricityNew: 9800, waterOld: 500, waterNew: 520 });
  const res = await record({
    roomId: room.id,
    ...period(-1),
    meterReplaced: true,
    electricityOld: 0,
    electricityNew: 85,
    waterOld: 520,
    waterNew: 526,
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.reading.meterReplaced, true);
  assert.equal(res.body.reading.electricityOld, 0);
  assert.equal(res.body.consumption.electricityKwh, 85);
});

test('từ chối tháng ngoài 1 đến 12, năm vô lý và kỳ ở tương lai', async () => {
  const { room } = await factory.rented();
  const { year } = period(0);
  const base = { roomId: room.id, electricityOld: 0, electricityNew: 10, waterOld: 0, waterNew: 1 };
  assert.equal((await record({ ...base, month: 13, year })).status, 400);
  assert.equal((await record({ ...base, month: 0, year })).status, 400);
  assert.equal((await record({ ...base, month: 1, year: 1999 })).status, 400);
  assert.equal((await record({ ...base, month: 'abc', year })).status, 400);
  const future = period(1);
  assert.equal((await record({ ...base, ...future })).status, 400);
});

test('chỉ ghi được cho phòng đang có người ở', async () => {
  const room = await factory.room();
  const { month, year } = period(0);
  const res = await record({ roomId: room.id, month, year, electricityOld: 0, electricityNew: 10, waterOld: 0, waterNew: 1 });
  assert.equal(res.status, 409);
  const ghost = await record({ roomId: 999999, month, year, electricityOld: 0, electricityNew: 10, waterOld: 0, waterNew: 1 });
  assert.equal(ghost.status, 404);
});

test('không ghi chen một kỳ cũ vào giữa làm lệch các kỳ sau', async () => {
  const { room } = await factory.rented();
  await factory.reading({ room, ...period(-3), electricityOld: 0, electricityNew: 100, waterOld: 0, waterNew: 10 });
  await factory.reading({ room, ...period(-1), electricityOld: 100, electricityNew: 220, waterOld: 10, waterNew: 22 });
  const insert = await record({ roomId: room.id, ...period(-2), electricityNew: 150, waterNew: 15 });
  assert.equal(insert.status, 409);
  const edit = await record({ roomId: room.id, ...period(-3), electricityOld: 0, electricityNew: 120, waterOld: 0, waterNew: 12 });
  assert.equal(edit.status, 409);
});

test('sửa lại số của kỳ mới nhất khi chưa có hóa đơn', async () => {
  const { room } = await factory.rented();
  const { month, year } = period(-1);
  const first = await record({ roomId: room.id, month, year, electricityOld: 100, electricityNew: 150, waterOld: 10, waterNew: 15 });
  assert.equal(first.status, 201);
  const fixed = await record({ roomId: room.id, month, year, electricityOld: 100, electricityNew: 160, waterOld: 10, waterNew: 16 });
  assert.equal(fixed.status, 200);
  assert.equal(fixed.body.reading.electricityNew, 160);
  assert.equal(await server.prisma.utilityReading.count({ where: { roomId: room.id } }), 1);
});

test('khóa sửa số khi kỳ đó đã có hóa đơn, mở lại sau khi hủy hóa đơn', async () => {
  const { room, contract } = await factory.rented();
  const { month, year } = period(-1);
  await factory.reading({ room, month, year });
  const invoice = await factory.invoice({ contract, month, year, status: 'UNPAID' });

  const locked = await record({ roomId: room.id, month, year, electricityOld: 100, electricityNew: 170, waterOld: 10, waterNew: 17 });
  assert.equal(locked.status, 409);

  await server.prisma.invoice.update({ where: { id: invoice.id }, data: { status: 'CANCELLED' } });
  const unlocked = await record({ roomId: room.id, month, year, electricityOld: 100, electricityNew: 170, waterOld: 10, waterNew: 17 });
  assert.equal(unlocked.status, 200);
});

test('trạng thái điện nước theo tháng: phòng nào đã ghi, đã có hóa đơn, số kỳ trước', async () => {
  const done = await factory.rented({ roomCode: 'DG' });
  const missing = await factory.rented({ roomCode: 'CG' });
  const empty = await factory.room({ roomCode: 'TR' });
  const prev = period(-1);
  const now = period(0);
  await factory.reading({ room: done.room, ...prev, electricityOld: 0, electricityNew: 100, waterOld: 0, waterNew: 10 });
  await factory.reading({ room: done.room, ...now, electricityOld: 100, electricityNew: 160, waterOld: 10, waterNew: 14 });
  await factory.reading({ room: missing.room, ...prev, electricityOld: 0, electricityNew: 80, waterOld: 0, waterNew: 8 });
  await factory.invoice({ contract: done.contract, ...now });

  const res = await api.get(`/api/utilities/status?month=${now.month}&year=${now.year}`, { token: landlordToken });
  assert.equal(res.status, 200);
  const byCode = Object.fromEntries(res.body.map((r) => [r.roomCode, r]));
  assert.equal(byCode.TR, undefined, 'phòng trống không có trong danh sách');
  assert.equal(byCode.DG.hasReading, true);
  assert.equal(byCode.DG.hasInvoice, true);
  assert.equal(byCode.DG.reading.electricityNew, 160);
  assert.equal(byCode.CG.hasReading, false);
  assert.equal(byCode.CG.hasInvoice, false);
  assert.equal(byCode.CG.previous.electricityNew, 80);
  assert.equal(byCode.CG.roomId, missing.room.id);
});
