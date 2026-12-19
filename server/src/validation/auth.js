import { PASSWORD_MIN_LENGTH } from '../lib/constants.js';
import { z, text, email, phone, identityCard, optionalText, opt, withDefault } from './common.js';

// bcrypt chỉ dùng 72 byte đầu của mật khẩu
const password = (label = 'Mật khẩu') =>
  z
    .string({ error: (issue) => (issue.input === undefined ? `${label} là bắt buộc.` : `${label} không hợp lệ.`) })
    .min(PASSWORD_MIN_LENGTH, `${label} tối thiểu ${PASSWORD_MIN_LENGTH} ký tự.`)
    .max(72, `${label} tối đa 72 ký tự.`);

export const passwordField = password;

export const registerBody = z.object({
  email: email(),
  password: password(),
  fullName: text('Họ tên', { max: 100 }),
  phone: phone(),
  identityCard: identityCard(),
});

export const loginBody = z.object({
  email: text('Email', { max: 200 }).transform((v) => v.toLowerCase()),
  password: text('Mật khẩu', { max: 200 }),
});

export const updateProfileBody = z.object({
  fullName: opt(text('Họ tên', { max: 100 })),
  phone: phone(),
  identityCard: identityCard(),
  avatarUrl: optionalText('Ảnh đại diện', { max: 500, pattern: /^https?:\/\//i, patternMessage: 'Ảnh đại diện phải là đường dẫn http hoặc https.' }),
});

export const changePasswordBody = z.object({
  oldPassword: text('Mật khẩu cũ', { max: 200 }),
  newPassword: password('Mật khẩu mới'),
});
