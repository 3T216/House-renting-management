import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { startTestServer } from '../test-support/app.js';
import { makeFactories, period, daysFromNow } from '../test-support/factories.js';
import { PNG_1X1, JPEG_1X1, WEBP_MIN, proofForm } from '../test-support/images.js';

let server;
let factory;
let api;
let landlord;
let landlordToken;
// Hạn nộp mặc định của kỳ trước đã qua so với hôm nay nên hóa đơn sẽ tự thành Quá hạn; đặt hạn xa để test không phụ thuộc ngày chạy
const FUTURE_DUE = '2099-01-10';

before(async () => {
  server = await startTestServer();
  api = server.api;
  factory = makeFactories(server.prisma);
  landlord = await factory.landlord();
  landlordToken = await server.login(landlord.email);
});
after(() => server.close());

// Phòng có hợp đồng đang ở và số điện nước kỳ trước (100 -> 150 kWh, 10 -> 15 m3)
async function readyRoom(contractExtra = {}) {
  const ctx = await factory.rented({}, contractExtra);
  const { month, year } = period(-1);
  await factory.reading({ room: ctx.room, month, year });
  ctx.period = { month, year };
  ctx.tenantToken = await server.login(ctx.tenant.email);
  return ctx;
}

async function issued(contractExtra) {
  const ctx = await readyRoom(contractExtra);
  const res = await api.post('/api/invoices/generate', { roomId: ctx.room.id, ...ctx.period, dueDate: FUTURE_DUE }, { token: landlordToken });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  ctx.invoice = res.body.invoice;
  return ctx;
}

const stored = (id) => server.prisma.invoice.findUnique({ where: { id } });
const proofFiles = () => (fs.existsSync(path.join(server.uploadsDir, 'proofs')) ? fs.readdirSync(path.join(server.uploadsDir, 'proofs')) : []);

test('lập hóa đơn: tính đúng từng khoản và chụp lại số tiêu thụ, đơn giá', async () => {
  const ctx = await readyRoom();
  const res = await api.post('/api/invoices/generate', { roomId: ctx.room.id, ...ctx.period, dueDate: FUTURE_DUE }, { token: landlordToken });
  assert.equal(res.status, 201);
  const inv = res.body.invoice;
  assert.equal(inv.roomCharge, 3000000);
  assert.equal(inv.electricityUsage, 50);
  assert.equal(inv.waterUsage, 5);
  assert.equal(inv.electricityRate, 3500);
  assert.equal(inv.waterRate, 25000);
  assert.equal(inv.electricityCharge, 175000);
  assert.equal(inv.waterCharge, 125000);
  assert.equal(inv.internetCharge, 100000);
  assert.equal(inv.trashCharge, 30000);
  assert.equal(inv.totalAmount, 3430000);
  assert.equal(inv.status, 'UNPAID');
  assert.equal(inv.paymentMethod, null);
  assert.equal(inv.room.roomCode, ctx.room.roomCode);

  const notes = await server.prisma.notification.findMany({ where: { receiverId: ctx.tenant.id, type: 'BILL' } });
  assert.equal(notes.length, 1);
});

test('đổi đơn giá sau khi lập không làm sai hóa đơn cũ, hóa đơn mới dùng đơn giá mới', async () => {
  const old = await issued();
  const put = await api.put('/api/settings', { electricityRate: 4200, waterRate: 30000 }, { token: landlordToken });
  assert.equal(put.status, 200);

  const detail = await api.get(`/api/invoices/${old.invoice.id}`, { token: landlordToken });
  assert.equal(detail.body.electricityCharge, 175000);
  assert.equal(detail.body.totalAmount, 3430000);
  assert.equal(detail.body.rates.electricityRate, 3500);
  assert.equal(detail.body.rates.waterRate, 25000);

  const fresh = await readyRoom();
  const res = await api.post('/api/invoices/generate', { roomId: fresh.room.id, ...fresh.period }, { token: landlordToken });
  assert.equal(res.body.invoice.electricityRate, 4200);
  assert.equal(res.body.invoice.electricityCharge, 50 * 4200);
  assert.equal(res.body.invoice.waterCharge, 5 * 30000);

  await api.put('/api/settings', { electricityRate: 3500, waterRate: 25000 }, { token: landlordToken });
});

test('lập hóa đơn cho phép ghi đè tiền phòng, internet, rác, phí khác, hạn nộp', async () => {
  const ctx = await readyRoom();
  const res = await api.post(
    '/api/invoices/generate',
    { roomId: ctx.room.id, ...ctx.period, roomCharge: 2500000, internetCharge: 0, trashCharge: 20000, otherCharge: 50000, dueDate: '2099-01-10', note: 'Giảm tiền phòng' },
    { token: landlordToken }
  );
  assert.equal(res.status, 201);
  assert.equal(res.body.invoice.totalAmount, 2500000 + 175000 + 125000 + 0 + 20000 + 50000);
  assert.equal(res.body.invoice.dueDate.slice(0, 10), '2099-01-10');
  assert.equal(res.body.invoice.note, 'Giảm tiền phòng');
});

test('không lập được hóa đơn khi chưa ghi điện nước, phòng chưa có người, hợp đồng không phủ tháng đó', async () => {
  const noReading = await factory.rented();
  const p = period(-1);
  const a = await api.post('/api/invoices/generate', { roomId: noReading.room.id, ...p }, { token: landlordToken });
  assert.equal(a.status, 409);
  assert.match(a.body.message, /chỉ số điện nước/);

  const empty = await factory.room();
  const b = await api.post('/api/invoices/generate', { roomId: empty.id, ...p }, { token: landlordToken });
  assert.equal(b.status, 409);

  const outside = await factory.rented({}, { startDate: daysFromNow(-900), endDate: daysFromNow(-800), status: 'EXPIRED' });
  await factory.reading({ room: outside.room, ...p });
  const c = await api.post('/api/invoices/generate', { roomId: outside.room.id, ...p }, { token: landlordToken });
  assert.equal(c.status, 409);
  assert.match(c.body.message, /hiệu lực/);

  const ghost = await api.post('/api/invoices/generate', { roomId: 999999, ...p }, { token: landlordToken });
  assert.equal(ghost.status, 404);
});

test('khách nộp bill kèm ảnh: lưu tên ngẫu nhiên, chờ duyệt, chủ trọ duyệt thành Đã thanh toán', async () => {
  const ctx = await issued();
  const before = proofFiles().length;
  const res = await api.upload(`/api/invoices/${ctx.invoice.id}/submit-payment`, proofForm(PNG_1X1, 'bill-chuyen-khoan.png', 'image/png', { paymentMethod: 'BANK_TRANSFER' }), { token: ctx.tenantToken });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.invoice.status, 'PENDING_APPROVAL');
  assert.equal(res.body.invoice.paymentMethod, 'BANK_TRANSFER');
  assert.equal(res.body.invoice.hasProof, true);
  assert.equal(res.body.invoice.paymentProofUrl, `/api/invoices/${ctx.invoice.id}/proof`);

  const row = await stored(ctx.invoice.id);
  assert.match(row.paymentProofUrl, /^[0-9a-f-]{36}\.png$/);
  assert.equal(row.paymentProofUrl.includes('bill-chuyen-khoan'), false);
  assert.equal(proofFiles().length, before + 1);
  assert.ok(fs.existsSync(path.join(server.uploadsDir, 'proofs', row.paymentProofUrl)));

  const forTenant = await api.get('/api/notifications', { token: await server.login(landlord.email) });
  assert.ok(forTenant.body.notifications.some((n) => n.title.includes('xác nhận nộp tiền')));

  const verify = await api.put(`/api/invoices/${ctx.invoice.id}/verify-payment`, {}, { token: landlordToken });
  assert.equal(verify.status, 200);
  assert.equal(verify.body.invoice.status, 'PAID');
  assert.ok(verify.body.invoice.paidAt);
  assert.equal(verify.body.invoice.paymentMethod, 'BANK_TRANSFER');

  const again = await api.put(`/api/invoices/${ctx.invoice.id}/verify-payment`, {}, { token: landlordToken });
  assert.equal(again.status, 409);
});

test('nhận ảnh JPG và WEBP, đuôi tệp do nội dung quyết định chứ không do tên', async () => {
  for (const [buffer, filename, type, ext] of [
    [JPEG_1X1, 'anh.png', 'image/png', 'jpg'],
    [WEBP_MIN, 'anh.jpg', 'image/jpeg', 'webp'],
  ]) {
    const ctx = await issued();
    const res = await api.upload(`/api/invoices/${ctx.invoice.id}/submit-payment`, proofForm(buffer, filename, type), { token: ctx.tenantToken });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.match((await stored(ctx.invoice.id)).paymentProofUrl, new RegExp(`\\.${ext}$`));
  }
});

test('từ chối tệp không phải ảnh dù đặt tên .png và khai Content-Type ảnh', async () => {
  const ctx = await issued();
  const fakes = {
    'trang HTML': Buffer.from('<html><script>alert(1)</script></html>'),
    'tệp văn bản': Buffer.from('chuyen khoan 3.430.000d'),
    'SVG có script': Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
    'PNG cụt': PNG_1X1.subarray(0, 12),
    'tệp rỗng': Buffer.alloc(0),
    'chương trình Windows': Buffer.concat([Buffer.from('MZ'), Buffer.alloc(200)]),
  };
  const before = proofFiles().length;
  for (const [name, buffer] of Object.entries(fakes)) {
    const res = await api.upload(`/api/invoices/${ctx.invoice.id}/submit-payment`, proofForm(buffer, 'bill.png', 'image/png'), { token: ctx.tenantToken });
    assert.equal(res.status, 400, name);
    assert.match(res.body.message, /ảnh/);
  }
  assert.equal(proofFiles().length, before, 'không ghi tệp nào xuống đĩa');
  assert.equal((await stored(ctx.invoice.id)).status, 'UNPAID');
});

test('từ chối ảnh quá 5 MB và trường tải lên lạ', async () => {
  const ctx = await issued();
  const big = Buffer.concat([PNG_1X1, Buffer.alloc(5 * 1024 * 1024)]);
  const tooBig = await api.upload(`/api/invoices/${ctx.invoice.id}/submit-payment`, proofForm(big), { token: ctx.tenantToken });
  assert.equal(tooBig.status, 400);
  assert.match(tooBig.body.message, /5 MB/);

  const form = new FormData();
  form.append('anh', new Blob([PNG_1X1], { type: 'image/png' }), 'bill.png');
  const wrongField = await api.upload(`/api/invoices/${ctx.invoice.id}/submit-payment`, form, { token: ctx.tenantToken });
  assert.equal(wrongField.status, 400);
  assert.equal((await stored(ctx.invoice.id)).status, 'UNPAID');
});

test('nộp bill bị từ chối vì hóa đơn đã trả thì không để lại tệp mồ côi', async () => {
  const ctx = await issued();
  await server.prisma.invoice.update({ where: { id: ctx.invoice.id }, data: { status: 'PAID', paidAt: new Date(), paymentMethod: 'CASH' } });
  const before = proofFiles().length;
  const res = await api.upload(`/api/invoices/${ctx.invoice.id}/submit-payment`, proofForm(PNG_1X1), { token: ctx.tenantToken });
  assert.equal(res.status, 409);
  assert.equal(proofFiles().length, before);
});

test('ảnh biên lai chỉ xem được qua API có kiểm quyền, không có đường tĩnh công khai', async () => {
  const ctx = await issued();
  await api.upload(`/api/invoices/${ctx.invoice.id}/submit-payment`, proofForm(PNG_1X1), { token: ctx.tenantToken });
  const name = (await stored(ctx.invoice.id)).paymentProofUrl;
  const url = `/api/invoices/${ctx.invoice.id}/proof`;

  const own = await api.get(url, { token: ctx.tenantToken });
  assert.equal(own.status, 200);
  assert.equal(own.headers.get('content-type'), 'image/png');
  assert.equal(own.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(own.buffer.equals(PNG_1X1));

  assert.equal((await api.get(url, { token: landlordToken })).status, 200);

  const stranger = await factory.rented();
  const strangerToken = await server.login(stranger.tenant.email);
  assert.equal((await api.get(url, { token: strangerToken })).status, 403);
  assert.equal((await api.get(url)).status, 401);

  for (const publicPath of [`/uploads/proofs/${name}`, `/uploads/${name}`, `/proofs/${name}`]) {
    const res = await api.get(publicPath);
    assert.equal(res.status, 404, publicPath);
  }

  const none = await issued();
  assert.equal((await api.get(`/api/invoices/${none.invoice.id}/proof`, { token: landlordToken })).status, 404);
});

test('từ chối bill cần lý do, hóa đơn về lại chưa trả, ảnh bị xóa, khách nộp lại được', async () => {
  const ctx = await issued();
  await api.upload(`/api/invoices/${ctx.invoice.id}/submit-payment`, proofForm(PNG_1X1), { token: ctx.tenantToken });
  const name = (await stored(ctx.invoice.id)).paymentProofUrl;

  const noReason = await api.put(`/api/invoices/${ctx.invoice.id}/reject-payment`, { reason: '  ' }, { token: landlordToken });
  assert.equal(noReason.status, 400);

  const res = await api.put(`/api/invoices/${ctx.invoice.id}/reject-payment`, { reason: 'Ảnh mờ, không đọc được số tiền' }, { token: landlordToken });
  assert.equal(res.status, 200);
  assert.equal(res.body.invoice.status, 'UNPAID');
  assert.equal(res.body.invoice.rejectReason, 'Ảnh mờ, không đọc được số tiền');
  assert.equal(res.body.invoice.paymentMethod, null);
  assert.equal(res.body.invoice.hasProof, false);
  assert.equal(fs.existsSync(path.join(server.uploadsDir, 'proofs', name)), false);

  const resubmit = await api.upload(`/api/invoices/${ctx.invoice.id}/submit-payment`, proofForm(PNG_1X1), { token: ctx.tenantToken });
  assert.equal(resubmit.status, 200);
  assert.equal(resubmit.body.invoice.rejectReason, null);

  const notBill = await api.put(`/api/invoices/${ctx.invoice.id}/reject-payment`, { reason: 'x' }, { token: landlordToken });
  assert.equal(notBill.status, 200);
  const again = await api.put(`/api/invoices/${ctx.invoice.id}/reject-payment`, { reason: 'lần hai' }, { token: landlordToken });
  assert.equal(again.status, 409);
});

test('từ chối bill của hóa đơn đã quá hạn thì về Quá hạn', async () => {
  const ctx = await issued();
  await server.prisma.invoice.update({ where: { id: ctx.invoice.id }, data: { status: 'PENDING_APPROVAL', dueDate: daysFromNow(-5) } });
  const res = await api.put(`/api/invoices/${ctx.invoice.id}/reject-payment`, { reason: 'Sai số tiền' }, { token: landlordToken });
  assert.equal(res.body.invoice.status, 'OVERDUE');
});

test('thu tiền mặt từ Chưa trả, Quá hạn, Chờ duyệt; không thu lại hóa đơn đã trả hoặc đã hủy', async () => {
  for (const status of ['UNPAID', 'OVERDUE', 'PENDING_APPROVAL']) {
    const ctx = await issued();
    await server.prisma.invoice.update({ where: { id: ctx.invoice.id }, data: { status, ...(status === 'OVERDUE' && { dueDate: daysFromNow(-5) }) } });
    const res = await api.put(`/api/invoices/${ctx.invoice.id}/collect-cash`, {}, { token: landlordToken });
    assert.equal(res.status, 200, status);
    assert.equal(res.body.invoice.status, 'PAID');
    assert.equal(res.body.invoice.paymentMethod, 'CASH');
    assert.ok(res.body.invoice.paidAt);
  }
  const paid = await issued();
  await api.put(`/api/invoices/${paid.invoice.id}/collect-cash`, {}, { token: landlordToken });
  assert.equal((await api.put(`/api/invoices/${paid.invoice.id}/collect-cash`, {}, { token: landlordToken })).status, 409);

  const cancelled = await issued();
  await api.put(`/api/invoices/${cancelled.invoice.id}/cancel`, {}, { token: landlordToken });
  assert.equal((await api.put(`/api/invoices/${cancelled.invoice.id}/collect-cash`, {}, { token: landlordToken })).status, 409);
});

test('hủy hóa đơn chưa trả; hóa đơn đã trả, chờ duyệt không hủy được', async () => {
  const ctx = await issued();
  const res = await api.put(`/api/invoices/${ctx.invoice.id}/cancel`, {}, { token: landlordToken });
  assert.equal(res.status, 200);
  assert.equal(res.body.invoice.status, 'CANCELLED');
  assert.equal((await api.put(`/api/invoices/${ctx.invoice.id}/cancel`, {}, { token: landlordToken })).status, 409);

  for (const status of ['PAID', 'PENDING_APPROVAL']) {
    const other = await issued();
    await server.prisma.invoice.update({ where: { id: other.invoice.id }, data: { status } });
    assert.equal((await api.put(`/api/invoices/${other.invoice.id}/cancel`, {}, { token: landlordToken })).status, 409, status);
  }
});

test('lập lại hóa đơn đã hủy dùng lại đúng dòng cũ; khách không thấy hóa đơn đã hủy', async () => {
  const ctx = await issued();
  await api.put(`/api/invoices/${ctx.invoice.id}/cancel`, {}, { token: landlordToken });

  const hidden = await api.get('/api/invoices', { token: ctx.tenantToken });
  assert.equal(hidden.body.some((i) => i.id === ctx.invoice.id), false);
  assert.equal((await api.get(`/api/invoices/${ctx.invoice.id}`, { token: ctx.tenantToken })).status, 404);
  assert.equal((await api.get('/api/invoices?status=CANCELLED', { token: ctx.tenantToken })).body.length, 0);
  const landlordList = await api.get('/api/invoices?status=CANCELLED', { token: landlordToken });
  assert.ok(landlordList.body.some((i) => i.id === ctx.invoice.id));

  const again = await api.post('/api/invoices/generate', { roomId: ctx.room.id, ...ctx.period, otherCharge: 10000, dueDate: FUTURE_DUE }, { token: landlordToken });
  assert.equal(again.status, 201);
  assert.equal(again.body.invoice.id, ctx.invoice.id);
  assert.equal(again.body.invoice.status, 'UNPAID');
  assert.equal(again.body.invoice.totalAmount, 3430000 + 10000);
  assert.equal(await server.prisma.invoice.count({ where: { contractId: ctx.contract.id } }), 1);
});

test('sửa phí khác, hạn nộp, ghi chú của hóa đơn chưa trả và tính lại tổng', async () => {
  const ctx = await issued();
  const res = await api.put(`/api/invoices/${ctx.invoice.id}`, { otherCharge: 120000, note: 'Phí sửa khóa', dueDate: '2099-12-31' }, { token: landlordToken });
  assert.equal(res.status, 200);
  assert.equal(res.body.invoice.otherCharge, 120000);
  assert.equal(res.body.invoice.totalAmount, 3430000 + 120000);
  assert.equal(res.body.invoice.note, 'Phí sửa khóa');
  assert.equal(res.body.invoice.dueDate.slice(0, 10), '2099-12-31');

  const earlier = await api.put(`/api/invoices/${ctx.invoice.id}`, { dueDate: '2020-01-05' }, { token: landlordToken });
  assert.equal(earlier.body.invoice.status, 'OVERDUE');
  const extended = await api.put(`/api/invoices/${ctx.invoice.id}`, { dueDate: '2099-01-05' }, { token: landlordToken });
  assert.equal(extended.body.invoice.status, 'UNPAID');

  const negative = await api.put(`/api/invoices/${ctx.invoice.id}`, { otherCharge: -1 }, { token: landlordToken });
  assert.equal(negative.status, 400);

  for (const status of ['PAID', 'PENDING_APPROVAL', 'CANCELLED']) {
    const other = await issued();
    await server.prisma.invoice.update({ where: { id: other.invoice.id }, data: { status } });
    assert.equal((await api.put(`/api/invoices/${other.invoice.id}`, { otherCharge: 5 }, { token: landlordToken })).status, 409, status);
  }
});

test('hai lượt bấm cùng lúc: duyệt và thu tiền mặt chỉ một bên thành công', async () => {
  const ctx = await issued();
  await server.prisma.invoice.update({ where: { id: ctx.invoice.id }, data: { status: 'PENDING_APPROVAL', paymentMethod: 'QR' } });
  const results = await Promise.all([
    api.put(`/api/invoices/${ctx.invoice.id}/verify-payment`, {}, { token: landlordToken }),
    api.put(`/api/invoices/${ctx.invoice.id}/collect-cash`, {}, { token: landlordToken }),
    api.put(`/api/invoices/${ctx.invoice.id}/verify-payment`, {}, { token: landlordToken }),
  ]);
  const statuses = results.map((r) => r.status).sort();
  assert.deepEqual(statuses, [200, 409, 409]);
});

test('khách nộp hai lần cùng lúc chỉ một lần được nhận', async () => {
  const ctx = await issued();
  const results = await Promise.all([1, 2, 3].map(() => api.upload(`/api/invoices/${ctx.invoice.id}/submit-payment`, proofForm(PNG_1X1), { token: ctx.tenantToken })));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409, 409]);
});

test('vai trò: khách không duyệt, chủ trọ không nộp bill', async () => {
  const ctx = await issued();
  assert.equal((await api.put(`/api/invoices/${ctx.invoice.id}/verify-payment`, {}, { token: ctx.tenantToken })).status, 403);
  assert.equal((await api.put(`/api/invoices/${ctx.invoice.id}/collect-cash`, {}, { token: ctx.tenantToken })).status, 403);
  assert.equal((await api.put(`/api/invoices/${ctx.invoice.id}/cancel`, {}, { token: ctx.tenantToken })).status, 403);
  assert.equal((await api.put(`/api/invoices/${ctx.invoice.id}`, { otherCharge: 1 }, { token: ctx.tenantToken })).status, 403);
  assert.equal((await api.upload(`/api/invoices/${ctx.invoice.id}/submit-payment`, proofForm(PNG_1X1), { token: landlordToken })).status, 403);
});

test('API đổi trạng thái tự do kiểu cũ không còn', async () => {
  const ctx = await issued();
  const res = await api.put(`/api/invoices/${ctx.invoice.id}/status`, { status: 'PAID' }, { token: landlordToken });
  assert.equal(res.status, 404);
  assert.equal((await stored(ctx.invoice.id)).status, 'UNPAID');
});

test('chi tiết hóa đơn có chỉ số cũ mới, đơn giá chụp lại và thông tin chuyển khoản lấy từ Cài đặt', async () => {
  const ctx = await issued();
  const detail = await api.get(`/api/invoices/${ctx.invoice.id}`, { token: ctx.tenantToken });
  assert.equal(detail.status, 200);
  assert.equal(detail.body.utilityReading.electricityOld, 100);
  assert.equal(detail.body.utilityReading.electricityNew, 150);
  assert.deepEqual(detail.body.rates, { electricityRate: 3500, waterRate: 25000, internetRate: 100000, trashRate: 30000 });
  assert.equal(detail.body.paymentInfo.accountNo, '0388889999');
  assert.equal(detail.body.paymentInfo.transferContent, `${ctx.room.roomCode} T${ctx.period.month}_${ctx.period.year}`);
  assert.match(detail.body.paymentInfo.vietQrUrl, /^https:\/\/img\.vietqr\.io\/image\/MB-0388889999-compact2\.png\?amount=3430000/);

  await api.put('/api/settings', { bankId: 'VCB', bankAccountNo: '1234567890', bankAccountName: 'TRAN VAN B' }, { token: landlordToken });
  const changed = await api.get(`/api/invoices/${ctx.invoice.id}`, { token: ctx.tenantToken });
  assert.match(changed.body.paymentInfo.vietQrUrl, /image\/VCB-1234567890-compact2\.png/);
  assert.equal(changed.body.paymentInfo.accountName, 'TRAN VAN B');
  await api.put('/api/settings', { bankId: 'MB', bankAccountNo: '0388889999', bankAccountName: 'NGUYEN VAN CHU TRO' }, { token: landlordToken });
});

test('lập hóa đơn hàng loạt: rõ phòng lập được, phòng bị bỏ qua và lý do; chạy lại thì bỏ qua hết', async () => {
  const { month, year } = period(-1);
  const okA = await factory.rented({ roomCode: 'BULK-A' });
  const okB = await factory.rented({ roomCode: 'BULK-B' });
  const noReading = await factory.rented({ roomCode: 'BULK-C' });
  const outside = await factory.rented({ roomCode: 'BULK-D' }, { startDate: daysFromNow(-900), endDate: daysFromNow(-800), status: 'EXPIRED' });
  await factory.reading({ room: okA.room, month, year });
  await factory.reading({ room: okB.room, month, year, electricityOld: 0, electricityNew: 10 });
  await factory.reading({ room: outside.room, month, year });
  await factory.room({ roomCode: 'BULK-E' }); // phòng trống: không có trong danh sách

  const res = await api.post('/api/invoices/generate-bulk', { month, year, dueDate: '2099-02-05' }, { token: landlordToken });
  assert.equal(res.status, 201);
  const createdCodes = res.body.created.map((c) => c.roomCode);
  assert.ok(createdCodes.includes('BULK-A') && createdCodes.includes('BULK-B'));
  const skipped = Object.fromEntries(res.body.skipped.map((s) => [s.roomCode, s.reason]));
  assert.match(skipped['BULK-C'], /chỉ số điện nước/);
  assert.match(skipped['BULK-D'], /hiệu lực/);
  assert.equal(skipped['BULK-E'], undefined);
  const a = res.body.created.find((c) => c.roomCode === 'BULK-A');
  assert.equal(a.totalAmount, 3430000);
  assert.equal(a.tenantName, okA.tenant.fullName);
  const row = await stored(a.id);
  assert.equal(row.dueDate.toISOString().slice(0, 10), '2099-02-05');

  const again = await api.post('/api/invoices/generate-bulk', { month, year }, { token: landlordToken });
  assert.equal(again.body.created.filter((c) => c.roomCode.startsWith('BULK-')).length, 0);
  assert.match(again.body.skipped.find((s) => s.roomCode === 'BULK-A').reason, /đã được tạo/);

  assert.equal((await api.post('/api/invoices/generate-bulk', { month: 13, year }, { token: landlordToken })).status, 400);
  assert.equal((await api.post('/api/invoices/generate-bulk', { month, year }, { token: okA.tenantToken ?? (await server.login(okA.tenant.email)) })).status, 403);
});

test('xuất PDF: khách xem hóa đơn của mình, người khác bị chặn, nội dung là PDF có nhúng phông', async () => {
  const ctx = await issued();
  const pdf = await api.get(`/api/invoices/${ctx.invoice.id}/pdf`, { token: ctx.tenantToken });
  assert.equal(pdf.status, 200);
  assert.equal(pdf.headers.get('content-type'), 'application/pdf');
  assert.match(pdf.headers.get('content-disposition'), /hoa-don-.*\.pdf/);
  assert.equal(pdf.buffer.subarray(0, 5).toString('ascii'), '%PDF-');
  assert.ok(pdf.buffer.length > 3000);
  assert.match(pdf.buffer.toString('latin1'), /DejaVuSans/);

  assert.equal((await api.get(`/api/invoices/${ctx.invoice.id}/pdf`, { token: landlordToken })).status, 200);
  const stranger = await factory.rented();
  assert.equal((await api.get(`/api/invoices/${ctx.invoice.id}/pdf`, { token: await server.login(stranger.tenant.email) })).status, 403);
  assert.equal((await api.get(`/api/invoices/${ctx.invoice.id}/pdf`)).status, 401);
  assert.equal((await api.get('/api/invoices/999999/pdf', { token: landlordToken })).status, 404);
});

test('hóa đơn lập muộn cho kỳ đã qua hạn nộp mặc định ra đời ở trạng thái Quá hạn', async () => {
  const ctx = await factory.rented();
  const old = period(-3);
  await factory.reading({ room: ctx.room, ...old });
  const res = await api.post('/api/invoices/generate', { roomId: ctx.room.id, ...old }, { token: landlordToken });
  assert.equal(res.status, 201);
  assert.equal(res.body.invoice.status, 'OVERDUE');
});
