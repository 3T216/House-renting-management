import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../test-support/app.js';
import { makeFactories, period, daysFromNow } from '../test-support/factories.js';

// Tình huống kết hợp nhiều quy tắc nghiệp vụ, đi bằng API thật từ đầu tới cuối.
let server;
let factory;
let api;
let landlordToken;

before(async () => {
  server = await startTestServer();
  api = server.api;
  factory = makeFactories(server.prisma);
  landlordToken = await server.login((await factory.landlord()).email);
});
after(() => server.close());

const pad = (n) => String(n).padStart(2, '0');
const isoDay = (date) => date.toISOString().slice(0, 10);
const firstOfPeriod = ({ month, year }) => `${year}-${pad(month)}-01`;

const asLandlord = { get token() { return landlordToken; } };
const createContract = (body) => api.post('/api/contracts', { depositAmount: 5000000, monthlyRent: 3000000, ...body }, asLandlord);
const recordFirstReading = (room, { month, year }, extra = {}) =>
  api.post('/api/utilities/record', { roomId: room.id, month, year, electricityOld: 100, electricityNew: 150, waterOld: 10, waterNew: 15, ...extra }, asLandlord);
const contractRow = (id) => server.prisma.contract.findUnique({ where: { id } });
const roomRow = (id) => server.prisma.room.findUnique({ where: { id } });
const invoiceRow = (id) => server.prisma.invoice.findUnique({ where: { id } });

test('một khách thuê hai phòng: thấy cả hai, nợ cộng dồn, trả một phòng không đụng phòng còn lại', async () => {
  const now = period(0);
  const [room1, room2] = [await factory.room(), await factory.room()];
  const tenant = await factory.tenant();
  const tenantToken = await server.login(tenant.email);
  const start = isoDay(daysFromNow(-100));
  const end = isoDay(daysFromNow(260));

  const c1 = await createContract({ roomId: room1.id, tenantId: tenant.id, startDate: start, endDate: end });
  const c2 = await createContract({ roomId: room2.id, tenantId: tenant.id, startDate: start, endDate: end });
  assert.equal(c1.status, 201);
  assert.equal(c2.status, 201, 'một khách đứng tên được nhiều hợp đồng ở các phòng khác nhau');
  for (const room of [room1, room2]) assert.equal((await recordFirstReading(room, now)).status, 201);

  const bulk = await api.post('/api/invoices/generate-bulk', now, asLandlord);
  const mine = bulk.body.created.filter((row) => [room1.id, room2.id].includes(row.roomId));
  assert.equal(mine.length, 2);
  const inv1 = mine.find((row) => row.roomId === room1.id);
  const inv2 = mine.find((row) => row.roomId === room2.id);
  assert.equal(inv1.totalAmount, 3430000);

  // Khách thấy cả hai phòng, cả hai hợp đồng, cả hai hóa đơn
  const rooms = await api.get('/api/rooms', { token: tenantToken });
  assert.deepEqual(rooms.body.map((r) => r.id).sort(), [room1.id, room2.id].sort());
  const contracts = await api.get('/api/contracts', { token: tenantToken });
  assert.equal(contracts.body.length, 2);
  const invoices = await api.get('/api/invoices', { token: tenantToken });
  assert.deepEqual(invoices.body.map((i) => i.id).sort(), [inv1.id, inv2.id].sort());

  // Chủ trọ thấy một khách có hai hợp đồng đang ở và nợ của cả hai
  const listed = await api.get(`/api/tenants?q=${encodeURIComponent(tenant.email)}`, asLandlord);
  assert.equal(listed.body.length, 1);
  assert.equal(listed.body[0].activeContracts.length, 2);
  assert.equal(listed.body[0].outstandingDebt, 3430000 * 2);

  // Quyết toán phòng 2 khi hóa đơn phòng 1 còn nợ: chỉ dùng hóa đơn và cọc của phòng 2
  const preview = await api.get(`/api/contracts/${c2.body.contract.id}/settlement`, asLandlord);
  assert.equal(preview.body.debt, 3430000, 'không cộng nợ của phòng 1');
  assert.equal(preview.body.deposit, 5000000);
  assert.equal(preview.body.refund, 1570000);
  const ended = await api.put(`/api/contracts/${c2.body.contract.id}/terminate`, {}, asLandlord);
  assert.equal(ended.status, 200);
  assert.equal(ended.body.settlement.settledInvoices, 1);
  assert.equal((await invoiceRow(inv1.id)).status, 'UNPAID', 'hóa đơn phòng 1 vẫn còn nợ, không bị cấn trừ vào cọc phòng 2');
  assert.equal((await api.get(`/api/tenants/${tenant.id}`, asLandlord)).body.outstandingDebt, 3430000);

  // Trả tiền phòng 1: nộp bill rồi chủ trọ duyệt
  assert.equal((await api.post(`/api/invoices/${inv1.id}/submit-payment`, {}, { token: tenantToken })).status, 200);
  assert.equal((await api.put(`/api/invoices/${inv1.id}/verify-payment`, {}, asLandlord)).status, 200);

  assert.equal((await invoiceRow(inv2.id)).paymentMethod, 'DEPOSIT');
  assert.equal((await invoiceRow(inv1.id)).paymentMethod, 'QR', 'hóa đơn phòng 1 giữ nguyên, không bị cấn trừ nhầm');
  const kept = await contractRow(c1.body.contract.id);
  assert.equal(kept.status, 'ACTIVE');
  assert.equal(kept.depositRefund, null);
  assert.equal((await roomRow(room1.id)).status, 'RENTED');
  assert.equal((await roomRow(room2.id)).status, 'VACANT');

  // Khách còn phòng 1, hết quyền với phòng 2
  const after = await api.get('/api/rooms', { token: tenantToken });
  assert.deepEqual(after.body.map((r) => r.id), [room1.id]);
  assert.equal((await api.get(`/api/rooms/${room2.id}`, { token: tenantToken })).status, 403);
  assert.equal((await api.get(`/api/utilities/latest/${room2.id}`, { token: tenantToken })).status, 403);
  const feedback = { title: 'Hỏng vòi nước', content: 'Vòi rỉ nước.' };
  assert.equal((await api.post('/api/feedbacks', { roomId: room2.id, ...feedback }, { token: tenantToken })).status, 403);
  assert.equal((await api.post('/api/feedbacks', { roomId: room1.id, ...feedback }, { token: tenantToken })).status, 201);

  const relisted = await api.get(`/api/tenants?q=${encodeURIComponent(tenant.email)}`, asLandlord);
  assert.equal(relisted.body[0].activeContracts.length, 1);
  assert.equal(relisted.body[0].outstandingDebt, 0);
  const history = await api.get(`/api/tenants/${tenant.id}`, asLandlord);
  assert.deepEqual(history.body.contracts.map((c) => c.status).sort(), ['ACTIVE', 'TERMINATED']);
});

test('hợp đồng hết hạn: không lập được hóa đơn cho tháng sau ngày kết thúc, gia hạn xong lập được với tiền thuê mới', async () => {
  const now = period(0);
  const lastDayOfPrevious = new Date(Date.UTC(now.year, now.month - 1, 0));
  const room = await factory.room();
  const tenant = await factory.tenant();
  const tenantToken = await server.login(tenant.email);
  const created = await createContract({
    roomId: room.id, tenantId: tenant.id, startDate: isoDay(daysFromNow(-300)), endDate: isoDay(lastDayOfPrevious),
  });
  assert.equal(created.status, 201);
  const contractId = created.body.contract.id;
  assert.equal((await recordFirstReading(room, now)).status, 201);

  // Hết hạn tự động nhưng khách vẫn ở, vẫn thấy phòng
  const listed = await api.get(`/api/contracts?status=EXPIRED&roomId=${room.id}`, asLandlord);
  assert.equal(listed.body.length, 1);
  assert.equal((await roomRow(room.id)).status, 'RENTED');
  assert.equal((await api.get(`/api/rooms/${room.id}`, { token: tenantToken })).status, 200);
  const dashboard = await api.get('/api/stats/dashboard', asLandlord);
  const warned = dashboard.body.expiringContracts.find((c) => c.id === contractId);
  assert.ok(warned && warned.daysLeft < 0 && warned.status === 'EXPIRED', 'hợp đồng quá hạn hiện trong cảnh báo');

  // Tháng này nằm sau ngày kết thúc nên chưa lập được
  const blocked = await api.post('/api/invoices/generate', { roomId: room.id, ...now }, asLandlord);
  assert.equal(blocked.status, 409);
  assert.match(blocked.body.message, /không có hiệu lực/);
  const bulk = await api.post('/api/invoices/generate-bulk', now, asLandlord);
  assert.ok(bulk.body.skipped.some((s) => s.roomCode === room.roomCode && /không có hiệu lực/.test(s.reason)));
  assert.equal(await server.prisma.invoice.count({ where: { contractId } }), 0);

  // Gia hạn với ngày đã qua hoặc không sau ngày cũ bị từ chối, hợp đồng giữ nguyên
  const past = await api.put(`/api/contracts/${contractId}/renew`, { endDate: isoDay(daysFromNow(-2)) }, asLandlord);
  assert.equal(past.status, 400);
  const notLater = await api.put(`/api/contracts/${contractId}/renew`, { endDate: isoDay(lastDayOfPrevious) }, asLandlord);
  assert.equal(notLater.status, 400);
  assert.equal((await contractRow(contractId)).status, 'EXPIRED');

  const renewed = await api.put(`/api/contracts/${contractId}/renew`, { endDate: isoDay(daysFromNow(200)), monthlyRent: 3400000 }, asLandlord);
  assert.equal(renewed.status, 200);
  assert.equal(renewed.body.contract.status, 'ACTIVE');

  const issued = await api.post('/api/invoices/generate', { roomId: room.id, ...now }, asLandlord);
  assert.equal(issued.status, 201);
  assert.equal(issued.body.invoice.roomCharge, 3400000, 'tiền thuê mới áp dụng cho hóa đơn lập sau gia hạn');
  assert.equal(issued.body.invoice.totalAmount, 3400000 + 175000 + 125000 + 100000 + 30000);
});

const DEFAULT_RATES = { electricityRate: 3500, waterRate: 25000, internetRate: 100000, trashRate: 30000 };

test('hủy hóa đơn rồi lập lại sau khi đổi đơn giá và sửa số: hóa đơn lập lại theo giá và số mới, hóa đơn khác giữ giá cũ', async (t) => {
  // Cài đặt dùng chung cả tệp: trả về đơn giá ban đầu để các test sau tính tiền như thường
  t.after(() => api.put('/api/settings', DEFAULT_RATES, asLandlord));
  const now = period(0);
  const earlier = period(-1);
  const room = await factory.room();
  const tenant = await factory.tenant();
  const tenantToken = await server.login(tenant.email);
  const created = await createContract({ roomId: room.id, tenantId: tenant.id, startDate: isoDay(daysFromNow(-200)), endDate: isoDay(daysFromNow(160)) });
  assert.equal(created.status, 201);

  // Tháng trước lập ở giá cũ, rồi tháng này
  assert.equal((await recordFirstReading(room, earlier)).status, 201);
  const old = await api.post('/api/invoices/generate', { roomId: room.id, ...earlier }, asLandlord);
  assert.equal(old.status, 201);
  assert.equal((await api.put(`/api/invoices/${old.body.invoice.id}/collect-cash`, {}, asLandlord)).status, 200);
  assert.equal((await api.post('/api/utilities/record', { roomId: room.id, ...now, electricityNew: 190, waterNew: 20 }, asLandlord)).status, 201);
  const first = await api.post('/api/invoices/generate', { roomId: room.id, ...now }, asLandlord);
  assert.equal(first.status, 201);
  const id = first.body.invoice.id;
  assert.equal(first.body.invoice.electricityUsage, 40);
  assert.equal(first.body.invoice.electricityRate, 3500);

  // Khách nộp bill, chủ trọ thấy sai: từ chối rồi hủy hóa đơn
  assert.equal((await api.put(`/api/invoices/${id}/cancel`, {}, asLandlord)).status, 200);
  assert.equal((await api.get(`/api/invoices/${id}`, { token: tenantToken })).status, 404, 'hóa đơn đã hủy khách không thấy');

  // Đổi đơn giá và sửa lại số mới (kỳ mới nhất, đã hủy hóa đơn nên mở khóa)
  const saved = await api.put('/api/settings', { electricityRate: 4000, waterRate: 30000, internetRate: 120000, trashRate: 35000 }, asLandlord);
  assert.equal(saved.status, 200);
  const fixed = await api.post('/api/utilities/record', { roomId: room.id, ...now, electricityNew: 200, waterNew: 22 }, asLandlord);
  assert.equal(fixed.status, 200);

  const again = await api.post('/api/invoices/generate', { roomId: room.id, ...now, otherCharge: 50000, note: 'Phí sửa vòi' }, asLandlord);
  assert.equal(again.status, 201);
  const reissued = again.body.invoice;
  assert.equal(reissued.id, id, 'dùng lại chính dòng đã hủy');
  assert.equal(reissued.status, 'UNPAID');
  assert.equal(reissued.electricityUsage, 50);
  assert.equal(reissued.waterUsage, 7);
  assert.equal(reissued.electricityRate, 4000);
  assert.equal(reissued.waterRate, 30000);
  assert.equal(reissued.electricityCharge, 200000);
  assert.equal(reissued.waterCharge, 210000);
  assert.equal(reissued.internetCharge, 120000);
  assert.equal(reissued.trashCharge, 35000);
  assert.equal(reissued.totalAmount, 3000000 + 200000 + 210000 + 120000 + 35000 + 50000);
  assert.equal(reissued.note, 'Phí sửa vòi');

  const detail = await api.get(`/api/invoices/${id}`, { token: tenantToken });
  assert.equal(detail.status, 200, 'lập lại xong khách thấy lại hóa đơn');
  assert.equal(detail.body.rates.electricityRate, 4000);
  assert.equal(detail.body.utilityReading.electricityNew, 200);

  // Hóa đơn tháng trước giữ nguyên giá đã chụp
  const kept = await invoiceRow(old.body.invoice.id);
  assert.equal(kept.electricityRate, 3500);
  assert.equal(kept.totalAmount, 3000000 + 175000 + 125000 + 100000 + 30000);

  // Hủy lần nữa, đổi giá về lại rồi lập lại: lần nào cũng theo giá hiện hành, không dính phí khác cũ
  assert.equal((await api.put(`/api/invoices/${id}/cancel`, {}, asLandlord)).status, 200);
  await api.put('/api/settings', { electricityRate: 3000, internetRate: 90000 }, asLandlord);
  const third = await api.post('/api/invoices/generate', { roomId: room.id, ...now }, asLandlord);
  assert.equal(third.status, 201);
  assert.equal(third.body.invoice.electricityRate, 3000);
  assert.equal(third.body.invoice.electricityCharge, 150000);
  assert.equal(third.body.invoice.internetCharge, 90000);
  assert.equal(third.body.invoice.otherCharge, 0);
  assert.equal(third.body.invoice.note, null);
  assert.equal(await server.prisma.invoice.count({ where: { roomId: room.id, ...now } }), 1);

  const pdf = await api.get(`/api/invoices/${id}/pdf`, { token: tenantToken });
  assert.equal(pdf.status, 200);
});

test('trả phòng ngay trong tháng vừa vào: cọc cấn trừ hóa đơn tháng đầu, rồi khách khác vào lại phòng cùng tháng', async () => {
  const now = period(0);
  const room = await factory.room();
  const tenantA = await factory.tenant();
  const startA = firstOfPeriod(now);
  const endA = isoDay(daysFromNow(300));

  const a = await createContract({ roomId: room.id, tenantId: tenantA.id, startDate: startA, endDate: endA, depositAmount: 3000000 });
  assert.equal(a.status, 201);
  assert.equal((await recordFirstReading(room, now)).status, 201);
  const invoiceA = (await api.post('/api/invoices/generate', { roomId: room.id, ...now }, asLandlord)).body.invoice;
  assert.equal(invoiceA.totalAmount, 3430000);

  // Cọc 3.000.000 không đủ trừ 3.430.000: phải thu thêm 430.000 mới kết thúc được
  const preview = await api.get(`/api/contracts/${a.body.contract.id}/settlement`, asLandlord);
  assert.equal(preview.body.shortfall, 430000);
  assert.equal(preview.body.refund, 0);
  const blocked = await api.put(`/api/contracts/${a.body.contract.id}/terminate`, {}, asLandlord);
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.shortfall, 430000);
  assert.equal((await contractRow(a.body.contract.id)).status, 'ACTIVE');
  const endedA = await api.put(`/api/contracts/${a.body.contract.id}/terminate`, { collectedRemaining: true, settlementNote: 'Khách đổi ý, ở chưa tròn tháng' }, asLandlord);
  assert.equal(endedA.status, 200);
  assert.equal(endedA.body.settlement.refund, 0);
  assert.equal((await invoiceRow(invoiceA.id)).paymentMethod, 'DEPOSIT');
  assert.equal((await roomRow(room.id)).status, 'VACANT');

  // Phòng trống thì không ghi điện nước được
  const vacantReading = await api.post('/api/utilities/record', { roomId: room.id, ...now, electricityNew: 160, waterNew: 16 }, asLandlord);
  assert.equal(vacantReading.status, 409);

  // Khách C vào rồi ra ngay trong ngày, chưa có hóa đơn nào: hoàn đủ cọc
  const tenantC = await factory.tenant();
  const c = await createContract({ roomId: room.id, tenantId: tenantC.id, startDate: startA, endDate: endA, depositAmount: 3000000 });
  assert.equal(c.status, 201);
  const endedC = await api.put(`/api/contracts/${c.body.contract.id}/terminate`, {}, asLandlord);
  assert.equal(endedC.status, 200);
  assert.equal(endedC.body.settlement.refund, 3000000);
  assert.equal(endedC.body.settlement.debt, 0);
  assert.equal(endedC.body.settlement.settledInvoices, 0);
  assert.equal((await roomRow(room.id)).status, 'VACANT');

  // Khách B vào ở: điện nước tháng này đã tính ở hóa đơn của khách A, B chỉ trả tiền phòng và dịch vụ cố định
  const tenantB = await factory.tenant();
  const b = await createContract({ roomId: room.id, tenantId: tenantB.id, startDate: startA, endDate: endA, depositAmount: 3000000 });
  assert.equal(b.status, 201);
  const invoiceB = await api.post('/api/invoices/generate', { roomId: room.id, ...now }, asLandlord);
  assert.equal(invoiceB.status, 201);
  assert.equal(invoiceB.body.invoice.contractId, b.body.contract.id);
  assert.equal(invoiceB.body.invoice.electricityCharge, 0);
  assert.equal(invoiceB.body.invoice.waterCharge, 0);
  assert.equal(invoiceB.body.invoice.totalAmount, 3000000 + 100000 + 30000);
});

test('hợp đồng hết hạn còn nợ: thanh lý cấn trừ cọc, sau đó không gia hạn được; thuê lại cùng phòng thì khách chỉ thấy số điện nước từ kỳ thuê mới', async () => {
  const now = period(0);
  const oldPeriod = period(-4);
  const room = await factory.room();
  const tenant = await factory.tenant();
  const tenantToken = await server.login(tenant.email);
  const contract = await factory.contract({
    room, tenant, startDate: daysFromNow(-420), endDate: daysFromNow(-10), status: 'EXPIRED', depositAmount: 3000000,
  });
  await factory.reading({ room, ...oldPeriod, electricityOld: 10, electricityNew: 60 });
  const overdue = await factory.invoice({ contract, ...period(-3), status: 'OVERDUE', totalAmount: 1000000, dueDate: daysFromNow(-60) });
  const unpaid = await factory.invoice({ contract, ...period(-2), status: 'UNPAID', totalAmount: 1500000, dueDate: daysFromNow(-20) });
  const paid = await factory.invoice({ contract, ...oldPeriod, status: 'PAID', totalAmount: 900000, paidAt: new Date(), paymentMethod: 'CASH' });

  const ended = await api.put(`/api/contracts/${contract.id}/terminate`, { settlementNote: 'Hết hạn, khách không ở nữa' }, asLandlord);
  assert.equal(ended.status, 200);
  assert.equal(ended.body.settlement.debt, 2500000);
  assert.equal(ended.body.settlement.refund, 500000);
  assert.equal(ended.body.contract.status, 'TERMINATED');
  for (const invoice of [overdue, unpaid]) {
    const row = await invoiceRow(invoice.id);
    assert.equal(row.status, 'PAID');
    assert.equal(row.paymentMethod, 'DEPOSIT');
  }
  assert.equal((await invoiceRow(paid.id)).paymentMethod, 'CASH', 'hóa đơn đã trả bằng tiền mặt giữ nguyên');

  // Hợp đồng đã kết thúc không còn sửa được gì
  assert.equal((await api.put(`/api/contracts/${contract.id}/renew`, { endDate: isoDay(daysFromNow(300)) }, asLandlord)).status, 409);
  assert.equal((await api.get(`/api/contracts/${contract.id}/settlement`, asLandlord)).status, 409);
  assert.equal((await api.put(`/api/contracts/${contract.id}/occupants`, { occupants: [] }, asLandlord)).status, 409);
  assert.equal((await api.put(`/api/contracts/${contract.id}/terminate`, {}, asLandlord)).status, 409);
  assert.equal((await api.get(`/api/rooms/${room.id}`, { token: tenantToken })).status, 403);

  // Cũng khách đó thuê lại đúng phòng: hợp đồng mới, nợ cũ đã sạch, thấy phòng trở lại
  const again = await createContract({ roomId: room.id, tenantId: tenant.id, startDate: firstOfPeriod(now), endDate: isoDay(daysFromNow(330)) });
  assert.equal(again.status, 201);
  assert.notEqual(again.body.contract.id, contract.id);
  assert.equal((await api.get(`/api/rooms/${room.id}`, { token: tenantToken })).status, 200);
  assert.equal((await api.get(`/api/tenants/${tenant.id}`, asLandlord)).body.outstandingDebt, 0);

  assert.equal((await api.post('/api/utilities/record', { roomId: room.id, ...now, electricityNew: 90, waterNew: 20 }, asLandlord)).status, 201);
  const readings = await api.get(`/api/utilities?roomId=${room.id}`, { token: tenantToken });
  assert.equal(readings.status, 200);
  assert.deepEqual(
    readings.body.map((r) => `${r.month}/${r.year}`),
    [`${now.month}/${now.year}`],
    'số điện nước của kỳ thuê trước không hiện cho hợp đồng mới'
  );
});
