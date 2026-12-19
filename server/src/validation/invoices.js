import { INVOICE_STATUSES, TENANT_PAYMENT_METHODS } from '../lib/constants.js';
import { z, id, number, month, year, money, oneOf, optionalDate, optionalText, text, opt, withDefault } from './common.js';

export const listInvoicesQuery = z.object({
  month: opt(month()),
  year: opt(year()),
  status: opt(oneOf('Trạng thái', INVOICE_STATUSES)),
  roomId: opt(id('Phòng')),
});

// Phí khác, đơn giá và hạn nộp có thể ghi đè lúc lập; để trống thì dùng cài đặt chung.
export const generateInvoiceBody = z.object({
  roomId: id('Phòng'),
  month: month(),
  year: year(),
  roomCharge: opt(money('Tiền phòng')),
  stayedDays: opt(number('Số ngày ở', { int: true, min: 1, max: 31 })),
  internetCharge: opt(money('Tiền internet')),
  trashCharge: opt(money('Tiền rác')),
  otherCharge: withDefault(money('Phí khác'), 0),
  dueDate: optionalDate('Hạn nộp'),
  note: optionalText('Ghi chú', { max: 500 }),
});

export const generateBulkBody = z.object({
  month: month(),
  year: year(),
  dueDate: optionalDate('Hạn nộp'),
});

export const updateInvoiceBody = z.object({
  otherCharge: opt(money('Phí khác')),
  dueDate: optionalDate('Hạn nộp'),
  note: optionalText('Ghi chú', { max: 500 }),
});

export const rejectPaymentBody = z.object({
  reason: text('Lý do từ chối', { max: 500 }),
});

// Khách gửi kèm ảnh biên lai (multipart); chỉ trường paymentMethod là chữ.
export const submitPaymentBody = z.object({
  paymentMethod: withDefault(oneOf('Hình thức thanh toán', TENANT_PAYMENT_METHODS), 'QR'),
});
