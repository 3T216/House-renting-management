import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../test-support/app.js';
import { makeFactories, period } from '../test-support/factories.js';

let server;
let factory;
let api;
let landlordToken;
let a; // khách A thuê phòng A
let b; // khách B thuê phòng B
let tokenA;
let tokenB;

before(async () => {
  server = await startTestServer();
  api = server.api;
  factory = makeFactories(server.prisma);

  const landlord = await factory.landlord();
  landlordToken = await server.login(landlord.email);

  a = await factory.rented({ roomCode: 'PA' });
  b = await factory.rented({ roomCode: 'PB' });
  tokenA = await server.login(a.tenant.email);
  tokenB = await server.login(b.tenant.email);

  const { month, year } = period(0);
  await factory.reading({ room: a.room, month, year });
  await factory.reading({ room: b.room, month, year, electricityOld: 900, electricityNew: 999 });
  a.invoice = await factory.invoice({ contract: a.contract, month, year });
  b.invoice = await factory.invoice({ contract: b.contract, month, year });
});
after(() => server.close());

test('khách chỉ thấy phòng mình đang thuê', async () => {
  const list = await api.get('/api/rooms', { token: tokenA });
  assert.equal(list.status, 200);
  assert.deepEqual(list.body.map((r) => r.roomCode), ['PA']);

  const own = await api.get(`/api/rooms/${a.room.id}`, { token: tokenA });
  assert.equal(own.status, 200);

  const other = await api.get(`/api/rooms/${b.room.id}`, { token: tokenA });
  assert.equal(other.status, 403);
});

test('khách không thấy CCCD, số điện thoại hay email của người khác ở bất cứ API nào', async () => {
  const secrets = [b.tenant.identityCard, b.tenant.phone, b.tenant.email];
  const urls = [
    '/api/rooms',
    `/api/rooms/${a.room.id}`,
    '/api/contracts',
    '/api/invoices',
    '/api/utilities',
    '/api/feedbacks',
    '/api/notifications',
    '/api/auth/me',
  ];
  for (const url of urls) {
    const res = await api.get(url, { token: tokenA });
    assert.equal(res.status, 200, url);
    const text = JSON.stringify(res.body);
    for (const secret of secrets) {
      assert.equal(text.includes(secret), false, `${url} làm lộ ${secret}`);
    }
  }
});

test('khách chỉ thấy điện nước của phòng mình', async () => {
  const list = await api.get('/api/utilities', { token: tokenA });
  assert.equal(list.status, 200);
  assert.ok(list.body.length > 0);
  assert.ok(list.body.every((r) => r.roomId === a.room.id));

  const filtered = await api.get(`/api/utilities?roomId=${b.room.id}`, { token: tokenA });
  assert.equal(filtered.status, 200);
  assert.deepEqual(filtered.body, []);

  const latestOwn = await api.get(`/api/utilities/latest/${a.room.id}`, { token: tokenA });
  assert.equal(latestOwn.status, 200);
  const latestOther = await api.get(`/api/utilities/latest/${b.room.id}`, { token: tokenA });
  assert.equal(latestOther.status, 403);
});

test('khách không xem được số điện nước của kỳ trước khi mình bắt đầu thuê', async () => {
  const room = await factory.room();
  const tenant = await factory.tenant();
  const before = period(-4);
  const after = period(-1);
  await factory.reading({ room, ...before, electricityOld: 0, electricityNew: 500 });
  await factory.contract({ room, tenant, startDate: new Date(Date.now() - 40 * 86400000), endDate: new Date(Date.now() + 300 * 86400000) });
  await factory.reading({ room, ...after, electricityOld: 500, electricityNew: 600 });

  const token = await server.login(tenant.email);
  const res = await api.get('/api/utilities', { token });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.map((r) => [r.month, r.year]), [[after.month, after.year]]);
});

test('khách chỉ thấy hóa đơn của hợp đồng mình', async () => {
  const list = await api.get('/api/invoices', { token: tokenA });
  assert.deepEqual(list.body.map((i) => i.id), [a.invoice.id]);

  const other = await api.get(`/api/invoices/${b.invoice.id}`, { token: tokenA });
  assert.equal(other.status, 403);
});

test('chủ trọ vẫn thấy đủ phòng, khách và hóa đơn', async () => {
  const rooms = await api.get('/api/rooms', { token: landlordToken });
  assert.ok(rooms.body.length >= 2);
  const roomB = rooms.body.find((r) => r.id === b.room.id);
  assert.equal(roomB.contracts[0].tenant.fullName, b.tenant.fullName);

  const detail = await api.get(`/api/rooms/${b.room.id}`, { token: landlordToken });
  assert.equal(detail.status, 200);
  assert.equal(detail.body.contracts[0].tenant.identityCard, b.tenant.identityCard);
});

test('phản ánh chỉ gửi được cho phòng đang thuê', async () => {
  const notMine = await api.post(
    '/api/feedbacks',
    { roomId: b.room.id, title: 'Gửi nhầm phòng', content: 'Không phải phòng của tôi' },
    { token: tokenA }
  );
  assert.equal(notMine.status, 403);

  const mine = await api.post(
    '/api/feedbacks',
    { roomId: a.room.id, title: 'Hỏng vòi nước', content: 'Vòi rửa mặt bị rỉ nước' },
    { token: tokenA }
  );
  assert.equal(mine.status, 201);

  const ghost = await api.post('/api/feedbacks', { roomId: 999999, title: 'x', content: 'y' }, { token: tokenA });
  assert.equal(ghost.status, 404);
});

test('khách đã trả phòng không còn gửi phản ánh hay xem phòng cũ', async () => {
  const { room, tenant } = await factory.rented({}, { status: 'TERMINATED' });
  await server.prisma.room.update({ where: { id: room.id }, data: { status: 'VACANT' } });
  const token = await server.login(tenant.email);
  const rooms = await api.get('/api/rooms', { token });
  assert.deepEqual(rooms.body, []);
  const feedback = await api.post('/api/feedbacks', { roomId: room.id, title: 'Cũ', content: 'Phòng cũ' }, { token });
  assert.equal(feedback.status, 403);
});

test('khách không gọi được API của chủ trọ', async () => {
  const calls = [
    ['get', '/api/stats/dashboard'],
    ['get', '/api/stats/revenue'],
    ['post', '/api/rooms', { roomCode: 'X', floor: 1, area: 10, basePrice: 1000000 }],
    ['post', '/api/contracts', {}],
    ['post', '/api/utilities/record', {}],
    ['post', '/api/invoices/generate', {}],
    ['post', '/api/notifications', { title: 'a', content: 'b' }],
  ];
  for (const [method, url, body] of calls) {
    const res = method === 'get' ? await api.get(url, { token: tokenA }) : await api.post(url, body, { token: tokenA });
    assert.equal(res.status, 403, `${method} ${url}`);
  }
});
