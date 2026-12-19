import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { startTestServer } from '../test-support/app.js';

// import.meta.dirname chỉ có từ Node 20.11, nên tính từ import.meta.url để chạy được trên mọi bản Node 20
const testTmp = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '.test-tmp');
const tmpRoot = fs.mkdtempSync(path.join(testTmp, 'dist-'));
const dist = path.join(tmpRoot, 'dist');
const emptyDist = path.join(tmpRoot, 'empty');
const INDEX_HTML = '<!doctype html><html><body><div id="root">Nhà trọ</div></body></html>';
const ASSET_JS = 'console.log("tai san");';

let server;
let createApp;
const extra = [];

before(async () => {
  fs.mkdirSync(path.join(dist, 'assets'), { recursive: true });
  fs.mkdirSync(emptyDist, { recursive: true });
  fs.writeFileSync(path.join(dist, 'index.html'), INDEX_HTML);
  fs.writeFileSync(path.join(dist, 'assets', 'app-abc123.js'), ASSET_JS);
  fs.writeFileSync(path.join(tmpRoot, 'bi-mat.txt'), 'không được lộ');

  server = await startTestServer({ NODE_ENV: 'production', CLIENT_DIST_DIR: dist });
  ({ createApp } = await import('../src/app.js'));
});

after(async () => {
  for (const s of extra) await new Promise((resolve) => s.close(resolve));
  await server.close();
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

// Dựng thêm một ứng dụng cùng tiến trình với cấu hình khác (cấu hình được đọc lúc createApp).
async function startApp(env) {
  const saved = {};
  for (const key of Object.keys(env)) saved[key] = process.env[key];
  Object.assign(process.env, env);
  const s = createApp().listen(0);
  await new Promise((resolve) => s.once('listening', resolve));
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  extra.push(s);
  return `http://127.0.0.1:${s.address().port}`;
}

const withOrigin = (origin) => ({ headers: { Origin: origin } });

test('production: phục vụ index.html ở gốc và không cho trình duyệt giữ bản cũ', async () => {
  const res = await server.api.get('/');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/html/);
  assert.equal(res.buffer.toString('utf8'), INDEX_HTML);
  assert.match(res.headers.get('cache-control'), /no-cache/);
});

test('production: đường dẫn của giao diện (tải lại /rooms, /invoices/12) trả index.html để React Router xử lý', async () => {
  for (const url of ['/rooms', '/invoices/12', '/login', '/a/b/c']) {
    const res = await server.api.get(url);
    assert.equal(res.status, 200, url);
    assert.equal(res.buffer.toString('utf8'), INDEX_HTML, url);
  }
});

test('production: tệp trong assets được trả đúng loại và cho cache lâu', async () => {
  const res = await server.api.get('/assets/app-abc123.js');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /javascript/);
  assert.match(res.headers.get('cache-control'), /immutable/);
  assert.equal(res.buffer.toString('utf8'), ASSET_JS);
});

test('production: tệp có đuôi mà không tồn tại (gói cũ sau khi cập nhật) trả 404, không trả index.html giả làm mã JavaScript', async () => {
  for (const url of ['/assets/app-cu.js', '/favicon.ico', '/assets/style.css']) {
    const res = await server.api.get(url);
    assert.equal(res.status, 404, url);
    assert.doesNotMatch(res.headers.get('content-type'), /text\/html/, url);
  }
  // Đối chứng dương: đường dẫn của giao diện không đuôi vẫn ra index.html
  assert.equal((await server.api.get('/rooms')).status, 200);
});

test('production: đường dẫn /api không bị index.html nuốt, API vẫn chạy', async () => {
  const unknown = await server.api.get('/api/khong-co-dau');
  assert.equal(unknown.status, 404);
  assert.match(unknown.headers.get('content-type'), /application\/json/);
  assert.ok(unknown.body.message);

  const health = await server.api.get('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.status, 'OK');
  assert.equal((await server.api.get('/api/rooms')).status, 401);
});

test('production: không đọc được tệp ngoài thư mục giao diện bằng đường dẫn ../', async () => {
  const get = (rawPath) =>
    new Promise((resolve, reject) => {
      const url = new URL(server.baseUrl);
      http.get({ host: url.hostname, port: url.port, path: rawPath }, (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') }));
      }).on('error', reject);
    });
  for (const rawPath of ['/../bi-mat.txt', '/..%2fbi-mat.txt', '/%2e%2e/bi-mat.txt', '/assets/..%2f..%2fbi-mat.txt', '/..%5cbi-mat.txt']) {
    const res = await get(rawPath);
    assert.equal(res.body.includes('không được lộ'), false, rawPath);
  }
  // Đối chứng dương: cùng hàm get đọc được tệp hợp lệ
  assert.equal((await get('/assets/app-abc123.js')).body, ASSET_JS);
});

test('production: chưa build giao diện thì API vẫn chạy, đường dẫn khác trả 404 JSON chứ không phải trang lỗi HTML', async () => {
  const base = await startApp({ NODE_ENV: 'production', CLIENT_DIST_DIR: emptyDist });
  const page = await fetch(`${base}/rooms`);
  assert.equal(page.status, 404);
  assert.match(page.headers.get('content-type'), /application\/json/);
  assert.ok((await page.json()).message);
  assert.equal((await fetch(`${base}/api/health`)).status, 200);
});

test('ngoài production không phục vụ giao diện: đường dẫn lạ trả 404 JSON', async () => {
  const base = await startApp({ NODE_ENV: 'test', CLIENT_DIST_DIR: dist });
  const res = await fetch(`${base}/rooms`);
  assert.equal(res.status, 404);
  assert.match(res.headers.get('content-type'), /application\/json/);
});

test('CORS mặc định khi dev: chỉ cho giao diện Vite ở localhost:5173', async () => {
  const base = await startApp({ NODE_ENV: 'development', CORS_ORIGIN: '' });
  const allowed = await fetch(`${base}/api/health`, withOrigin('http://localhost:5173'));
  assert.equal(allowed.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  const evil = await fetch(`${base}/api/health`, withOrigin('https://evil.example'));
  assert.equal(evil.status, 200);
  assert.equal(evil.headers.get('access-control-allow-origin'), null);
});

test('CORS theo biến CORS_ORIGIN: chỉ các nguồn trong danh sách được phép, kể cả với yêu cầu kiểm tra trước', async () => {
  const base = await startApp({ NODE_ENV: 'production', CORS_ORIGIN: 'https://nhatro.example, https://admin.nhatro.example' });
  for (const origin of ['https://nhatro.example', 'https://admin.nhatro.example']) {
    const res = await fetch(`${base}/api/health`, withOrigin(origin));
    assert.equal(res.headers.get('access-control-allow-origin'), origin);
  }
  assert.equal((await fetch(`${base}/api/health`, withOrigin('https://evil.example'))).headers.get('access-control-allow-origin'), null);
  assert.equal((await fetch(`${base}/api/health`, withOrigin('http://localhost:5173'))).headers.get('access-control-allow-origin'), null);

  const preflight = await fetch(`${base}/api/invoices/1/verify-payment`, {
    method: 'OPTIONS',
    headers: { Origin: 'https://nhatro.example', 'Access-Control-Request-Method': 'PUT', 'Access-Control-Request-Headers': 'authorization,content-type' },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://nhatro.example');
  assert.match(preflight.headers.get('access-control-allow-methods'), /PUT/);

  const badPreflight = await fetch(`${base}/api/invoices/1/verify-payment`, {
    method: 'OPTIONS',
    headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'PUT' },
  });
  assert.equal(badPreflight.headers.get('access-control-allow-origin'), null);
});

test('CORS: production để trống thì chỉ cùng nguồn, dấu * thì mở cho mọi nơi', async () => {
  const closed = await startApp({ NODE_ENV: 'production', CORS_ORIGIN: '' });
  for (const origin of ['http://localhost:5173', 'https://evil.example']) {
    assert.equal((await fetch(`${closed}/api/health`, withOrigin(origin))).headers.get('access-control-allow-origin'), null, origin);
  }
  const open = await startApp({ NODE_ENV: 'production', CORS_ORIGIN: '*' });
  const res = await fetch(`${open}/api/health`, withOrigin('https://bat.ky.dau'));
  assert.equal(res.headers.get('access-control-allow-origin'), 'https://bat.ky.dau');
});
