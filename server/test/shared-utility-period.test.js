import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../test-support/app.js';
import { makeFactories, period } from '../test-support/factories.js';

// Khách cũ có hóa đơn tháng M rồi trả phòng, khách mới vào cùng tháng M: lượng điện nước
// của cả tháng chỉ được tính một lần.
const CARRY_NOTE = 'Điện nước tháng này đã tính ở hợp đồng trước của phòng';

let server;
let factory;
let api;
let landlordToken;
let invoices;
let pdf;

before(async () => {
  server = await startTestServer();
  api = server.api;
  factory = makeFactories(server.prisma);
  landlordToken = await server.login((await factory.landlord()).email);
  invoices = await import('../src/services/invoices.js');
  pdf = await import('../src/services/pdf.js');
});
after(() => server.close());

const pad = (n) => String(n).padStart(2, '0');

// Khách mới vào ngày 20: tiền phòng 3.200.000 đ chia theo số ngày ở, cộng internet 100.000 đ và rác 30.000 đ
const NEW_RENT = 3200000;
const newTenantTotal = ({ month, year }) => {
  const total = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return Math.round((NEW_RENT * (total - 19)) / total / 1000) * 1000 + 130000;
};

// Dựng đúng tình huống: khách A có hóa đơn tháng M (đã thu tiền mặt), thanh lý hợp đồng,
// khách B ký hợp đồng mới ngay trong tháng M. Đi hết bằng API thật.
async function moveOutThenMoveIn({ month, year } = period(-1)) {
  const room = await factory.room();
  const tenantA = await factory.tenant();
  const contractA = await factory.contract({ room, tenant: tenantA });
  await factory.reading({ room, month, year, electricityOld: 100, electricityNew: 150, waterOld: 10, waterNew: 15 });

  const first = await api.post('/api/invoices/generate', { roomId: room.id, month, year }, { token: landlordToken });
  assert.equal(first.status, 201);
  const invoiceA = first.body.invoice;
  assert.equal((await api.put(`/api/invoices/${invoiceA.id}/collect-cash`, {}, { token: landlordToken })).status, 200);
  assert.equal((await api.put(`/api/contracts/${contractA.id}/terminate`, {}, { token: landlordToken })).status, 200);

  const tenantB = await factory.tenant();
  const created = await api.post(
    '/api/contracts',
    {
      roomId: room.id,
      tenantId: tenantB.id,
      startDate: `${year}-${pad(month)}-20`,
      endDate: `${year + 1}-${pad(month)}-20`,
      depositAmount: 3000000,
      monthlyRent: 3200000,
    },
    { token: landlordToken }
  );
  assert.equal(created.status, 201);
  return { room, tenantA, tenantB, contractA, contractB: created.body.contract, invoiceA, month, year };
}

test('khách mới vào cùng tháng: hóa đơn của khách mới không tính lại điện nước của tháng', async () => {
  const ctx = await moveOutThenMoveIn();
  assert.equal(ctx.invoiceA.electricityUsage, 50);
  assert.equal(ctx.invoiceA.electricityCharge, 175000);
  assert.equal(ctx.invoiceA.waterCharge, 125000);

  const res = await api.post('/api/invoices/generate', { roomId: ctx.room.id, month: ctx.month, year: ctx.year }, { token: landlordToken });
  assert.equal(res.status, 201);
  const invoice = res.body.invoice;
  assert.equal(invoice.contractId, ctx.contractB.id);
  assert.equal(invoice.electricityUsage, 0);
  assert.equal(invoice.waterUsage, 0);
  assert.equal(invoice.electricityCharge, 0);
  assert.equal(invoice.waterCharge, 0);
  assert.equal(invoice.totalAmount, newTenantTotal(ctx), 'chỉ còn tiền phòng, internet và rác');
  assert.equal(invoice.note, CARRY_NOTE);

  const keptA = await server.prisma.invoice.findUnique({ where: { id: ctx.invoiceA.id } });
  assert.equal(keptA.electricityCharge, 175000, 'hóa đơn của khách cũ giữ nguyên');
});

test('ghi chú tự thêm nối vào sau ghi chú chủ trọ nhập', async () => {
  const ctx = await moveOutThenMoveIn();
  const res = await api.post(
    '/api/invoices/generate',
    { roomId: ctx.room.id, month: ctx.month, year: ctx.year, note: 'Giảm giá tuần đầu' },
    { token: landlordToken }
  );
  assert.equal(res.status, 201);
  assert.equal(res.body.invoice.note, `Giảm giá tuần đầu. ${CARRY_NOTE}`);
  assert.equal(res.body.invoice.electricityCharge, 0);
});

test('lập hàng loạt cũng không tính lại điện nước cho khách mới', async () => {
  const ctx = await moveOutThenMoveIn();
  const res = await api.post('/api/invoices/generate-bulk', { month: ctx.month, year: ctx.year }, { token: landlordToken });
  assert.equal(res.status, 201);
  const row = res.body.created.find((r) => r.roomId === ctx.room.id);
  assert.ok(row, 'phòng của khách mới được lập hóa đơn');
  const stored = await server.prisma.invoice.findUnique({ where: { id: row.id } });
  assert.equal(stored.contractId, ctx.contractB.id);
  assert.equal(stored.electricityUsage, 0);
  assert.equal(stored.waterUsage, 0);
  assert.equal(stored.totalAmount, newTenantTotal(ctx));
  assert.equal(stored.note, CARRY_NOTE);
});

test('lập lại hóa đơn đã hủy của khách mới vẫn không tính điện nước khi hóa đơn khách cũ còn hiệu lực', async () => {
  const ctx = await moveOutThenMoveIn();
  const body = { roomId: ctx.room.id, month: ctx.month, year: ctx.year };
  const first = await api.post('/api/invoices/generate', body, { token: landlordToken });
  assert.equal(first.status, 201);
  assert.equal((await api.put(`/api/invoices/${first.body.invoice.id}/cancel`, {}, { token: landlordToken })).status, 200);

  const again = await api.post('/api/invoices/generate', body, { token: landlordToken });
  assert.equal(again.status, 201);
  assert.equal(again.body.invoice.id, first.body.invoice.id, 'dùng lại chính dòng đã hủy');
  assert.equal(again.body.invoice.electricityUsage, 0);
  assert.equal(again.body.invoice.waterCharge, 0);
  assert.equal(again.body.invoice.note, CARRY_NOTE);
  assert.equal(again.body.invoice.totalAmount, newTenantTotal(ctx));
});

test('hóa đơn của khách cũ bị hủy trước thì khách mới mới là người trả điện nước của tháng', async () => {
  const ctx = await moveOutThenMoveIn();
  // Hóa đơn khách cũ đã bị hủy (dữ liệu dựng thẳng: qua API thì hóa đơn đã thu không hủy được)
  await server.prisma.invoice.update({ where: { id: ctx.invoiceA.id }, data: { status: 'CANCELLED' } });

  const res = await api.post('/api/invoices/generate', { roomId: ctx.room.id, month: ctx.month, year: ctx.year }, { token: landlordToken });
  assert.equal(res.status, 201);
  assert.equal(res.body.invoice.electricityUsage, 50);
  assert.equal(res.body.invoice.electricityCharge, 175000);
  assert.equal(res.body.invoice.waterCharge, 125000);
  assert.equal(res.body.invoice.note, null);
});

test('hóa đơn khách cũ đã thu hoặc cấn trừ cọc thì không hủy được nữa, nên điện nước không bị mất', async () => {
  const ctx = await moveOutThenMoveIn();
  const made = await api.post('/api/invoices/generate', { roomId: ctx.room.id, month: ctx.month, year: ctx.year }, { token: landlordToken });
  assert.equal(made.status, 201);

  const res = await api.put(`/api/invoices/${ctx.invoiceA.id}/cancel`, {}, { token: landlordToken });
  assert.equal(res.status, 409);
  assert.equal((await server.prisma.invoice.findUnique({ where: { id: ctx.invoiceA.id } })).status, 'PAID');
});

test('khách cũ còn nợ hóa đơn tháng đó mà khách mới đã được lập hóa đơn không điện nước: chặn hủy, hủy hóa đơn mới trước thì được', async () => {
  const { month, year } = period(-1);
  const room = await factory.room();
  const tenantA = await factory.tenant();
  const contractA = await factory.contract({ room, tenant: tenantA, status: 'TERMINATED', terminatedAt: new Date() });
  await server.prisma.room.update({ where: { id: room.id }, data: { status: 'VACANT' } });
  const reading = await factory.reading({ room, month, year, electricityOld: 100, electricityNew: 150, waterOld: 10, waterNew: 15 });
  const invoiceA = await factory.invoice({
    contract: contractA, month, year, status: 'OVERDUE', totalAmount: 3430000, electricityUsage: 50, waterUsage: 5, electricityCharge: 175000, waterCharge: 125000,
  });

  const tenantB = await factory.tenant();
  const created = await api.post(
    '/api/contracts',
    { roomId: room.id, tenantId: tenantB.id, startDate: `${year}-${pad(month)}-20`, endDate: `${year + 1}-${pad(month)}-20`, depositAmount: 0, monthlyRent: 3200000 },
    { token: landlordToken }
  );
  assert.equal(created.status, 201);
  const invoiceB = (
    await api.post('/api/invoices/generate', { roomId: room.id, month, year }, { token: landlordToken })
  ).body.invoice;
  assert.equal(invoiceB.electricityUsage, 0);
  assert.ok(reading.electricityNew > reading.electricityOld);

  const blocked = await api.put(`/api/invoices/${invoiceA.id}/cancel`, {}, { token: landlordToken });
  assert.equal(blocked.status, 409);
  assert.match(blocked.body.message, /hóa đơn/);
  assert.notEqual((await server.prisma.invoice.findUnique({ where: { id: invoiceA.id } })).status, 'CANCELLED');

  assert.equal((await api.put(`/api/invoices/${invoiceB.id}/cancel`, {}, { token: landlordToken })).status, 200);
  assert.equal((await api.put(`/api/invoices/${invoiceA.id}/cancel`, {}, { token: landlordToken })).status, 200);

  const reissued = await api.post('/api/invoices/generate', { roomId: room.id, month, year }, { token: landlordToken });
  assert.equal(reissued.status, 201);
  assert.equal(reissued.body.invoice.electricityCharge, 175000, 'không còn hóa đơn nào giữ điện nước nên khách mới trả');
  assert.equal(reissued.body.invoice.note, null);
});

test('tháng kế tiếp vẫn tính điện nước bình thường theo số mới của tháng trước', async () => {
  const ctx = await moveOutThenMoveIn(period(-1));
  await api.post('/api/invoices/generate', { roomId: ctx.room.id, month: ctx.month, year: ctx.year }, { token: landlordToken });

  const next = period(0);
  const reading = await api.post(
    '/api/utilities/record',
    { roomId: ctx.room.id, month: next.month, year: next.year, electricityNew: 180, waterNew: 18 },
    { token: landlordToken }
  );
  assert.equal(reading.status, 201);
  assert.equal(reading.body.reading.electricityOld, 150);

  const res = await api.post('/api/invoices/generate', { roomId: ctx.room.id, month: next.month, year: next.year }, { token: landlordToken });
  assert.equal(res.status, 201);
  assert.equal(res.body.invoice.electricityUsage, 30);
  assert.equal(res.body.invoice.waterUsage, 3);
  assert.equal(res.body.invoice.electricityCharge, 105000);
  assert.equal(res.body.invoice.waterCharge, 75000);
  assert.equal(res.body.invoice.note, null);
});

test('trạng thái điện nước theo tháng: khách mới chưa có hóa đơn dù khách cũ đã có', async () => {
  const ctx = await moveOutThenMoveIn();
  const rowOf = async () => {
    const res = await api.get(`/api/utilities/status?month=${ctx.month}&year=${ctx.year}`, { token: landlordToken });
    assert.equal(res.status, 200);
    return res.body.find((r) => r.roomId === ctx.room.id);
  };

  const before = await rowOf();
  assert.equal(before.contractId, ctx.contractB.id);
  assert.equal(before.hasReading, true);
  assert.equal(before.hasInvoice, false, 'hóa đơn tháng này là của hợp đồng cũ, hợp đồng hiện tại chưa có');

  await api.post('/api/invoices/generate', { roomId: ctx.room.id, month: ctx.month, year: ctx.year }, { token: landlordToken });
  assert.equal((await rowOf()).hasInvoice, true);
});

test('chi tiết hóa đơn báo điện nước đã tính ở hợp đồng trước; hóa đơn bình thường thì không', async () => {
  const ctx = await moveOutThenMoveIn();
  const made = await api.post('/api/invoices/generate', { roomId: ctx.room.id, month: ctx.month, year: ctx.year }, { token: landlordToken });
  const carried = await api.get(`/api/invoices/${made.body.invoice.id}`, { token: landlordToken });
  assert.equal(carried.status, 200);
  assert.equal(carried.body.usageCarried, true);

  const normal = await api.get(`/api/invoices/${ctx.invoiceA.id}`, { token: landlordToken });
  assert.equal(normal.body.usageCarried, false);

  // Khách mới cũng thấy hóa đơn của mình với cờ này
  const tenantToken = await server.login(ctx.tenantB.email);
  const own = await api.get(`/api/invoices/${made.body.invoice.id}`, { token: tenantToken });
  assert.equal(own.status, 200);
  assert.equal(own.body.usageCarried, true);
});

test('PDF của hóa đơn không tính điện nước ghi rõ lý do, không để dòng "0 kWh" kèm chỉ số cũ mới gây hiểu nhầm', async () => {
  const ctx = await moveOutThenMoveIn();
  const made = await api.post('/api/invoices/generate', { roomId: ctx.room.id, month: ctx.month, year: ctx.year }, { token: landlordToken });
  const invoice = await server.prisma.invoice.findUnique({ where: { id: made.body.invoice.id } });
  const reading = await server.prisma.utilityReading.findUnique({
    where: { roomId_month_year: { roomId: ctx.room.id, month: ctx.month, year: ctx.year } },
  });

  const lines = pdf.invoiceLines(invoice, reading);
  const byLabel = Object.fromEntries(lines.map((l) => [l.label, l]));
  assert.match(byLabel['Tiền điện'].detail, /Đã tính ở hợp đồng trước của phòng/);
  assert.match(byLabel['Tiền nước'].detail, /Đã tính ở hợp đồng trước của phòng/);
  assert.equal(byLabel['Tiền điện'].amount, 0);
  assert.doesNotMatch(byLabel['Tiền điện'].detail, /kWh/);
  assert.equal(byLabel['Phí khác'].detail, '', 'ghi chú tự thêm đã hiện ở dòng điện nước, không lặp lại ở Phí khác');

  // Hóa đơn của khách cũ vẫn hiện chỉ số như trước
  const keptA = await server.prisma.invoice.findUnique({ where: { id: ctx.invoiceA.id } });
  const normal = pdf.invoiceLines(keptA, reading);
  assert.match(normal.find((l) => l.label === 'Tiền điện').detail, /50 kWh/);

  const tenantToken = await server.login(ctx.tenantB.email);
  const res = await api.get(`/api/invoices/${invoice.id}/pdf`, { token: tenantToken });
  assert.equal(res.status, 200);
  assert.equal(res.buffer.subarray(0, 5).toString('ascii'), '%PDF-');
});

test('nhận diện điện nước đã chuyển sang hợp đồng trước: chỉ khi số tiêu thụ bằng 0 mà công tơ có chạy', () => {
  const reading = { electricityOld: 100, electricityNew: 150, waterOld: 10, waterNew: 15 };
  assert.equal(invoices.isUsageCarried({ electricityUsage: 0, waterUsage: 0 }, reading), true);
  assert.equal(invoices.isUsageCarried({ electricityUsage: 50, waterUsage: 5 }, reading), false);
  assert.equal(invoices.isUsageCarried({ electricityUsage: 0, waterUsage: 5 }, reading), false);
  // Công tơ không chạy thật: dùng 0 là đúng, không phải chuyển đi
  assert.equal(
    invoices.isUsageCarried({ electricityUsage: 0, waterUsage: 0 }, { electricityOld: 100, electricityNew: 100, waterOld: 10, waterNew: 10 }),
    false
  );
  assert.equal(invoices.isUsageCarried({ electricityUsage: 0, waterUsage: 0 }, null), false);
});
