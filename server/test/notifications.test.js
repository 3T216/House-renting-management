import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../test-support/app.js';
import { makeFactories } from '../test-support/factories.js';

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

const notify = (data) =>
  server.prisma.notification.create({ data: { senderId: landlord.id, title: 'Tiêu đề', content: 'Nội dung', ...data } });

test('thông báo chung: một khách đọc thì người khác vẫn chưa đọc', async () => {
  const a = await factory.tenant();
  const b = await factory.tenant();
  const tokenA = await server.login(a.email);
  const tokenB = await server.login(b.email);
  const broadcast = await notify({ title: 'Cắt nước chiều nay', receiverId: null });

  const unreadFor = async (token) => {
    const res = await api.get('/api/notifications', { token });
    assert.equal(res.status, 200);
    return { count: res.body.unreadCount, item: res.body.notifications.find((n) => n.id === broadcast.id) };
  };

  assert.equal((await unreadFor(tokenA)).item.isRead, false);
  assert.equal((await unreadFor(tokenB)).item.isRead, false);

  const read = await api.put(`/api/notifications/${broadcast.id}/read`, {}, { token: tokenA });
  assert.equal(read.status, 200);

  assert.equal((await unreadFor(tokenA)).item.isRead, true);
  assert.equal((await unreadFor(tokenB)).item.isRead, false);
  assert.equal((await unreadFor(tokenB)).count, 1);
  assert.equal((await unreadFor(tokenA)).count, 0);
});

test('đánh dấu đã đọc hai lần không lỗi', async () => {
  const a = await factory.tenant();
  const token = await server.login(a.email);
  const n = await notify({ receiverId: a.id });
  assert.equal((await api.put(`/api/notifications/${n.id}/read`, {}, { token })).status, 200);
  assert.equal((await api.put(`/api/notifications/${n.id}/read`, {}, { token })).status, 200);
});

test('không đánh dấu được thông báo riêng của người khác', async () => {
  const a = await factory.tenant();
  const b = await factory.tenant();
  const tokenA = await server.login(a.email);
  const tokenB = await server.login(b.email);
  const privateForB = await notify({ receiverId: b.id });

  const res = await api.put(`/api/notifications/${privateForB.id}/read`, {}, { token: tokenA });
  assert.equal(res.status, 404);

  const list = await api.get('/api/notifications', { token: tokenB });
  assert.equal(list.body.notifications.find((n) => n.id === privateForB.id).isRead, false);
  const listA = await api.get('/api/notifications', { token: tokenA });
  assert.equal(listA.body.notifications.some((n) => n.id === privateForB.id), false);
});

test('đọc tất cả chỉ ảnh hưởng người bấm', async () => {
  const a = await factory.tenant();
  const b = await factory.tenant();
  const tokenA = await server.login(a.email);
  const tokenB = await server.login(b.email);
  await notify({ receiverId: null });
  await notify({ receiverId: a.id });
  await notify({ receiverId: b.id });

  const res = await api.put('/api/notifications/read-all', {}, { token: tokenA });
  assert.equal(res.status, 200);

  const afterA = await api.get('/api/notifications', { token: tokenA });
  const afterB = await api.get('/api/notifications', { token: tokenB });
  assert.equal(afterA.body.unreadCount, 0);
  assert.ok(afterA.body.notifications.every((n) => n.isRead));
  assert.ok(afterB.body.unreadCount >= 2);
});

test('số chưa đọc đếm đủ cả khi nhiều hơn số thông báo hiển thị', async () => {
  const a = await factory.tenant();
  const token = await server.login(a.email);
  for (let i = 0; i < 25; i += 1) await notify({ receiverId: a.id, title: `Thông báo ${i}` });
  const res = await api.get('/api/notifications', { token });
  assert.equal(res.body.notifications.length, 20);
  // Số chưa đọc đếm trên toàn bộ, không chỉ 20 thông báo đang hiển thị (còn cả thông báo chung của các test trước)
  const shownUnread = res.body.notifications.filter((n) => !n.isRead).length;
  assert.equal(shownUnread, 20);
  assert.ok(res.body.unreadCount >= 25);
});

test('chủ trọ đăng thông báo cho cả khu hoặc cho một người, có kiểm tra đầu vào', async () => {
  const a = await factory.tenant();
  const tokenA = await server.login(a.email);

  const empty = await api.post('/api/notifications', { title: '', content: '' }, { token: landlordToken });
  assert.equal(empty.status, 400);
  const ghost = await api.post('/api/notifications', { title: 'T', content: 'C', receiverId: 999999 }, { token: landlordToken });
  assert.equal(ghost.status, 404);
  const badType = await api.post('/api/notifications', { title: 'T', content: 'C', type: 'LUNG_TUNG' }, { token: landlordToken });
  assert.equal(badType.status, 400);

  const all = await api.post('/api/notifications', { title: 'Cho cả khu', content: 'Họp tổ dân phố' }, { token: landlordToken });
  assert.equal(all.status, 201);
  const one = await api.post('/api/notifications', { title: 'Riêng bạn', content: 'Nhắc đóng tiền', receiverId: a.id, type: 'ALERT' }, { token: landlordToken });
  assert.equal(one.status, 201);

  const list = await api.get('/api/notifications', { token: tokenA });
  const titles = list.body.notifications.map((n) => n.title);
  assert.ok(titles.includes('Cho cả khu'));
  assert.ok(titles.includes('Riêng bạn'));
});
