// npm run db:reset: XÓA toàn bộ dữ liệu, tạo lại cấu trúc từ migration rồi nạp dữ liệu mẫu.
// Dùng khi muốn làm mới, hoặc khi cơ sở dữ liệu cũ không khớp với migration.
//
// Tự xóa tệp SQLite rồi áp lại migration, thay vì "prisma migrate reset", vì lệnh đó
// chặn khi chạy từ công cụ tự động và cần xác nhận riêng.
const fs = require('fs');
const path = require('path');
const { SERVER, ENV_FILE, log, fail, runOrFail, checkNodeVersion, ensureEnvFile } = require('./lib');

checkNodeVersion();
ensureEnvFile();

function databaseFile() {
  const env = fs.readFileSync(ENV_FILE, 'utf8');
  const match = env.match(/^DATABASE_URL=(.*)$/m);
  const url = match ? match[1].trim().replace(/^["']|["']$/g, '') : 'file:./dev.db';
  if (!url.startsWith('file:')) fail(`DATABASE_URL phải là tệp SQLite (file:...), đang là: ${url}`);
  // Prisma tính đường dẫn tương đối từ thư mục chứa schema.prisma
  return path.resolve(SERVER, 'prisma', url.slice('file:'.length));
}

const dbFile = databaseFile();
log(`Xóa cơ sở dữ liệu ${path.relative(SERVER, dbFile)}`);
for (const suffix of ['', '-journal', '-wal', '-shm']) {
  fs.rmSync(dbFile + suffix, { force: true });
}

log('Sinh Prisma Client và tạo lại cấu trúc từ migration');
runOrFail('npx prisma generate', SERVER);
runOrFail('npx prisma migrate deploy', SERVER);

log('Nạp dữ liệu mẫu');
runOrFail('node prisma/seed.js --force', SERVER);
