import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'child_process';
import fs from 'fs';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import { PrismaClient } from '@prisma/client';

// Máy chủ tự áp migration (và nạp dữ liệu mẫu nếu được bật) lúc khởi động, để chạy trên máy trống
// (Docker, Render) chỉ cần đặt biến môi trường, không cần chạy lệnh Prisma bằng tay.
const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const scratch = fs.mkdtempSync(path.join(serverDir, '.test-tmp', 'startup-'));
const sqliteUrl = (name) => `file:${path.join(scratch, name).replace(/\\/g, '/')}`;

const { migrateDatabase, seedIfEmpty } = await import('../src/startup.js');
const config = await import('../src/config.js');

after(() => fs.rmSync(scratch, { recursive: true, force: true }));

const withEnv = (overrides, fn) => {
  const saved = Object.fromEntries(Object.keys(overrides).map((key) => [key, process.env[key]]));
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    return fn();
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
};

async function inspectDb(url, run) {
  const client = new PrismaClient({ datasourceUrl: url });
  try {
    return await run(client);
  } finally {
    await client.$disconnect();
  }
}

const tableNames = (client) => client.$queryRaw`SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`;

test('bật tắt tự động áp migration và nạp mẫu theo biến môi trường, mặc định theo chế độ chạy', () => {
  assert.equal(withEnv({ NODE_ENV: 'production', AUTO_MIGRATE: undefined }, () => config.autoMigrate()), true, 'production tự áp migration');
  assert.equal(withEnv({ NODE_ENV: 'development', AUTO_MIGRATE: undefined }, () => config.autoMigrate()), false, 'dev tự khởi động lại liên tục nên không tự áp');
  assert.equal(withEnv({ NODE_ENV: 'production', AUTO_MIGRATE: 'false' }, () => config.autoMigrate()), false);
  assert.equal(withEnv({ NODE_ENV: 'development', AUTO_MIGRATE: 'TRUE' }, () => config.autoMigrate()), true);
  assert.equal(withEnv({ NODE_ENV: 'production', AUTO_MIGRATE: 'có' }, () => config.autoMigrate()), true, 'giá trị lạ thì theo mặc định');

  assert.equal(withEnv({ AUTO_SEED: undefined }, () => config.autoSeed()), false, 'dữ liệu mẫu chỉ nạp khi được bật');
  assert.equal(withEnv({ AUTO_SEED: 'true' }, () => config.autoSeed()), true);
});

test('cơ sở dữ liệu mới tinh được tạo đủ bảng, chạy lại lần hai không đổi gì', async () => {
  const url = sqliteUrl('migrate.db');
  const env = { ...process.env, DATABASE_URL: url };

  const first = migrateDatabase({ env });
  assert.equal(first.applied, true);
  const tables = (await inspectDb(url, tableNames)).map((row) => row.name);
  for (const name of ['User', 'Room', 'Contract', 'Invoice', 'UtilityReading', 'Notification', 'Setting', 'Expense', '_prisma_migrations']) {
    assert.ok(tables.includes(name), `thiếu bảng ${name}`);
  }
  const columns = await inspectDb(url, (client) => client.$queryRaw`PRAGMA table_info("Notification")`);
  assert.ok(columns.some((c) => c.name === 'source'), 'migration mới nhất đã áp dụng');

  const second = migrateDatabase({ env });
  assert.equal(second.applied, false);
});

test('không tạo được cơ sở dữ liệu thì báo lỗi rõ chứ không im lặng chạy tiếp', () => {
  // Địa chỉ không phải SQLite: Prisma từ chối ngay, không phụ thuộc hệ điều hành hay quyền ghi thư mục
  const env = { ...process.env, DATABASE_URL: 'mysql://khong-dung-duoc/x' };
  assert.throws(() => migrateDatabase({ env }), /Không áp dụng được migration/);
});

test('nạp dữ liệu mẫu chỉ khi cơ sở dữ liệu còn trống', async () => {
  const url = sqliteUrl('seed.db');
  const env = { ...process.env, DATABASE_URL: url };
  migrateDatabase({ env });
  const counts = () => inspectDb(url, async (client) => ({ users: await client.user.count(), rooms: await client.room.count() }));
  assert.deepEqual(await counts(), { users: 0, rooms: 0 });

  assert.equal(seedIfEmpty({ env }).seeded, true);
  const seeded = await counts();
  assert.ok(seeded.users >= 5 && seeded.rooms >= 5, `dữ liệu mẫu: ${JSON.stringify(seeded)}`);

  // Lần khởi động sau, dữ liệu đã có thì không được nạp đè
  assert.equal(seedIfEmpty({ env }).seeded, false);
  assert.deepEqual(await counts(), seeded);
});

// Cổng thử trong dải 5100-5199, bắt đầu từ một điểm ngẫu nhiên để các lượt chạy song song ít đụng nhau.
async function freePort() {
  const start = 5100 + Math.floor(Math.random() * 100);
  for (let i = 0; i < 100; i++) {
    const port = 5100 + ((start - 5100 + i) % 100);
    const free = await new Promise((resolve) => {
      const probe = net.createServer();
      probe.once('error', () => resolve(false));
      probe.listen(port, '127.0.0.1', () => probe.close(() => resolve(true)));
    });
    if (free) return port;
  }
  throw new Error('Không còn cổng trống trong dải 5100-5199.');
}

async function waitFor(check, { tries = 150, delayMs = 200 } = {}) {
  for (let i = 0; i < tries; i++) {
    const value = await check();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  return null;
}

test('máy chủ production khởi động trên cơ sở dữ liệu trống: tự áp migration, tự nạp mẫu, đăng nhập được', async () => {
  const port = await freePort();
  const dataDir = path.join(scratch, 'data');
  fs.mkdirSync(dataDir);
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: serverDir,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(port),
      DATABASE_URL: `file:${path.join(dataDir, 'house.db').replace(/\\/g, '/')}`,
      UPLOADS_DIR: path.join(dataDir, 'uploads'),
      JWT_SECRET: 'khoa-thu-khoi-dong-0123456789abcdef0123456789abcdef',
      AUTO_SEED: 'true',
      CLIENT_DIST_DIR: path.join(scratch, 'khong-co-giao-dien'),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (chunk) => (output += chunk));
  child.stderr.on('data', (chunk) => (output += chunk));
  const exited = new Promise((resolve) => child.once('exit', resolve));

  try {
    const base = `http://127.0.0.1:${port}`;
    const health = await waitFor(async () => {
      if (child.exitCode !== null) return null;
      try {
        const res = await fetch(`${base}/api/health`);
        return res.ok ? res : null;
      } catch {
        return null;
      }
    });
    assert.ok(health, `máy chủ không lên được:\n${output}`);
    assert.match(output, /migration/i, 'ghi log việc áp migration');

    const login = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@gmail.com', password: 'admin123' }),
    });
    assert.equal(login.status, 200, `đăng nhập tài khoản mẫu: ${await login.clone().text()}`);
    const { token, user } = await login.json();
    assert.equal(user.role, 'LANDLORD');

    const rooms = await fetch(`${base}/api/rooms`, { headers: { Authorization: `Bearer ${token}` } });
    assert.equal(rooms.status, 200);
    assert.ok((await rooms.json()).length >= 5, 'có phòng mẫu');
  } finally {
    child.kill();
    await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 5000))]);
  }
});

test('máy chủ không lên nếu migration hỏng, và nói rõ lý do', async () => {
  const port = await freePort();
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: serverDir,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(port),
      DATABASE_URL: 'mysql://khong-dung-duoc/x',
      JWT_SECRET: 'khoa-thu-khoi-dong-0123456789abcdef0123456789abcdef',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (chunk) => (output += chunk));
  child.stderr.on('data', (chunk) => (output += chunk));
  const code = await new Promise((resolve) => {
    const timer = setTimeout(() => {
      child.kill();
      resolve('treo');
    }, 60000);
    child.once('exit', (exitCode) => {
      clearTimeout(timer);
      resolve(exitCode);
    });
  });
  assert.equal(code, 1, output);
  assert.match(output, /Không khởi động được máy chủ/);
  assert.match(output, /Không áp dụng được migration/);
});
