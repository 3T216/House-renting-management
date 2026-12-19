// Express 4 không tự bắt lỗi của hàm async; bọc lại để lỗi đi tới bộ xử lý lỗi tập trung.
export const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};
