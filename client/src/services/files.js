// Tải tệp có kiểm quyền (ảnh biên lai, PDF hóa đơn, Excel báo cáo).
// Các đường dẫn này cần header Authorization nên thẻ <img> hay <a href> không gọi thẳng được:
// ta tải bằng axios (có gắn token) rồi dùng blob.
import api from './api';

// Khi tải blob mà máy chủ báo lỗi, phần thân lỗi (JSON { message }) cũng là blob.
// Đọc nó ra để getErrorMessage thấy đúng câu của máy chủ.
async function unwrapBlobError(err) {
  const data = err?.response?.data;
  if (data instanceof Blob) {
    try {
      err.response.data = JSON.parse(await data.text());
    } catch {
      err.response.data = {};
    }
  }
  return err;
}

export async function fetchBlob(url) {
  try {
    const res = await api.get(url, { responseType: 'blob' });
    return res;
  } catch (err) {
    throw await unwrapBlobError(err);
  }
}

// Lấy tên tệp từ header Content-Disposition; không có thì dùng tên dự phòng.
function filenameFrom(headers, fallback) {
  const header = headers?.['content-disposition'] || '';
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(header);
  return match ? decodeURIComponent(match[1]) : fallback;
}

// Tải tệp về máy.
export async function downloadFile(url, fallbackName) {
  const res = await fetchBlob(url);
  const objectUrl = URL.createObjectURL(res.data);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filenameFrom(res.headers, fallbackName);
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Chờ một nhịp rồi mới thu hồi, để trình duyệt kịp bắt đầu tải
  setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
}
