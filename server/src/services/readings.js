// Quy tắc ghi số điện nước.
//  - Số cũ do máy chủ lấy từ kỳ ngay trước (theo năm, tháng), không tin số cũ gửi lên.
//    Chỉ nhận số cũ từ người dùng khi phòng chưa có kỳ nào hoặc có thay đồng hồ.
//  - Chỉ ghi hoặc sửa được kỳ mới nhất của phòng, để số cũ của kỳ sau luôn khớp số mới của kỳ trước.
//  - Kỳ đã có hóa đơn chưa hủy thì khóa sửa.
import { comparePeriod, isFuturePeriod } from '../lib/dates.js';
import { LIVE_CONTRACT_STATUSES } from '../lib/constants.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { usageBetween } from './billing.js';

const byPeriodDesc = [{ year: 'desc' }, { month: 'desc' }];

export const periodLabel = (month, year) => `${month}/${year}`;

// Kỳ ngay trước kỳ (month, year) của phòng, hoặc null.
export function findPreviousReading(client, roomId, month, year) {
  return client.utilityReading.findFirst({
    where: { roomId, OR: [{ year: { lt: year } }, { year, month: { lt: month } }] },
    orderBy: byPeriodDesc,
  });
}

export async function recordReading(client, input, now = new Date()) {
  const { roomId, month, year, meterReplaced } = input;

  const room = await client.room.findUnique({ where: { id: roomId } });
  if (!room) throw notFound('Không tìm thấy phòng trọ này.');

  const live = await client.contract.findFirst({ where: { roomId, status: { in: LIVE_CONTRACT_STATUSES } } });
  if (!live) throw conflict(`Phòng ${room.roomCode} chưa có người thuê nên không ghi điện nước.`);

  if (isFuturePeriod(month, year, now)) {
    throw badRequest(`Chưa tới tháng ${periodLabel(month, year)}, không ghi trước điện nước được.`);
  }

  const existing = await client.utilityReading.findUnique({ where: { roomId_month_year: { roomId, month, year } } });
  const latest = await client.utilityReading.findFirst({ where: { roomId }, orderBy: byPeriodDesc });

  if (existing) {
    if (latest.id !== existing.id) {
      throw conflict(
        `Chỉ sửa được kỳ ghi gần nhất của phòng ${room.roomCode} (tháng ${periodLabel(latest.month, latest.year)}), vì các kỳ sau lấy số mới của kỳ này làm số cũ.`
      );
    }
    const invoice = await client.invoice.findFirst({
      where: { roomId, month, year, status: { not: 'CANCELLED' } },
      select: { id: true },
    });
    if (invoice) {
      throw conflict(`Tháng ${periodLabel(month, year)} của phòng ${room.roomCode} đã có hóa đơn nên khóa sửa số. Hủy hóa đơn trước nếu cần sửa.`);
    }
  } else if (latest && comparePeriod({ month, year }, latest) < 0) {
    throw conflict(
      `Phòng ${room.roomCode} đã ghi tới tháng ${periodLabel(latest.month, latest.year)}, không ghi chen kỳ cũ ${periodLabel(month, year)} vào giữa.`
    );
  }

  const previous = await findPreviousReading(client, roomId, month, year);

  // Số cũ: lấy từ kỳ trước; chỉ nhận từ người dùng khi chưa có kỳ trước hoặc thay đồng hồ
  let electricityOld = previous?.electricityNew;
  let waterOld = previous?.waterNew;
  if (!previous || meterReplaced) {
    if (input.electricityOld !== undefined) electricityOld = input.electricityOld;
    if (input.waterOld !== undefined) waterOld = input.waterOld;
  }
  if (electricityOld === undefined || waterOld === undefined) {
    throw badRequest(
      previous
        ? 'Thay đồng hồ cần nhập số cũ của đồng hồ mới.'
        : `Kỳ đầu tiên của phòng ${room.roomCode} cần nhập cả số điện cũ và số nước cũ.`
    );
  }

  if (input.electricityNew < electricityOld) {
    throw badRequest(`Chỉ số điện mới (${input.electricityNew}) không được nhỏ hơn chỉ số cũ (${electricityOld}).`);
  }
  if (input.waterNew < waterOld) {
    throw badRequest(`Chỉ số nước mới (${input.waterNew}) không được nhỏ hơn chỉ số cũ (${waterOld}).`);
  }

  const data = {
    electricityOld,
    electricityNew: input.electricityNew,
    waterOld,
    waterNew: input.waterNew,
    meterReplaced,
    recordedAt: now,
  };

  const reading = existing
    ? await client.utilityReading.update({ where: { id: existing.id }, data })
    : await client.utilityReading.create({ data: { roomId, month, year, ...data } });

  return {
    created: !existing,
    reading,
    consumption: {
      electricityKwh: usageBetween(electricityOld, input.electricityNew),
      waterM3: usageBetween(waterOld, input.waterNew),
    },
  };
}
