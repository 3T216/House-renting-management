// Đồng bộ trạng thái theo thời gian: hóa đơn quá hạn và hợp đồng hết hạn.
// Chạy lúc khởi động, mỗi giờ, và trước các API danh sách hoặc thống kê, để số liệu
// luôn đúng dù không có ai bấm gì.
import prisma from '../prisma.js';
import { startOfVnDay } from '../lib/dates.js';

export async function syncStatuses(client = prisma, now = new Date()) {
  // Hết ngày hạn theo giờ Việt Nam mà còn UNPAID thì thành OVERDUE
  const cutoff = startOfVnDay(now);
  const overdue = await client.invoice.updateMany({
    where: { status: 'UNPAID', dueDate: { lt: cutoff } },
    data: { status: 'OVERDUE' },
  });
  // Quá ngày kết thúc thì hợp đồng thành EXPIRED, nhưng khách vẫn ở và phòng vẫn RENTED
  const expired = await client.contract.updateMany({
    where: { status: 'ACTIVE', endDate: { lt: cutoff } },
    data: { status: 'EXPIRED' },
  });
  return { overdueInvoices: overdue.count, expiredContracts: expired.count };
}

export function startStatusScheduler({ intervalMs = 60 * 60 * 1000 } = {}) {
  const run = () =>
    syncStatuses().catch((error) => console.error('Không đồng bộ được trạng thái hóa đơn, hợp đồng:', error));
  run();
  const timer = setInterval(run, intervalMs);
  timer.unref(); // không giữ tiến trình sống chỉ vì bộ hẹn giờ
  return timer;
}
