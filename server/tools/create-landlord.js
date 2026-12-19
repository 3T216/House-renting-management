// Tạo tài khoản chủ trọ đầu tiên khi chạy thật mà không nạp dữ liệu mẫu:
//   LANDLORD_PASSWORD='mat-khau' npm run create-landlord -- --email chu@vidu.vn --name "Nguyễn Văn A"
// Không đặt LANDLORD_PASSWORD thì lệnh sinh mật khẩu ngẫu nhiên và in ra một lần.
//
// Mật khẩu không nhận qua tham số dòng lệnh vì tham số nằm lại trong lịch sử lệnh.
// Hệ thống chỉ có một chủ trọ; đã có rồi thì lệnh từ chối, trừ khi thêm --reset-password để đặt lại mật khẩu.
import '../src/env.js';
import crypto from 'crypto';
import { parseArgs } from 'util';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { registerBody, passwordField } from '../src/validation/auth.js';

const USAGE = 'Cách dùng: npm run create-landlord -- --email <email> --name "<họ tên>"\n           npm run create-landlord -- --reset-password';

const stop = (message) => {
  throw Object.assign(new Error(message), { expected: true });
};

function readArgs() {
  try {
    return parseArgs({
      options: { email: { type: 'string' }, name: { type: 'string' }, 'reset-password': { type: 'boolean', default: false } },
    }).values;
  } catch {
    return stop(`Tham số không hợp lệ.\n${USAGE}`);
  }
}

const firstIssue = (result) => result.error.issues[0].message;

async function main(prisma) {
  const args = readArgs();
  const generated = !process.env.LANDLORD_PASSWORD;
  const password = process.env.LANDLORD_PASSWORD || crypto.randomBytes(12).toString('base64url');
  const existing = await prisma.user.findFirst({ where: { role: 'LANDLORD' } });
  const passwordLine = generated ? `\nMật khẩu (chỉ hiện một lần): ${password}` : '';

  if (args['reset-password']) {
    if (!existing) stop('Chưa có tài khoản chủ trọ nào để đặt lại mật khẩu.');
    const checked = passwordField().safeParse(password);
    if (!checked.success) stop(firstIssue(checked));
    await prisma.user.update({ where: { id: existing.id }, data: { password: await bcrypt.hash(password, 10) } });
    console.log(`Đã đặt lại mật khẩu cho ${existing.email}.${passwordLine}`);
    return;
  }

  if (existing) stop(`Đã có tài khoản chủ trọ (${existing.email}). Quên mật khẩu thì chạy lại với --reset-password.`);
  if (!args.email || !args.name) stop(USAGE);
  const checked = registerBody.safeParse({ email: args.email, password, fullName: args.name });
  if (!checked.success) stop(firstIssue(checked));
  const { email, fullName } = checked.data;
  if (await prisma.user.findUnique({ where: { email } })) stop(`Email ${email} đã được dùng cho một tài khoản khách thuê.`);

  await prisma.user.create({ data: { email, fullName, role: 'LANDLORD', password: await bcrypt.hash(password, 10) } });
  console.log(`Đã tạo tài khoản chủ trọ ${email}.${passwordLine}`);
}

const prisma = new PrismaClient();
try {
  await main(prisma);
} catch (error) {
  console.error(error.expected ? error.message : error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
