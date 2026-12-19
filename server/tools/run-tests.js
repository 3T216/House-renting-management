// npm test: chuẩn bị cơ sở dữ liệu mẫu rồi chạy mọi tệp test/*.test.js bằng node:test.
// Liệt kê tệp rõ ràng (thay vì để node tự dò) để chạy được trên mọi bản Node từ 20.
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { prepareTestDb } from './prepare-test-db.js';

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const testDir = path.join(serverDir, 'test');

prepareTestDb();

const files = fs
  .readdirSync(testDir)
  .filter((name) => name.endsWith('.test.js'))
  .map((name) => path.join('test', name));

const extra = process.argv.slice(2).filter((arg) => !arg.endsWith('.js'));
const only = process.argv.slice(2).filter((arg) => arg.endsWith('.js'));
const targets = only.length > 0 ? only : files;

const result = spawnSync(process.execPath, ['--test', '--test-reporter=spec', ...extra, ...targets], {
  cwd: serverDir,
  stdio: 'inherit',
  env: { ...process.env, NODE_ENV: 'test' },
});
process.exit(result.status ?? 1);
