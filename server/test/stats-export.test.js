import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../test-support/app.js';
import { makeFactories, period, daysFromNow } from '../test-support/factories.js';
import { readZipEntries } from '../test-support/zip.js';

let server;
let factory;
let api;
let landlordToken;
let current;

before(async () => {
  server = await startTestServer();
  api = server.api;
  factory = makeFactories(server.prisma);
  landlordToken = await server.login((await factory.landlord()).email);
  current = period(0);
});
after(() => server.close());

const monthDate = (year, month, day) => new Date(Date.UTC(year, month - 1, day));

test('bảng điều khiển trên dữ liệu rỗng: toàn số 0, không lỗi chia cho 0', async () => {
  const res = await api.get('/api/stats/dashboard', { token: landlordToken });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.period, current);
  assert.deepEqual(res.body.rooms, { total: 0, rented: 0, vacant: 0, maintenance: 0, inactive: 0, occupancyRate: 0 });
  assert.equal(res.body.finance.totalInvoicedThisMonth, 0);
  assert.equal(res.body.finance.totalOutstandingDebt, 0);
  assert.deepEqual(res.body.finance.expensesByCategory, {});
  assert.deepEqual(res.body.alerts, { pendingApprovalsCount: 0, pendingFeedbacksCount: 0, overdueInvoicesCount: 0 });
  assert.deepEqual(res.body.roomsMissingReadings, []);
  assert.deepEqual(res.body.expiringContracts, []);
});

test('bảng điều khiển: đếm phòng, tiền thu, nợ, chi phí, cảnh báo, hợp đồng sắp hết hạn, phòng thiếu điện nước', async () => {
  // Phòng: 2 đang thuê, 1 trống, 1 bảo trì, 1 ngừng sử dụng (không tính vào tổng)
  const rentedA = await factory.rented({ roomCode: 'D-A' }, { endDate: daysFromNow(20) });
  const rentedB = await factory.rented({ roomCode: 'D-B' }, { startDate: daysFromNow(-400), endDate: daysFromNow(-3), status: 'EXPIRED' });
  await factory.room({ roomCode: 'D-V' });
  await factory.room({ roomCode: 'D-M', status: 'MAINTENANCE' });
  await factory.room({ roomCode: 'D-I', status: 'INACTIVE' });
  const far = await factory.rented({ roomCode: 'D-FAR' }, { endDate: daysFromNow(200) });

  // Hóa đơn kỳ hiện tại của A: đã trả 4tr; của B: chưa trả 3tr; của far: chờ duyệt 1tr; một hóa đơn hủy 9tr
  await factory.invoice({ contract: rentedA.contract, ...current, status: 'PAID', totalAmount: 4000000 });
  await factory.invoice({ contract: rentedB.contract, ...current, status: 'UNPAID', totalAmount: 3000000 });
  await factory.invoice({ contract: far.contract, ...current, status: 'PENDING_APPROVAL', totalAmount: 1000000 });
  const cancelled = await factory.rented({ roomCode: 'D-C' });
  await factory.invoice({ contract: cancelled.contract, ...current, status: 'CANCELLED', totalAmount: 9000000 });
  // Nợ quá hạn của kỳ cũ cũng tính vào công nợ nhưng không vào số hóa đơn kỳ này
  await factory.invoice({ contract: rentedA.contract, ...period(-2), status: 'OVERDUE', totalAmount: 2000000, dueDate: daysFromNow(-40) });

  await factory.reading({ room: rentedA.room, ...current });
  const feedbackTenant = await factory.tenant();
  await server.prisma.feedback.create({ data: { roomId: far.room.id, userId: feedbackTenant.id, title: 'Hỏng đèn', content: 'x', category: 'REPAIR', status: 'PENDING' } });

  const now = new Date();
  const lastMonth = period(-1);
  await server.prisma.expense.createMany({
    data: [
      { title: 'Sửa ống nước', amount: 500000, category: 'REPAIR', spentAt: now },
      { title: 'Thuế', amount: 300000, category: 'TAX', spentAt: now },
      { title: 'Tháng trước', amount: 700000, category: 'REPAIR', spentAt: monthDate(lastMonth.year, lastMonth.month, 15) },
    ],
  });

  const res = await api.get('/api/stats/dashboard', { token: landlordToken });
  assert.equal(res.status, 200);
  const body = res.body;

  assert.equal(body.rooms.total, 6, 'không tính phòng ngừng sử dụng');
  assert.equal(body.rooms.rented, 4);
  assert.equal(body.rooms.vacant, 1);
  assert.equal(body.rooms.maintenance, 1);
  assert.equal(body.rooms.inactive, 1);
  assert.equal(body.rooms.occupancyRate, 67);

  assert.equal(body.finance.totalInvoicedThisMonth, 8000000, 'bỏ hóa đơn đã hủy và kỳ khác');
  assert.equal(body.finance.totalCollectedThisMonth, 4000000);
  assert.equal(body.finance.totalOutstandingDebt, 6000000, 'chưa trả 3tr + chờ duyệt 1tr + quá hạn 2tr');
  assert.equal(body.finance.totalExpensesThisMonth, 800000);
  assert.equal(body.finance.profitThisMonth, 3200000);
  assert.deepEqual(body.finance.expensesByCategory, { REPAIR: 500000, TAX: 300000 });

  assert.equal(body.alerts.pendingApprovalsCount, 1);
  assert.equal(body.alerts.overdueInvoicesCount, 1);
  assert.equal(body.alerts.pendingFeedbacksCount, 1);

  const missing = body.roomsMissingReadings.map((r) => r.roomCode);
  assert.ok(!missing.includes('D-A'), 'đã ghi điện nước');
  assert.ok(missing.includes('D-B') && missing.includes('D-FAR'));

  const expiring = Object.fromEntries(body.expiringContracts.map((c) => [c.roomCode, c]));
  assert.equal(expiring['D-A'].daysLeft, 20);
  assert.ok(expiring['D-B'].daysLeft <= -2, 'đã quá hạn mà khách vẫn ở vẫn được nhắc');
  assert.equal(expiring['D-B'].status, 'EXPIRED');
  assert.equal(expiring['D-FAR'], undefined);
  assert.deepEqual(body.expiringContracts.map((c) => c.daysLeft), [...body.expiringContracts.map((c) => c.daysLeft)].sort((a, b) => a - b));
});

test('bảng điều khiển theo kỳ chọn: tháng trước thấy chi phí tháng trước, tháng/năm hỏng bị từ chối', async () => {
  const last = period(-1);
  const res = await api.get(`/api/stats/dashboard?month=${last.month}&year=${last.year}`, { token: landlordToken });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.period, last);
  assert.equal(res.body.finance.totalExpensesThisMonth, 700000);
  assert.equal(res.body.finance.totalCollectedThisMonth, 0);

  for (const query of ['month=13', 'month=0', 'month=abc', 'year=abc', 'year=1900']) {
    assert.equal((await api.get(`/api/stats/dashboard?${query}`, { token: landlordToken })).status, 400, query);
  }
});

test('doanh thu theo năm: 12 tháng, tiền thu tính theo kỳ hóa đơn, bỏ hóa đơn hủy, chi phí theo giờ Việt Nam', async () => {
  const year = 2030;
  const ctx = await factory.rented();
  const inv = (month, status, total, room = 3000000) =>
    factory.invoice({ contract: ctx.contract, month, year, status, totalAmount: total, roomCharge: room });
  await inv(1, 'PAID', 4000000);
  await inv(2, 'PAID', 3500000, 3000000);
  await inv(3, 'UNPAID', 3200000);
  await inv(4, 'OVERDUE', 3300000);
  await inv(5, 'PENDING_APPROVAL', 3400000);
  await inv(6, 'CANCELLED', 9876543);

  await server.prisma.expense.createMany({
    data: [
      { title: 'T1', amount: 100000, category: 'OTHER', spentAt: monthDate(year, 1, 10) },
      // 00:30 ngày 1/2 giờ Việt Nam: tính vào tháng 2
      { title: 'Ranh giới tháng 1/2', amount: 200000, category: 'OTHER', spentAt: new Date(Date.UTC(year, 0, 31, 17, 30)) },
      // 00:30 ngày 1/1/2031 giờ Việt Nam: thuộc năm sau
      { title: 'Ranh giới năm', amount: 999000, category: 'OTHER', spentAt: new Date(Date.UTC(year, 11, 31, 17, 30)) },
    ],
  });

  const res = await api.get(`/api/stats/revenue?year=${year}`, { token: landlordToken });
  assert.equal(res.status, 200);
  assert.equal(res.body.length, 12);
  assert.deepEqual(res.body.map((m) => m.month), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  const [jan, feb, mar, apr, may, jun, jul] = res.body;
  assert.equal(jan.label, 'T1/2030');
  assert.equal(jan.totalRevenue, 4000000);
  assert.equal(jan.roomRevenue, 3000000);
  assert.equal(jan.utilityRevenue, 1000000);
  assert.equal(jan.expense, 100000);
  assert.equal(jan.profit, 3900000);
  assert.equal(feb.totalRevenue, 3500000);
  assert.equal(feb.expense, 200000);
  assert.equal(mar.totalRevenue, 0);
  assert.equal(mar.unpaidAmount, 3200000);
  assert.equal(apr.unpaidAmount, 3300000);
  assert.equal(may.unpaidAmount, 3400000);
  assert.equal(jun.unpaidAmount + jun.totalRevenue, 0, 'hóa đơn hủy không có trong số liệu');
  assert.deepEqual({ ...jul, label: undefined }, { ...jul, label: undefined, roomRevenue: 0, utilityRevenue: 0, totalRevenue: 0, unpaidAmount: 0, expense: 0, profit: 0 });
  assert.equal(res.body.reduce((total, m) => total + m.expense, 0), 300000, 'khoản chi của năm sau không lọt vào');

  const noYear = await api.get('/api/stats/revenue', { token: landlordToken });
  assert.equal(noYear.status, 200);
  assert.equal(noYear.body[0].year, current.year);
  assert.equal((await api.get('/api/stats/revenue?year=abc', { token: landlordToken })).status, 400);
});

test('xuất Excel: đúng loại tệp, tên tệp, ba trang tính và số liệu bên trong khớp với doanh thu', async () => {
  const year = 2030;
  const res = await api.get(`/api/stats/export?year=${year}`, { token: landlordToken });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  assert.match(res.headers.get('content-disposition'), new RegExp(`attachment; filename="bao-cao-doanh-thu-${year}\\.xlsx"`));
  assert.equal(res.buffer.subarray(0, 2).toString('ascii'), 'PK');

  const entries = readZipEntries(res.buffer);
  const names = Object.keys(entries);
  assert.ok(names.includes('[Content_Types].xml'));
  assert.equal(names.filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).length, 3);
  const everything = Object.values(entries).map((b) => b.toString('utf8')).join('\n');

  // Đối chứng dương: chuỗi và số mà ta biết chắc đã đưa vào dữ liệu
  for (const expected of ['Tiền phòng đã thu', 'Cả năm', 'Ranh giới tháng 1/2', 'Tháng 1']) {
    assert.ok(everything.includes(expected), `thiếu "${expected}" trong tệp Excel`);
  }
  assert.ok(everything.includes('<v>4000000</v>'), 'tổng thu tháng 1');
  assert.ok(everything.includes('<v>3500000</v>'), 'tổng thu tháng 2');
  assert.equal(everything.includes('9876543'), false, 'hóa đơn đã hủy không được xuất');
  assert.ok(everything.includes('Chưa thanh toán') || everything.includes('Quá hạn'), 'trạng thái hóa đơn bằng tiếng Việt');

  const empty = await api.get('/api/stats/export?year=2001', { token: landlordToken });
  assert.equal(empty.status, 200);
  assert.ok(empty.buffer.length > 1000);
  assert.equal((await api.get('/api/stats/export?year=abc', { token: landlordToken })).status, 400);
});

test('thống kê chỉ dành cho chủ trọ', async () => {
  const tenant = await factory.tenant();
  const token = await server.login(tenant.email);
  for (const url of ['/api/stats/dashboard', '/api/stats/revenue', '/api/stats/export']) {
    assert.equal((await api.get(url, { token })).status, 403, url);
    assert.equal((await api.get(url)).status, 401, url);
  }
});
