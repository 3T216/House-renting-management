// Đọc cấu hình từ biến môi trường vào đúng lúc cần dùng (không chốt lúc nạp module),
// để bộ test đặt biến trước khi dựng ứng dụng.
import path from 'path';
import { fileURLToPath } from 'url';
import { PASSWORD_MIN_LENGTH } from './lib/constants.js';

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Giá trị mẫu trong .env.example cũ: coi như chưa cấu hình.
const PLACEHOLDER_SECRETS = new Set(['', 'your_jwt_secret_key_here', 'changeme']);

export const isProduction = () => process.env.NODE_ENV === 'production';
export const isTest = () => process.env.NODE_ENV === 'test';

export function jwtSecret() {
  const secret = (process.env.JWT_SECRET || '').trim();
  if (PLACEHOLDER_SECRETS.has(secret)) {
    throw new Error(
      'Thiếu JWT_SECRET trong server/.env (hoặc đang để giá trị mẫu). Chạy "npm run setup" để tự tạo khóa ngẫu nhiên.'
    );
  }
  return secret;
}

// Gọi lúc dựng ứng dụng: thiếu khóa thì dừng hẳn, không chạy với khóa mặc định.
export function assertConfig() {
  jwtSecret();
}

// Biến bật tắt dạng true/false; để trống hoặc giá trị lạ thì dùng mặc định.
function flag(name, fallback) {
  const raw = String(process.env[name] || '').trim().toLowerCase();
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return fallback;
}

// Tự áp migration chưa áp lúc khởi động: mặc định bật ở production (máy mới tinh chỉ cần đặt biến môi trường),
// tắt ở dev vì máy chủ dev tự khởi động lại mỗi lần sửa mã.
export const autoMigrate = () => flag('AUTO_MIGRATE', isProduction());
// Tự nạp dữ liệu mẫu khi cơ sở dữ liệu còn trống: chỉ khi được bật, dùng cho bản demo trên mạng.
export const autoSeed = () => flag('AUTO_SEED', false);

export const demoMode = () => String(process.env.DEMO_MODE || '').toLowerCase() === 'true';

// Thư mục lưu ảnh biên lai: nằm ngoài vùng phục vụ tĩnh, chỉ đọc qua API có kiểm quyền.
export const uploadsDir = () => process.env.UPLOADS_DIR || path.join(serverDir, 'uploads');
export const proofsDir = () => path.join(uploadsDir(), 'proofs');

// client/dist: nơi Express phục vụ giao diện khi chạy production
export const clientDistDir = () => process.env.CLIENT_DIST_DIR || path.join(serverDir, '..', 'client', 'dist');

export const publicConfig = () => ({ demoMode: demoMode(), passwordMinLength: PASSWORD_MIN_LENGTH });

// Danh sách origin được gọi API. Để trống: dev cho Vite (5173), production chỉ cùng nguồn.
export function corsOptions() {
  const raw = (process.env.CORS_ORIGIN || '').trim();
  if (raw === '*') return { origin: true };
  if (raw) {
    const allowed = raw.split(',').map((s) => s.trim()).filter(Boolean);
    return { origin: allowed };
  }
  if (isProduction()) return { origin: false };
  return { origin: ['http://localhost:5173', 'http://127.0.0.1:5173'] };
}
