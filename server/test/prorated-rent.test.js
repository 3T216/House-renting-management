import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../test-support/app.js';
import { makeFactories, period } from '../test-support/factories.js';

// Khách vào giữa tháng chỉ trả tiền phòng cho số ngày đã ở; ở không trọn tháng vì lý do khác
// thì chủ trọ nhập số ngày.
let server;
let factory;
let api;
let token;
let billing;
let dates;
let pdf;

before(async () => {
  server = await startTestServer();
  api = server.api;
  factory = makeFactories(server.prisma);
  token = await server.login((await factory.landlord()).email);
  billing = await import('../src/services/billing.js');
  dates = await import('../src/lib/dates.js');
  pdf = await import('../src/services/pdf.js');
});
after(() => server.close());

const { month, year } = period(-1);
const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
const day = (d) => new Date(Date.UTC(year, month - 1, d));

async function roomStartingOn(startDate, monthlyRent = 3000000) {
  const rented = await factory.rented({}, { startDate, monthlyRent });
  await factory.reading({ room: rented.room, month, year });
  return rented;
}
const generate = (room, extra = {}) => api.post('/api/invoices/generate', { roomId: room.id, month, year, ...extra }, { token });

test('tiền phòng theo ngày làm tròn tới nghìn đồng, đủ tháng thì giữ nguyên tiền thuê', () => {
  assert.equal(billing.proratedRent(3500000, 13, 31), 1468000); // 1.467.741,9
  assert.equal(billing.proratedRent(3000000, 15, 30), 1500000);
  assert.equal(billing.proratedRent(3333333, 31, 31), 3333333);
  assert.throws(() => billing.proratedRent(3000000, 0, 30), RangeError);
  assert.throws(() => billing.proratedRent(3000000, 31, 30), RangeError);
});

test('số ngày ở tính cả ngày vào, đúng ở tháng 2 và năm nhuận', () => {
  const start = (s) => ({ startDate: new Date(`${s}T00:00:00.000Z`) });
  assert.equal(dates.stayedDaysInMonth(start('2027-01-19'), 1, 2027), 13);
  assert.equal(dates.stayedDaysInMonth(start('2027-01-31'), 1, 2027), 1);
  assert.equal(dates.stayedDaysInMonth(start('2027-01-01'), 1, 2027), 31);
  assert.equal(dates.stayedDaysInMonth(start('2026-05-10'), 2, 2027), 28);
  assert.equal(dates.stayedDaysInMonth(start('2028-02-29'), 2, 2028), 1);
});

test('khách vào giữa tháng: hóa đơn tháng đầu chỉ tính số ngày đã ở và lưu lại số ngày', async () => {
  const { room } = await roomStartingOn(day(11));
  const days = daysInMonth - 10;
  const expected = Math.round((3000000 * days) / daysInMonth / 1000) * 1000;

  const status = await api.get(`/api/utilities/status?month=${month}&year=${year}`, { token });
  const row = status.body.find((r) => r.roomId === room.id);
  assert.deepEqual([row.monthlyRent, row.stayedDays, row.daysInMonth], [3000000, days, daysInMonth]);

  const res = await generate(room);
  assert.equal(res.status, 201);
  assert.equal(res.body.invoice.roomCharge, expected);
  assert.equal(res.body.invoice.stayedDays, days);

  const line = pdf.invoiceLines(res.body.invoice, null)[0];
  assert.equal(line.detail, `Ở ${days}/${daysInMonth} ngày`);
});

test('vào đúng ngày 1 hoặc đã ở từ trước: tính đủ tháng, không ghi số ngày', async () => {
  for (const startDate of [day(1), new Date(Date.UTC(year, month - 4, 15))]) {
    const { room } = await roomStartingOn(startDate);
    const res = await generate(room);
    assert.equal(res.body.invoice.roomCharge, 3000000);
    assert.equal(res.body.invoice.stayedDays, null);
  }
});

test('chủ trọ nhập số ngày ở (khách sắp trả phòng giữa tháng)', async () => {
  const { room } = await roomStartingOn(new Date(Date.UTC(year, month - 4, 15)));
  const res = await generate(room, { stayedDays: 10 });
  assert.equal(res.body.invoice.roomCharge, Math.round((3000000 * 10) / daysInMonth / 1000) * 1000);
  assert.equal(res.body.invoice.stayedDays, 10);
});

test('tiền phòng nhập tay được ưu tiên, không ghi số ngày', async () => {
  const { room } = await roomStartingOn(day(11));
  const res = await generate(room, { roomCharge: 1234000, stayedDays: 5 });
  assert.equal(res.body.invoice.roomCharge, 1234000);
  assert.equal(res.body.invoice.stayedDays, null);
});

test('số ngày ở vượt số ngày của tháng, bằng 0 hoặc lẻ thì báo lỗi dễ hiểu', async () => {
  const { room } = await roomStartingOn(day(11));
  for (const stayedDays of [0, 32, 2.5]) {
    const res = await generate(room, { stayedDays });
    assert.equal(res.status, 400);
    assert.match(res.body.message, /Số ngày ở/);
  }
  const feb = await factory.rented({}, { startDate: new Date(Date.UTC(2026, 0, 1)) });
  await factory.reading({ room: feb.room, month: 2, year: 2026 });
  const tooMany = await api.post('/api/invoices/generate', { roomId: feb.room.id, month: 2, year: 2026, stayedDays: 30 }, { token });
  assert.equal(tooMany.status, 400);
  assert.match(tooMany.body.message, /28 ngày/);
});

test('lập hàng loạt cũng tính theo ngày; hủy rồi lập lại với số ngày khác thì ghi đè', async () => {
  const { room, contract } = await roomStartingOn(day(11));
  const bulk = await api.post('/api/invoices/generate-bulk', { month, year }, { token });
  assert.ok(bulk.body.created.some((i) => i.roomId === room.id));
  const first = await server.prisma.invoice.findFirst({ where: { contractId: contract.id } });
  assert.equal(first.stayedDays, daysInMonth - 10);

  await api.put(`/api/invoices/${first.id}/cancel`, {}, { token });
  const again = await generate(room, { roomCharge: 3000000 });
  assert.equal(again.body.invoice.id, first.id);
  assert.equal(again.body.invoice.stayedDays, null);
  assert.equal(again.body.invoice.roomCharge, 3000000);
});
