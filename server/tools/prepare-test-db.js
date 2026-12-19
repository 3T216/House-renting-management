// Tạo cơ sở dữ liệu mẫu rỗng (đã áp đủ migration) cho bộ test.
//
// Mỗi tệp test sao chép tệp này thành một cơ sở dữ liệu riêng, nên các tệp chạy song
// song không đụng nhau và không bao giờ chạm vào prisma/dev.db. Áp migration một lần ở
// đây (mất vài giây) rẻ hơn nhiều so với áp lại trong từng tệp test.
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const TEST_TMP = path.join(serverDir, '.test-tmp');
export const TEMPLATE_DB = path.join(TEST_TMP, 'template.db');

export function prepareTestDb() {
  fs.rmSync(TEST_TMP, { recursive: true, force: true });
  fs.mkdirSync(TEST_TMP, { recursive: true });

  const prismaCli = path.join(serverDir, 'node_modules', 'prisma', 'build', 'index.js');

  // Giữ Prisma Client khớp schema. Máy chủ dev đang chạy có thể khóa tệp engine trên Windows,
  // khi đó giữ bản client hiện có và báo cảnh báo thay vì dừng cả bộ test.
  const generated = spawnSync(process.execPath, [prismaCli, 'generate'], {
    cwd: serverDir,
    encoding: 'utf8',
    env: { ...process.env, PRISMA_HIDE_UPDATE_MESSAGE: '1' },
  });
  if (generated.status !== 0) {
    process.stderr.write('Cảnh báo: không chạy được prisma generate, dùng Prisma Client hiện có.\n');
  }

  const result = spawnSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
    cwd: serverDir,
    encoding: 'utf8',
    env: {
      ...process.env,
      DATABASE_URL: `file:${TEMPLATE_DB.replace(/\\/g, '/')}`,
      PRISMA_HIDE_UPDATE_MESSAGE: '1',
    },
  });
  if (result.status !== 0) {
    process.stderr.write(`${result.stdout}\n${result.stderr}\n`);
    throw new Error('Không tạo được cơ sở dữ liệu mẫu cho test.');
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  prepareTestDb();
  console.log(`Đã tạo ${path.relative(serverDir, TEMPLATE_DB)}`);
}
