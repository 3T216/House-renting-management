import prisma from '../prisma.js';
import { contractCoversMonth, daysInMonth, stayedDaysInMonth, vnParts, vnPeriod } from '../lib/dates.js';
import { notFound } from '../lib/errors.js';
import { assertTenantRoom, isLandlord, liveContractFilter, tenantLiveContracts } from '../services/access.js';
import { findPreviousReading, recordReading } from '../services/readings.js';
import { syncStatuses } from '../services/statuses.js';

// Điều kiện "từ kỳ của ngày bắt đầu thuê trở đi" cho một phòng: khách không xem số của người thuê trước.
const sinceLease = ({ roomId, startDate }) => {
  const { month, year } = vnParts(startDate);
  return { roomId, OR: [{ year: { gt: year } }, { year, month: { gte: month } }] };
};

export const getReadings = async (req, res) => {
  const { month, year, roomId } = req.valid.query;
  const filters = {};
  if (month) filters.month = month;
  if (year) filters.year = year;
  if (roomId) filters.roomId = roomId;

  let where = filters;
  if (!isLandlord(req.user)) {
    const contracts = await tenantLiveContracts(prisma, req.user.id);
    if (contracts.length === 0) return res.json([]);
    where = { AND: [filters, { OR: contracts.map(sinceLease) }] };
  }

  const readings = await prisma.utilityReading.findMany({
    where,
    orderBy: [{ year: 'desc' }, { month: 'desc' }],
    include: { room: { select: { roomCode: true, floor: true, status: true } } },
  });
  return res.json(readings);
};

export const getLatestReading = async (req, res) => {
  const { roomId } = req.valid.params;
  let where = { roomId };

  if (isLandlord(req.user)) {
    if (!(await prisma.room.findUnique({ where: { id: roomId }, select: { id: true } }))) {
      throw notFound('Không tìm thấy phòng trọ này.');
    }
  } else {
    await assertTenantRoom(prisma, req.user, roomId);
    const own = await prisma.contract.findFirst({
      where: { roomId, tenantId: req.user.id, ...liveContractFilter },
      select: { roomId: true, startDate: true },
    });
    where = sinceLease(own);
  }

  const latest = await prisma.utilityReading.findFirst({
    where,
    orderBy: [{ year: 'desc' }, { month: 'desc' }, { recordedAt: 'desc' }],
  });
  return res.json(latest || null);
};

export const postReading = async (req, res) => {
  const result = await prisma.$transaction((tx) => recordReading(tx, req.valid.body));
  return res.status(result.created ? 201 : 200).json({
    message: 'Ghi nhận chỉ số điện nước thành công!',
    reading: result.reading,
    consumption: result.consumption,
  });
};

// Từng phòng đang có người trong kỳ: đã ghi số chưa, đã có hóa đơn chưa, số kỳ trước.
export const getUtilityStatus = async (req, res) => {
  await syncStatuses();
  const current = vnPeriod();
  const month = req.valid.query.month ?? current.month;
  const year = req.valid.query.year ?? current.year;

  const contracts = await prisma.contract.findMany({
    where: liveContractFilter,
    include: { room: true, tenant: { select: { fullName: true } } },
    orderBy: { room: { roomCode: 'asc' } },
  });

  const rows = [];
  for (const contract of contracts) {
    const [reading, invoice, previous] = await Promise.all([
      prisma.utilityReading.findUnique({ where: { roomId_month_year: { roomId: contract.roomId, month, year } } }),
      prisma.invoice.findFirst({
        where: { contractId: contract.id, month, year, status: { not: 'CANCELLED' } },
        select: { id: true, status: true, totalAmount: true },
      }),
      findPreviousReading(prisma, contract.roomId, month, year),
    ]);
    const covers = contractCoversMonth(contract, month, year);
    rows.push({
      roomId: contract.roomId,
      roomCode: contract.room.roomCode,
      floor: contract.room.floor,
      contractId: contract.id,
      tenantName: contract.tenant.fullName,
      contractCoversMonth: covers,
      monthlyRent: contract.monthlyRent,
      stayedDays: covers ? stayedDaysInMonth(contract, month, year) : null,
      daysInMonth: daysInMonth(month, year),
      hasReading: Boolean(reading),
      hasInvoice: Boolean(invoice),
      reading,
      previous,
      invoice,
    });
  }
  rows.sort((a, b) => a.floor - b.floor || a.roomCode.localeCompare(b.roomCode));
  return res.json(rows);
};
