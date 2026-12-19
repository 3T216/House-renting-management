import prisma from '../prisma.js';
import { vnParts } from '../lib/dates.js';
import { conflict, notFound, badRequest } from '../lib/errors.js';
import { LIVE_CONTRACT_STATUSES } from '../lib/constants.js';
import { assertTenantRoom, isLandlord, liveContractFilter, tenantRoomIds, TENANT_CONTACT, TENANT_WITH_ID_CARD } from '../services/access.js';
import { syncStatuses } from '../services/statuses.js';
import { presentInvoice } from '../services/invoices.js';

// Kỳ (tháng, năm) từ ngày bắt đầu thuê trở đi: khách không xem số điện nước của người thuê trước.
const periodsFrom = (startDate) => {
  const { month, year } = vnParts(startDate);
  return { OR: [{ year: { gt: year } }, { year, month: { gte: month } }] };
};

export const getRooms = async (req, res) => {
  await syncStatuses();
  const { status, floor } = req.valid.query;
  const landlord = isLandlord(req.user);
  const where = {};
  if (status) where.status = status;
  if (floor !== undefined) where.floor = floor;
  if (!landlord) where.id = { in: await tenantRoomIds(prisma, req.user.id) };

  const rooms = await prisma.room.findMany({
    where,
    orderBy: [{ floor: 'asc' }, { roomCode: 'asc' }],
    include: {
      contracts: {
        // Khách chỉ thấy hợp đồng của chính mình, không bao giờ thấy người khác cùng khu
        where: { ...liveContractFilter, ...(landlord ? {} : { tenantId: req.user.id }) },
        include: { tenant: { select: TENANT_CONTACT }, occupants: true },
      },
    },
  });
  return res.json(rooms);
};

export const getRoomById = async (req, res) => {
  await syncStatuses();
  const { id } = req.valid.params;
  const landlord = isLandlord(req.user);

  const exists = await prisma.room.findUnique({ where: { id }, select: { id: true } });
  if (!exists) throw notFound('Không tìm thấy phòng trọ này.');

  let contractWhere = { ...liveContractFilter };
  let readingWhere = { roomId: id };
  let invoiceWhere = { roomId: id };
  let feedbackWhere = { roomId: id };
  if (!landlord) {
    await assertTenantRoom(prisma, req.user, id);
    const own = await prisma.contract.findFirst({
      where: { roomId: id, tenantId: req.user.id, ...liveContractFilter },
      select: { startDate: true },
    });
    contractWhere = { ...contractWhere, tenantId: req.user.id };
    readingWhere = { roomId: id, ...periodsFrom(own.startDate) };
    invoiceWhere = { roomId: id, contract: { tenantId: req.user.id }, status: { not: 'CANCELLED' } };
    feedbackWhere = { roomId: id, userId: req.user.id };
  }

  const room = await prisma.room.findUnique({
    where: { id },
    include: {
      contracts: {
        where: contractWhere,
        include: { tenant: { select: TENANT_WITH_ID_CARD }, occupants: true },
      },
    },
  });

  const [utilityReadings, invoices, feedbacks] = await Promise.all([
    prisma.utilityReading.findMany({ where: readingWhere, orderBy: [{ year: 'desc' }, { month: 'desc' }], take: 6 }),
    prisma.invoice.findMany({ where: invoiceWhere, orderBy: [{ year: 'desc' }, { month: 'desc' }], take: 6 }),
    prisma.feedback.findMany({
      where: feedbackWhere,
      orderBy: { createdAt: 'desc' },
      take: 5,
      include: { user: { select: { fullName: true } } },
    }),
  ]);

  return res.json({ ...room, utilityReadings, invoices: invoices.map(presentInvoice), feedbacks });
};

export const createRoom = async (req, res) => {
  const data = req.valid.body;
  if (await prisma.room.findUnique({ where: { roomCode: data.roomCode } })) {
    throw conflict(`Mã phòng ${data.roomCode} đã tồn tại trong hệ thống.`);
  }
  const room = await prisma.room.create({
    data: { ...data, description: data.description ?? null, amenities: data.amenities ?? null },
  });
  return res.status(201).json({ message: 'Thêm phòng mới thành công!', room });
};

export const updateRoom = async (req, res) => {
  const { id } = req.valid.params;
  const body = req.valid.body;

  const existing = await prisma.room.findUnique({ where: { id } });
  if (!existing) throw notFound('Không tìm thấy phòng trọ để cập nhật.');

  if (body.roomCode && body.roomCode !== existing.roomCode) {
    if (await prisma.room.findUnique({ where: { roomCode: body.roomCode } })) {
      throw conflict(`Mã phòng ${body.roomCode} đã được dùng.`);
    }
  }

  const live = await prisma.contract.findFirst({
    where: { roomId: id, status: { in: LIVE_CONTRACT_STATUSES } },
    include: { occupants: true },
  });

  // Trạng thái RENTED chỉ do hợp đồng đặt: phòng còn người ở không đổi tay được,
  // và phòng trống không tự gán thành Đã thuê được.
  if (body.status !== undefined && body.status !== existing.status) {
    if (live) {
      throw conflict('Phòng đang có người thuê nên không đổi trạng thái bằng tay được. Hãy trả phòng (thanh lý hợp đồng) trước.');
    }
    if (body.status === 'RENTED') {
      throw badRequest('Phòng chỉ chuyển sang "Đã thuê" khi lập hợp đồng thuê.');
    }
  }

  if (live && body.maxOccupants !== undefined && live.occupants.length + 1 > body.maxOccupants) {
    throw conflict(`Phòng đang có ${live.occupants.length + 1} người ở, không giảm số người tối đa xuống ${body.maxOccupants}.`);
  }

  const { status, ...rest } = body;
  const room = await prisma.room.update({
    where: { id },
    data: { ...rest, ...(status !== undefined && !live && { status }) },
  });
  return res.json({ message: 'Cập nhật thông tin phòng thành công!', room });
};

export const deleteRoom = async (req, res) => {
  const { id } = req.valid.params;
  const room = await prisma.room.findUnique({
    where: { id },
    include: { _count: { select: { contracts: true, invoices: true, utilityReadings: true, feedbacks: true } } },
  });
  if (!room) throw notFound('Không tìm thấy phòng trọ để xóa.');

  const { contracts, invoices, utilityReadings, feedbacks } = room._count;
  if (contracts + invoices + utilityReadings + feedbacks > 0) {
    throw conflict(
      `Phòng ${room.roomCode} đã có lịch sử (${contracts} hợp đồng, ${invoices} hóa đơn, ${utilityReadings} kỳ điện nước, ${feedbacks} phản ánh) nên không xóa được. Hãy chuyển phòng sang "Ngừng sử dụng".`
    );
  }

  await prisma.room.delete({ where: { id } });
  return res.json({ message: 'Xóa phòng trọ thành công!' });
};

