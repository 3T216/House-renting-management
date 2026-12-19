import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../test-support/app.js';
import { makeFactories } from '../test-support/factories.js';

let server;
let factory;

before(async () => {
  server = await startTestServer();
  factory = makeFactories(server.prisma);
});
after(() => server.close());

test('kiểm tra sức khỏe máy chủ', async () => {
  const res = await server.api.get('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'OK');
});

test('đăng nhập đúng trả token, sai mật khẩu trả 401', async () => {
  const user = await factory.landlord();
  const ok = await server.api.post('/api/auth/login', { email: user.email, password: 'matkhau123' });
  assert.equal(ok.status, 200);
  assert.ok(ok.body.token);
  assert.equal(ok.body.user.password, undefined);

  const bad = await server.api.post('/api/auth/login', { email: user.email, password: 'sai-mat-khau' });
  assert.equal(bad.status, 401);
});

test('API cần đăng nhập trả 401 khi thiếu token', async () => {
  const res = await server.api.get('/api/rooms');
  assert.equal(res.status, 401);
});
