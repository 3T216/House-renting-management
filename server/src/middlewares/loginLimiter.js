import { tooManyRequests } from '../lib/errors.js';

// Giới hạn đăng nhập sai theo cặp (địa chỉ IP, email) để chặn dò mật khẩu.
// Lưu trong bộ nhớ của tiến trình: đủ cho một máy chủ nhỏ; khởi động lại thì bộ đếm về 0.
// Mỗi ứng dụng (createApp) có một bộ đếm riêng nên các test không ảnh hưởng nhau.
export function createLoginLimiter({ maxFailures = 10, windowMs = 15 * 60 * 1000, now = () => Date.now() } = {}) {
  const failures = new Map(); // khóa -> { count, resetAt }

  const keyOf = (req, email) => `${req.ip}|${String(email || '').toLowerCase()}`;

  function current(key) {
    const entry = failures.get(key);
    if (entry && entry.resetAt <= now()) {
      failures.delete(key);
      return null;
    }
    return entry || null;
  }

  // Dọn các khóa đã hết hạn để bộ nhớ không phình ra khi bị quét nhiều email
  function sweep() {
    if (failures.size < 1000) return;
    for (const [key, entry] of failures) if (entry.resetAt <= now()) failures.delete(key);
  }

  return {
    // Gọi trước khi kiểm tra mật khẩu: đã quá số lần sai thì từ chối ngay, kể cả khi gõ đúng.
    check(req, email) {
      const entry = current(keyOf(req, email));
      if (entry && entry.count >= maxFailures) {
        const minutes = Math.max(1, Math.ceil((entry.resetAt - now()) / 60000));
        throw tooManyRequests(`Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau ${minutes} phút.`);
      }
    },
    fail(req, email) {
      sweep();
      const key = keyOf(req, email);
      const entry = current(key);
      if (entry) entry.count += 1;
      else failures.set(key, { count: 1, resetAt: now() + windowMs });
    },
    reset(req, email) {
      failures.delete(keyOf(req, email));
    },
  };
}
