// Lập hóa đơn và các bước chuyển trạng thái. Mọi chuyển trạng thái đều kèm điều kiện trạng thái cũ
// ngay trong câu lệnh cập nhật, nên hai lượt bấm cùng lúc không thể cùng thành công.
import { OPEN_INVOICE_STATUSES } from '../lib/constants.js';
import { contractCoversMonth, defaultDueDate, formatVnDate, startOfVnDay } from '../lib/dates.js';
import { LIVE_CONTRACT_STATUSES } from '../lib/constants.js';
import { conflict, notFound } from '../lib/errors.js';
import { calculateInvoice, usageBetween } from './billing.js';
import { getSettings } from './settings.js';
import { formatMoney, notifyUser } from './notify.js';
import { periodLabel } from './readings.js';

export const STATUS_LABELS = {
  UNPAID: 'Chưa thanh toán',
  PENDING_APPROVAL: 'Chờ duyệt',
  PAID: 'Đã thanh toán',
  OVERDUE: 'Quá hạn',
  CANCELLED: 'Đã hủy',
};

export const METHOD_LABELS = {
  CASH: 'Tiền mặt',
  BANK_TRANSFER: 'Chuyển khoản',
  QR: 'Quét mã QR',
  DEPOSIT: 'Trừ vào tiền cọc',
};

// Hóa đơn trả cho giao diện: tên tệp ảnh lưu trên đĩa không lộ ra, thay bằng đường dẫn API có kiểm quyền.
export function presentInvoice(invoice) {
  if (!invoice) return invoice;
  const { paymentProofUrl, ...rest } = invoice;
  return {
    ...rest,
    hasProof: Boolean(paymentProofUrl),
    paymentProofUrl: paymentProofUrl ? `/api/invoices/${invoice.id}/proof` : null,
  };
}

export function buildPaymentInfo(settings, invoice, roomCode) {
  const transferContent = `${roomCode} T${invoice.month}_${invoice.year}`;
  const configured = settings.bankId && settings.bankAccountNo;
  const vietQrUrl = configured
    ? `https://img.vietqr.io/image/${encodeURIComponent(settings.bankId)}-${encodeURIComponent(settings.bankAccountNo)}-compact2.png?amount=${Math.round(
        invoice.totalAmount
      )}&addInfo=${encodeURIComponent(transferContent)}&accountName=${encodeURIComponent(settings.bankAccountName)}`
    : null;
  return {
    bankId: settings.bankId,
    bankName: settings.bankName,
    accountNo: settings.bankAccountNo,
    accountName: settings.bankAccountName,
    transferContent,
    vietQrUrl,
  };
}

// Đơn giá hiển thị trong chi tiết hóa đơn: điện nước là đơn giá đã chụp lúc lập,
// internet và rác là khoản cố định đã tính vào hóa đơn.
export const invoiceRates = (invoice) => ({
  electricityRate: invoice.electricityRate,
  waterRate: invoice.waterRate,
  internetRate: invoice.internetCharge,
  trashRate: invoice.trashCharge,
});

// Lập (hoặc lập lại hóa đơn đã hủy) cho phòng trong kỳ. Ném lỗi nghiệp vụ nếu không lập được.
export async function createInvoiceForRoom(client, { roomId, month, year, overrides = {}, actorId }) {
  const room = await client.room.findUnique({ where: { id: roomId } });
  if (!room) throw notFound('Không tìm thấy phòng trọ này.');

  const contract = await client.contract.findFirst({
    where: { roomId, status: { in: LIVE_CONTRACT_STATUSES } },
  });
  if (!contract) throw conflict(`Phòng ${room.roomCode} hiện chưa có hợp đồng thuê đang ở.`);
  if (!contractCoversMonth(contract, month, year)) {
    throw conflict(`Hợp đồng phòng ${room.roomCode} không có hiệu lực trong tháng ${periodLabel(month, year)}.`);
  }

  const reading = await client.utilityReading.findUnique({ where: { roomId_month_year: { roomId, month, year } } });
  if (!reading) {
    throw conflict(`Chưa có chỉ số điện nước tháng ${periodLabel(month, year)} của phòng ${room.roomCode}. Vui lòng ghi chỉ số trước.`);
  }

  const existing = await client.invoice.findUnique({ where: { contractId_month_year: { contractId: contract.id, month, year } } });
  if (existing && existing.status !== 'CANCELLED') {
    throw conflict(`Hóa đơn tháng ${periodLabel(month, year)} của phòng ${room.roomCode} đã được tạo trước đó.`);
  }

  const settings = await getSettings(client);
  const figures = calculateInvoice({
    roomCharge: overrides.roomCharge ?? contract.monthlyRent,
    electricityUsage: usageBetween(reading.electricityOld, reading.electricityNew),
    waterUsage: usageBetween(reading.waterOld, reading.waterNew),
    electricityRate: settings.electricityRate,
    waterRate: settings.waterRate,
    internetCharge: overrides.internetCharge ?? settings.internetRate,
    trashCharge: overrides.trashCharge ?? settings.trashRate,
    otherCharge: overrides.otherCharge ?? 0,
  });
  const dueDate = overrides.dueDate ?? defaultDueDate(month, year);
  const note = overrides.note ?? null;

  let invoice;
  try {
    if (existing) {
      // Lập lại hóa đơn đã hủy: dùng lại chính dòng đó (ràng buộc một hóa đơn mỗi tháng của hợp đồng)
      const reopened = await client.invoice.updateMany({
        where: { id: existing.id, status: 'CANCELLED' },
        data: {
          ...figures,
          status: 'UNPAID',
          dueDate,
          note,
          paidAt: null,
          paymentMethod: null,
          paymentProofUrl: null,
          rejectReason: null,
        },
      });
      if (reopened.count === 0) throw conflict('Hóa đơn này vừa được thay đổi, vui lòng tải lại.');
      invoice = await client.invoice.findUnique({ where: { id: existing.id } });
    } else {
      invoice = await client.invoice.create({
        data: { contractId: contract.id, roomId, month, year, ...figures, status: 'UNPAID', dueDate, note },
      });
    }
  } catch (error) {
    if (error.code === 'P2002') {
      throw conflict(`Hóa đơn tháng ${periodLabel(month, year)} của phòng ${room.roomCode} đã được tạo trước đó.`);
    }
    throw error;
  }

  // Hạn nộp đã qua ngay lúc lập thì vào luôn trạng thái Quá hạn
  if (dueDate.getTime() < startOfVnDay().getTime()) {
    await client.invoice.updateMany({ where: { id: invoice.id, status: 'UNPAID' }, data: { status: 'OVERDUE' } });
    invoice = await client.invoice.findUnique({ where: { id: invoice.id } });
  }

  await notifyUser(client, {
    senderId: actorId,
    receiverId: contract.tenantId,
    title: `Hóa đơn tiền nhà tháng ${periodLabel(month, year)}`,
    content: `Hóa đơn phòng ${room.roomCode} tháng ${periodLabel(month, year)} đã phát hành. Tổng tiền: ${formatMoney(invoice.totalAmount)}. Hạn nộp: ${formatVnDate(dueDate)}.`,
    type: 'BILL',
  });

  return { invoice, room, contract };
}

// Chuyển trạng thái kèm điều kiện trạng thái cũ. Không khớp thì báo 404 hoặc 409 kèm trạng thái hiện tại.
export async function transitionInvoice(client, id, fromStatuses, data, { action }) {
  const result = await client.invoice.updateMany({ where: { id, status: { in: fromStatuses } }, data });
  if (result.count === 1) return client.invoice.findUnique({ where: { id } });

  const current = await client.invoice.findUnique({ where: { id }, select: { status: true } });
  if (!current) throw notFound('Không tìm thấy hóa đơn.');
  throw conflict(`Không thể ${action}: hóa đơn đang ở trạng thái "${STATUS_LABELS[current.status] || current.status}".`);
}

export { OPEN_INVOICE_STATUSES };
