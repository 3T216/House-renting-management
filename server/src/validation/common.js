// Khối dựng chung cho kiểm tra đầu vào bằng zod: mỗi hàm nhận tên trường tiếng Việt
// để thông báo lỗi đọc được ("Số tiền phải là số.") thay vì chữ tiếng Anh mặc định.
import { z } from 'zod';

// Chữ mặc định của zod là tiếng Anh; đây là lưới đỡ cho chỗ nào quên đặt thông báo riêng.
z.config({ customError: () => 'Dữ liệu không hợp lệ.' });

const blankToUndefined = (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value);
const blankToNull = (value) => (typeof value === 'string' && value.trim() === '' ? null : value);

const missingOr = (label, invalid) => (issue) => (issue.input === undefined ? `${label} là bắt buộc.` : invalid);

export const text = (label, { min = 1, max = 200 } = {}) =>
  z
    .string({ error: missingOr(label, `${label} không hợp lệ.`) })
    .trim()
    .min(min, `${label} là bắt buộc.`)
    .max(max, `${label} tối đa ${max} ký tự.`);

// Chữ tùy chọn: bỏ trống hoặc chuỗi rỗng đều thành null (để xóa giá trị khi sửa).
export const optionalText = (label, { max = 200, pattern, patternMessage } = {}) => {
  let inner = z.string({ error: `${label} không hợp lệ.` }).trim().max(max, `${label} tối đa ${max} ký tự.`);
  if (pattern) inner = inner.regex(pattern, patternMessage || `${label} không hợp lệ.`);
  return z.preprocess(blankToNull, inner.nullable().optional());
};

export const phone = (label = 'Số điện thoại') =>
  optionalText(label, { max: 20, pattern: /^[0-9+().\s-]{8,20}$/, patternMessage: `${label} không hợp lệ.` });

export const identityCard = (label = 'CCCD') =>
  optionalText(label, { max: 12, pattern: /^[0-9]{9,12}$/, patternMessage: `${label} phải gồm 9 đến 12 chữ số.` });

export const email = (label = 'Email') =>
  z
    .string({ error: missingOr(label, `${label} không hợp lệ.`) })
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: `${label} không hợp lệ.` }));

const toNumber = (value) => (typeof value === 'string' ? (value.trim() === '' ? undefined : Number(value)) : value);

export const number = (label, { min, max, int = false, minMessage, maxMessage } = {}) => {
  let inner = z.number({ error: missingOr(label, `${label} phải là số.`) });
  if (int) inner = inner.int(`${label} phải là số nguyên.`);
  if (min !== undefined) inner = inner.min(min, minMessage || `${label} không được nhỏ hơn ${min}.`);
  if (max !== undefined) inner = inner.max(max, maxMessage || `${label} không được lớn hơn ${max}.`);
  return z.preprocess(toNumber, inner);
};

export const id = (label = 'Mã') => number(label, { int: true, min: 1, minMessage: `${label} không hợp lệ.` });

// Số tiền không âm. Để trống (chuỗi rỗng) coi như thiếu, cho phép gắn .default(0).
export const money = (label, extra = {}) => number(label, { min: 0, max: 1e12, ...extra });

export const positiveMoney = (label) =>
  z.preprocess(
    toNumber,
    z
      .number({ error: missingOr(label, `${label} phải là số.`) })
      .gt(0, `${label} phải lớn hơn 0.`)
      .max(1e12, `${label} quá lớn.`)
  );

export const month = (label = 'Tháng') => number(label, { int: true, min: 1, max: 12, minMessage: `${label} phải từ 1 đến 12.`, maxMessage: `${label} phải từ 1 đến 12.` });
export const year = (label = 'Năm') => number(label, { int: true, min: 2000, max: 2100, minMessage: `${label} không hợp lệ.`, maxMessage: `${label} không hợp lệ.` });

export const bool = (label) =>
  z.preprocess(
    (value) => (value === 'true' || value === '1' ? true : value === 'false' || value === '0' ? false : value),
    z.boolean({ error: `${label} không hợp lệ.` })
  );

export const oneOf = (label, values) => z.enum(values, { error: missingOr(label, `${label} không hợp lệ.`) });

// Ngày: nhận "YYYY-MM-DD" (ô chọn ngày của trình duyệt) hoặc chuỗi ISO đầy đủ, trả về Date.
export const date = (label) =>
  z
    .string({ error: missingOr(label, `${label} không hợp lệ.`) })
    .trim()
    .transform((value, ctx) => {
      const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
      let parsed;
      if (dateOnly) {
        const [, y, m, d] = dateOnly.map(Number);
        parsed = new Date(Date.UTC(y, m - 1, d));
        // Từ chối ngày không có thật, vd. 2026-02-31
        if (parsed.getUTCMonth() !== m - 1 || parsed.getUTCDate() !== d) parsed = new Date(NaN);
      } else {
        parsed = new Date(value);
      }
      if (Number.isNaN(parsed.getTime()) || parsed.getUTCFullYear() < 2000 || parsed.getUTCFullYear() > 2100) {
        ctx.addIssue({ code: 'custom', message: `${label} không hợp lệ.` });
        return z.NEVER;
      }
      return parsed;
    });

export const optionalDate = (label) => z.preprocess(blankToUndefined, date(label).optional());

// Trường tùy chọn: chuỗi rỗng (ô nhập để trống) coi như không gửi.
export const opt = (schema) => z.preprocess(blankToUndefined, schema.optional());

// Trường có giá trị mặc định: để trống thì lấy mặc định (vd. phí khác để trống là 0, không báo lỗi).
export const withDefault = (schema, value) => z.preprocess(blankToUndefined, schema.default(value));

export const idParams = z.object({ id: id('Mã') });
export const roomIdParams = z.object({ roomId: id('Mã phòng') });

// Đối tượng chỉ nhận các trường đã khai báo (trường lạ bị bỏ, kể cả `role` gửi lên khi đăng ký).
export const shape = (fields) => z.object(fields);
export { z };
