// Nạp biến môi trường từ server/.env trước mọi module khác.
// Phải được import đầu tiên: ESM chạy các import theo thứ tự, nên module nào
// đọc process.env lúc nạp (vd. đơn giá, khóa JWT) sẽ thấy giá trị từ .env.
// Chỉ định đường dẫn rõ ràng để chạy từ thư mục nào cũng đọc đúng tệp.
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
// Bộ test tự đặt biến cần thiết; bỏ qua .env để kết quả không phụ thuộc máy.
if (process.env.NODE_ENV !== 'test') {
  dotenv.config({ path: path.join(here, '..', '.env') });
}
