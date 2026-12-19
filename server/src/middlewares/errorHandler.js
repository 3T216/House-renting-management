import { ZodError } from 'zod';
import { HttpError } from '../lib/errors.js';
import { isTest } from '../config.js';

const fieldName = (path) => path.map(String).join('.');

// Mọi lỗi đi qua đây và ra dạng { message }: 400 dữ liệu sai, 401, 403, 404, 409 trái trạng thái,
// 429 thử quá nhiều, còn lại 500 với câu chung (chi tiết chỉ ghi log, không lộ ra ngoài).
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err instanceof ZodError) {
    const errors = err.issues.map((issue) => ({ field: fieldName(issue.path), message: issue.message }));
    return res.status(400).json({ message: errors[0]?.message || 'Dữ liệu không hợp lệ.', errors });
  }

  if (err instanceof HttpError) {
    return res.status(err.status).json({ message: err.message, ...err.extra });
  }

  // Thân JSON hỏng hoặc quá lớn (body-parser)
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Dữ liệu gửi lên không phải JSON hợp lệ.' });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(400).json({ message: 'Dữ liệu gửi lên quá lớn.' });
  }

  // Tải tệp (multer)
  if (err?.name === 'MulterError') {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Ảnh biên lai tối đa 5 MB.'
        : err.code === 'LIMIT_UNEXPECTED_FILE'
          ? 'Chỉ nhận một ảnh biên lai trong trường "proof".'
          : 'Không đọc được tệp tải lên.';
    return res.status(400).json({ message });
  }

  // Prisma: lỗi ràng buộc dữ liệu mà lớp kiểm tra chưa chặn trước
  if (err?.code === 'P2002') {
    return res.status(409).json({ message: 'Dữ liệu bị trùng với một bản ghi đã có.' });
  }
  if (err?.code === 'P2003') {
    return res.status(409).json({ message: 'Dữ liệu đang được liên kết với bản ghi khác nên không thực hiện được.' });
  }
  if (err?.code === 'P2025') {
    return res.status(404).json({ message: 'Không tìm thấy dữ liệu yêu cầu.' });
  }

  if (!isTest()) console.error('Lỗi máy chủ không lường trước:', err);
  return res.status(500).json({ message: 'Đã xảy ra lỗi máy chủ nội bộ.' });
}

export function notFoundHandler(req, res) {
  res.status(404).json({ message: 'Không tìm thấy đường dẫn yêu cầu.' });
}
