import { CONTRACT_STATUSES } from '../lib/constants.js';
import { z, text, phone, identityCard, id, date, money, positiveMoney, oneOf, bool, opt, withDefault } from './common.js';

export const occupantSchema = z.object({
  fullName: text('Họ tên người ở cùng', { max: 100 }),
  phone: phone(),
  identityCard: identityCard(),
});

export const createContractBody = z
  .object({
    roomId: id('Phòng'),
    tenantId: id('Người thuê'),
    startDate: date('Ngày bắt đầu'),
    endDate: date('Ngày kết thúc'),
    depositAmount: money('Tiền cọc'),
    monthlyRent: positiveMoney('Tiền thuê'),
    occupants: opt(z.array(occupantSchema, { error: 'Danh sách người ở cùng không hợp lệ.' }).max(20, 'Quá nhiều người ở cùng.')),
  })
  .refine((data) => data.endDate > data.startDate, {
    message: 'Ngày kết thúc phải sau ngày bắt đầu.',
    path: ['endDate'],
  });

export const renewBody = z.object({
  endDate: date('Ngày kết thúc mới'),
  monthlyRent: opt(positiveMoney('Tiền thuê')),
});

export const terminateBody = z.object({
  damageFee: withDefault(money('Tiền bồi thường'), 0),
  settlementNote: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string({ error: 'Ghi chú không hợp lệ.' }).trim().max(1000, 'Ghi chú tối đa 1000 ký tự.').optional()
  ),
  collectedRemaining: withDefault(bool('Giá trị đã thu phần thiếu'), false),
});

export const settlementQuery = z.object({
  damageFee: withDefault(money('Tiền bồi thường'), 0),
});

export const occupantsBody = z.object({
  occupants: z.array(occupantSchema, { error: 'Danh sách người ở cùng không hợp lệ.' }).max(20, 'Quá nhiều người ở cùng.'),
});

export const listContractsQuery = z.object({
  status: opt(oneOf('Trạng thái', CONTRACT_STATUSES)),
  roomId: opt(id('Phòng')),
  tenantId: opt(id('Người thuê')),
});
