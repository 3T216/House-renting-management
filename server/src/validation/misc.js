import { EXPENSE_CATEGORIES, FEEDBACK_CATEGORIES, FEEDBACK_STATUSES, NOTIFICATION_TYPES } from '../lib/constants.js';
import { passwordField } from './auth.js';
import {
  z, text, optionalText, email, phone, identityCard, id, money, positiveMoney, number, month, year, date, oneOf, opt, withDefault,
} from './common.js';

export const settingsBody = z.object({
  electricityRate: opt(money('Đơn giá điện')),
  waterRate: opt(money('Đơn giá nước')),
  internetRate: opt(money('Phí internet')),
  trashRate: opt(money('Phí rác')),
  bankId: opt(text('Mã ngân hàng', { max: 20 })),
  bankName: opt(text('Tên ngân hàng', { max: 100 })),
  bankAccountNo: opt(
    text('Số tài khoản', { max: 30 }).regex(/^[0-9]+$/, 'Số tài khoản chỉ gồm chữ số.')
  ),
  bankAccountName: opt(text('Tên chủ tài khoản', { max: 100 })),
});

const expenseFields = {
  title: text('Nội dung chi', { max: 200 }),
  category: oneOf('Loại chi phí', EXPENSE_CATEGORIES),
  amount: positiveMoney('Số tiền'),
  spentAt: date('Ngày chi'),
  roomId: z.preprocess((v) => (v === '' || v === null ? undefined : v), id('Phòng').optional()),
  note: optionalText('Ghi chú', { max: 500 }),
};

export const createExpenseBody = z.object({
  ...expenseFields,
  category: withDefault(expenseFields.category, 'OTHER'),
});

export const updateExpenseBody = z.object({
  title: opt(expenseFields.title),
  category: opt(expenseFields.category),
  amount: opt(expenseFields.amount),
  spentAt: opt(expenseFields.spentAt),
  // null hoặc '' là gỡ liên kết phòng
  roomId: z.preprocess((v) => (v === '' ? null : v), id('Phòng').nullable().optional()),
  note: expenseFields.note,
});

export const listExpensesQuery = z.object({
  month: opt(month()),
  year: opt(year()),
  category: opt(oneOf('Loại chi phí', EXPENSE_CATEGORIES)),
});

export const createTenantBody = z.object({
  fullName: text('Họ tên', { max: 100 }),
  email: email(),
  password: passwordField(),
  phone: phone(),
  identityCard: identityCard(),
});

export const updateTenantBody = z.object({
  fullName: opt(text('Họ tên', { max: 100 })),
  email: opt(email()),
  phone: phone(),
  identityCard: identityCard(),
});

export const resetPasswordBody = z.object({ password: passwordField() });

export const listTenantsQuery = z.object({
  q: z.preprocess((v) => (typeof v === 'string' ? v.trim() : v), z.string().max(100).optional()),
});

export const createNotificationBody = z.object({
  title: text('Tiêu đề', { max: 200 }),
  content: text('Nội dung', { max: 2000 }),
  type: withDefault(oneOf('Loại thông báo', NOTIFICATION_TYPES), 'ANNOUNCEMENT'),
  receiverId: z.preprocess((v) => (v === '' || v === null ? undefined : v), id('Người nhận').optional()),
});

export const listNotificationsQuery = z.object({
  limit: withDefault(number('Số lượng', { int: true, min: 1, max: 100 }), 20),
});

export const listFeedbacksQuery = z.object({
  status: opt(oneOf('Trạng thái', FEEDBACK_STATUSES)),
  category: opt(oneOf('Loại phản ánh', FEEDBACK_CATEGORIES)),
  roomId: opt(id('Phòng')),
});

export const createFeedbackBody = z.object({
  roomId: id('Phòng'),
  title: text('Tiêu đề', { max: 200 }),
  content: text('Nội dung', { max: 2000 }),
  category: withDefault(oneOf('Loại phản ánh', FEEDBACK_CATEGORIES), 'REPAIR'),
});

export const replyFeedbackBody = z.object({
  landlordReply: optionalText('Nội dung phản hồi', { max: 2000 }),
  status: opt(oneOf('Trạng thái', FEEDBACK_STATUSES)),
});

export const feedbackMessageBody = z.object({
  content: text('Nội dung phản hồi', { max: 2000 }),
});

export const statsPeriodQuery = z.object({
  month: opt(month()),
  year: opt(year()),
});

export const statsYearQuery = z.object({
  year: opt(year()),
});
