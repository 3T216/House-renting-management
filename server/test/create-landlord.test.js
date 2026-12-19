import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import { startTestServer } from '../test-support/app.js';
import { makeFactories } from '../test-support/factories.js';

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let server;

before(async () => {
  server = await startTestServer();
});
after(() => server.close());

function run(args, password) {
  const env = { ...process.env };
  if (password === undefined) delete env.LANDLORD_PASSWORD;
  else env.LANDLORD_PASSWORD = password;
  const result = spawnSync(process.execPath, ['tools/create-landlord.js', ...args], { cwd: serverDir, encoding: 'utf8', env });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

test('tạo chủ trọ, chặn tạo người thứ hai, đặt lại mật khẩu', async () => {
  const tenant = await makeFactories(server.prisma).tenant();

  // Đầu vào sai thì không tạo gì
  assert.equal(run([]).status, 1);
  assert.match(run(['--email', 'sai', '--name', 'A'], 'matkhau1').output, /Email không hợp lệ/);
  assert.match(run(['--email', 'chu@vidu.vn', '--name', 'A'], '123').output, /tối thiểu 6 ký tự/);
  assert.match(run(['--email', tenant.email, '--name', 'A'], 'matkhau1').output, /khách thuê/);
  assert.equal(await server.prisma.user.count({ where: { role: 'LANDLORD' } }), 0);

  const created = run(['--email', 'Chu@vidu.vn', '--name', 'Nguyễn Văn A'], 'matkhau1');
  assert.equal(created.status, 0, created.output);
  assert.ok(!created.output.includes('matkhau1'), 'không in lại mật khẩu người dùng đã đặt');
  const token = await server.login('chu@vidu.vn', 'matkhau1');
  assert.equal((await server.api.get('/api/tenants', { token })).status, 200);

  const second = run(['--email', 'khac@vidu.vn', '--name', 'B'], 'matkhau2');
  assert.equal(second.status, 1);
  assert.match(second.output, /Đã có tài khoản chủ trọ/);

  const reset = run(['--reset-password']);
  assert.equal(reset.status, 0, reset.output);
  const password = reset.output.match(/một lần\): (\S+)/)[1];
  await server.login('chu@vidu.vn', password);
  assert.equal((await server.api.post('/api/auth/login', { email: 'chu@vidu.vn', password: 'matkhau1' })).status, 401);
});
