import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, PASSWORD } from '../test-support/app.js';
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

const newTenant = (extra = {}) => ({
  fullName: 'Nguyễn Văn Đạt',
  email: `dat${Math.random().toString(36).slice(2, 8)}@gmail.com`,
  password: 'matkhau-moi',
  phone: '0912345678',
  identityCard: '001234567890',
  ...extra,
});

// ---------------------------------------------------------------- khách thuê

test('chủ trọ tạo tài khoản khách: khách đăng nhập được ngay, vai trò Khách thuê, không lộ mật khẩu', async () => {
  const body = newTenant();
  const res = await api.post('/api/tenants', body, { token: landlordToken });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.tenant.fullName, 'Nguyễn Văn Đạt');
  assert.equal(res.body.tenant.password, undefined);
  assert.equal(JSON.stringify(res.body).includes('$2'), false);

  const login = await api.post('/api/auth/login', { email: body.email, password: 'matkhau-moi' });
  assert.equal(login.status, 200);
  assert.equal(login.body.user.role, 'TENANT');
});

test('tạo khách từ chối email trùng (không phân biệt hoa thường), mật khẩu ngắn, email hỏng, CCCD sai, thiếu tên', async () => {
  const first = newTenant({ email: 'trung.lap@gmail.com' });
  assert.equal((await api.post('/api/tenants', first, { token: landlordToken })).status, 201);
  const dup = await api.post('/api/tenants', newTenant({ email: 'TRUNG.LAP@Gmail.com' }), { token: landlordToken });
  assert.equal(dup.status, 409);
  assert.match(dup.body.message, /Email/);

  for (const [field, value] of [['password', '123'], ['email', 'khong-phai-email'], ['identityCard', '12ab'], ['fullName', '   '], ['phone', 'abc']]) {
    const res = await api.post('/api/tenants', newTenant({ [field]: value }), { token: landlordToken });
    assert.equal(res.status, 400, field);
    assert.ok(res.body.message);
  }
  const noPassword = newTenant();
  delete noPassword.password;
  assert.equal((await api.post('/api/tenants', noPassword, { token: landlordToken })).status, 400);
});

test('chỉ chủ trọ dùng được API khách thuê', async () => {
  const tenant = await factory.tenant();
  const token = await server.login(tenant.email);
  for (const [method, url, body] of [
    ['get', '/api/tenants'],
    ['get', `/api/tenants/${tenant.id}`],
    ['post', '/api/tenants', newTenant()],
    ['put', `/api/tenants/${tenant.id}`, { fullName: 'Đổi tên' }],
    ['put', `/api/tenants/${tenant.id}/reset-password`, { password: 'abcdef' }],
  ]) {
    assert.equal((await api[method](url, ...(body ? [body] : []), { token })).status, 403, `${method} ${url}`);
    assert.equal((await api[method](url, ...(body ? [body] : []))).status, 401, `${method} ${url} không token`);
  }
});

test('tìm khách không phân biệt dấu và hoa thường, theo tên, email, số điện thoại, CCCD, mã phòng', async () => {
  const found = await factory.tenant({ fullName: 'Đặng Thị Ánh', email: 'anh.dang@example.vn', phone: '0987000111', identityCard: '079111222333' });
  const other = await factory.tenant({ fullName: 'Trần Văn Bình' });
  const room = await factory.room({ roomCode: 'ZX-9' });
  await factory.contract({ room, tenant: other });

  const ids = async (q) => (await api.get(`/api/tenants?q=${encodeURIComponent(q)}`, { token: landlordToken })).body.map((t) => t.id);
  for (const q of ['dang thi anh', 'ĐẶNG', 'anh', 'ANH.DANG@', '0987000', '079111222', '  anh  ']) {
    assert.ok((await ids(q)).includes(found.id), q);
  }
  assert.equal((await ids('dang thi anh')).includes(other.id), false);
  assert.ok((await ids('zx-9')).includes(other.id), 'tìm theo mã phòng đang ở');
  assert.deepEqual(await ids('không có ai tên thế này'), []);
  const all = await api.get('/api/tenants', { token: landlordToken });
  assert.ok(all.body.length >= 2);
});

test('danh sách khách kèm hợp đồng đang ở và số nợ: chỉ tính hóa đơn chưa thu, bỏ hóa đơn đã trả và đã hủy', async () => {
  const ctx = await factory.rented({ roomCode: 'NO-1' });
  for (const [k, status, amount] of [[0, 'UNPAID', 1000000], [1, 'OVERDUE', 2000000], [2, 'PENDING_APPROVAL', 400000], [3, 'PAID', 9000000], [4, 'CANCELLED', 7000000]]) {
    await factory.invoice({ contract: ctx.contract, ...period(-k), status, totalAmount: amount });
  }
  const list = await api.get('/api/tenants', { token: landlordToken });
  const row = list.body.find((t) => t.id === ctx.tenant.id);
  assert.equal(row.outstandingDebt, 3400000);
  assert.equal(row.activeContracts.length, 1);
  assert.equal(row.activeContracts[0].roomCode, 'NO-1');
  assert.equal(row.activeContracts[0].status, 'ACTIVE');
  assert.equal(row.password, undefined);

  const free = await factory.tenant();
  const freeRow = (await api.get('/api/tenants', { token: landlordToken })).body.find((t) => t.id === free.id);
  assert.equal(freeRow.outstandingDebt, 0);
  assert.deepEqual(freeRow.activeContracts, []);

  const ended = await factory.rented({}, { status: 'TERMINATED' });
  const endedRow = (await api.get('/api/tenants', { token: landlordToken })).body.find((t) => t.id === ended.tenant.id);
  assert.deepEqual(endedRow.activeContracts, [], 'hợp đồng đã thanh lý không còn là nơi đang ở');
});

test('hồ sơ một khách: các hợp đồng (kèm người ở cùng), hóa đơn đã trình bày và tổng nợ; 404 với người không phải khách', async () => {
  const ctx = await factory.rented();
  await server.prisma.contractOccupant.create({ data: { contractId: ctx.contract.id, fullName: 'Người Ở Cùng' } });
  await factory.invoice({ contract: ctx.contract, ...period(0), status: 'UNPAID', totalAmount: 1234000 });
  const res = await api.get(`/api/tenants/${ctx.tenant.id}`, { token: landlordToken });
  assert.equal(res.status, 200);
  assert.equal(res.body.contracts.length, 1);
  assert.equal(res.body.contracts[0].occupants[0].fullName, 'Người Ở Cùng');
  assert.equal(res.body.invoices.length, 1);
  assert.equal(res.body.invoices[0].room.roomCode, ctx.room.roomCode);
  assert.equal(res.body.outstandingDebt, 1234000);
  assert.equal(res.body.password, undefined);

  assert.equal((await api.get(`/api/tenants/${landlord.id}`, { token: landlordToken })).status, 404, 'chủ trọ không phải khách thuê');
  assert.equal((await api.get('/api/tenants/999999', { token: landlordToken })).status, 404);
  assert.equal((await api.get('/api/tenants/abc', { token: landlordToken })).status, 400);
});

test('sửa thông tin khách: đổi tên, email; từ chối email của người khác, giữ nguyên email của mình; không sửa được chủ trọ', async () => {
  const a = await factory.tenant();
  const b = await factory.tenant();
  const res = await api.put(`/api/tenants/${a.id}`, { fullName: 'Tên Mới', phone: '0911222333', email: 'Moi.Email@Gmail.com' }, { token: landlordToken });
  assert.equal(res.status, 200);
  assert.equal(res.body.tenant.fullName, 'Tên Mới');
  assert.equal(res.body.tenant.email, 'moi.email@gmail.com');
  assert.equal(res.body.tenant.phone, '0911222333');
  assert.equal(res.body.tenant.identityCard, a.identityCard, 'không gửi thì giữ nguyên');

  assert.equal((await api.put(`/api/tenants/${a.id}`, { email: b.email }, { token: landlordToken })).status, 409);
  assert.equal((await api.put(`/api/tenants/${a.id}`, { email: 'moi.email@gmail.com' }, { token: landlordToken })).status, 200);
  assert.equal((await api.put(`/api/tenants/${a.id}`, { email: 'hỏng' }, { token: landlordToken })).status, 400);
  assert.equal((await api.put(`/api/tenants/${landlord.id}`, { fullName: 'Chiếm quyền' }, { token: landlordToken })).status, 404);
  assert.equal((await server.prisma.user.findUnique({ where: { id: landlord.id } })).fullName, landlord.fullName);
});

test('đặt lại mật khẩu cho khách: mật khẩu mới dùng được, cũ hết dùng, quá ngắn bị từ chối, không đặt được cho chủ trọ', async () => {
  const tenant = await factory.tenant();
  assert.equal((await api.put(`/api/tenants/${tenant.id}/reset-password`, { password: '123' }, { token: landlordToken })).status, 400);
  assert.equal((await api.put(`/api/tenants/${tenant.id}/reset-password`, {}, { token: landlordToken })).status, 400);

  const res = await api.put(`/api/tenants/${tenant.id}/reset-password`, { password: 'mat-khau-123' }, { token: landlordToken });
  assert.equal(res.status, 200);
  assert.equal((await api.post('/api/auth/login', { email: tenant.email, password: 'mat-khau-123' })).status, 200);
  assert.equal((await api.post('/api/auth/login', { email: tenant.email, password: PASSWORD })).status, 401);

  assert.equal((await api.put(`/api/tenants/${landlord.id}/reset-password`, { password: 'chiem-quyen' }, { token: landlordToken })).status, 404);
  assert.equal((await api.post('/api/auth/login', { email: landlord.email, password: PASSWORD })).status, 200);
});

// ------------------------------------------------------------------ cài đặt

test('cài đặt: ai đã đăng nhập cũng đọc được, lần đầu lấy giá trị từ biến môi trường, chưa đăng nhập thì không', async () => {
  const tenant = await factory.tenant();
  const asTenant = await api.get('/api/settings', { token: await server.login(tenant.email) });
  assert.equal(asTenant.status, 200);
  assert.equal(asTenant.body.electricityRate, 3500);
  assert.equal(asTenant.body.waterRate, 25000);
  assert.equal(asTenant.body.internetRate, 100000);
  assert.equal(asTenant.body.trashRate, 30000);
  assert.equal(asTenant.body.bankId, 'MB');
  assert.equal(asTenant.body.bankAccountNo, '0388889999');
  assert.equal(asTenant.body.bankAccountName, 'NGUYEN VAN CHU TRO');
  assert.equal((await api.get('/api/settings')).status, 401);
});

test('cài đặt: chủ trọ sửa từng phần, phần không gửi giữ nguyên, khách không sửa được', async () => {
  const res = await api.put('/api/settings', { electricityRate: 3800 }, { token: landlordToken });
  assert.equal(res.status, 200);
  assert.equal(res.body.settings.electricityRate, 3800);
  assert.equal(res.body.settings.waterRate, 25000);
  assert.equal(res.body.settings.bankAccountNo, '0388889999');

  const again = await api.get('/api/settings', { token: landlordToken });
  assert.equal(again.body.electricityRate, 3800);

  const bank = await api.put('/api/settings', { bankId: 'ACB', bankName: 'ACB', bankAccountNo: '9876543210', bankAccountName: 'LE THI TEST', internetRate: 0 }, { token: landlordToken });
  assert.equal(bank.status, 200);
  assert.equal(bank.body.settings.bankId, 'ACB');
  assert.equal(bank.body.settings.internetRate, 0);
  assert.equal(bank.body.settings.electricityRate, 3800);

  const blank = await api.put('/api/settings', { trashRate: '', bankName: '  ' }, { token: landlordToken });
  assert.equal(blank.status, 200);
  assert.equal(blank.body.settings.trashRate, 30000, 'ô trống nghĩa là không đổi');
  assert.equal(blank.body.settings.bankName, 'ACB');

  const tenant = await factory.tenant();
  const forbidden = await api.put('/api/settings', { electricityRate: 1 }, { token: await server.login(tenant.email) });
  assert.equal(forbidden.status, 403);
  assert.equal((await api.get('/api/settings', { token: landlordToken })).body.electricityRate, 3800);

  await api.put('/api/settings', { electricityRate: 3500, bankId: 'MB', bankName: 'MB Bank', bankAccountNo: '0388889999', bankAccountName: 'NGUYEN VAN CHU TRO', internetRate: 100000 }, { token: landlordToken });
});

test('cài đặt từ chối đơn giá âm hoặc không phải số, số tài khoản có chữ, chuỗi quá dài', async () => {
  for (const body of [
    { electricityRate: -1 },
    { waterRate: 'nhiều' },
    { internetRate: 1e15 },
    { bankAccountNo: '12ab34' },
    { bankId: 'X'.repeat(30) },
  ]) {
    const res = await api.put('/api/settings', body, { token: landlordToken });
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.ok(res.body.message);
  }
  assert.equal((await api.get('/api/settings', { token: landlordToken })).body.electricityRate, 3500);
});

// ---------------------------------------------------------------- khoản chi

const spent = (year, month, day) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

test('ghi khoản chi: loại mặc định là Khác, gắn được phòng, từ chối số tiền không dương, phòng không có, loại lạ', async () => {
  const room = await factory.room();
  const res = await api.post('/api/expenses', { title: 'Thay vòi nước', amount: 250000, spentAt: '2030-05-20', roomId: room.id, note: 'Phòng cũ' }, { token: landlordToken });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.expense.category, 'OTHER');
  assert.equal(res.body.expense.room.roomCode, room.roomCode);
  assert.equal(res.body.expense.amount, 250000);

  const noRoom = await api.post('/api/expenses', { title: 'Tiền điện khu chung', category: 'UTILITY', amount: '120000', spentAt: '2030-05-21', roomId: '' }, { token: landlordToken });
  assert.equal(noRoom.status, 201);
  assert.equal(noRoom.body.expense.roomId, null);

  for (const [name, body, status] of [
    ['số tiền 0', { title: 'A', amount: 0, spentAt: '2030-05-20' }, 400],
    ['số tiền âm', { title: 'A', amount: -5, spentAt: '2030-05-20' }, 400],
    ['thiếu nội dung', { amount: 5, spentAt: '2030-05-20' }, 400],
    ['thiếu ngày', { title: 'A', amount: 5 }, 400],
    ['ngày hỏng', { title: 'A', amount: 5, spentAt: '31/02/2030' }, 400],
    ['loại lạ', { title: 'A', amount: 5, spentAt: '2030-05-20', category: 'GAME' }, 400],
    ['phòng không có', { title: 'A', amount: 5, spentAt: '2030-05-20', roomId: 999999 }, 404],
  ]) {
    assert.equal((await api.post('/api/expenses', body, { token: landlordToken })).status, status, name);
  }
});

test('danh sách chi phí lọc theo tháng, năm, loại; tháng tính theo giờ Việt Nam', async () => {
  const year = 2031;
  const make = (title, spentAt, category = 'REPAIR', amount = 100000) =>
    api.post('/api/expenses', { title, amount, spentAt, category }, { token: landlordToken });
  await make('Giữa tháng 3', spent(year, 3, 15));
  await make('Cuối tháng 3', spent(year, 3, 31), 'TAX');
  await make('Đầu tháng 4', spent(year, 4, 1), 'REPAIR');
  await make('Năm khác', spent(year + 1, 3, 15));
  // 03:00 sáng ngày 1/4 giờ Việt Nam là 20:00 ngày 31/3 giờ UTC: vẫn thuộc tháng 4
  await server.prisma.expense.create({ data: { title: 'Sát ranh giới', amount: 5000, category: 'OTHER', spentAt: new Date(Date.UTC(year, 2, 31, 20, 0, 0)) } });

  const titles = async (query) => (await api.get(`/api/expenses?${query}`, { token: landlordToken })).body.map((e) => e.title).sort();
  assert.deepEqual(await titles(`month=3&year=${year}`), ['Cuối tháng 3', 'Giữa tháng 3']);
  assert.deepEqual(await titles(`month=4&year=${year}`), ['Sát ranh giới', 'Đầu tháng 4']);
  assert.deepEqual(await titles(`year=${year}`), ['Cuối tháng 3', 'Giữa tháng 3', 'Sát ranh giới', 'Đầu tháng 4']);
  assert.deepEqual(await titles(`year=${year}&category=TAX`), ['Cuối tháng 3']);
  assert.deepEqual(await titles(`year=${year}&category=REPAIR`), ['Giữa tháng 3', 'Đầu tháng 4']);

  assert.equal((await api.get('/api/expenses?month=13', { token: landlordToken })).status, 400);
  assert.equal((await api.get('/api/expenses?category=GAME', { token: landlordToken })).status, 400);
  const sorted = (await api.get(`/api/expenses?year=${year}`, { token: landlordToken })).body.map((e) => e.spentAt);
  assert.deepEqual(sorted, [...sorted].sort().reverse(), 'mới nhất lên đầu');
});

test('sửa khoản chi từng phần, gỡ liên kết phòng bằng null, 404 khi không có', async () => {
  const room = await factory.room();
  const created = await api.post('/api/expenses', { title: 'Cũ', amount: 100000, spentAt: '2030-06-01', roomId: room.id }, { token: landlordToken });
  const id = created.body.expense.id;

  const res = await api.put(`/api/expenses/${id}`, { title: 'Mới', amount: 150000, category: 'SALARY' }, { token: landlordToken });
  assert.equal(res.status, 200);
  assert.equal(res.body.expense.title, 'Mới');
  assert.equal(res.body.expense.amount, 150000);
  assert.equal(res.body.expense.category, 'SALARY');
  assert.equal(res.body.expense.roomId, room.id, 'không gửi roomId thì giữ phòng');
  assert.equal(res.body.expense.spentAt.slice(0, 10), '2030-06-01');

  const unlink = await api.put(`/api/expenses/${id}`, { roomId: null }, { token: landlordToken });
  assert.equal(unlink.body.expense.roomId, null);

  assert.equal((await api.put(`/api/expenses/${id}`, { amount: 0 }, { token: landlordToken })).status, 400);
  assert.equal((await api.put(`/api/expenses/${id}`, { roomId: 999999 }, { token: landlordToken })).status, 404);
  assert.equal((await api.put('/api/expenses/999999', { title: 'x' }, { token: landlordToken })).status, 404);
});

test('xóa khoản chi; xóa phòng không làm mất khoản chi đã gắn mà chỉ gỡ liên kết', async () => {
  const created = await api.post('/api/expenses', { title: 'Sẽ xóa', amount: 1000, spentAt: '2030-06-02' }, { token: landlordToken });
  const id = created.body.expense.id;
  assert.equal((await api.del(`/api/expenses/${id}`, { token: landlordToken })).status, 200);
  assert.equal((await api.del(`/api/expenses/${id}`, { token: landlordToken })).status, 404);

  const room = await factory.room();
  const linked = await api.post('/api/expenses', { title: 'Gắn phòng', amount: 2000, spentAt: '2030-06-03', roomId: room.id }, { token: landlordToken });
  assert.equal((await api.del(`/api/rooms/${room.id}`, { token: landlordToken })).status, 200);
  const kept = await server.prisma.expense.findUnique({ where: { id: linked.body.expense.id } });
  assert.ok(kept);
  assert.equal(kept.roomId, null);
});

test('chỉ chủ trọ quản lý chi phí', async () => {
  const tenant = await factory.tenant();
  const token = await server.login(tenant.email);
  const created = await api.post('/api/expenses', { title: 'Thử', amount: 1000, spentAt: '2030-06-04' }, { token: landlordToken });
  const id = created.body.expense.id;
  assert.equal((await api.get('/api/expenses', { token })).status, 403);
  assert.equal((await api.post('/api/expenses', { title: 'x', amount: 1, spentAt: '2030-06-04' }, { token })).status, 403);
  assert.equal((await api.put(`/api/expenses/${id}`, { title: 'x' }, { token })).status, 403);
  assert.equal((await api.del(`/api/expenses/${id}`, { token })).status, 403);
  assert.equal((await api.get('/api/expenses')).status, 401);
  assert.ok(await server.prisma.expense.findUnique({ where: { id } }));
});
