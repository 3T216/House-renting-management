import prisma from '../prisma.js';
import { LIVE_CONTRACT_STATUSES, OUTSTANDING_INVOICE_STATUSES } from '../lib/constants.js';
import { contractCoversMonth, vnDayNumber, vnPeriod } from '../lib/dates.js';
import { buildMonthlyRevenue } from '../services/stats.js';
import { buildRevenueWorkbook } from '../services/excel.js';
import { syncStatuses } from '../services/statuses.js';
import { monthBounds, yearBounds } from './expense.controller.js';

const sum = (list, pick) => list.reduce((total, item) => total + pick(item), 0);
const EXPIRY_WARNING_DAYS = 30;

export const getDashboardStats = async (req, res) => {
  await syncStatuses();
  const current = vnPeriod();
  const month = req.valid.query.month ?? current.month;
  const year = req.valid.query.year ?? current.year;

  const [rooms, periodInvoices, outstanding, periodExpenses, liveContracts, readings, pendingApprovalsCount, overdueInvoicesCount, pendingFeedbacksCount] =
    await Promise.all([
      prisma.room.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.invoice.findMany({ where: { month, year, status: { not: 'CANCELLED' } }, select: { totalAmount: true, status: true } }),
      prisma.invoice.findMany({ where: { status: { in: OUTSTANDING_INVOICE_STATUSES } }, select: { totalAmount: true } }),
      prisma.expense.findMany({ where: { spentAt: monthBounds(month, year) }, select: { amount: true, category: true } }),
      prisma.contract.findMany({
        where: { status: { in: LIVE_CONTRACT_STATUSES } },
        include: { room: { select: { roomCode: true } }, tenant: { select: { fullName: true } } },
      }),
      prisma.utilityReading.findMany({ where: { month, year }, select: { roomId: true } }),
      prisma.invoice.count({ where: { status: 'PENDING_APPROVAL' } }),
      prisma.invoice.count({ where: { status: 'OVERDUE' } }),
      prisma.feedback.count({ where: { status: 'PENDING' } }),
    ]);

  const byStatus = Object.fromEntries(rooms.map((r) => [r.status, r._count._all]));
  const count = (status) => byStatus[status] || 0;
  // Phòng ngừng sử dụng không tính vào tổng và tỷ lệ lấp đầy
  const total = Object.values(byStatus).reduce((a, b) => a + b, 0) - count('INACTIVE');
  const rented = count('RENTED');

  const totalCollectedThisMonth = sum(periodInvoices.filter((i) => i.status === 'PAID'), (i) => i.totalAmount);
  const totalExpensesThisMonth = sum(periodExpenses, (e) => e.amount);
  const expensesByCategory = {};
  for (const e of periodExpenses) expensesByCategory[e.category] = (expensesByCategory[e.category] || 0) + e.amount;

  const recorded = new Set(readings.map((r) => r.roomId));
  const roomsMissingReadings = liveContracts
    .filter((c) => contractCoversMonth(c, month, year) && !recorded.has(c.roomId))
    .map((c) => ({ roomId: c.roomId, roomCode: c.room.roomCode, tenantName: c.tenant.fullName }))
    .sort((a, b) => a.roomCode.localeCompare(b.roomCode));

  // Hợp đồng hết hạn trong 30 ngày tới, kèm hợp đồng đã quá hạn mà khách vẫn ở (cần gia hạn hoặc trả phòng)
  const today = vnDayNumber(new Date());
  const expiringContracts = liveContracts
    .map((c) => ({
      id: c.id,
      roomId: c.roomId,
      roomCode: c.room.roomCode,
      tenantName: c.tenant.fullName,
      status: c.status,
      endDate: c.endDate,
      daysLeft: vnDayNumber(c.endDate) - today,
    }))
    .filter((c) => c.daysLeft <= EXPIRY_WARNING_DAYS)
    .sort((a, b) => a.daysLeft - b.daysLeft);

  return res.json({
    period: { month, year },
    rooms: {
      total,
      rented,
      vacant: count('VACANT'),
      maintenance: count('MAINTENANCE'),
      inactive: count('INACTIVE'),
      occupancyRate: total > 0 ? Math.round((rented / total) * 100) : 0,
    },
    finance: {
      currentMonth: month,
      currentYear: year,
      totalInvoicedThisMonth: sum(periodInvoices, (i) => i.totalAmount),
      totalCollectedThisMonth,
      totalOutstandingDebt: sum(outstanding, (i) => i.totalAmount),
      totalExpensesThisMonth,
      profitThisMonth: totalCollectedThisMonth - totalExpensesThisMonth,
      expensesByCategory,
    },
    alerts: { pendingApprovalsCount, pendingFeedbacksCount, overdueInvoicesCount },
    roomsMissingReadings,
    expiringContracts,
  });
};

async function loadYear(year) {
  const [invoices, expenses] = await Promise.all([
    prisma.invoice.findMany({
      where: { year },
      orderBy: [{ month: 'asc' }, { room: { roomCode: 'asc' } }],
      include: { room: { select: { roomCode: true } }, contract: { select: { tenant: { select: { fullName: true } } } } },
    }),
    prisma.expense.findMany({
      where: { spentAt: yearBounds(year) },
      orderBy: { spentAt: 'asc' },
      include: { room: { select: { roomCode: true } } },
    }),
  ]);
  return { invoices, expenses };
}

export const getRevenueStats = async (req, res) => {
  await syncStatuses();
  const year = req.valid.query.year ?? vnPeriod().year;
  const { invoices, expenses } = await loadYear(year);
  return res.json(buildMonthlyRevenue({ year, invoices, expenses }));
};

export const exportRevenue = async (req, res) => {
  await syncStatuses();
  const year = req.valid.query.year ?? vnPeriod().year;
  const { invoices, expenses } = await loadYear(year);
  const buffer = await buildRevenueWorkbook({
    year,
    months: buildMonthlyRevenue({ year, invoices, expenses }),
    invoices: invoices.filter((i) => i.status !== 'CANCELLED'),
    expenses,
  });

  res.set({
    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': `attachment; filename="bao-cao-doanh-thu-${year}.xlsx"`,
    'Cache-Control': 'private, no-store',
  });
  return res.send(buffer);
};

