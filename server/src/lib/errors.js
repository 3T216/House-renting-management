// Lỗi nghiệp vụ có mã HTTP. Controller chỉ cần `throw`, bộ xử lý lỗi tập trung
// (middlewares/errorHandler.js) đổi thành { message } với đúng mã trạng thái.
export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.extra = extra; // trường bổ sung đưa vào phần thân trả về, vd. số tiền còn thiếu
  }
}

export const badRequest = (message, extra) => new HttpError(400, message, extra);
export const unauthorized = (message = 'Vui lòng đăng nhập để tiếp tục.') => new HttpError(401, message);
export const forbidden = (message = 'Bạn không có quyền thực hiện thao tác này.') => new HttpError(403, message);
export const notFound = (message = 'Không tìm thấy dữ liệu yêu cầu.') => new HttpError(404, message);
export const conflict = (message, extra) => new HttpError(409, message, extra);
export const tooManyRequests = (message) => new HttpError(429, message);
