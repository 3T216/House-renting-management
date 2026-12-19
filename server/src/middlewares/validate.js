// Kiểm tra params, query và body bằng schema zod; kết quả đã ép kiểu nằm ở req.valid.
// Lỗi được ném ra để bộ xử lý lỗi tập trung đổi thành 400.
export const validate = ({ params, query, body } = {}) => (req, res, next) => {
  try {
    req.valid = {
      params: params ? params.parse(req.params) : req.params,
      query: query ? query.parse(req.query) : req.query,
      body: body ? body.parse(req.body ?? {}) : req.body,
    };
    next();
  } catch (error) {
    next(error);
  }
};
