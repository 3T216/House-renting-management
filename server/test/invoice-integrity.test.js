import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../test-support/app.js';
import { makeFactories, period, daysFromNow } from '../test-support/factories.js';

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

test('hóa đơn đã thanh toán không nộp lại được và giữ nguyên trạng thái', async () => {
  const { tenant, contract } = await factory.rented();
  const { month, year } = period(-1);
  const invoice = await factory.invoice({ contract, month, year, status: 'PAID', paidAt: new Date(), paymentMethod: 'CASH' });
  const token = await server.login(tenant.email);

  const res = await api.post(`/api/invoices/${invoice.id}/submit-payment`, {}, { token });
  assert.equal(res.status, 409);
  const after = await server.prisma.invoice.findUnique({ where: { id: invoice.id } });
  assert.equal(after.status, 'PAID');
});

test('hóa đơn đang chờ duyệt không nộp thêm lần nữa', async () => {
  const { tenant, contract } = await factory.rented();
  const { month, year } = period(-1);
  const invoice = await factory.invoice({ contract, month, year, status: 'PENDING_APPROVAL' });
  const token = await server.login(tenant.email);
  const res = await api.post(`/api/invoices/${invoice.id}/submit-payment`, {}, { token });
  assert.equal(res.status, 409);
});

test('nộp bill không kèm ảnh thì không có ảnh biên lai, link gửi lên bị bỏ qua', async () => {
  const { tenant, contract } = await factory.rented();
  const { month, year } = period(-1);
  const invoice = await factory.invoice({ contract, month, year });
  const token = await server.login(tenant.email);

  const res = await api.post(
    `/api/invoices/${invoice.id}/submit-payment`,
    { paymentProofUrl: 'https://images.unsplash.com/photo-1554224155-6726b3ff858f' },
    { token }
  );
  assert.equal(res.status, 200);
  const stored = await server.prisma.invoice.findUnique({ where: { id: invoice.id } });
  assert.equal(stored.status, 'PENDING_APPROVAL');
  assert.equal(stored.paymentProofUrl, null);
});

test('khách không nộp bill thay hóa đơn của người khác', async () => {
  const mine = await factory.rented();
  const other = await factory.rented();
  const { month, year } = period(-1);
  const invoice = await factory.invoice({ contract: other.contract, month, year });
  const token = await server.login(mine.tenant.email);
  const res = await api.post(`/api/invoices/${invoice.id}/submit-payment`, {}, { token });
  assert.equal(res.status, 403);
});

test('bấm lập hóa đơn 3 lần cùng lúc chỉ ra đúng một hóa đơn', async () => {
  const { room, contract } = await factory.rented();
  const { month, year } = period(0);
  await factory.reading({ room, month, year });

  const body = { roomId: room.id, month, year };
  const results = await Promise.all([1, 2, 3].map(() => api.post('/api/invoices/generate', body, { token: landlordToken })));
  const statuses = results.map((r) => r.status).sort();
  assert.deepEqual(statuses, [201, 409, 409]);
  const count = await server.prisma.invoice.count({ where: { contractId: contract.id, month, year } });
  assert.equal(count, 1);
});

test('lập hóa đơn lần hai cho cùng tháng trả 409', async () => {
  const { room } = await factory.rented();
  const { month, year } = period(0);
  await factory.reading({ room, month, year });
  const body = { roomId: room.id, month, year };
  assert.equal((await api.post('/api/invoices/generate', body, { token: landlordToken })).status, 201);
  assert.equal((await api.post('/api/invoices/generate', body, { token: landlordToken })).status, 409);
});

test('không xóa được phòng đã có lịch sử, hóa đơn cũ còn nguyên', async () => {
  const room = await factory.room();
  const tenant = await factory.tenant();
  const contract = await factory.contract({ room, tenant, status: 'TERMINATED' });
  const { month, year } = period(-2);
  const invoice = await factory.invoice({ contract, month, year, status: 'UNPAID', totalAmount: 1500000 });
  await server.prisma.room.update({ where: { id: room.id }, data: { status: 'VACANT' } });

  const res = await api.del(`/api/rooms/${room.id}`, { token: landlordToken });
  assert.equal(res.status, 409);
  assert.match(res.body.message, /Ngừng sử dụng/);
  assert.ok(await server.prisma.invoice.findUnique({ where: { id: invoice.id } }));
  assert.ok(await server.prisma.contract.findUnique({ where: { id: contract.id } }));
  assert.ok(await server.prisma.room.findUnique({ where: { id: room.id } }));
});

test('phòng chưa có lịch sử xóa được', async () => {
  const room = await factory.room();
  const res = await api.del(`/api/rooms/${room.id}`, { token: landlordToken });
  assert.equal(res.status, 200);
  assert.equal(await server.prisma.room.findUnique({ where: { id: room.id } }), null);
});

test('hóa đơn quá hạn tự chuyển sang Quá hạn, hóa đơn hạn hôm nay thì chưa', async () => {
  const { contract } = await factory.rented();
  const p1 = period(-3);
  const p2 = period(-2);
  const late = await factory.invoice({ contract, ...p1, dueDate: daysFromNow(-3) });
  const dueToday = await factory.invoice({ contract, ...p2, dueDate: new Date() });
  const future = await factory.invoice({ contract, ...period(-1), dueDate: daysFromNow(5) });

  const res = await api.get('/api/invoices', { token: landlordToken });
  assert.equal(res.status, 200);
  const byId = Object.fromEntries(res.body.map((i) => [i.id, i.status]));
  assert.equal(byId[late.id], 'OVERDUE');
  assert.equal(byId[dueToday.id], 'UNPAID');
  assert.equal(byId[future.id], 'UNPAID');

  const detail = await api.get(`/api/invoices/${late.id}`, { token: landlordToken });
  assert.equal(detail.body.status, 'OVERDUE');
});

test('hóa đơn đã trả hoặc chờ duyệt không bị đổi thành Quá hạn dù quá hạn nộp', async () => {
  const { contract } = await factory.rented();
  const paid = await factory.invoice({ contract, ...period(-3), status: 'PAID', dueDate: daysFromNow(-30), paidAt: new Date() });
  const pending = await factory.invoice({ contract, ...period(-2), status: 'PENDING_APPROVAL', dueDate: daysFromNow(-30) });
  const res = await api.get('/api/invoices', { token: landlordToken });
  const byId = Object.fromEntries(res.body.map((i) => [i.id, i.status]));
  assert.equal(byId[paid.id], 'PAID');
  assert.equal(byId[pending.id], 'PENDING_APPROVAL');
});

test('thống kê tổng quan cũng đồng bộ trạng thái quá hạn trước khi đếm', async () => {
  const { contract } = await factory.rented();
  const invoice = await factory.invoice({ contract, ...period(-4), dueDate: daysFromNow(-10) });
  const res = await api.get('/api/stats/dashboard', { token: landlordToken });
  assert.equal(res.status, 200);
  const stored = await server.prisma.invoice.findUnique({ where: { id: invoice.id } });
  assert.equal(stored.status, 'OVERDUE');
});

test('lập hóa đơn nhận phí khác để trống mà không lỗi 500', async () => {
  const { room } = await factory.rented();
  const { month, year } = period(0);
  await factory.reading({ room, month, year });
  const res = await api.post(
    '/api/invoices/generate',
    { roomId: room.id, month, year, otherCharge: '', internetCharge: '' },
    { token: landlordToken }
  );
  assert.equal(res.status, 201);
  assert.equal(res.body.invoice.otherCharge, 0);
});
