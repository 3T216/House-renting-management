import fs from 'fs';
import prisma from '../prisma.js';
import { LIVE_CONTRACT_STATUSES, OPEN_INVOICE_STATUSES, OUTSTANDING_INVOICE_STATUSES } from '../lib/constants.js';
import { contractCoversMonth, startOfVnDay } from '../lib/dates.js';
import { forbidden, notFound } from '../lib/errors.js';
import { isLandlord, TENANT_CONTACT, TENANT_WITH_ID_CARD } from '../services/access.js';
import { totalWithOtherCharge } from '../services/billing.js';
import {
  assertNoInvoiceDependsOn, buildPaymentInfo, createInvoiceForRoom, invoiceRates, isUsageCarried, presentInvoice, transitionInvoice,
} from '../services/invoices.js';
import { formatMoney, notifyLandlords, notifyUser } from '../services/notify.js';
import { createInvoicePdf } from '../services/pdf.js';
import { deleteProof, proofMime, proofPath, saveProof } from '../services/proofs.js';
import { getSettings } from '../services/settings.js';
import { syncStatuses } from '../services/statuses.js';
import { periodLabel } from '../services/readings.js';

const NOT_FOUND = 'Không tìm thấy hóa đơn.';

// Khách chỉ thấy hóa đơn của hợp đồng mình và không thấy hóa đơn đã hủy (đã vô hiệu).
async function loadInvoiceFor(user, id, include) {
  await syncStatuses();
  const invoice = await prisma.invoice.findUnique({ where: { id }, include: { contract: true, ...include } });
  if (!invoice) throw notFound(NOT_FOUND);
  if (!isLandlord(user)) {
    if (invoice.contract.tenantId !== user.id) throw forbidden('Bạn không có quyền truy cập hóa đơn này.');
    if (invoice.status === 'CANCELLED') throw notFound(NOT_FOUND);
  }
  return invoice;
}

export const getInvoices = async (req, res) => {
  await syncStatuses();
  const { month, year, status, roomId } = req.valid.query;
  const where = {};
  if (month) where.month = month;
  if (year) where.year = year;
  if (status) where.status = status;
  if (roomId) where.roomId = roomId;

  if (!isLandlord(req.user)) {
    // Khách chỉ thấy hóa đơn của hợp đồng mình, không thấy hóa đơn đã hủy
    if (status === 'CANCELLED') return res.json([]);
    where.contract = { tenantId: req.user.id };
    if (!status) where.status = { not: 'CANCELLED' };
  }

  const invoices = await prisma.invoice.findMany({
    where,
    orderBy: [{ year: 'desc' }, { month: 'desc' }, { createdAt: 'desc' }],
    include: {
      room: { select: { roomCode: true, floor: true, area: true } },
      contract: { include: { tenant: { select: TENANT_CONTACT } } },
    },
  });
  return res.json(invoices.map(presentInvoice));
};

export const getInvoiceById = async (req, res) => {
  const invoice = await loadInvoiceFor(req.user, req.valid.params.id, {
    room: true,
    contract: { include: { tenant: { select: TENANT_WITH_ID_CARD } } },
  });
  const [utilityReading, settings] = await Promise.all([
    prisma.utilityReading.findUnique({
      where: { roomId_month_year: { roomId: invoice.roomId, month: invoice.month, year: invoice.year } },
    }),
    getSettings(prisma),
  ]);

  return res.json({
    ...presentInvoice(invoice),
    utilityReading,
    rates: invoiceRates(invoice),
    usageCarried: isUsageCarried(invoice, utilityReading),
    paymentInfo: buildPaymentInfo(settings, invoice, invoice.room.roomCode),
  });
};

export const generateInvoice = async (req, res) => {
  const { roomId, month, year, ...overrides } = req.valid.body;
  const { invoice } = await prisma.$transaction((tx) =>
    createInvoiceForRoom(tx, { roomId, month, year, overrides, actorId: req.user.id })
  );
  const full = await prisma.invoice.findUnique({
    where: { id: invoice.id },
    include: { room: true, contract: { include: { tenant: { select: { fullName: true, phone: true } } } } },
  });
  return res.status(201).json({ message: 'Phát hành hóa đơn thành công!', invoice: presentInvoice(full) });
};

// Lập hóa đơn cho mọi phòng đang có người trong kỳ. Phòng nào không lập được thì ghi lý do rồi đi tiếp.
export const generateBulk = async (req, res) => {
  const { month, year, dueDate } = req.valid.body;
  const contracts = await prisma.contract.findMany({
    where: { status: { in: LIVE_CONTRACT_STATUSES } },
    include: { room: true, tenant: { select: { fullName: true } } },
    orderBy: { room: { roomCode: 'asc' } },
  });

  const created = [];
  const skipped = [];
  for (const contract of contracts) {
    const roomCode = contract.room.roomCode;
    if (!contractCoversMonth(contract, month, year)) {
      skipped.push({ roomCode, reason: `Hợp đồng không có hiệu lực trong tháng ${periodLabel(month, year)}.` });
      continue;
    }
    try {
      const { invoice } = await prisma.$transaction((tx) =>
        createInvoiceForRoom(tx, { roomId: contract.roomId, month, year, overrides: { dueDate }, actorId: req.user.id })
      );
      created.push({
        id: invoice.id,
        roomId: contract.roomId,
        roomCode,
        tenantName: contract.tenant.fullName,
        totalAmount: invoice.totalAmount,
        status: invoice.status,
      });
    } catch (error) {
      if (error.status === 409 || error.status === 404) skipped.push({ roomCode, reason: error.message });
      else throw error;
    }
  }

  return res.status(created.length > 0 ? 201 : 200).json({
    message: `Đã lập ${created.length} hóa đơn, bỏ qua ${skipped.length} phòng.`,
    created,
    skipped,
  });
};

export const submitPayment = async (req, res) => {
  const { id } = req.valid.params;
  const { paymentMethod } = req.valid.body;

  const invoice = await prisma.invoice.findUnique({ where: { id }, include: { contract: true, room: true } });
  if (!invoice || invoice.status === 'CANCELLED') throw notFound(NOT_FOUND);
  if (invoice.contract.tenantId !== req.user.id) throw forbidden('Bạn không có quyền nộp tiền cho hóa đơn này.');

  // Ảnh biên lai là tùy chọn. Link ảnh gửi trong thân yêu cầu bị bỏ qua: chỉ ảnh tải lên và đã kiểm nội dung mới được nhận.
  const proofName = req.file ? await saveProof(req.file) : null;
  let updated;
  try {
    updated = await transitionInvoice(
      prisma,
      id,
      OPEN_INVOICE_STATUSES,
      { status: 'PENDING_APPROVAL', paymentMethod, paymentProofUrl: proofName, rejectReason: null },
      { action: 'nộp xác nhận thanh toán' }
    );
  } catch (error) {
    await deleteProof(proofName);
    throw error;
  }

  await notifyLandlords(prisma, {
    senderId: req.user.id,
    title: 'Khách thuê đã gửi xác nhận nộp tiền',
    content: `Phòng ${invoice.room.roomCode} đã chuyển tiền hóa đơn tháng ${periodLabel(invoice.month, invoice.year)} (${formatMoney(invoice.totalAmount)}). Vui lòng kiểm tra và duyệt.`,
    type: 'BILL',
  });

  return res.json({
    message: 'Đã gửi xác nhận thanh toán thành công! Vui lòng chờ chủ trọ kiểm tra.',
    invoice: presentInvoice(updated),
  });
};

export const verifyPayment = async (req, res) => {
  const { id } = req.valid.params;
  const invoice = await prisma.invoice.findUnique({ where: { id }, include: { contract: true, room: true } });
  if (!invoice) throw notFound(NOT_FOUND);

  const updated = await transitionInvoice(
    prisma, id, ['PENDING_APPROVAL'], { status: 'PAID', paidAt: new Date(), rejectReason: null }, { action: 'duyệt thanh toán' }
  );
  await notifyUser(prisma, {
    senderId: req.user.id,
    receiverId: invoice.contract.tenantId,
    title: 'Thanh toán thành công',
    content: `Chủ trọ đã xác nhận thanh toán hóa đơn tháng ${periodLabel(invoice.month, invoice.year)} của phòng ${invoice.room.roomCode}. Cảm ơn bạn!`,
    type: 'BILL',
  });
  return res.json({ message: 'Đã xác nhận thanh toán thành công!', invoice: presentInvoice(updated) });
};

export const rejectPayment = async (req, res) => {
  const { id } = req.valid.params;
  const { reason } = req.valid.body;
  const invoice = await prisma.invoice.findUnique({ where: { id }, include: { contract: true, room: true } });
  if (!invoice) throw notFound(NOT_FOUND);

  // Về lại Chưa thanh toán hoặc Quá hạn tùy hạn nộp; bill bị từ chối thì xóa ảnh và hình thức đã khai
  const backTo = invoice.dueDate.getTime() < startOfVnDay().getTime() ? 'OVERDUE' : 'UNPAID';
  const updated = await transitionInvoice(
    prisma,
    id,
    ['PENDING_APPROVAL'],
    { status: backTo, rejectReason: reason, paymentMethod: null, paymentProofUrl: null },
    { action: 'từ chối thanh toán' }
  );
  await deleteProof(invoice.paymentProofUrl);
  await notifyUser(prisma, {
    senderId: req.user.id,
    receiverId: invoice.contract.tenantId,
    title: 'Bill thanh toán chưa được chấp nhận',
    content: `Chủ trọ chưa xác nhận bill hóa đơn tháng ${periodLabel(invoice.month, invoice.year)} của phòng ${invoice.room.roomCode}. Lý do: ${reason}`,
    type: 'ALERT',
  });
  return res.json({ message: 'Đã từ chối bill thanh toán.', invoice: presentInvoice(updated) });
};

export const collectCash = async (req, res) => {
  const { id } = req.valid.params;
  const invoice = await prisma.invoice.findUnique({ where: { id }, include: { contract: true, room: true } });
  if (!invoice) throw notFound(NOT_FOUND);

  const updated = await transitionInvoice(
    prisma,
    id,
    OUTSTANDING_INVOICE_STATUSES,
    { status: 'PAID', paidAt: new Date(), paymentMethod: 'CASH', rejectReason: null },
    { action: 'thu tiền mặt' }
  );
  await notifyUser(prisma, {
    senderId: req.user.id,
    receiverId: invoice.contract.tenantId,
    title: 'Đã nhận tiền mặt',
    content: `Chủ trọ đã nhận tiền mặt hóa đơn tháng ${periodLabel(invoice.month, invoice.year)} của phòng ${invoice.room.roomCode} (${formatMoney(invoice.totalAmount)}).`,
    type: 'BILL',
  });
  return res.json({ message: 'Đã ghi nhận thu tiền mặt.', invoice: presentInvoice(updated) });
};

// Sửa phí khác, hạn nộp, ghi chú của hóa đơn chưa trả. Đổi hạn nộp thì trạng thái tính lại theo hạn mới.
export const updateInvoice = async (req, res) => {
  const { id } = req.valid.params;
  const { otherCharge, dueDate, note } = req.valid.body;
  const invoice = await prisma.invoice.findUnique({ where: { id } });
  if (!invoice) throw notFound(NOT_FOUND);

  const data = {};
  if (otherCharge !== undefined) {
    data.otherCharge = Math.round(otherCharge);
    data.totalAmount = totalWithOtherCharge(invoice, otherCharge);
  }
  if (dueDate !== undefined) {
    data.dueDate = dueDate;
    data.status = dueDate.getTime() < startOfVnDay().getTime() ? 'OVERDUE' : 'UNPAID';
  }
  if (note !== undefined) data.note = note;

  const updated = await transitionInvoice(prisma, id, OPEN_INVOICE_STATUSES, data, { action: 'sửa hóa đơn' });
  return res.json({ message: 'Đã cập nhật hóa đơn.', invoice: presentInvoice(updated) });
};

export const cancelInvoice = async (req, res) => {
  const { id } = req.valid.params;
  const invoice = await prisma.invoice.findUnique({ where: { id } });
  if (!invoice) throw notFound(NOT_FOUND);
  if (OPEN_INVOICE_STATUSES.includes(invoice.status)) await assertNoInvoiceDependsOn(prisma, invoice);
  const updated = await transitionInvoice(prisma, id, OPEN_INVOICE_STATUSES, { status: 'CANCELLED' }, { action: 'hủy hóa đơn' });
  return res.json({ message: 'Đã hủy hóa đơn.', invoice: presentInvoice(updated) });
};

// Ảnh biên lai chỉ trả qua đây, sau khi kiểm quyền; không có đường phục vụ tĩnh công khai.
export const getProof = async (req, res) => {
  const invoice = await loadInvoiceFor(req.user, req.valid.params.id);
  const file = proofPath(invoice.paymentProofUrl);
  if (!file) throw notFound('Hóa đơn này không có ảnh biên lai.');

  res.set({
    'Content-Type': proofMime(invoice.paymentProofUrl),
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': 'inline',
  });
  fs.createReadStream(file)
    .on('error', () => {
      if (!res.headersSent) res.status(404).json({ message: 'Không tìm thấy tệp ảnh biên lai.' });
      else res.destroy();
    })
    .pipe(res);
};

export const getInvoicePdf = async (req, res) => {
  const invoice = await loadInvoiceFor(req.user, req.valid.params.id, {
    room: true,
    contract: { include: { tenant: { select: TENANT_CONTACT } } },
  });
  const [reading, settings] = await Promise.all([
    prisma.utilityReading.findUnique({
      where: { roomId_month_year: { roomId: invoice.roomId, month: invoice.month, year: invoice.year } },
    }),
    getSettings(prisma),
  ]);

  const doc = createInvoicePdf({
    invoice,
    room: invoice.room,
    tenant: invoice.contract.tenant,
    reading,
    paymentInfo: buildPaymentInfo(settings, invoice, invoice.room.roomCode),
  });

  res.set({
    'Content-Type': 'application/pdf',
    'Content-Disposition': `inline; filename="hoa-don-${invoice.room.roomCode}-T${invoice.month}-${invoice.year}.pdf"`,
    'Cache-Control': 'private, no-store',
  });
  doc.pipe(res);
  doc.end();
};

