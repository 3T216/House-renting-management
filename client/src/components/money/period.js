// Tháng và năm hiện tại theo giờ Việt Nam, và các lựa chọn cho ô chọn kỳ.
import { toInputDate } from '../../utils/format';

export const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

export function currentPeriod() {
  const [year, month] = toInputDate().split('-').map(Number);
  return { month, year };
}

// Năm cho ô chọn: từ năm sau lùi về 5 năm trước, có thêm năm đang chọn nếu nằm ngoài khoảng đó.
export function yearChoices(selected) {
  const { year } = currentPeriod();
  const years = [];
  for (let y = year + 1; y >= year - 5; y -= 1) years.push(y);
  if (selected && !years.includes(Number(selected))) years.push(Number(selected));
  return years.sort((a, b) => b - a);
}

// Hạn nộp mặc định của máy chủ: mùng 5 tháng sau kỳ, dạng "YYYY-MM-DD".
export function defaultDueDateFor(month, year) {
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}-05`;
}
