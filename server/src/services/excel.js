// Xuất báo cáo doanh thu ra .xlsx bằng write-excel-file (chỉ ghi tệp, không đọc tệp người dùng tải lên).
import writeXlsxFile from 'write-excel-file/node';
import { vnParts } from '../lib/dates.js';
import { METHOD_LABELS, STATUS_LABELS } from './invoices.js';
import { totalsOf } from './stats.js';

const CATEGORY_LABELS = { REPAIR: 'Sửa chữa', UTILITY: 'Điện nước chung', SALARY: 'Lương', TAX: 'Thuế', OTHER: 'Khác' };

const MONEY = '#,##0';
const header = (text) => ({ value: text, fontWeight: 'bold', backgroundColor: '#e0e7ff', align: 'center' });
const bold = (value, extra = {}) => ({ value, fontWeight: 'bold', ...extra });
const money = (value, extra = {}) => ({ value, type: Number, format: MONEY, ...extra });
const dayCell = (date) => {
  if (!date) return '';
  const { year, month, day } = vnParts(date);
  // Ghi ngày dạng chữ dd/mm/yyyy theo giờ Việt Nam để không lệch múi giờ khi mở bằng Excel
  return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
};

export async function buildRevenueWorkbook({ year, months, invoices, expenses }) {
  const totals = totalsOf(months);

  const revenueRows = [
    ['Tháng', 'Tiền phòng đã thu', 'Điện nước, dịch vụ đã thu', 'Tổng thu', 'Chưa thu', 'Chi phí', 'Lợi nhuận'].map(header),
    ...months.map((m) => [
      `Tháng ${m.month}`,
      money(m.roomRevenue),
      money(m.utilityRevenue),
      money(m.totalRevenue),
      money(m.unpaidAmount),
      money(m.expense),
      money(m.profit),
    ]),
    [
      bold('Cả năm'),
      money(totals.roomRevenue, { fontWeight: 'bold' }),
      money(totals.utilityRevenue, { fontWeight: 'bold' }),
      money(totals.totalRevenue, { fontWeight: 'bold' }),
      money(totals.unpaidAmount, { fontWeight: 'bold' }),
      money(totals.expense, { fontWeight: 'bold' }),
      money(totals.profit, { fontWeight: 'bold' }),
    ],
  ];

  const invoiceRows = [
    ['Kỳ', 'Phòng', 'Người thuê', 'Tiền phòng', 'Điện (kWh)', 'Tiền điện', 'Nước (m³)', 'Tiền nước', 'Internet', 'Rác', 'Phí khác', 'Tổng', 'Trạng thái', 'Hạn nộp', 'Ngày thanh toán', 'Hình thức'].map(header),
    ...invoices.map((i) => [
      `${i.month}/${i.year}`,
      i.room.roomCode,
      i.contract.tenant.fullName,
      money(i.roomCharge),
      { value: i.electricityUsage, type: Number },
      money(i.electricityCharge),
      { value: i.waterUsage, type: Number },
      money(i.waterCharge),
      money(i.internetCharge),
      money(i.trashCharge),
      money(i.otherCharge),
      money(i.totalAmount),
      STATUS_LABELS[i.status] || i.status,
      dayCell(i.dueDate),
      dayCell(i.paidAt),
      i.paymentMethod ? METHOD_LABELS[i.paymentMethod] || i.paymentMethod : '',
    ]),
  ];

  const expenseRows = [
    ['Ngày chi', 'Nội dung', 'Loại', 'Phòng', 'Số tiền', 'Ghi chú'].map(header),
    ...expenses.map((e) => [
      dayCell(e.spentAt),
      e.title,
      CATEGORY_LABELS[e.category] || e.category,
      e.room?.roomCode || '',
      money(e.amount),
      e.note || '',
    ]),
  ];

  const widths = (list) => list.map((width) => ({ width }));
  return writeXlsxFile([
    { sheet: `Doanh thu ${year}`, data: revenueRows, columns: widths([12, 20, 26, 16, 16, 16, 16]) },
    { sheet: 'Hóa đơn', data: invoiceRows, columns: widths([9, 8, 22, 14, 11, 14, 10, 14, 12, 12, 12, 14, 16, 12, 16, 18]) },
    { sheet: 'Chi phí', data: expenseRows, columns: widths([12, 36, 18, 8, 14, 30]) },
  ]).toBuffer();
}
