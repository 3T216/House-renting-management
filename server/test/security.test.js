import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'child_process';
import jwt from 'jsonwebtoken';
import path from 'path';
import { fileURLToPath } from 'url';
import { startTestServer, PASSWORD } from '../test-support/app.js';
import { makeFactories } from '../test-support/factories.js';

let server;
let factory;
let api;
let assertConfig;

before(async () => {
  server = await startTestServer();
  api = server.api;
  factory = makeFactories(server.prisma);
  ({ assertConfig } = await import('../src/config.js'));
});
after(() => server.close());

const goodRegistration = (suffix) => ({
  email: `khach${suffix}@vidu.vn`,
  password: 'matkhau123',
  fullName: 'Khách Đăng Ký',
  phone: '0912345678',
});

test('đăng ký công khai luôn ra Khách thuê dù gửi kèm vai trò Chủ trọ', async () => {
  const res = await api.post('/api/auth/register', { ...goodRegistration('role'), role: 'LANDLORD' });
  assert.equal(res.status, 201);
  assert.equal(res.body.user.role, 'TENANT');

  const dashboard = await api.get('/api/stats/dashboard', { token: res.body.token });
  assert.equal(dashboard.status, 403);
  const stored = await server.prisma.user.findUnique({ where: { email: 'khachrole@vidu.vn' } });
  assert.equal(stored.role, 'TENANT');
});

test('đăng ký từ chối email sai định dạng, mật khẩu ngắn và thiếu họ tên', async () => {
  const badEmail = await api.post('/api/auth/register', { ...goodRegistration('a'), email: 'khong-phai-email' });
  assert.equal(badEmail.status, 400);
  assert.ok(badEmail.body.message);

  const shortPassword = await api.post('/api/auth/register', { ...goodRegistration('b'), password: '1' });
  assert.equal(shortPassword.status, 400);

  const noName = await api.post('/api/auth/register', { ...goodRegistration('c'), fullName: '   ' });
  assert.equal(noName.status, 400);
});

test('đăng ký trùng email trả 409, không phân biệt hoa thường', async () => {
  const first = await api.post('/api/auth/register', goodRegistration('trung'));
  assert.equal(first.status, 201);
  const again = await api.post('/api/auth/register', { ...goodRegistration('trung'), email: 'KhachTrung@Vidu.vn' });
  assert.equal(again.status, 409);
});

test('đăng nhập không phân biệt hoa thường của email và không tiết lộ email có tồn tại hay không', async () => {
  const user = await factory.tenant();
  const upper = await api.post('/api/auth/login', { email: user.email.toUpperCase(), password: PASSWORD });
  assert.equal(upper.status, 200);

  const wrongPassword = await api.post('/api/auth/login', { email: user.email, password: 'sai-mat-khau' });
  const unknownEmail = await api.post('/api/auth/login', { email: 'khong-ton-tai@vidu.vn', password: 'sai-mat-khau' });
  assert.equal(wrongPassword.status, 401);
  assert.equal(unknownEmail.status, 401);
  assert.equal(wrongPassword.body.message, unknownEmail.body.message);
});

test('đăng nhập sai quá nhiều lần thì bị chặn 429, kể cả khi sau đó gõ đúng', async () => {
  const user = await factory.tenant();
  for (let i = 0; i < 10; i += 1) {
    const res = await api.post('/api/auth/login', { email: user.email, password: `sai-lan-${i}` });
    assert.equal(res.status, 401, `lần sai thứ ${i + 1}`);
  }
  const blocked = await api.post('/api/auth/login', { email: user.email, password: `sai-lan-11` });
  assert.equal(blocked.status, 429);
  const correct = await api.post('/api/auth/login', { email: user.email, password: PASSWORD });
  assert.equal(correct.status, 429);

  // Tài khoản khác không bị liên lụy
  const other = await factory.tenant();
  const ok = await api.post('/api/auth/login', { email: other.email, password: PASSWORD });
  assert.equal(ok.status, 200);
});

test('đăng nhập đúng thì xóa bộ đếm lần sai', async () => {
  const user = await factory.tenant();
  for (let i = 0; i < 9; i += 1) {
    await api.post('/api/auth/login', { email: user.email, password: 'sai' });
  }
  const ok = await api.post('/api/auth/login', { email: user.email, password: PASSWORD });
  assert.equal(ok.status, 200);
  for (let i = 0; i < 9; i += 1) {
    const res = await api.post('/api/auth/login', { email: user.email, password: 'sai' });
    assert.equal(res.status, 401);
  }
});

test('phiên hỏng, hết hạn, ký sai khóa hoặc của người đã bị xóa đều trả 401', async () => {
  const user = await factory.tenant();
  const secret = process.env.JWT_SECRET;
  const payload = { id: user.id, email: user.email, role: user.role, fullName: user.fullName };

  const cases = {
    'chuỗi bậy': 'khong-phai-token',
    'hết hạn': jwt.sign(payload, secret, { expiresIn: -10 }),
    'ký sai khóa': jwt.sign(payload, 'khoa-khac-hoan-toan-0123456789'),
    'người dùng không còn': jwt.sign({ ...payload, id: 999999 }, secret, { expiresIn: '1h' }),
  };
  for (const [name, token] of Object.entries(cases)) {
    const res = await api.get('/api/auth/me', { token });
    assert.equal(res.status, 401, name);
    assert.ok(res.body.message, name);
  }
});

test('vai trò lấy từ cơ sở dữ liệu chứ không tin nội dung trong token', async () => {
  const user = await factory.tenant();
  const forged = jwt.sign(
    { id: user.id, email: user.email, role: 'LANDLORD', fullName: user.fullName },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
  const res = await api.get('/api/stats/dashboard', { token: forged });
  assert.equal(res.status, 403);
});

test('thiếu JWT_SECRET hoặc để giá trị mẫu thì máy chủ không khởi động và báo lỗi rõ', () => {
  const serverJs = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'server.js');
  // Đặt giá trị rỗng thay vì xóa biến: Prisma tự nạp server/.env cho biến chưa được đặt
  for (const secret of ['', 'your_jwt_secret_key_here']) {
    const env = { ...process.env, NODE_ENV: 'test', PORT: '0', JWT_SECRET: secret };
    const result = spawnSync(process.execPath, [serverJs], { env, encoding: 'utf8', timeout: 20000 });
    assert.equal(result.status, 1, `JWT_SECRET=${JSON.stringify(secret)} phải làm máy chủ thoát với mã 1`);
    assert.match(result.stderr, /JWT_SECRET/);
  }
});

test('khóa JWT thiếu hoặc là giá trị mẫu bị từ chối, khóa thật được nhận', () => {
  const saved = process.env.JWT_SECRET;
  try {
    for (const bad of [undefined, '', '   ', 'your_jwt_secret_key_here']) {
      if (bad === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = bad;
      assert.throws(() => assertConfig(), /JWT_SECRET/, JSON.stringify(bad));
    }
    process.env.JWT_SECRET = 'mot-khoa-that-du-dai-0123456789';
    assert.doesNotThrow(() => assertConfig());
  } finally {
    process.env.JWT_SECRET = saved;
  }
});

test('cấu hình công khai cho giao diện: chế độ demo và độ dài mật khẩu tối thiểu', async () => {
  const res = await api.get('/api/config');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { demoMode: true, passwordMinLength: 6 });
});

test('thông tin trả về không bao giờ chứa mật khẩu đã băm', async () => {
  const user = await factory.tenant();
  const token = await server.login(user.email);
  const me = await api.get('/api/auth/me', { token });
  assert.equal(me.status, 200);
  assert.equal(JSON.stringify(me.body).includes('password'), false);
});

test('đổi mật khẩu cần mật khẩu cũ đúng và mật khẩu mới đủ dài', async () => {
  const user = await factory.tenant();
  const token = await server.login(user.email);

  const short = await api.put('/api/auth/change-password', { oldPassword: PASSWORD, newPassword: '12' }, { token });
  assert.equal(short.status, 400);
  const wrongOld = await api.put('/api/auth/change-password', { oldPassword: 'sai', newPassword: 'matkhaumoi1' }, { token });
  assert.equal(wrongOld.status, 400);
  const ok = await api.put('/api/auth/change-password', { oldPassword: PASSWORD, newPassword: 'matkhaumoi1' }, { token });
  assert.equal(ok.status, 200);
  const relogin = await api.post('/api/auth/login', { email: user.email, password: 'matkhaumoi1' });
  assert.equal(relogin.status, 200);
});
