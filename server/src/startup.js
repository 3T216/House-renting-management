// Việc làm một lần lúc máy chủ khởi động, trước khi mở cổng:
//  - áp các migration chưa áp (prisma migrate deploy) để máy mới tinh chạy được mà không cần gõ lệnh Prisma;
//  - nạp dữ liệu mẫu nếu được bật (AUTO_SEED) và cơ sở dữ liệu còn trống, dùng cho bản demo trên mạng.
// Cả hai chạy bằng tiến trình con của Node, nên không phụ thuộc shell hay hệ điều hành.
// Cần gói `prisma` (nằm trong dependencies, không chỉ devDependencies) có mặt khi chạy thật.
import { spawnSync } from 'child_process';
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

const lines = (result) => `${result.stdout || ''}${result.stderr || ''}`.trim();

// Trả { applied }: true nếu vừa áp thêm migration, false nếu cơ sở dữ liệu đã khớp. Lỗi thì ném.
export function migrateDatabase({ env = process.env } = {}) {
  const prismaCli = require.resolve('prisma/build/index.js');
  const result = spawnSync(process.execPath, [prismaCli, 'migrate', 'deploy', '--schema', path.join(serverDir, 'prisma', 'schema.prisma')], {
    cwd: serverDir,
    encoding: 'utf8',
    env: { ...env, PRISMA_HIDE_UPDATE_MESSAGE: '1' },
  });
  if (result.error || result.status !== 0) {
    throw new Error(`Không áp dụng được migration cho cơ sở dữ liệu.\n${result.error?.message || lines(result)}`);
  }
  return { applied: !/No pending migrations to apply/i.test(lines(result)) };
}

// Trả { seeded }: tệp seed tự kiểm cơ sở dữ liệu trống, có dữ liệu rồi thì bỏ qua và in một dòng báo.
export function seedIfEmpty({ env = process.env } = {}) {
  const result = spawnSync(process.execPath, [path.join(serverDir, 'prisma', 'seed.js')], {
    cwd: serverDir,
    encoding: 'utf8',
    env,
  });
  if (result.error || result.status !== 0) {
    throw new Error(`Không nạp được dữ liệu mẫu.\n${result.error?.message || lines(result)}`);
  }
  return { seeded: !/đã có dữ liệu/.test(lines(result)) };
}
