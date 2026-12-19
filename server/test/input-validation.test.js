import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../test-support/app.js';
import { makeFactories } from '../test-support/factories.js';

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

test('mã trong đường dẫn là chữ thì trả 400 chứ không phải 500', async () => {
  for (const url of ['/api/rooms/abc', '/api/invoices/abc', '/api/contracts/abc', '/api/utilities/latest/abc']) {
    const res = await api.get(url, { token: landlordToken });
    assert.equal(res.status, 400, url);
    assert.ok(res.body.message, url);
  }
});

test('mã không tồn tại trả 404', async () => {
  for (const url of ['/api/rooms/999999', '/api/invoices/999999']) {
    const res = await api.get(url, { token: landlordToken });
    assert.equal(res.status, 404, url);
  }
  const room = await api.put('/api/rooms/999999', { description: 'x' }, { token: landlordToken });
  assert.equal(room.status, 404);
  const del = await api.del('/api/rooms/999999', { token: landlordToken });
  assert.equal(del.status, 404);
});

test('lập hóa đơn với dữ liệu sai trả 400', async () => {
  const bodies = [
    { roomId: 'abc', month: 1, year: 2026 },
    { roomId: 1, month: 'mười', year: 2026 },
    { roomId: 1, month: 13, year: 2026 },
    {},
  ];
  for (const body of bodies) {
    const res = await api.post('/api/invoices/generate', body, { token: landlordToken });
    assert.equal(res.status, 400, JSON.stringify(body));
  }
});

test('ghi điện nước với chữ thay số trả 400', async () => {
  const res = await api.post(
    '/api/utilities/record',
    { roomId: 1, month: 1, year: 2026, electricityOld: 'abc', electricityNew: 'xyz', waterOld: 0, waterNew: 1 },
    { token: landlordToken }
  );
  assert.equal(res.status, 400);
});

test('tạo phòng kiểm tra dữ liệu và trùng mã trả 409', async () => {
  const bad = await api.post('/api/rooms', { roomCode: 'PX', floor: 'a', area: -5, basePrice: 0 }, { token: landlordToken });
  assert.equal(bad.status, 400);
  const body = { roomCode: 'PHONG-MOI', floor: 2, area: 22.5, basePrice: 3200000 };
  const ok = await api.post('/api/rooms', body, { token: landlordToken });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.room.status, 'VACANT');
  const dup = await api.post('/api/rooms', body, { token: landlordToken });
  assert.equal(dup.status, 409);
});

test('JSON hỏng trả 400, đường dẫn không có trả 404 dạng JSON', async () => {
  const broken = await api.raw('POST', '/api/auth/login', {
    headers: { 'Content-Type': 'application/json' },
    form: '{"email": ',
  });
  assert.equal(broken.status, 400);
  assert.ok(broken.body.message);

  const missing = await api.get('/api/khong-co-duong-nay', { token: landlordToken });
  assert.equal(missing.status, 404);
  assert.ok(missing.body.message);
});

test('mọi lỗi đều có dạng { message } bằng tiếng Việt', async () => {
  const res = await api.post('/api/auth/login', {});
  assert.equal(res.status, 400);
  assert.equal(typeof res.body.message, 'string');
  assert.ok(res.body.message.length > 5);
});
