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
  landlordToken = await server.login((await factory.landlord()).email);
});
after(() => server.close());

const contractRow = (id) => server.prisma.contract.findUnique({ where: { id } });
const roomRow = (id) => server.prisma.room.findUnique({ where: { id } });
let invoiceMonth = 0;
// Mỗi hóa đơn của một hợp đồng cần một kỳ riêng (ràng buộc duy nhất theo hợp đồng, tháng, năm)
const addInvoice = (contract, status, totalAmount) => factory.invoice({ contract, status, totalAmount, ...period(-(invoiceMonth++ % 10)), dueDate: status === 'OVERDUE' ? daysFromNow(-9) : daysFromNow(9) });

async function withDebts({ deposit = 3000000, unpaid = 1000000, overdue = 500000, paid = 800000 } = {}) {
  invoiceMonth = 0;
  const ctx = await factory.rented({}, { depositAmount: deposit });
  if (unpaid) await addInvoice(ctx.contract, 'UNPAID', unpaid);
  if (overdue) await addInvoice(ctx.contract, 'OVERDUE', overdue);
  if (paid) await addInvoice(ctx.contract, 'PAID', paid);
  return ctx;
}

test('gia hạn đẩy ngày kết thúc ra sau, có thể đổi tiền thuê, báo cho khách', async () => {
  const ctx = await factory.rented();
  const newEnd = '2099-06-30';
  const res = await api.put(`/api/contracts/${ctx.contract.id}/renew`, { endDate: newEnd, monthlyRent: 3300000 }, { token: landlordToken });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.contract.endDate.slice(0, 10), newEnd);
  assert.equal(res.body.contract.monthlyRent, 3300000);
  assert.equal(res.body.contract.status, 'ACTIVE');

  const notes = await server.prisma.notification.findMany({ where: { receiverId: ctx.tenant.id } });
  assert.ok(notes.some((n) => n.title.includes('gia hạn')));
});

test('gia hạn hợp đồng đã Hết hạn đưa nó về Hiệu lực', async () => {
  const ctx = await factory.rented({}, { startDate: daysFromNow(-400), endDate: daysFromNow(-3), status: 'EXPIRED' });
  const res = await api.put(`/api/contracts/${ctx.contract.id}/renew`, { endDate: '2099-01-01' }, { token: landlordToken });
  assert.equal(res.status, 200);
  assert.equal(res.body.contract.status, 'ACTIVE');
  assert.equal(res.body.contract.monthlyRent, 3000000, 'không gửi tiền thuê thì giữ nguyên');
});

test('gia hạn từ chối ngày không sau ngày kết thúc cũ, ngày đã qua, hợp đồng đã thanh lý, người không phải chủ trọ', async () => {
  const ctx = await factory.rented({}, { endDate: new Date('2090-01-01T00:00:00Z') });
  const same = await api.put(`/api/contracts/${ctx.contract.id}/renew`, { endDate: '2090-01-01' }, { token: landlordToken });
  assert.equal(same.status, 400);
  const earlier = await api.put(`/api/contracts/${ctx.contract.id}/renew`, { endDate: '2089-01-01' }, { token: landlordToken });
  assert.equal(earlier.status, 400);
  const bad = await api.put(`/api/contracts/${ctx.contract.id}/renew`, { endDate: 'không phải ngày' }, { token: landlordToken });
  assert.equal(bad.status, 400);
  const rent = await api.put(`/api/contracts/${ctx.contract.id}/renew`, { endDate: '2095-01-01', monthlyRent: 0 }, { token: landlordToken });
  assert.equal(rent.status, 400);

  const longExpired = await factory.rented({}, { startDate: daysFromNow(-900), endDate: daysFromNow(-500), status: 'EXPIRED' });
  const stillPast = await api.put(`/api/contracts/${longExpired.contract.id}/renew`, { endDate: daysFromNow(-100).toISOString().slice(0, 10) }, { token: landlordToken });
  assert.equal(stillPast.status, 400, 'ngày mới vẫn ở quá khứ thì hợp đồng lại hết hạn ngay');

  const done = await factory.rented({}, { status: 'TERMINATED' });
  assert.equal((await api.put(`/api/contracts/${done.contract.id}/renew`, { endDate: '2099-01-01' }, { token: landlordToken })).status, 409);

  const tenantToken = await server.login(ctx.tenant.email);
  assert.equal((await api.put(`/api/contracts/${ctx.contract.id}/renew`, { endDate: '2099-01-01' }, { token: tenantToken })).status, 403);
  assert.equal((await api.put('/api/contracts/999999/renew', { endDate: '2099-01-01' }, { token: landlordToken })).status, 404);
});

test('quyết toán thử: nợ cộng bồi thường, trừ vào cọc, ra số hoàn hoặc số thiếu', async () => {
  const ctx = await withDebts({ deposit: 3000000, unpaid: 1000000, overdue: 500000, paid: 800000 });
  const base = await api.get(`/api/contracts/${ctx.contract.id}/settlement`, { token: landlordToken });
  assert.equal(base.status, 200);
  assert.equal(base.body.deposit, 3000000);
  assert.equal(base.body.debt, 1500000, 'hóa đơn đã trả không tính vào nợ');
  assert.equal(base.body.deduction, 1500000);
  assert.equal(base.body.refund, 1500000);
  assert.equal(base.body.shortfall, 0);
  assert.equal(base.body.unpaidInvoices.length, 2);
  assert.equal(base.body.pendingApprovalCount, 0);

  const withDamage = await api.get(`/api/contracts/${ctx.contract.id}/settlement?damageFee=2000000`, { token: landlordToken });
  assert.equal(withDamage.body.deduction, 3500000);
  assert.equal(withDamage.body.refund, 0);
  assert.equal(withDamage.body.shortfall, 500000);

  assert.equal((await api.get(`/api/contracts/${ctx.contract.id}/settlement?damageFee=-5`, { token: landlordToken })).status, 400);
  assert.equal((await api.get(`/api/contracts/${ctx.contract.id}/settlement?damageFee=abc`, { token: landlordToken })).status, 400);
  const tenantToken = await server.login(ctx.tenant.email);
  assert.equal((await api.get(`/api/contracts/${ctx.contract.id}/settlement`, { token: tenantToken })).status, 403);
});

test('trả phòng khi cọc đủ: hóa đơn nợ cấn trừ vào cọc, hoàn phần dư, phòng về Còn trống', async () => {
  const ctx = await withDebts({ deposit: 3000000, unpaid: 1000000, overdue: 500000, paid: 800000 });
  const res = await api.put(
    `/api/contracts/${ctx.contract.id}/terminate`,
    { damageFee: 200000, settlementNote: 'Hỏng khóa cửa' },
    { token: landlordToken }
  );
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.contract.status, 'TERMINATED');
  assert.equal(res.body.settlement.deduction, 1700000);
  assert.equal(res.body.settlement.refund, 1300000);
  assert.equal(res.body.settlement.settledInvoices, 2);

  const stored = await contractRow(ctx.contract.id);
  assert.equal(stored.damageFee, 200000);
  assert.equal(stored.depositRefund, 1300000);
  assert.equal(stored.settlementNote, 'Hỏng khóa cửa');
  assert.ok(stored.terminatedAt);
  assert.equal((await roomRow(ctx.room.id)).status, 'VACANT');

  const invoices = await server.prisma.invoice.findMany({ where: { contractId: ctx.contract.id } });
  assert.equal(invoices.length, 3);
  assert.ok(invoices.every((i) => i.status === 'PAID'));
  assert.equal(invoices.filter((i) => i.paymentMethod === 'DEPOSIT').length, 2);
  assert.equal(invoices.filter((i) => i.paymentMethod === 'DEPOSIT').every((i) => i.paidAt), true);

  const notes = await server.prisma.notification.findMany({ where: { receiverId: ctx.tenant.id } });
  assert.ok(notes.some((n) => n.title.includes('Thanh lý')));

  // Phòng cho thuê lại được ngay
  const next = await factory.tenant();
  const again = await api.post(
    '/api/contracts',
    { roomId: ctx.room.id, tenantId: next.id, startDate: '2099-01-01', endDate: '2100-01-01', depositAmount: 1, monthlyRent: 1 },
    { token: landlordToken }
  );
  assert.equal(again.status, 201);

  const twice = await api.put(`/api/contracts/${ctx.contract.id}/terminate`, {}, { token: landlordToken });
  assert.equal(twice.status, 409);
});

test('trả phòng khi cọc thiếu: chặn 409 kèm số còn thiếu, thu đủ rồi gửi xác nhận mới được kết thúc', async () => {
  const ctx = await withDebts({ deposit: 1000000, unpaid: 1500000, overdue: 1000000, paid: 0 });
  const blocked = await api.put(`/api/contracts/${ctx.contract.id}/terminate`, { damageFee: 500000 }, { token: landlordToken });
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.shortfall, 2000000);
  assert.equal(blocked.body.deposit, 1000000);
  assert.equal(blocked.body.deduction, 3000000);
  assert.match(blocked.body.message, /thu thêm/);

  assert.equal((await contractRow(ctx.contract.id)).status, 'ACTIVE');
  assert.equal((await roomRow(ctx.room.id)).status, 'RENTED');
  const stillOwing = await server.prisma.invoice.findMany({ where: { contractId: ctx.contract.id } });
  assert.ok(stillOwing.every((i) => i.status !== 'PAID'), 'bị chặn thì không hóa đơn nào bị đóng');

  const ok = await api.put(`/api/contracts/${ctx.contract.id}/terminate`, { damageFee: 500000, collectedRemaining: true }, { token: landlordToken });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.settlement.refund, 0);
  assert.equal(ok.body.settlement.shortfall, 2000000);
  assert.equal((await contractRow(ctx.contract.id)).status, 'TERMINATED');
  assert.equal((await roomRow(ctx.room.id)).status, 'VACANT');
});

test('còn hóa đơn chờ duyệt thì chưa cho trả phòng', async () => {
  invoiceMonth = 0;
  const ctx = await factory.rented();
  await addInvoice(ctx.contract, 'PENDING_APPROVAL', 2000000);
  const res = await api.put(`/api/contracts/${ctx.contract.id}/terminate`, { collectedRemaining: true }, { token: landlordToken });
  assert.equal(res.status, 409);
  assert.match(res.body.message, /chờ duyệt/);
  assert.equal((await contractRow(ctx.contract.id)).status, 'ACTIVE');

  const check = await api.get(`/api/contracts/${ctx.contract.id}/settlement`, { token: landlordToken });
  assert.equal(check.body.pendingApprovalCount, 1);
});

test('trả phòng với hợp đồng đã Hết hạn vẫn được; sai quyền, sai dữ liệu bị chặn', async () => {
  const ctx = await factory.rented({}, { startDate: daysFromNow(-400), endDate: daysFromNow(-3), status: 'EXPIRED' });
  const tenantToken = await server.login(ctx.tenant.email);
  assert.equal((await api.put(`/api/contracts/${ctx.contract.id}/terminate`, {}, { token: tenantToken })).status, 403);
  assert.equal((await api.put(`/api/contracts/${ctx.contract.id}/terminate`, { damageFee: -1 }, { token: landlordToken })).status, 400);
  assert.equal((await api.put(`/api/contracts/${ctx.contract.id}/terminate`, { damageFee: 'nhiều' }, { token: landlordToken })).status, 400);
  assert.equal((await api.put('/api/contracts/999999/terminate', {}, { token: landlordToken })).status, 404);

  const res = await api.put(`/api/contracts/${ctx.contract.id}/terminate`, { settlementNote: '   ' }, { token: landlordToken });
  assert.equal(res.status, 200);
  assert.equal((await contractRow(ctx.contract.id)).settlementNote, null);
  assert.equal((await api.get(`/api/contracts/${ctx.contract.id}/settlement`, { token: landlordToken })).status, 409);
});

test('hai lượt trả phòng cùng lúc: một lượt thành công, một lượt bị từ chối', async () => {
  const ctx = await withDebts();
  const results = await Promise.all([1, 2, 3].map(() => api.put(`/api/contracts/${ctx.contract.id}/terminate`, {}, { token: landlordToken })));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409, 409]);
  assert.equal((await roomRow(ctx.room.id)).status, 'VACANT');
});

test('người ở cùng: lập hợp đồng kèm danh sách, thay cả danh sách, xóa sạch, giới hạn số người', async () => {
  const room = await factory.room({ maxOccupants: 3 });
  const tenant = await factory.tenant();
  const created = await api.post(
    '/api/contracts',
    {
      roomId: room.id, tenantId: tenant.id, startDate: '2099-01-01', endDate: '2100-01-01', depositAmount: 3000000, monthlyRent: 3000000,
      occupants: [{ fullName: 'Lê Thị Bạn', phone: '0912345678', identityCard: '001234567890' }, { fullName: 'Lê Văn Em' }],
    },
    { token: landlordToken }
  );
  assert.equal(created.status, 201, JSON.stringify(created.body));
  assert.equal(created.body.contract.occupants.length, 2);
  const id = created.body.contract.id;

  const replaced = await api.put(`/api/contracts/${id}/occupants`, { occupants: [{ fullName: 'Phạm Văn Mới' }] }, { token: landlordToken });
  assert.equal(replaced.status, 200);
  assert.deepEqual(replaced.body.contract.occupants.map((o) => o.fullName), ['Phạm Văn Mới']);
  assert.equal(await server.prisma.contractOccupant.count({ where: { contractId: id } }), 1);

  const tooMany = await api.put(
    `/api/contracts/${id}/occupants`,
    { occupants: [{ fullName: 'A' }, { fullName: 'B' }, { fullName: 'C' }] },
    { token: landlordToken }
  );
  assert.equal(tooMany.status, 400);
  assert.match(tooMany.body.message, /tối đa 3 người/);
  assert.equal(await server.prisma.contractOccupant.count({ where: { contractId: id } }), 1, 'lỗi thì danh sách cũ còn nguyên');

  const noName = await api.put(`/api/contracts/${id}/occupants`, { occupants: [{ phone: '0912345678' }] }, { token: landlordToken });
  assert.equal(noName.status, 400);
  const badCard = await api.put(`/api/contracts/${id}/occupants`, { occupants: [{ fullName: 'A', identityCard: 'abc' }] }, { token: landlordToken });
  assert.equal(badCard.status, 400);

  const cleared = await api.put(`/api/contracts/${id}/occupants`, { occupants: [] }, { token: landlordToken });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.body.contract.occupants.length, 0);

  const full = await factory.room({ maxOccupants: 2 });
  const other = await factory.tenant();
  const over = await api.post(
    '/api/contracts',
    { roomId: full.id, tenantId: other.id, startDate: '2099-01-01', endDate: '2100-01-01', depositAmount: 1, monthlyRent: 1, occupants: [{ fullName: 'A' }, { fullName: 'B' }] },
    { token: landlordToken }
  );
  assert.equal(over.status, 400);
  assert.equal((await roomRow(full.id)).status, 'VACANT', 'hợp đồng bị từ chối không chiếm phòng');
});

test('người ở cùng: khách không sửa được, hợp đồng đã thanh lý không sửa được', async () => {
  const ctx = await factory.rented();
  const tenantToken = await server.login(ctx.tenant.email);
  assert.equal((await api.put(`/api/contracts/${ctx.contract.id}/occupants`, { occupants: [] }, { token: tenantToken })).status, 403);
  const done = await factory.rented({}, { status: 'TERMINATED' });
  assert.equal((await api.put(`/api/contracts/${done.contract.id}/occupants`, { occupants: [] }, { token: landlordToken })).status, 409);
  assert.equal((await api.put('/api/contracts/999999/occupants', { occupants: [] }, { token: landlordToken })).status, 404);
});

test('khách chỉ xem được hợp đồng của mình, kèm người ở cùng', async () => {
  const ctx = await factory.rented();
  await server.prisma.contractOccupant.create({ data: { contractId: ctx.contract.id, fullName: 'Bạn Cùng Phòng' } });
  const token = await server.login(ctx.tenant.email);
  const mine = await api.get(`/api/contracts/${ctx.contract.id}`, { token });
  assert.equal(mine.status, 200);
  assert.equal(mine.body.occupants[0].fullName, 'Bạn Cùng Phòng');
  const list = await api.get('/api/contracts', { token });
  assert.ok(list.body.every((c) => c.tenantId === ctx.tenant.id));

  const stranger = await factory.rented();
  assert.equal((await api.get(`/api/contracts/${stranger.contract.id}`, { token })).status, 403);
});
