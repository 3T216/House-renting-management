// Lập hóa đơn và các bước chuyển trạng thái. Mọi chuyển trạng thái đều kèm điều kiện trạng thái cũ
// ngay trong câu lệnh cập nhật, nên hai lượt bấm cùng lúc không thể cùng thành công.
import { OPEN_INVOICE_STATUSES } from '../lib/constants.js';
import { contractCoversMonth, daysInMonth, defaultDueDate, formatVnDate, startOfVnDay, stayedDaysInMonth } from '../lib/dates.js';
import { LIVE_CONTRACT_STATUSES } from '../lib/constants.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { calculateInvoice, proratedRent, usageBetween } from './billing.js';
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

// Ghi chú tự thêm vào hóa đơn khi điện nước của tháng đã tính ở hóa đơn của hợp đồng trước cùng phòng.
export const USAGE_CARRIED_NOTE = 'Điện nước tháng này đã tính ở hợp đồng trước của phòng';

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

const hasUsage = (invoice) => invoice.electricityUsage > 0 || invoice.waterUsage > 0;

// Hóa đơn này không tính điện nước vì công tơ có chạy mà số tiêu thụ ghi trên hóa đơn bằng 0:
// lượng điện nước của kỳ đã nằm ở hóa đơn của hợp đồng trước cùng phòng.
export function isUsageCarried(invoice, reading) {
  if (!reading || hasUsage(invoice)) return false;
  return usageBetween(reading.electricityOld, reading.electricityNew) > 0 || usageBetween(reading.waterOld, reading.waterNew) > 0;
}

// Ghi chú của hóa đơn không kèm câu tự thêm về điện nước (câu đó đã hiện ở dòng điện nước).
export function withoutCarriedNote(note) {
  if (!note) return '';
  return note.replace(USAGE_CARRIED_NOTE, '').replace(/^[.\s]+|[.\s]+$/g, '');
}

const appendCarriedNote = (note) => (note ? `${note.replace(/[.\s]+$/, '')}. ${USAGE_CARRIED_NOTE}` : USAGE_CARRIED_NOTE);

// Hóa đơn chưa hủy của hợp đồng khác cùng phòng, cùng kỳ (khách cũ đã trả phòng giữa tháng, khách mới vào).
export function findOtherContractInvoice(client, { roomId, month, year, contractId }) {
  return client.invoice.findFirst({
    where: { roomId, month, year, contractId: { not: contractId }, status: { not: 'CANCELLED' } },
    select: { id: true, electricityUsage: true, waterUsage: true },
    orderBy: { id: 'asc' },
  });
}

// Hóa đơn đang giữ điện nước của kỳ mà hóa đơn của hợp đồng khác đã dựa vào (không tính điện nước vì đã tính ở đây)
// thì không hủy được: hủy đi là lượng điện nước của kỳ không còn ai phải trả.
export async function assertNoInvoiceDependsOn(client, invoice) {
  if (!hasUsage(invoice)) return;
  const dependent = await client.invoice.findFirst({
    where: {
      roomId: invoice.roomId,
      month: invoice.month,
      year: invoice.year,
      contractId: { not: invoice.contractId },
      status: { not: 'CANCELLED' },
      electricityUsage: 0,
      waterUsage: 0,
    },
    select: { id: true },
  });
  if (dependent) {
    throw conflict(
      `Không hủy được hóa đơn này: hóa đơn tháng ${periodLabel(invoice.month, invoice.year)} của khách thuê sau cùng phòng đang không tính điện nước vì đã tính ở đây. Hãy hủy hóa đơn đó trước.`
    );
  }
}

// Tiền phòng của kỳ: chủ trọ nhập tay thì dùng đúng số đó; không thì theo số ngày ở (nhập, hoặc tính từ ngày vào).
// stayedDays chỉ có giá trị khi tiền phòng thật sự được chia theo ngày.
function resolveRoomCharge(contract, month, year, overrides) {
  if (overrides.roomCharge !== undefined) return { roomCharge: overrides.roomCharge, stayedDays: null };
  const total = daysInMonth(month, year);
  const days = overrides.stayedDays ?? stayedDaysInMonth(contract, month, year);
  if (days > total) throw badRequest(`Số ngày ở không được quá ${total} ngày của tháng ${periodLabel(month, year)}.`);
  return { roomCharge: proratedRent(contract.monthlyRent, days, total), stayedDays: days < total ? days : null };
}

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

  // Một kỳ chỉ có một lần ghi số cho cả phòng. Hợp đồng trước đã có hóa đơn kỳ này thì điện nước của kỳ
  // đã tính ở đó, hóa đơn sau không tính lại; phần dùng sau lần ghi số sẽ vào kỳ kế tiếp.
  const alreadyBilled = await findOtherContractInvoice(client, { roomId, month, year, contractId: contract.id });

  const settings = await getSettings(client);
  const { roomCharge, stayedDays } = resolveRoomCharge(contract, month, year, overrides);
  const figures = calculateInvoice({
    roomCharge,
    electricityUsage: alreadyBilled ? 0 : usageBetween(reading.electricityOld, reading.electricityNew),
    waterUsage: alreadyBilled ? 0 : usageBetween(reading.waterOld, reading.waterNew),
    electricityRate: settings.electricityRate,
    waterRate: settings.waterRate,
    internetCharge: overrides.internetCharge ?? settings.internetRate,
    trashCharge: overrides.trashCharge ?? settings.trashRate,
    otherCharge: overrides.otherCharge ?? 0,
  });
  const dueDate = overrides.dueDate ?? defaultDueDate(month, year);
  const note = alreadyBilled ? appendCarriedNote(overrides.note) : overrides.note ?? null;

  let invoice;
  try {
    if (existing) {
      // Lập lại hóa đơn đã hủy: dùng lại chính dòng đó (ràng buộc một hóa đơn mỗi tháng của hợp đồng)
      const reopened = await client.invoice.updateMany({
        where: { id: existing.id, status: 'CANCELLED' },
        data: {
          ...figures,
          stayedDays,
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
        data: { contractId: contract.id, roomId, month, year, ...figures, stayedDays, status: 'UNPAID', dueDate, note },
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
