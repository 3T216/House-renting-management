// Tính tiền hóa đơn. Hàm thuần: không đọc cơ sở dữ liệu, không đọc biến môi trường,
// cùng đầu vào luôn ra cùng kết quả, nên test được từng con số.

// Tiền Việt không có đồng lẻ: làm tròn tới đồng sau khi nhân.
export const roundMoney = (value) => Math.round(value);

// Làm tròn số tiêu thụ tới 3 chữ số thập phân để bỏ sai số dấu phẩy động
// (1455.3 - 1320.1 ra 135.20000000000005).
export const roundUsage = (value) => Math.round(value * 1000) / 1000;

// Số tiêu thụ giữa hai lần ghi công tơ; số mới nhỏ hơn số cũ coi là 0 (dữ liệu đã bị chặn ở lớp kiểm tra).
export function usageBetween(oldValue, newValue) {
  return Math.max(0, roundUsage(newValue - oldValue));
}

// Tiền phòng khi ở không trọn tháng: chia theo số ngày của tháng, làm tròn tới nghìn đồng cho dễ thu.
export function proratedRent(monthlyRent, stayedDays, daysInMonth) {
  if (!Number.isInteger(stayedDays) || stayedDays < 1 || stayedDays > daysInMonth) {
    throw new RangeError(`Số ngày ở phải từ 1 đến ${daysInMonth}, nhận được: ${stayedDays}`);
  }
  if (stayedDays === daysInMonth) return monthlyRent;
  return Math.round((monthlyRent * stayedDays) / daysInMonth / 1000) * 1000;
}

function assertAmount(name, value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} phải là số không âm, nhận được: ${value}`);
  }
}

/**
 * @param {object} input
 * @param {number} input.roomCharge     tiền phòng
 * @param {number} input.electricityUsage  kWh trong kỳ
 * @param {number} input.waterUsage     m3 trong kỳ
 * @param {number} input.electricityRate   đ/kWh lúc lập hóa đơn
 * @param {number} input.waterRate      đ/m3 lúc lập hóa đơn
 * @param {number} [input.internetCharge]
 * @param {number} [input.trashCharge]
 * @param {number} [input.otherCharge]
 * @returns số liệu để lưu vào Invoice, gồm cả số tiêu thụ và đơn giá đã chụp lại
 */
export function calculateInvoice({
  roomCharge,
  electricityUsage,
  waterUsage,
  electricityRate,
  waterRate,
  internetCharge = 0,
  trashCharge = 0,
  otherCharge = 0,
}) {
  const inputs = { roomCharge, electricityUsage, waterUsage, electricityRate, waterRate, internetCharge, trashCharge, otherCharge };
  for (const [name, value] of Object.entries(inputs)) assertAmount(name, value);

  const electricityCharge = roundMoney(electricityUsage * electricityRate);
  const waterCharge = roundMoney(waterUsage * waterRate);
  const totalAmount =
    roundMoney(roomCharge) + electricityCharge + waterCharge + roundMoney(internetCharge) + roundMoney(trashCharge) + roundMoney(otherCharge);

  return {
    roomCharge: roundMoney(roomCharge),
    electricityUsage,
    waterUsage,
    electricityRate,
    waterRate,
    electricityCharge,
    waterCharge,
    internetCharge: roundMoney(internetCharge),
    trashCharge: roundMoney(trashCharge),
    otherCharge: roundMoney(otherCharge),
    totalAmount,
  };
}

// Tổng tiền sau khi sửa phí khác của hóa đơn đã có: giữ nguyên các khoản đã chụp lại.
export function totalWithOtherCharge(invoice, otherCharge) {
  assertAmount('otherCharge', otherCharge);
  return (
    roundMoney(invoice.roomCharge) +
    roundMoney(invoice.electricityCharge) +
    roundMoney(invoice.waterCharge) +
    roundMoney(invoice.internetCharge) +
    roundMoney(invoice.trashCharge) +
    roundMoney(otherCharge)
  );
}
