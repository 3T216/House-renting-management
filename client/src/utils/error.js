// Lấy câu báo lỗi hiển thị cho người dùng từ một lỗi axios.
// Máy chủ luôn trả { message }; không nối được máy chủ thì không có response.
export function getErrorMessage(err, fallback = 'Có lỗi xảy ra, vui lòng thử lại.') {
  const fromServer = err?.response?.data?.message;
  if (fromServer) return fromServer;
  if (err?.request && !err.response) {
    return 'Không kết nối được tới máy chủ. Hãy kiểm tra mạng rồi thử lại.';
  }
  return fallback;
}
