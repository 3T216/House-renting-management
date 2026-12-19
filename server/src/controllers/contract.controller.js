import prisma from '../prisma.js';
import { LIVE_CONTRACT_STATUSES, OPEN_INVOICE_STATUSES } from '../lib/constants.js';
import { formatVnDate, startOfVnDay } from '../lib/dates.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { isLandlord, TENANT_WITH_ID_CARD } from '../services/access.js';
import { computeSettlement } from '../services/contracts.js';
import { formatMoney, notifyUser } from '../services/notify.js';
import { syncStatuses } from '../services/statuses.js';

const contractInclude = {
  room: true,
  tenant: { select: TENANT_WITH_ID_CARD },
  occupants: true,
};

const ROOM_BLOCKED = {
  RENTED: 'Phòng này hiện đang có khách thuê với hợp đồng còn hiệu lực.',
  MAINTENANCE: 'Phòng này đang bảo trì, chưa cho thuê được.',
  INACTIVE: 'Phòng này đã ngừng sử dụng, không lập hợp đồng được.',
};

async function findContract(client, id) {
  const contract = await client.contract.findUnique({ where: { id }, include: contractInclude });
  if (!contract) throw notFound('Không tìm thấy hợp đồng.');
  return contract;
}

const assertLive = (contract, action) => {
  if (!LIVE_CONTRACT_STATUSES.includes(contract.status)) {
    throw conflict(`Không thể ${action}: hợp đồng này đã kết thúc.`);
  }
};

function assertOccupantsFit(room, occupants) {
  // Tổng cả người đứng tên không vượt số người tối đa của phòng
  if (occupants.length + 1 > room.maxOccupants) {
    throw badRequest(`Phòng ${room.roomCode} tối đa ${room.maxOccupants} người, kể cả người đứng tên hợp đồng.`);
  }
}

const occupantRows = (contractId, occupants) =>
  occupants.map((o) => ({ contractId, fullName: o.fullName, phone: o.phone ?? null, identityCard: o.identityCard ?? null }));

export const getContracts = async (req, res) => {
  await syncStatuses();
  const { status, roomId, tenantId } = req.valid.query;
  const where = {};
  if (status) where.status = status;
  if (roomId) where.roomId = roomId;
  if (isLandlord(req.user)) {
    if (tenantId) where.tenantId = tenantId;
  } else {
    where.tenantId = req.user.id;
  }

  const contracts = await prisma.contract.findMany({ where, orderBy: { createdAt: 'desc' }, include: contractInclude });
  return res.json(contracts);
};

export const getContractById = async (req, res) => {
  await syncStatuses();
  const contract = await findContract(prisma, req.valid.params.id);
  if (!isLandlord(req.user) && contract.tenantId !== req.user.id) {
    throw forbidden('Bạn không có quyền xem hợp đồng này.');
  }
  return res.json(contract);
};

export const createContract = async (req, res) => {
  const { roomId, tenantId, startDate, endDate, depositAmount, monthlyRent, occupants = [] } = req.valid.body;

  const contract = await prisma.$transaction(async (tx) => {
    const room = await tx.room.findUnique({ where: { id: roomId } });
    if (!room) throw notFound('Phòng được chọn không tồn tại.');
    if (room.status !== 'VACANT') throw conflict(ROOM_BLOCKED[room.status] || 'Phòng này chưa sẵn sàng cho thuê.');

    const tenant = await tx.user.findUnique({ where: { id: tenantId }, select: { id: true, role: true } });
    if (!tenant) throw notFound('Không tìm thấy người thuê được chọn.');
    if (tenant.role !== 'TENANT') throw badRequest('Người đứng tên hợp đồng phải là tài khoản Khách thuê.');

    assertOccupantsFit(room, occupants);

    // Chiếm phòng bằng câu lệnh có điều kiện: hai hợp đồng lập cùng lúc cho một phòng chỉ một cái thắng
    const claimed = await tx.room.updateMany({ where: { id: roomId, status: 'VACANT' }, data: { status: 'RENTED' } });
    if (claimed.count === 0) throw conflict(ROOM_BLOCKED.RENTED);

    const created = await tx.contract.create({
      data: { roomId, tenantId, startDate, endDate, depositAmount, monthlyRent, status: 'ACTIVE' },
    });
    if (occupants.length > 0) await tx.contractOccupant.createMany({ data: occupantRows(created.id, occupants) });

    await notifyUser(tx, {
      senderId: req.user.id,
      receiverId: tenantId,
      title: 'Hợp đồng thuê phòng đã được kích hoạt',
      content: `Hợp đồng thuê phòng ${room.roomCode} của bạn đã được lập thành công với giá ${formatMoney(monthlyRent)}/tháng.`,
    });
    return tx.contract.findUnique({ where: { id: created.id }, include: contractInclude });
  });

  return res.status(201).json({ message: 'Lập hợp đồng thuê phòng thành công!', contract });
};

export const renewContract = async (req, res) => {
  const { id } = req.valid.params;
  const { endDate, monthlyRent } = req.valid.body;

  const updated = await prisma.$transaction(async (tx) => {
    const contract = await findContract(tx, id);
    assertLive(contract, 'gia hạn');
    if (endDate <= contract.endDate) throw badRequest('Ngày kết thúc mới phải sau ngày kết thúc hiện tại.');
    if (endDate < startOfVnDay()) throw badRequest('Ngày kết thúc mới đã qua, hợp đồng sẽ hết hạn ngay.');

    const result = await tx.contract.updateMany({
      where: { id, status: { in: LIVE_CONTRACT_STATUSES } },
      data: { endDate, status: 'ACTIVE', ...(monthlyRent !== undefined && { monthlyRent }) },
    });
    if (result.count === 0) throw conflict('Hợp đồng vừa được thay đổi, vui lòng tải lại.');

    await notifyUser(tx, {
      senderId: req.user.id,
      receiverId: contract.tenantId,
      title: 'Hợp đồng thuê phòng đã được gia hạn',
      content: `Hợp đồng thuê phòng ${contract.room.roomCode} được gia hạn tới ${formatVnDate(endDate)}.`,
    });
    return tx.contract.findUnique({ where: { id }, include: contractInclude });
  });

  return res.json({ message: 'Đã gia hạn hợp đồng.', contract: updated });
};

export const getSettlement = async (req, res) => {
  const { id } = req.valid.params;
  const { damageFee } = req.valid.query;
  const contract = await findContract(prisma, id);
  assertLive(contract, 'quyết toán');
  return res.json(await computeSettlement(prisma, contract, damageFee));
};

export const terminateContract = async (req, res) => {
  const { id } = req.valid.params;
  const { damageFee, settlementNote, collectedRemaining } = req.valid.body;

  const result = await prisma.$transaction(async (tx) => {
    const contract = await findContract(tx, id);
    assertLive(contract, 'thanh lý');
    const settlement = await computeSettlement(tx, contract, damageFee);

    if (settlement.pendingApprovalCount > 0) {
      throw conflict(`Còn ${settlement.pendingApprovalCount} hóa đơn đang chờ duyệt. Hãy duyệt hoặc từ chối trước khi trả phòng.`);
    }
    if (settlement.shortfall > 0 && !collectedRemaining) {
      throw conflict(
        `Tiền cọc ${formatMoney(settlement.deposit)} không đủ để trừ ${formatMoney(settlement.deduction)}. Hãy thu thêm ${formatMoney(settlement.shortfall)} của khách rồi xác nhận đã thu phần còn thiếu để kết thúc hợp đồng.`,
        { shortfall: settlement.shortfall, deposit: settlement.deposit, deduction: settlement.deduction }
      );
    }

    const now = new Date();
    const closed = await tx.contract.updateMany({
      where: { id, status: { in: LIVE_CONTRACT_STATUSES } },
      data: {
        status: 'TERMINATED',
        terminatedAt: now,
        damageFee,
        depositRefund: settlement.refund,
        settlementNote: settlementNote ?? null,
      },
    });
    if (closed.count === 0) throw conflict('Hợp đồng vừa được thay đổi, vui lòng tải lại.');

    // Hóa đơn còn nợ được cấn trừ vào cọc (phần thiếu nếu có đã được chủ trọ thu riêng)
    await tx.invoice.updateMany({
      where: { contractId: id, status: { in: OPEN_INVOICE_STATUSES } },
      data: { status: 'PAID', paidAt: now, paymentMethod: 'DEPOSIT', rejectReason: null },
    });
    await tx.room.update({ where: { id: contract.roomId }, data: { status: 'VACANT' } });

    await notifyUser(tx, {
      senderId: req.user.id,
      receiverId: contract.tenantId,
      title: 'Thanh lý hợp đồng thuê phòng',
      content: `Hợp đồng thuê phòng ${contract.room.roomCode} đã được thanh lý. Cọc ${formatMoney(settlement.deposit)}, cấn trừ ${formatMoney(settlement.deduction)}, hoàn lại ${formatMoney(settlement.refund)}.`,
    });

    return { settlement, contract: await tx.contract.findUnique({ where: { id }, include: contractInclude }) };
  });

  const { unpaidInvoices, pendingInvoices, ...summary } = result.settlement;
  return res.json({
    message: 'Đã thanh lý và kết thúc hợp đồng thuê thành công!',
    contract: result.contract,
    settlement: { ...summary, settledInvoices: unpaidInvoices.length },
  });
};

export const replaceOccupants = async (req, res) => {
  const { id } = req.valid.params;
  const { occupants } = req.valid.body;

  const contract = await prisma.$transaction(async (tx) => {
    const existing = await findContract(tx, id);
    assertLive(existing, 'sửa danh sách người ở cùng');
    assertOccupantsFit(existing.room, occupants);
    await tx.contractOccupant.deleteMany({ where: { contractId: id } });
    if (occupants.length > 0) await tx.contractOccupant.createMany({ data: occupantRows(id, occupants) });
    return tx.contract.findUnique({ where: { id }, include: contractInclude });
  });

  return res.json({ message: 'Đã cập nhật danh sách người ở cùng.', contract });
};
