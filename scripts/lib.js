// Hàm dùng chung cho các script cài đặt (chạy được trên Windows, macOS, Linux).
// Chỉ dùng module có sẵn của Node, vì lúc chạy setup lần đầu chưa cài thư viện nào.
const { spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SERVER = path.join(ROOT, 'server');
const CLIENT = path.join(ROOT, 'client');
const ENV_FILE = path.join(SERVER, '.env');
const ENV_EXAMPLE = path.join(SERVER, '.env.example');

const PLACEHOLDER_SECRETS = ['', 'your_jwt_secret_key_here', 'changeme'];

function log(msg) {
  console.log(`\n=== ${msg}`);
}

function fail(msg) {
  console.error(`\nLỖI: ${msg}`);
  process.exit(1);
}

// Chạy một lệnh, in thẳng ra màn hình. shell:true để gọi được npm.cmd trên Windows.
// Trả về { status, output } khi capture = true (dùng để nhận ra mã lỗi của Prisma).
function run(command, cwd, { capture = false, env = {} } = {}) {
  console.log(`> ${command}   (trong ${path.relative(ROOT, cwd) || '.'})`);
  const result = spawnSync(command, {
    cwd,
    shell: true,
    stdio: capture ? ['inherit', 'pipe', 'pipe'] : 'inherit',
    encoding: 'utf8',
    env: { ...process.env, PRISMA_HIDE_UPDATE_MESSAGE: '1', ...env },
  });
  const output = capture ? `${result.stdout || ''}${result.stderr || ''}` : '';
  if (capture) process.stdout.write(output);
  return { status: result.status, output };
}

function runOrFail(command, cwd, options) {
  const result = run(command, cwd, options);
  if (result.status !== 0) fail(`Lệnh "${command}" không chạy được (mã ${result.status}).`);
  return result;
}

function checkNodeVersion() {
  const major = Number(process.versions.node.split('.')[0]);
  if (major < 20) {
    fail(`Cần Node.js 20 trở lên (đang dùng ${process.versions.node}). Nên dùng bản 22 LTS.`);
  }
}

function randomSecret() {
  return crypto.randomBytes(48).toString('hex');
}

// Tạo server/.env từ .env.example nếu chưa có. Khóa JWT luôn là chuỗi ngẫu nhiên
// của riêng máy này; tệp .env đã có thì chỉ thay khóa khi nó còn là giá trị mẫu.
function ensureEnvFile() {
  if (!fs.existsSync(ENV_FILE)) {
    const example = fs.readFileSync(ENV_EXAMPLE, 'utf8');
    const content = /^JWT_SECRET=.*$/m.test(example)
      ? example.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET="${randomSecret()}"`)
      : `${example.trimEnd()}\nJWT_SECRET="${randomSecret()}"\n`;
    fs.writeFileSync(ENV_FILE, content);
    console.log('Đã tạo server/.env với khóa JWT ngẫu nhiên.');
    return;
  }

  const current = fs.readFileSync(ENV_FILE, 'utf8');
  const match = current.match(/^JWT_SECRET=(.*)$/m);
  const value = match ? match[1].trim().replace(/^["']|["']$/g, '') : '';
  if (PLACEHOLDER_SECRETS.includes(value)) {
    const line = `JWT_SECRET="${randomSecret()}"`;
    const next = match ? current.replace(/^JWT_SECRET=.*$/m, line) : `${current.trimEnd()}\n${line}\n`;
    fs.writeFileSync(ENV_FILE, next);
    console.log('server/.env đã có, thay khóa JWT mẫu bằng khóa ngẫu nhiên (giữ nguyên các dòng khác).');
  } else {
    console.log('server/.env đã có, giữ nguyên.');
  }
}

module.exports = { ROOT, SERVER, CLIENT, ENV_FILE, log, fail, run, runOrFail, checkNodeVersion, ensureEnvFile };
