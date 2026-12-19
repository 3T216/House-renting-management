// Hàm định dạng tiền và ngày dùng chung cho mọi trang.
// Ngày luôn hiển thị theo giờ Việt Nam, không phụ thuộc múi giờ của trình duyệt.

const VN_TIMEZONE = 'Asia/Ho_Chi_Minh';

const isEmpty = (value) => value === null || value === undefined || value === '';

const toDate = (value) => {
  if (isEmpty(value)) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

// 1234567 -> "1.234.567"
export function formatNumber(value) {
  if (isEmpty(value)) return '—';
  const n = Number(value);
  return Number.isNaN(n) ? '—' : n.toLocaleString('vi-VN');
}

// 1234567 -> "1.234.567 đ". Dấu cách trước "đ" là dấu cách không ngắt dòng,
// để chữ "đ" không bị rớt xuống dòng riêng trong ô hẹp.
export function formatMoney(value) {
  if (isEmpty(value)) return '—';
  const n = Number(value);
  return Number.isNaN(n) ? '—' : `${n.toLocaleString('vi-VN')}\u00A0đ`;
}

// "2026-12-05T00:00:00.000Z" -> "05/12/2026"
export function formatDate(value) {
  const date = toDate(value);
  if (!date) return '—';
  return date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: VN_TIMEZONE,
  });
}

// "05/12/2026 14:30"
export function formatDateTime(value) {
  const date = toDate(value);
  if (!date) return '—';
  return date.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: VN_TIMEZONE,
  });
}

// "Tháng 12/2026"
export function formatPeriod(month, year) {
  return `Tháng ${month}/${year}`;
}

// Ngày hôm nay (hoặc ngày cho trước) theo giờ Việt Nam, dạng "YYYY-MM-DD"
// để gán cho ô <input type="date">.
export function toInputDate(value = new Date()) {
  const date = toDate(value);
  if (!date) return '';
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: VN_TIMEZONE,
  }).format(date);
}

// Cộng thêm số tháng vào một ngày, trả về chuỗi "YYYY-MM-DD".
export function addMonthsToInputDate(months, from = new Date()) {
  const [y, m, d] = toInputDate(from).split('-').map(Number);
  const result = new Date(Date.UTC(y, m - 1 + months, d));
  // Cuối tháng tràn sang tháng sau (31/01 + 1 tháng) thì lùi về ngày cuối của tháng đích.
  if (result.getUTCDate() !== d) result.setUTCDate(0);
  return result.toISOString().slice(0, 10);
}
