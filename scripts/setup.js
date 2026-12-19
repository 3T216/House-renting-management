// npm run setup: đưa một bản clone mới về trạng thái chạy được.
//
// Chạy lại nhiều lần vẫn an toàn: .env đã có thì giữ, migration chỉ áp phần chưa áp,
// dữ liệu mẫu chỉ nạp khi cơ sở dữ liệu còn trống (tệp seed tự kiểm).
// Muốn làm mới dữ liệu thì dùng npm run db:reset (xóa hết, nạp lại).
const { ROOT, SERVER, CLIENT, log, fail, run, runOrFail, checkNodeVersion, ensureEnvFile } = require('./lib');

checkNodeVersion();

log('1/5 Cài thư viện (gốc, server, client)');
runOrFail('npm install', ROOT);
runOrFail('npm install', SERVER);
runOrFail('npm install', CLIENT);

log('2/5 Tạo server/.env');
ensureEnvFile();

log('3/5 Sinh Prisma Client');
runOrFail('npx prisma generate', SERVER);

log('4/5 Tạo / cập nhật cấu trúc cơ sở dữ liệu');
const deploy = run('npx prisma migrate deploy', SERVER, { capture: true });
if (deploy.status !== 0) {
  if (deploy.output.includes('P3005')) {
    fail(
      'Cơ sở dữ liệu cũ được tạo bằng "db push" nên chưa có lịch sử migration.\n' +
        'Nếu không cần giữ dữ liệu cũ, chạy: npm run db:reset'
    );
  }
  fail('Không áp dụng được migration.');
}

log('5/5 Nạp dữ liệu mẫu (chỉ khi cơ sở dữ liệu trống)');
runOrFail('node prisma/seed.js', SERVER);

console.log('\nXong. Chạy: npm run dev  (giao diện http://localhost:5173, máy chủ http://localhost:5000)');
console.log('Đăng nhập thử: admin@gmail.com / admin123');
