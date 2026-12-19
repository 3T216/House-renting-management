// npm start: chạy máy chủ ở chế độ production.
//
// Express phục vụ luôn giao diện đã build (client/dist) nên chỉ cần một tiến trình, một cổng (PORT, mặc định 5000).
// Ở chế độ này CORS đóng với mọi nguồn khác trừ khi server/.env đặt CORS_ORIGIN.
// Đặt NODE_ENV qua spawn thay vì viết "NODE_ENV=production node ..." trong package.json để chạy được cả trên Windows.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { SERVER, CLIENT, ENV_FILE, fail, checkNodeVersion } = require('./lib');

checkNodeVersion();

if (!fs.existsSync(ENV_FILE)) fail('Chưa có server/.env. Chạy "npm run setup" trước.');
if (!fs.existsSync(path.join(CLIENT, 'dist', 'index.html'))) {
  console.warn('Chưa có client/dist: chạy "npm run build" để build giao diện. Máy chủ vẫn chạy nhưng chỉ có API.');
}

const result = spawnSync(process.execPath, ['src/server.js'], {
  cwd: SERVER,
  stdio: 'inherit',
  env: { ...process.env, NODE_ENV: 'production' },
});
process.exit(result.status ?? 1);
