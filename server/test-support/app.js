// Dựng máy chủ thật trên cổng ngẫu nhiên với cơ sở dữ liệu SQLite riêng cho từng tệp test.
//
// Phải gọi startTestServer() trước khi nạp bất kỳ module nào của src/ (kể cả prisma.js):
// hàm này đặt biến môi trường rồi mới import động, nên mọi tệp test đều import src/ qua
// giá trị trả về chứ không import trực tiếp.
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEST_TMP = path.join(serverDir, '.test-tmp');
const TEMPLATE_DB = path.join(TEST_TMP, 'template.db');

export const PASSWORD = 'matkhau123';

export async function startTestServer(env = {}) {
  if (!fs.existsSync(TEMPLATE_DB)) {
    throw new Error('Chưa có cơ sở dữ liệu mẫu: chạy test bằng "npm test" trong thư mục server.');
  }
  const dbFile = path.join(TEST_TMP, `test-${process.pid}-${crypto.randomBytes(4).toString('hex')}.db`);
  fs.copyFileSync(TEMPLATE_DB, dbFile);
  const uploadsDir = path.join(TEST_TMP, `uploads-${path.basename(dbFile, '.db')}`);

  Object.assign(process.env, {
    NODE_ENV: 'test',
    DATABASE_URL: `file:${dbFile.replace(/\\/g, '/')}`,
    JWT_SECRET: 'khoa-chi-dung-cho-test-0123456789abcdef',
    DEMO_MODE: 'true',
    CORS_ORIGIN: '',
    UPLOADS_DIR: uploadsDir,
    ELECTRICITY_RATE: '3500',
    WATER_RATE: '25000',
    INTERNET_RATE: '100000',
    TRASH_RATE: '30000',
    BANK_ID: 'MB',
    BANK_NAME: 'MB Bank',
    BANK_ACCOUNT_NO: '0388889999',
    BANK_ACCOUNT_NAME: 'NGUYEN VAN CHU TRO',
    ...env,
  });

  const { createApp } = await import('../src/app.js');
  const { default: prisma } = await import('../src/prisma.js');

  const server = createApp().listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  async function request(method, urlPath, { token, body, form, headers = {} } = {}) {
    const init = { method, headers: { ...headers } };
    if (token) init.headers.Authorization = `Bearer ${token}`;
    if (form) {
      init.body = form;
    } else if (body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    const res = await fetch(baseUrl + urlPath, init);
    const buffer = Buffer.from(await res.arrayBuffer());
    const type = res.headers.get('content-type') || '';
    let data = null;
    if (type.includes('application/json')) data = JSON.parse(buffer.toString('utf8'));
    return { status: res.status, body: data, buffer, headers: res.headers };
  }

  const api = {
    get: (p, o) => request('GET', p, o),
    post: (p, body, o) => request('POST', p, { ...o, body }),
    put: (p, body, o) => request('PUT', p, { ...o, body }),
    del: (p, o) => request('DELETE', p, o),
    upload: (p, form, o) => request('POST', p, { ...o, form }),
    raw: request,
  };

  async function login(email, password = PASSWORD) {
    const res = await api.post('/api/auth/login', { email, password });
    if (res.status !== 200) throw new Error(`Đăng nhập ${email} thất bại: ${res.status} ${JSON.stringify(res.body)}`);
    return res.body.token;
  }

  async function close() {
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
    for (const suffix of ['', '-journal', '-wal', '-shm']) fs.rmSync(dbFile + suffix, { force: true });
    fs.rmSync(uploadsDir, { recursive: true, force: true });
  }

  return { baseUrl, api, login, prisma, close, uploadsDir, dbFile };
}
