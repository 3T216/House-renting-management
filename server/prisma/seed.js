// Dữ liệu mẫu cho demo. Mọi ngày tính theo ngày chạy seed (giờ Việt Nam), nên lúc nào
// nạp mẫu thì Dashboard cũng có số: 6 tháng gần nhất có điện nước, hóa đơn và chi phí.
//
// Chỉ nạp khi cơ sở dữ liệu còn trống, để chạy lại "npm run setup" không mất dữ liệu.
// Thêm --force để xóa hết rồi nạp lại. Không gắn ảnh biên lai nào: ảnh là của người dùng tải lên.
import '../src/env.js';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { calculateInvoice, usageBetween } from '../src/services/billing.js';
import { getSettings } from '../src/services/settings.js';
import { DAY_MS, dateOnly, defaultDueDate, startOfVnDay, vnParts, vnPeriod } from '../src/lib/dates.js';

const prisma = new PrismaClient();
const FORCE = process.argv.includes('--force');

const now = new Date();
const today = vnParts(now);
const currentPeriod = vnPeriod(now);

// Kỳ lệch k tháng so với tháng hiện tại (k âm là quá khứ)
function periodAt(k) {
  const index = currentPeriod.year * 12 + currentPeriod.month - 1 + k;
  return { month: (index % 12) + 1, year: Math.floor(index / 12) };
}
const firstOfMonth = (k) => {
  const p = periodAt(k);
  return dateOnly(p.year, p.month, 1);
};
const daysFromToday = (n) => new Date(startOfVnDay(now).getTime() + n * DAY_MS);
const dateOnlyFromToday = (n) => {
  const p = vnParts(daysFromToday(n));
  return dateOnly(p.year, p.month, p.day);
};
const earlier = (a, b) => (a.getTime() < b.getTime() ? a : b);

// Bộ số giả ngẫu nhiên cố định: mỗi lần nạp ra cùng một dãy số tiêu thụ
function pseudo(seed) {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}
const between = (seed, low, high) => Math.round(low + pseudo(seed) * (high - low));

async function wipe() {
  await prisma.notificationRead.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.feedbackReply.deleteMany();
  await prisma.feedback.deleteMany();
  await prisma.expense.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.utilityReading.deleteMany();
  await prisma.contractOccupant.deleteMany();
  await prisma.contract.deleteMany();
  await prisma.room.deleteMany();
  await prisma.setting.deleteMany();
  await prisma.user.deleteMany();
}

async function main() {
  if (!FORCE && (await prisma.user.count()) > 0) {
    console.log('Cơ sở dữ liệu đã có dữ liệu, bỏ qua bước nạp mẫu (dùng --force để xóa và nạp lại).');
    return;
  }
  console.log('--- Đang xóa dữ liệu cũ (nếu có)... ---');
  await wipe();

  console.log('--- Đang tạo cài đặt chung... ---');
  const settings = await getSettings(prisma);

  console.log('--- Đang tạo tài khoản người dùng... ---');
  const passwordHash = await bcrypt.hash('123456', 10);
  const adminPasswordHash = await bcrypt.hash('admin123', 10);

  const landlord = await prisma.user.create({
    data: {
      email: 'admin@gmail.com',
      password: adminPasswordHash,
      fullName: 'Nguyễn Văn Quản Lý',
      phone: '0912345678',
      role: 'LANDLORD',
      identityCard: '001200001234',
      avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&h=200&q=80',
    },
  });

  const tenant = (data) => prisma.user.create({ data: { password: passwordHash, role: 'TENANT', ...data } });
  const tenant1 = await tenant({
    email: 'hoang.nam@gmail.com',
    fullName: 'Trần Hoàng Nam',
    phone: '0987654321',
    identityCard: '038099001122',
    avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&h=200&q=80',
  });
  const tenant2 = await tenant({
    email: 'minh.anh@gmail.com',
    fullName: 'Lê Minh Ánh',
    phone: '0977112233',
    identityCard: '038098003344',
    avatarUrl: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=200&h=200&q=80',
  });
  const tenant3 = await tenant({
    email: 'tuan.kiet@gmail.com',
    fullName: 'Phạm Tuấn Kiệt',
    phone: '0933445566',
    identityCard: '038097005566',
    avatarUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&h=200&q=80',
  });
  // Khách vừa đăng ký, chưa thuê phòng nào: dùng để thử lập hợp đồng mới
  await tenant({
    email: 'thu.ha@gmail.com',
    fullName: 'Nguyễn Thu Hà',
    phone: '0944556677',
    identityCard: '038100007788',
  });

  console.log('--- Đang tạo danh mục phòng trọ... ---');
  const roomsData = [
    { roomCode: 'P101', floor: 1, area: 25.5, basePrice: 3500000, status: 'RENTED', maxOccupants: 2, description: 'Phòng khép kín tầng 1, có gác lửng, cửa sổ thoáng mát, gần nhà xe tiện đi lại.', amenities: 'Điều hòa, Nóng lạnh, Kệ bếp, Gác lửng, Wifi tốc độ cao' },
    { roomCode: 'P102', floor: 1, area: 28.0, basePrice: 3800000, status: 'VACANT', maxOccupants: 3, description: 'Phòng rộng rãi, có ban công nhỏ phơi đồ, sẵn tủ lạnh.', amenities: 'Điều hòa, Nóng lạnh, Tủ lạnh, Bàn ăn, Máy giặt chung' },
    { roomCode: 'P201', floor: 2, area: 25.0, basePrice: 3500000, status: 'RENTED', maxOccupants: 2, description: 'Phòng tầng 2 yên tĩnh, nhiều ánh sáng tự nhiên.', amenities: 'Điều hòa, Nóng lạnh, Tủ quần áo, Rèm cửa' },
    { roomCode: 'P202', floor: 2, area: 32.0, basePrice: 4200000, status: 'VACANT', maxOccupants: 3, description: 'Phòng Studio cao cấp, nội thất gỗ sồi full tiện nghi.', amenities: 'Điều hòa Inverter, Nóng lạnh, Tủ lạnh 2 cánh, Giường nệm, Bàn làm việc' },
    { roomCode: 'P203', floor: 2, area: 22.0, basePrice: 3000000, status: 'MAINTENANCE', maxOccupants: 2, description: 'Đang sơn sửa lại tường và nâng cấp hệ thống vệ sinh.', amenities: 'Điều hòa, Nóng lạnh' },
    { roomCode: 'P301', floor: 3, area: 26.0, basePrice: 3600000, status: 'RENTED', maxOccupants: 2, description: 'Phòng tầng cao mát mẻ, ban công ngắm cảnh, rất yên tĩnh học tập.', amenities: 'Điều hòa, Nóng lạnh, Ban công riêng, Bàn học đôi, Wifi riêng' },
    { roomCode: 'P302', floor: 3, area: 26.0, basePrice: 3600000, status: 'VACANT', maxOccupants: 2, description: 'Phòng cạnh sân thượng, thoáng mát, view đẹp.', amenities: 'Điều hòa, Nóng lạnh, Gác xép, Máy giặt tầng thượng' },
  ];
  const rooms = {};
  for (const data of roomsData) {
    rooms[data.roomCode] = await prisma.room.create({ data });
  }

  console.log('--- Đang tạo hợp đồng thuê phòng... ---');
  // P101 sắp hết hạn (còn 20 ngày) để Dashboard có mục "hợp đồng sắp hết hạn"
  const contract1 = await prisma.contract.create({
    data: {
      roomId: rooms.P101.id,
      tenantId: tenant1.id,
      startDate: firstOfMonth(-8),
      endDate: dateOnlyFromToday(20),
      depositAmount: 3500000,
      monthlyRent: 3500000,
      status: 'ACTIVE',
    },
  });
  const oneYearFrom = (start) => dateOnly(start.getUTCFullYear() + 1, start.getUTCMonth() + 1, 0);
  const contract2 = await prisma.contract.create({
    data: {
      roomId: rooms.P201.id,
      tenantId: tenant2.id,
      startDate: firstOfMonth(-6),
      endDate: oneYearFrom(firstOfMonth(-6)),
      depositAmount: 3500000,
      monthlyRent: 3500000,
      status: 'ACTIVE',
    },
  });
  const contract3 = await prisma.contract.create({
    data: {
      roomId: rooms.P301.id,
      tenantId: tenant3.id,
      startDate: firstOfMonth(-5),
      endDate: oneYearFrom(firstOfMonth(-5)),
      depositAmount: 3600000,
      monthlyRent: 3600000,
      status: 'ACTIVE',
    },
  });

  await prisma.contractOccupant.createMany({
    data: [
      { contractId: contract1.id, fullName: 'Trần Thị Hoa', phone: '0965432109', identityCard: '038070004455' },
      { contractId: contract3.id, fullName: 'Phạm Văn Đức', phone: '0912223344' },
    ],
  });

  console.log('--- Đang tạo chỉ số điện nước và hóa đơn 6 tháng gần nhất... ---');
  // Mỗi phòng: kỳ đầu cho trước số cũ, các kỳ sau số cũ = số mới của kỳ trước (như luật của hệ thống).
  const plans = [
    {
      code: 'P101', contract: contract1, firstOffset: -5, lastReadingOffset: 0, elecStart: 1200, waterStart: 45,
      // trạng thái hóa đơn theo độ lệch kỳ; kỳ hiện tại đã ghi số và lập hóa đơn nhưng chưa trả
      statuses: { '-5': 'PAID', '-4': 'PAID', '-3': 'PAID', '-2': 'PAID', '-1': 'PAID', '0': 'UNPAID' },
    },
    {
      code: 'P201', contract: contract2, firstOffset: -5, lastReadingOffset: 0, elecStart: 980, waterStart: 30,
      // kỳ hiện tại đã ghi số điện nước nhưng chưa lập hóa đơn; tháng trước khách đã nộp bill, chờ duyệt
      statuses: { '-5': 'PAID', '-4': 'PAID', '-3': 'PAID', '-2': 'PAID', '-1': 'PENDING_APPROVAL' },
      meterReplacedAt: -3,
    },
    {
      code: 'P301', contract: contract3, firstOffset: -5, lastReadingOffset: -1, elecStart: 600, waterStart: 22,
      // kỳ hiện tại chưa ghi số; một hóa đơn quá hạn lâu và một hóa đơn tháng trước
      statuses: { '-5': 'PAID', '-4': 'PAID', '-3': 'PAID', '-2': 'OVERDUE', '-1': 'AUTO' },
      lateFeeAt: -2,
    },
  ];

  const methods = ['BANK_TRANSFER', 'QR', 'CASH'];
  let seq = 0;
  let invoiceCount = 0;
  for (const plan of plans) {
    let elec = plan.elecStart;
    let water = plan.waterStart;
    for (let k = plan.firstOffset; k <= plan.lastReadingOffset; k += 1) {
      seq += 1;
      const { month, year } = periodAt(k);
      let electricityOld = elec;
      const waterOld = water;
      let meterReplaced = false;
      if (plan.meterReplacedAt === k) {
        // Thay công tơ điện: số cũ bắt đầu lại từ 0
        electricityOld = 0;
        meterReplaced = true;
      }
      const electricityNew = electricityOld + between(seq, 95, 160);
      const waterNew = waterOld + between(seq + 40, 5, 9);

      await prisma.utilityReading.create({
        data: {
          roomId: rooms[plan.code].id,
          month,
          year,
          electricityOld,
          electricityNew,
          waterOld,
          waterNew,
          meterReplaced,
          recordedAt: earlier(new Date(Date.UTC(year, month, 0, 3)), now),
        },
      });
      elec = electricityNew;
      water = waterNew;

      let status = plan.statuses[String(k)];
      if (!status) continue; // chỉ có số điện nước, chưa lập hóa đơn

      const dueDate = defaultDueDate(month, year);
      if (status === 'AUTO') status = dueDate.getTime() < startOfVnDay(now).getTime() ? 'OVERDUE' : 'UNPAID';

      const figures = calculateInvoice({
        roomCharge: plan.contract.monthlyRent,
        electricityUsage: usageBetween(electricityOld, electricityNew),
        waterUsage: usageBetween(waterOld, waterNew),
        electricityRate: settings.electricityRate,
        waterRate: settings.waterRate,
        internetCharge: settings.internetRate,
        trashCharge: settings.trashRate,
        otherCharge: plan.lateFeeAt === k ? 50000 : 0,
      });

      const paid = status === 'PAID';
      await prisma.invoice.create({
        data: {
          contractId: plan.contract.id,
          roomId: rooms[plan.code].id,
          month,
          year,
          ...figures,
          status,
          dueDate,
          paidAt: paid ? earlier(new Date(dueDate.getTime() - 2 * DAY_MS), now) : null,
          paymentMethod: paid ? methods[invoiceCount++ % methods.length] : status === 'PENDING_APPROVAL' ? 'BANK_TRANSFER' : null,
          note: plan.lateFeeAt === k ? 'Đã gồm phí nộp chậm 50.000đ' : null,
          createdAt: earlier(dateOnly(year, month + 1, 1), now),
        },
      });
    }
  }

  console.log('--- Đang tạo chi phí vận hành... ---');
  const expenses = [];
  for (let k = -5; k <= 0; k += 1) {
    const { month, year } = periodAt(k);
    const spentOn = (day) => earlier(dateOnly(year, month, day), now);
    expenses.push(
      { title: 'Lương bảo vệ, dọn vệ sinh', category: 'SALARY', amount: 1500000, spentAt: spentOn(1) },
      { title: 'Điện nước khu vực chung', category: 'UTILITY', amount: between(k + 100, 280, 420) * 1000, spentAt: spentOn(3) }
    );
  }
  const q = periodAt(-3);
  expenses.push(
    { title: 'Thuế khoán cho thuê nhà quý trước', category: 'TAX', amount: 1850000, spentAt: earlier(dateOnly(q.year, q.month, 15), now) },
    { title: 'Thay vòi nước bồn rửa bát', category: 'REPAIR', amount: 350000, spentAt: earlier(dateOnly(periodAt(-4).year, periodAt(-4).month, 12), now), roomId: rooms.P201.id, note: 'Thợ Hùng, có hóa đơn đỏ' },
    { title: 'Sơn lại tường, sửa hệ thống vệ sinh', category: 'REPAIR', amount: 4200000, spentAt: earlier(dateOnly(periodAt(-1).year, periodAt(-1).month, 20), now), roomId: rooms.P203.id },
    { title: 'Thay bóng đèn ban công', category: 'REPAIR', amount: 85000, spentAt: daysFromToday(-3), roomId: rooms.P101.id },
    { title: 'Bảo dưỡng máy bơm nước', category: 'REPAIR', amount: 600000, spentAt: daysFromToday(-1) }
  );
  await prisma.expense.createMany({ data: expenses });

  console.log('--- Đang tạo các phản ánh / khiếu nại... ---');
  const fb1 = await prisma.feedback.create({
    data: {
      userId: tenant1.id,
      roomId: rooms.P101.id,
      title: 'Bóng đèn ban công bị cháy',
      content: 'Bóng đèn ngoài ban công phòng P101 bị nhấp nháy rồi tắt hẳn tối qua. Nhờ bác chủ trọ thay giúp.',
      category: 'REPAIR',
      status: 'RESOLVED',
      landlordReply: 'Đã thay bóng LED Điện Quang mới lúc 10h sáng nay.',
      resolvedAt: daysFromToday(-2),
      createdAt: daysFromToday(-3),
    },
  });
  const fb2 = await prisma.feedback.create({
    data: {
      userId: tenant2.id,
      roomId: rooms.P201.id,
      title: 'Vòi nước bồn rửa bát bị rỉ',
      content: 'Vòi nước rửa bát rò rỉ nước liên tục làm ướt sàn kệ bếp.',
      category: 'REPAIR',
      status: 'IN_PROGRESS',
      landlordReply: 'Đã hẹn thợ sửa ống nước đến vào chiều mai.',
      createdAt: daysFromToday(-2),
    },
  });
  await prisma.feedback.create({
    data: {
      userId: tenant3.id,
      roomId: rooms.P301.id,
      title: 'Phòng bên cạnh mở loa lớn sau 23h',
      content: 'Phòng tầng 3 hay mở nhạc to sau 23h gây ảnh hưởng việc học và ngủ nghỉ của các phòng xung quanh.',
      category: 'NOISE',
      status: 'PENDING',
      createdAt: daysFromToday(-1),
    },
  });
  await prisma.feedbackReply.createMany({
    data: [
      { feedbackId: fb1.id, userId: landlord.id, content: fb1.landlordReply, createdAt: daysFromToday(-2) },
      { feedbackId: fb2.id, userId: landlord.id, content: fb2.landlordReply, createdAt: daysFromToday(-1) },
    ],
  });

  console.log('--- Đang tạo thông báo... ---');
  const lastMonth = periodAt(-1);
  const thisMonth = periodAt(0);
  const broadcast = await prisma.notification.create({
    data: {
      senderId: landlord.id,
      receiverId: null, // Gửi toàn thể khu trọ
      title: 'Thông báo bảo trì máy bơm nước',
      content: 'Chủ nhà sẽ tiến hành sục rửa bể nước ngầm và bảo dưỡng máy bơm vào 14h chiều Chủ nhật tuần này. Dự kiến mất nước từ 14h - 17h.',
      type: 'ANNOUNCEMENT',
      source: 'MANUAL',
      createdAt: daysFromToday(-2),
    },
  });
  await prisma.notification.createMany({
    data: [
      {
        senderId: landlord.id,
        receiverId: tenant1.id,
        title: `Hóa đơn tiền phòng tháng ${thisMonth.month}/${thisMonth.year}`,
        content: `Hóa đơn tiền nhà và dịch vụ tháng ${thisMonth.month}/${thisMonth.year} của phòng P101 đã được tạo. Hạn nộp ngày 05/${String(thisMonth.month === 12 ? 1 : thisMonth.month + 1).padStart(2, '0')}.`,
        type: 'BILL',
      },
      {
        senderId: tenant2.id,
        receiverId: landlord.id,
        title: 'Khách thuê đã gửi xác nhận nộp tiền',
        content: `Phòng P201 đã chuyển tiền hóa đơn tháng ${lastMonth.month}/${lastMonth.year}. Vui lòng kiểm tra và duyệt.`,
        type: 'BILL',
      },
      {
        senderId: landlord.id,
        receiverId: tenant3.id,
        title: 'Nhắc nộp tiền phòng quá hạn',
        content: 'Hóa đơn phòng P301 đã quá hạn nộp. Bạn vui lòng thanh toán sớm để tránh phát sinh thêm phí.',
        type: 'ALERT',
        source: 'MANUAL',
      },
      {
        senderId: tenant3.id,
        receiverId: landlord.id,
        title: 'Phản ánh mới từ phòng P301',
        content: 'Phạm Tuấn Kiệt (P301) đã gửi phản ánh: "Phòng bên cạnh mở loa lớn sau 23h".',
        type: 'ALERT',
      },
    ],
  });
  // Khách P101 đã đọc thông báo chung; các khách khác vẫn chưa đọc: trạng thái đọc lưu riêng từng người
  await prisma.notificationRead.create({ data: { notificationId: broadcast.id, userId: tenant1.id } });

  console.log('Nạp dữ liệu mẫu thành công.');
  console.log(`  Kỳ có số liệu: ${periodAt(-5).month}/${periodAt(-5).year} đến ${currentPeriod.month}/${currentPeriod.year} (hôm nay ${today.day}/${today.month}/${today.year}).`);
}

main()
  .catch((e) => {
    console.error('Lỗi khi nạp dữ liệu mẫu:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
