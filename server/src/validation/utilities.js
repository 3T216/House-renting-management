import { z, id, month, year, money, bool, opt, withDefault } from './common.js';

export const listReadingsQuery = z.object({
  month: opt(month()),
  year: opt(year()),
  roomId: opt(id('Phòng')),
});

// Số cũ chỉ được nhận khi phòng chưa có kỳ nào hoặc có thay đồng hồ; các trường hợp
// khác máy chủ tự lấy từ kỳ trước nên giá trị gửi lên bị bỏ qua.
export const recordReadingBody = z.object({
  roomId: id('Phòng'),
  month: month(),
  year: year(),
  electricityOld: opt(money('Số điện cũ')),
  electricityNew: money('Số điện mới'),
  waterOld: opt(money('Số nước cũ')),
  waterNew: money('Số nước mới'),
  meterReplaced: withDefault(bool('Thay đồng hồ'), false),
});

export const utilityStatusQuery = z.object({
  month: opt(month()),
  year: opt(year()),
});
