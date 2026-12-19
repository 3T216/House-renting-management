// Tạo dữ liệu thử trực tiếp qua Prisma, độc lập với dữ liệu mẫu của seed.
// Mỗi test tự dựng đúng thứ nó cần, nên đổi seed không làm hỏng test.
import bcrypt from 'bcryptjs';
import { PASSWORD } from './app.js';

const DAY = 24 * 60 * 60 * 1000;

export const daysFromNow = (n) => new Date(Date.now() + n * DAY);

// Tháng/năm theo giờ Việt Nam, lệch k tháng so với tháng hiện tại.
export function period(k = 0) {
  const vn = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const index = vn.getUTCFullYear() * 12 + vn.getUTCMonth() + k;
  return { month: (index % 12) + 1, year: Math.floor(index / 12) };
}

export function makeFactories(prisma) {
  const passwordHash = bcrypt.hashSync(PASSWORD, 4);
  let counter = 0;
  const next = () => ++counter;

  const f = {
    async user({ role = 'TENANT', ...extra } = {}) {
      const i = next();
      return prisma.user.create({
        data: {
          email: `nguoi${i}@test.vn`,
          password: passwordHash,
          fullName: `Người Thử ${i}`,
          phone: `09000000${String(i).padStart(2, '0')}`,
          identityCard: `0010000000${String(i).padStart(2, '0')}`,
          role,
          ...extra,
        },
      });
    },
    landlord: (extra) => f.user({ role: 'LANDLORD', ...extra }),
    tenant: (extra) => f.user({ role: 'TENANT', ...extra }),

    async room(extra = {}) {
      const i = next();
      return prisma.room.create({
        data: { roomCode: `T${i}`, floor: 1, area: 20, basePrice: 3000000, status: 'VACANT', maxOccupants: 2, ...extra },
      });
    },

    // Tạo hợp đồng và đặt phòng sang RENTED, như luồng thật.
    async contract({ room, tenant, startDate, endDate, status = 'ACTIVE', ...extra }) {
      const contract = await prisma.contract.create({
        data: {
          roomId: room.id,
          tenantId: tenant.id,
          startDate: startDate ?? daysFromNow(-120),
          endDate: endDate ?? daysFromNow(240),
          depositAmount: 3000000,
          monthlyRent: 3000000,
          status,
          ...extra,
        },
      });
      if (status !== 'TERMINATED') {
        await prisma.room.update({ where: { id: room.id }, data: { status: 'RENTED' } });
      }
      return contract;
    },

    // Phòng + khách + hợp đồng đang ở, dùng cho đa số test.
    async rented(roomExtra = {}, contractExtra = {}) {
      const room = await f.room(roomExtra);
      const tenant = await f.tenant();
      const contract = await f.contract({ room, tenant, ...contractExtra });
      return { room, tenant, contract };
    },

    reading({ room, month, year, electricityOld = 100, electricityNew = 150, waterOld = 10, waterNew = 15, ...extra }) {
      return prisma.utilityReading.create({
        data: { roomId: room.id, month, year, electricityOld, electricityNew, waterOld, waterNew, ...extra },
      });
    },

    invoice({ contract, month, year, status = 'UNPAID', dueDate, totalAmount = 4000000, ...extra }) {
      return prisma.invoice.create({
        data: {
          contractId: contract.id,
          roomId: contract.roomId,
          month,
          year,
          roomCharge: totalAmount,
          electricityCharge: 0,
          waterCharge: 0,
          totalAmount,
          status,
          dueDate: dueDate ?? daysFromNow(10),
          ...extra,
        },
      });
    },
  };
  return f;
}
