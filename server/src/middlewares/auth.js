import jwt from 'jsonwebtoken';
import prisma from '../prisma.js';
import { jwtSecret } from '../config.js';
import { asyncHandler } from '../lib/async.js';
import { forbidden, unauthorized } from '../lib/errors.js';

export const signToken = (user) =>
  jwt.sign({ id: user.id }, jwtSecret(), { expiresIn: '7d', algorithm: 'HS256' });

// Xác thực phiên. Mọi lỗi (thiếu, hỏng, hết hạn, người dùng không còn) đều là 401
// để giao diện tự đưa về trang đăng nhập. Vai trò lấy từ cơ sở dữ liệu chứ không tin
// nội dung token, nên đổi vai trò hay xóa tài khoản có hiệu lực ngay.
export const authenticateToken = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw unauthorized('Vui lòng đăng nhập để tiếp tục truy cập.');
  }

  let payload;
  try {
    payload = jwt.verify(token, jwtSecret(), { algorithms: ['HS256'] });
  } catch {
    throw unauthorized('Phiên đăng nhập đã hết hạn hoặc không hợp lệ.');
  }

  const user = await prisma.user.findUnique({
    where: { id: Number(payload.id) },
    select: { id: true, email: true, role: true, fullName: true },
  });
  if (!user) throw unauthorized('Tài khoản không còn tồn tại. Vui lòng đăng nhập lại.');

  req.user = user;
  next();
});

export const authorizeRoles = (...allowedRoles) => (req, res, next) => {
  if (!req.user || !allowedRoles.includes(req.user.role)) {
    return next(forbidden('Bạn không có quyền hạn thực hiện thao tác này.'));
  }
  next();
};

export const landlordOnly = authorizeRoles('LANDLORD');
export const tenantOnly = authorizeRoles('TENANT');
