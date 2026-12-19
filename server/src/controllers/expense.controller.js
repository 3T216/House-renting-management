import prisma from '../prisma.js';
import { monthDayRange, DAY_MS, VN_OFFSET_MS, vnPeriod } from '../lib/dates.js';
import { notFound } from '../lib/errors.js';

// Khoảng thời điểm của tháng theo giờ Việt Nam, dùng để lọc theo ngày chi.
export function monthBounds(month, year) {
  const { first, last } = monthDayRange(month, year);
  return { gte: new Date(first * DAY_MS - VN_OFFSET_MS), lt: new Date((last + 1) * DAY_MS - VN_OFFSET_MS) };
}

export function yearBounds(year) {
  return {
    gte: new Date(Date.UTC(year, 0, 1) - VN_OFFSET_MS),
    lt: new Date(Date.UTC(year + 1, 0, 1) - VN_OFFSET_MS),
  };
}

const withRoom = { room: { select: { id: true, roomCode: true } } };

async function assertRoom(roomId) {
  if (roomId === undefined || roomId === null) return;
  if (!(await prisma.room.findUnique({ where: { id: roomId }, select: { id: true } }))) {
    throw notFound('Không tìm thấy phòng được chọn.');
  }
}

export const getExpenses = async (req, res) => {
  const { month, year, category } = req.valid.query;
  const where = {};
  if (category) where.category = category;
  if (year && month) where.spentAt = monthBounds(month, year);
  else if (year) where.spentAt = yearBounds(year);
  else if (month) where.spentAt = monthBounds(month, vnPeriod().year);

  const expenses = await prisma.expense.findMany({
    where,
    orderBy: [{ spentAt: 'desc' }, { id: 'desc' }],
    include: withRoom,
  });
  return res.json(expenses);
};

export const createExpense = async (req, res) => {
  const data = req.valid.body;
  await assertRoom(data.roomId);
  const expense = await prisma.expense.create({
    data: { ...data, roomId: data.roomId ?? null, note: data.note ?? null },
    include: withRoom,
  });
  return res.status(201).json({ message: 'Đã ghi khoản chi.', expense });
};

export const updateExpense = async (req, res) => {
  const { id } = req.valid.params;
  const data = req.valid.body;
  if (!(await prisma.expense.findUnique({ where: { id }, select: { id: true } }))) throw notFound('Không tìm thấy khoản chi.');
  await assertRoom(data.roomId);
  const expense = await prisma.expense.update({ where: { id }, data, include: withRoom });
  return res.json({ message: 'Đã cập nhật khoản chi.', expense });
};

export const deleteExpense = async (req, res) => {
  const { id } = req.valid.params;
  if (!(await prisma.expense.findUnique({ where: { id }, select: { id: true } }))) throw notFound('Không tìm thấy khoản chi.');
  await prisma.expense.delete({ where: { id } });
  return res.json({ message: 'Đã xóa khoản chi.' });
};
