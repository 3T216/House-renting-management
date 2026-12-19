import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../test-support/app.js';
import { makeFactories, period } from '../test-support/factories.js';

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

const compose = (body, token = landlordToken) => api.post('/api/notifications', body, { token });

test('thông báo chủ trọ tự soạn hiện trong danh sách đã gửi, mới nhất trước, kèm người nhận', async () => {
  const tenant = await factory.tenant();
  const toAll = await compose({ title: 'Cắt điện sáng mai', content: 'Từ 8h đến 11h.' });
  const toOne = await compose({ title: 'Nhắc đóng tiền rác', content: 'Vui lòng đóng sớm.', type: 'ALERT', receiverId: tenant.id });
  assert.equal(toAll.status, 201);
  assert.equal(toOne.status, 201);

  const res = await api.get('/api/notifications/sent', { token: landlordToken });
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body));
  assert.deepEqual(
    res.body.map((n) => n.id),
    [toOne.body.notification.id, toAll.body.notification.id],
    'mới nhất đứng trước'
  );

  const [one, all] = res.body;
  assert.equal(one.receiverId, tenant.id);
  assert.deepEqual(one.receiver, { id: tenant.id, fullName: tenant.fullName, email: tenant.email });
  assert.equal(one.type, 'ALERT');
  assert.equal(one.title, 'Nhắc đóng tiền rác');
  assert.equal(all.receiverId, null);
  assert.equal(all.receiver, null, 'null là gửi cả khu');
  assert.equal(all.type, 'ANNOUNCEMENT');
  assert.equal(all.content, 'Từ 8h đến 11h.');
  assert.ok(all.createdAt);
  assert.equal('password' in one.receiver, false, 'không lộ mật khẩu của người nhận');
});

test('thông báo hệ thống tự sinh không lẫn vào danh sách đã gửi', async () => {
  const { room, tenant, contract } = await factory.rented();
  const { month, year } = period(0);
  await factory.reading({ room, month, year });
  const manual = await compose({ title: 'Họp cư dân', content: 'Tối thứ bảy.' });

  // Việc của chủ trọ làm hệ thống tự gửi cho khách: lập hóa đơn, sửa hóa đơn, thu tiền mặt, gia hạn
  const made = await api.post('/api/invoices/generate', { roomId: room.id, month, year }, { token: landlordToken });
  assert.equal(made.status, 201);
  assert.equal((await api.put(`/api/invoices/${made.body.invoice.id}/collect-cash`, {}, { token: landlordToken })).status, 200);
  const renewed = await api.put(
    `/api/contracts/${contract.id}/renew`,
    { endDate: new Date(Date.now() + 700 * 24 * 3600 * 1000).toISOString().slice(0, 10) },
    { token: landlordToken }
  );
  assert.equal(renewed.status, 200);
  // Việc của khách làm hệ thống tự báo chủ trọ
  const tenantToken = await server.login(tenant.email);
  const other = await factory.invoice({ contract, ...period(-1) });
  assert.equal((await api.post(`/api/invoices/${other.id}/submit-payment`, {}, { token: tenantToken })).status, 200);

  const systemCount = await server.prisma.notification.count({ where: { senderId: landlord.id, source: 'SYSTEM' } });
  assert.ok(systemCount >= 3, `cần có thông báo hệ thống do chủ trọ gây ra để phép thử có nghĩa, thấy ${systemCount}`);
  const received = await server.prisma.notification.count({ where: { receiverId: landlord.id, source: 'SYSTEM' } });
  assert.ok(received >= 1, 'thông báo khách gửi cho chủ trọ cũng là hệ thống');

  const res = await api.get('/api/notifications/sent', { token: landlordToken });
  assert.equal(res.status, 200);
  assert.ok(res.body.length >= 1);
  assert.ok(res.body.every((n) => n.source === 'MANUAL'));
  assert.ok(res.body.some((n) => n.id === manual.body.notification.id));
  assert.ok(!res.body.some((n) => /Hóa đơn tiền nhà|Đã nhận tiền mặt|gia hạn|xác nhận nộp tiền/i.test(n.title)));
});

test('mỗi chủ trọ chỉ thấy thông báo do chính mình soạn', async () => {
  const second = await factory.landlord();
  const secondToken = await server.login(second.email);
  const mine = await compose({ title: 'Của chủ trọ thứ nhất', content: 'a' });
  const theirs = await compose({ title: 'Của chủ trọ thứ hai', content: 'b' }, secondToken);

  const first = (await api.get('/api/notifications/sent', { token: landlordToken })).body.map((n) => n.id);
  const other = (await api.get('/api/notifications/sent', { token: secondToken })).body.map((n) => n.id);
  assert.ok(first.includes(mine.body.notification.id) && !first.includes(theirs.body.notification.id));
  assert.ok(other.includes(theirs.body.notification.id) && !other.includes(mine.body.notification.id));
});

test('giới hạn số dòng: mặc định 20, tối đa 100, dưới 1 là lỗi', async () => {
  const lone = await factory.landlord();
  await server.prisma.notification.createMany({
    data: Array.from({ length: 25 }, (_, i) => ({
      senderId: lone.id, receiverId: null, title: `Thông báo ${i}`, content: 'Nội dung', source: 'MANUAL',
    })),
  });
  const asLone = { token: await server.login(lone.email) };

  const defaults = await api.get('/api/notifications/sent', asLone);
  assert.equal(defaults.status, 200);
  assert.equal(defaults.body.length, 20);
  assert.equal((await api.get('/api/notifications/sent?limit=5', asLone)).body.length, 5);
  assert.equal((await api.get('/api/notifications/sent?limit=100', asLone)).body.length, 25);
  assert.equal((await api.get('/api/notifications/sent?limit=0', asLone)).status, 400);
  assert.equal((await api.get('/api/notifications/sent?limit=101', asLone)).status, 400);
});

test('khách thuê và người chưa đăng nhập không xem được danh sách đã gửi', async () => {
  const tenant = await factory.tenant();
  const token = await server.login(tenant.email);
  assert.equal((await api.get('/api/notifications/sent', { token })).status, 403);
  assert.equal((await api.get('/api/notifications/sent')).status, 401);
});

test('đường /sent không bị nhầm với đường thông báo khác, hộp thư vẫn hoạt động', async () => {
  const tenant = await factory.tenant();
  const tenantToken = await server.login(tenant.email);
  const sent = await compose({ title: 'Gửi riêng cho một khách', content: 'Nội dung', receiverId: tenant.id });
  assert.equal(sent.status, 201);

  const inbox = await api.get('/api/notifications', { token: tenantToken });
  assert.equal(inbox.status, 200);
  assert.ok(inbox.body.notifications.some((n) => n.id === sent.body.notification.id));
  // Chủ trọ không thấy thông báo mình soạn trong hộp thư của mình, chỉ thấy ở danh sách đã gửi
  const own = await api.get('/api/notifications', { token: landlordToken });
  assert.ok(!own.body.notifications.some((n) => n.id === sent.body.notification.id));
});

test('thông báo soạn tay lưu nguồn MANUAL, thông báo hệ thống lưu SYSTEM', async () => {
  const manual = await compose({ title: 'Soạn tay', content: 'x' });
  assert.equal(manual.body.notification.source, 'MANUAL');
  const { tenant } = await factory.rented();
  const created = await server.prisma.notification.create({
    data: { senderId: landlord.id, receiverId: tenant.id, title: 'Tự sinh', content: 'x' },
  });
  assert.equal(created.source, 'SYSTEM', 'mặc định của cột là SYSTEM');
});
