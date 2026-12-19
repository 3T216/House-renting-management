import bcrypt from 'bcryptjs';
import prisma from '../prisma.js';
import { publicConfig } from '../config.js';
import { LIVE_CONTRACT_STATUSES } from '../lib/constants.js';
import { conflict, notFound, unauthorized, badRequest } from '../lib/errors.js';
import { signToken } from '../middlewares/auth.js';

const BCRYPT_ROUNDS = 10;
// So khớp với băm giả khi email không tồn tại, để thời gian trả lời không lộ email có hay không
const DUMMY_HASH = bcrypt.hashSync('khong-phai-mat-khau-that', BCRYPT_ROUNDS);

const withContracts = {
  contracts: {
    where: { status: { in: LIVE_CONTRACT_STATUSES } },
    include: { room: true },
  },
};

const publicUser = ({ password, ...user }) => user;

export const getConfig = (req, res) => res.json(publicConfig());

// Đăng ký công khai chỉ tạo Khách thuê. Vai trò Chủ trọ do dữ liệu mẫu tạo sẵn,
// nên trường `role` nếu có trong yêu cầu bị schema bỏ đi.
export const register = async (req, res) => {
  const { email, password, fullName, phone, identityCard } = req.valid.body;

  if (await prisma.user.findUnique({ where: { email } })) {
    throw conflict('Email này đã được sử dụng. Vui lòng chọn email khác.');
  }

  const user = await prisma.user.create({
    data: {
      email,
      password: await bcrypt.hash(password, BCRYPT_ROUNDS),
      fullName,
      phone: phone ?? null,
      identityCard: identityCard ?? null,
      role: 'TENANT',
      avatarUrl: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(fullName)}`,
    },
  });

  return res.status(201).json({
    message: 'Đăng ký tài khoản thành công!',
    token: signToken(user),
    user: publicUser({ ...user, contracts: [] }),
  });
};

export const login = async (req, res) => {
  const { email, password } = req.valid.body;
  const limiter = req.app.locals.loginLimiter;
  limiter.check(req, email);

  const user = await prisma.user.findUnique({ where: { email }, include: withContracts });
  const matches = await bcrypt.compare(password, user ? user.password : DUMMY_HASH);
  if (!user || !matches) {
    limiter.fail(req, email);
    throw unauthorized('Email hoặc mật khẩu không chính xác.');
  }

  limiter.reset(req, email);
  return res.json({ message: 'Đăng nhập thành công!', token: signToken(user), user: publicUser(user) });
};

export const getMe = async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user.id }, include: withContracts });
  if (!user) throw notFound('Không tìm thấy thông tin người dùng.');
  return res.json(publicUser(user));
};

export const updateProfile = async (req, res) => {
  const { fullName, phone, identityCard, avatarUrl } = req.valid.body;
  // undefined là không đổi; null là xóa giá trị
  const updated = await prisma.user.update({
    where: { id: req.user.id },
    data: {
      ...(fullName !== undefined && { fullName }),
      ...(phone !== undefined && { phone }),
      ...(identityCard !== undefined && { identityCard }),
      ...(avatarUrl !== undefined && { avatarUrl }),
    },
  });
  return res.json({ message: 'Cập nhật thông tin thành công!', user: publicUser(updated) });
};

export const changePassword = async (req, res) => {
  const { oldPassword, newPassword } = req.valid.body;
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!(await bcrypt.compare(oldPassword, user.password))) {
    throw badRequest('Mật khẩu cũ không chính xác.');
  }
  await prisma.user.update({
    where: { id: req.user.id },
    data: { password: await bcrypt.hash(newPassword, BCRYPT_ROUNDS) },
  });
  return res.json({ message: 'Đổi mật khẩu thành công!' });
};
