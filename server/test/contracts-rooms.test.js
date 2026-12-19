import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../test-support/app.js';
import { makeFactories, daysFromNow } from '../test-support/factories.js';

let server;
let factory;
let api;
let landlord;
let landlordToken;

before(async () => {
  server = await startTestServer();
  api = server.api;
  factory = makeFactories(server.prisma);
  landlord = await factory.landlord();
  landlordToken = await server.login(landlord.email);
});
after(() => server.close());

const iso = (date) => date.toISOString().slice(0, 10);
const validContract = (room, tenant, extra = {}) => ({
  roomId: room.id,
  tenantId: tenant.id,
  startDate: iso(daysFromNow(0)),
  endDate: iso(daysFromNow(365)),
  depositAmount: 3000000,
  monthlyRent: 3000000,
  ...extra,
});

test('lập hợp đồng hợp lệ cho khách mới đăng ký: phòng thành Đã thuê', async () => {
  const room = await factory.room();
  const tenant = await factory.tenant();
  const res = await api.post('/api/contracts', validContract(room, tenant), { token: landlordToken });
  assert.equal(res.status, 201);
  assert.equal(res.body.contract.status, 'ACTIVE');
  const stored = await server.prisma.room.findUnique({ where: { id: room.id } });
  assert.equal(stored.status, 'RENTED');
});

test('hợp đồng từ chối ngày kết thúc không sau ngày bắt đầu, tiền thuê không dương, cọc âm', async () => {
  const room = await factory.room();
  const tenant = await factory.tenant();
  const cases = {
    'kết thúc trước bắt đầu': { endDate: iso(daysFromNow(-5)) },
    'kết thúc cùng ngày bắt đầu': { endDate: iso(daysFromNow(0)) },
    'tiền thuê bằng 0': { monthlyRent: 0 },
    'tiền thuê âm': { monthlyRent: -3000000 },
    'tiền cọc âm': { depositAmount: -1 },
    'ngày không hợp lệ': { startDate: 'khong-phai-ngay' },
    'thiếu tiền thuê': { monthlyRent: undefined },
  };
  for (const [name, patch] of Object.entries(cases)) {
    const res = await api.post('/api/contracts', validContract(room, tenant, patch), { token: landlordToken });
    assert.equal(res.status, 400, name);
    assert.ok(res.body.message, name);
  }
  assert.equal(await server.prisma.contract.count({ where: { roomId: room.id } }), 0);
});

test('chỉ lập được hợp đồng cho phòng còn trống', async () => {
  const tenant = await factory.tenant();
  for (const status of ['MAINTENANCE', 'INACTIVE']) {
    const room = await factory.room({ status });
    const res = await api.post('/api/contracts', validContract(room, tenant), { token: landlordToken });
    assert.equal(res.status, 409, status);
  }
  const { room } = await factory.rented();
  const taken = await api.post('/api/contracts', validContract(room, tenant), { token: landlordToken });
  assert.equal(taken.status, 409);
});

test('người thuê phải tồn tại và là Khách thuê', async () => {
  const room = await factory.room();
  const missing = await api.post('/api/contracts', validContract(room, { id: 999999 }), { token: landlordToken });
  assert.equal(missing.status, 404);
  const notTenant = await api.post('/api/contracts', validContract(room, landlord), { token: landlordToken });
  assert.equal(notTenant.status, 400);
  const badRoom = await api.post('/api/contracts', validContract({ id: 999999 }, await factory.tenant()), { token: landlordToken });
  assert.equal(badRoom.status, 404);
});

test('hai hợp đồng lập cùng lúc cho một phòng chỉ một cái thành công', async () => {
  const room = await factory.room();
  const t1 = await factory.tenant();
  const t2 = await factory.tenant();
  const results = await Promise.all([
    api.post('/api/contracts', validContract(room, t1), { token: landlordToken }),
    api.post('/api/contracts', validContract(room, t2), { token: landlordToken }),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  assert.equal(await server.prisma.contract.count({ where: { roomId: room.id } }), 1);
});

test('hợp đồng quá ngày kết thúc tự thành Hết hạn nhưng khách vẫn ở và phòng vẫn Đã thuê', async () => {
  const { room, tenant, contract } = await factory.rented({}, { startDate: daysFromNow(-400), endDate: daysFromNow(-2) });
  const token = await server.login(tenant.email);

  const list = await api.get('/api/contracts', { token: landlordToken });
  assert.equal(list.body.find((c) => c.id === contract.id).status, 'EXPIRED');

  const stored = await server.prisma.room.findUnique({ where: { id: room.id } });
  assert.equal(stored.status, 'RENTED');

  const rooms = await api.get('/api/rooms', { token });
  assert.deepEqual(rooms.body.map((r) => r.id), [room.id]);

  const me = await api.get('/api/auth/me', { token });
  assert.equal(me.body.contracts.length, 1);
  assert.equal(me.body.contracts[0].room.id, room.id);

  const again = await api.post('/api/contracts', validContract(room, await factory.tenant()), { token: landlordToken });
  assert.equal(again.status, 409);
});

test('hợp đồng còn hạn vẫn Hiệu lực, hợp đồng kết thúc vẫn Đã thanh lý', async () => {
  const live = await factory.rented();
  const done = await factory.rented({}, { status: 'TERMINATED', endDate: daysFromNow(-100), startDate: daysFromNow(-400) });
  const list = await api.get('/api/contracts', { token: landlordToken });
  assert.equal(list.body.find((c) => c.id === live.contract.id).status, 'ACTIVE');
  assert.equal(list.body.find((c) => c.id === done.contract.id).status, 'TERMINATED');
});

test('phòng đang có người ở không đổi tay sang Còn trống hay trạng thái khác được', async () => {
  const { room } = await factory.rented();
  for (const status of ['VACANT', 'MAINTENANCE', 'INACTIVE']) {
    const res = await api.put(`/api/rooms/${room.id}`, { status }, { token: landlordToken });
    assert.equal(res.status, 409, status);
  }
  const stored = await server.prisma.room.findUnique({ where: { id: room.id } });
  assert.equal(stored.status, 'RENTED');

  // Các trường khác vẫn sửa được
  const ok = await api.put(`/api/rooms/${room.id}`, { description: 'Mới sơn lại', status: 'RENTED' }, { token: landlordToken });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.room.description, 'Mới sơn lại');
});

test('phòng trống không tự gán thành Đã thuê bằng tay', async () => {
  const room = await factory.room();
  const res = await api.put(`/api/rooms/${room.id}`, { status: 'RENTED' }, { token: landlordToken });
  assert.equal(res.status, 400);
  const created = await api.post(
    '/api/rooms',
    { roomCode: 'RENTED-TAY', floor: 1, area: 20, basePrice: 2000000, status: 'RENTED' },
    { token: landlordToken }
  );
  assert.equal(created.status, 400);
});

test('phòng trống chuyển được giữa Còn trống, Bảo trì, Ngừng sử dụng', async () => {
  const room = await factory.room();
  for (const status of ['MAINTENANCE', 'INACTIVE', 'VACANT']) {
    const res = await api.put(`/api/rooms/${room.id}`, { status }, { token: landlordToken });
    assert.equal(res.status, 200, status);
    assert.equal(res.body.room.status, status);
  }
});
