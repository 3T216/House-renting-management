import { toInputDate } from '../../utils/format';

const DAY_MS = 24 * 60 * 60 * 1000;

// Số ngày từ hôm nay (giờ Việt Nam) tới ngày kết thúc hợp đồng. Âm là đã quá hạn.
// Hợp đồng còn hiệu lực hết ngày kết thúc, nên đúng ngày đó vẫn là 0 chứ chưa âm.
export function daysUntil(endDate) {
  const end = toInputDate(endDate);
  if (!end) return null;
  return Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${toInputDate()}T00:00:00Z`)) / DAY_MS);
}

export function timeLeftText(days) {
  if (days === null) return '';
  if (days > 1) return `Còn ${days} ngày`;
  if (days === 1) return 'Còn 1 ngày (hết hạn ngày mai)';
  if (days === 0) return 'Hết hạn hôm nay';
  return `Quá hạn ${-days} ngày`;
}

// ok: còn lâu; soon: còn không quá 30 ngày; late: đã quá hạn
export function timeLeftTone(days) {
  if (days === null) return 'ok';
  if (days < 0) return 'late';
  return days <= 30 ? 'soon' : 'ok';
}

// Cộng thêm số tháng vào một ngày dạng "YYYY-MM-DD"
export function addMonthsTo(dateString, months) {
  const [y, m, d] = dateString.split('-').map(Number);
  const result = new Date(Date.UTC(y, m - 1 + months, d));
  if (result.getUTCDate() !== d) result.setUTCDate(0);
  return result.toISOString().slice(0, 10);
}

export const nextDay = (dateString) =>
  new Date(Date.parse(`${dateString}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10);

// Bỏ dấu và hoa thường để tìm chữ "ha" ra cả "Hà"
export const foldText = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
