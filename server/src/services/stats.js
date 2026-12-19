// Tổng hợp doanh thu, chi phí theo tháng. Doanh thu tính theo kỳ của hóa đơn (tháng hóa đơn),
// không phải ngày thu tiền; chi phí tính theo ngày chi (giờ Việt Nam).
import { vnParts } from '../lib/dates.js';

const sum = (list, pick) => list.reduce((total, item) => total + pick(item), 0);

export const emptyMonth = (month, year) => ({
  label: `T${month}/${year}`,
  month,
  year,
  roomRevenue: 0,
  utilityRevenue: 0,
  totalRevenue: 0,
  unpaidAmount: 0,
  expense: 0,
  profit: 0,
});

// 12 tháng của `year`, tháng nào chưa có số liệu thì là 0.
export function buildMonthlyRevenue({ year, invoices, expenses }) {
  const months = Array.from({ length: 12 }, (_, i) => emptyMonth(i + 1, year));

  for (const invoice of invoices) {
    if (invoice.status === 'CANCELLED') continue;
    const row = months[invoice.month - 1];
    if (invoice.status === 'PAID') {
      row.roomRevenue += invoice.roomCharge;
      row.utilityRevenue += invoice.totalAmount - invoice.roomCharge;
      row.totalRevenue += invoice.totalAmount;
    } else {
      row.unpaidAmount += invoice.totalAmount;
    }
  }
  for (const expense of expenses) {
    const parts = vnParts(expense.spentAt);
    if (parts.year === year) months[parts.month - 1].expense += expense.amount;
  }
  for (const row of months) row.profit = row.totalRevenue - row.expense;
  return months;
}

export const totalsOf = (months) => ({
  roomRevenue: sum(months, (m) => m.roomRevenue),
  utilityRevenue: sum(months, (m) => m.utilityRevenue),
  totalRevenue: sum(months, (m) => m.totalRevenue),
  unpaidAmount: sum(months, (m) => m.unpaidAmount),
  expense: sum(months, (m) => m.expense),
  profit: sum(months, (m) => m.profit),
});
