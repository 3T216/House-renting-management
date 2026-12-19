// Mọi tính toán ngày của hệ thống theo giờ Việt Nam (UTC+7), không phụ thuộc múi giờ máy chủ.
//
// Ngày trong cơ sở dữ liệu (hạn nộp, ngày bắt đầu, ngày kết thúc) là ngày thuần, lưu ở 00:00 UTC
// của ngày đó. Ngày theo giờ Việt Nam của một thời điểm là phần ngày của (thời điểm + 7 giờ),
// nên 00:00 UTC ngày D và 17:00 UTC ngày D-1 đều ra cùng ngày D.
export const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;

// Số thứ tự ngày (kể từ 1970-01-01) theo giờ Việt Nam.
export function vnDayNumber(date) {
  return Math.floor((new Date(date).getTime() + VN_OFFSET_MS) / DAY_MS);
}

export function vnParts(date) {
  const shifted = new Date(new Date(date).getTime() + VN_OFFSET_MS);
  return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1, day: shifted.getUTCDate() };
}

// Thời điểm 00:00 giờ Việt Nam của ngày chứa `date`.
export function startOfVnDay(date = new Date()) {
  return new Date(vnDayNumber(date) * DAY_MS - VN_OFFSET_MS);
}

// Tháng và năm hiện tại theo giờ Việt Nam.
export function vnPeriod(date = new Date()) {
  const { month, year } = vnParts(date);
  return { month, year };
}

// So sánh hai kỳ (tháng, năm): âm nếu a trước b.
export function comparePeriod(a, b) {
  return a.year * 12 + a.month - (b.year * 12 + b.month);
}

// Ngày đầu và ngày cuối của tháng, dạng số thứ tự ngày.
export function monthDayRange(month, year) {
  return {
    first: Date.UTC(year, month - 1, 1) / DAY_MS,
    last: Date.UTC(year, month, 0) / DAY_MS,
  };
}

// Khoảng thuê [startDate, endDate] có giao với tháng này không.
export function contractCoversMonth(contract, month, year) {
  const { first, last } = monthDayRange(month, year);
  return vnDayNumber(contract.startDate) <= last && vnDayNumber(contract.endDate) >= first;
}

export const daysInMonth = (month, year) => new Date(Date.UTC(year, month, 0)).getUTCDate();

// Số ngày khách ở trong tháng, tính cả ngày vào. Chỉ xét ngày bắt đầu: quá ngày kết thúc mà chưa trả phòng
// thì khách vẫn đang ở, nên tháng hết hạn vẫn tính đủ.
export function stayedDaysInMonth(contract, month, year) {
  const { first, last } = monthDayRange(month, year);
  return last - Math.max(first, vnDayNumber(contract.startDate)) + 1;
}

// Ngày thuần (00:00 UTC) từ năm, tháng, ngày; tháng ngoài 1-12 tự tràn sang năm khác.
export function dateOnly(year, month, day) {
  return new Date(Date.UTC(year, month - 1, day));
}

// Hạn nộp mặc định của hóa đơn kỳ (month, year): ngày 5 của tháng kế tiếp.
export function defaultDueDate(month, year) {
  return dateOnly(year, month + 1, 5);
}

export function formatVnDate(date) {
  const { year, month, day } = vnParts(date);
  return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
}

// Tháng cuối cùng được phép ghi số điện nước: tháng hiện tại.
export function isFuturePeriod(month, year, now = new Date()) {
  return comparePeriod({ month, year }, vnPeriod(now)) > 0;
}
