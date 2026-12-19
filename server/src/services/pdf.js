// Xuất hóa đơn ra PDF bằng pdfkit.
//
// Phông DejaVu Sans (gói npm dejavu-fonts-ttf, giấy phép Bitstream Vera / Public Domain, cho phép
// dùng và nhúng tự do, tệp LICENSE nằm trong gói) có đủ chữ cái tiếng Việt có dấu.
// Phông nhúng từ node_modules, không tải lúc chạy. Phông chuẩn của PDF (Helvetica) không có
// dấu tiếng Việt nên không dùng được.
import { createRequire } from 'module';
import PDFDocument from 'pdfkit';
import { daysInMonth, formatVnDate } from '../lib/dates.js';
import { isUsageCarried, METHOD_LABELS, STATUS_LABELS, withoutCarriedNote } from './invoices.js';

const require = createRequire(import.meta.url);
export const FONT_REGULAR = require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans.ttf');
export const FONT_BOLD = require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf');

const money = (value) => `${Math.round(value).toLocaleString('vi-VN')} đ`;
const number = (value) => Number(value).toLocaleString('vi-VN', { maximumFractionDigits: 3 });

const COLORS = { ink: '#1e293b', muted: '#64748b', line: '#cbd5e1', accent: '#4f46e5' };

// Dòng chi tiết của từng khoản; điện nước ghi rõ chỉ số cũ, mới, số tiêu thụ và đơn giá đã chụp lúc lập.
// Hóa đơn không tính điện nước vì đã tính ở hợp đồng trước của phòng thì nói rõ điều đó, không in
// "0 kWh" kèm chỉ số cũ, mới của cả tháng (dễ hiểu nhầm là công tơ không chạy).
export function invoiceLines(invoice, reading) {
  const carried = isUsageCarried(invoice, reading);
  const carriedDetail = 'Đã tính ở hợp đồng trước của phòng';
  const usageNote = (used, rate, unit, from, to) => {
    const range = from !== undefined ? ` (chỉ số ${number(from)} → ${number(to)})` : '';
    return `${number(used)} ${unit} × ${money(rate)}${range}`;
  };
  return [
    {
      label: 'Tiền phòng',
      detail: invoice.stayedDays ? `Ở ${invoice.stayedDays}/${daysInMonth(invoice.month, invoice.year)} ngày` : '',
      amount: invoice.roomCharge,
    },
    {
      label: 'Tiền điện',
      detail: carried ? carriedDetail : usageNote(invoice.electricityUsage, invoice.electricityRate, 'kWh', reading?.electricityOld, reading?.electricityNew),
      amount: invoice.electricityCharge,
    },
    {
      label: 'Tiền nước',
      detail: carried ? carriedDetail : usageNote(invoice.waterUsage, invoice.waterRate, 'm³', reading?.waterOld, reading?.waterNew),
      amount: invoice.waterCharge,
    },
    { label: 'Internet', detail: '', amount: invoice.internetCharge },
    { label: 'Rác, vệ sinh', detail: '', amount: invoice.trashCharge },
    { label: 'Phí khác', detail: carried ? withoutCarriedNote(invoice.note) : invoice.note || '', amount: invoice.otherCharge },
  ];
}

export function createInvoicePdf({ invoice, room, tenant, reading, paymentInfo }) {
  const doc = new PDFDocument({
    size: 'A4',
    margin: 50,
    info: {
      Title: `Hóa đơn phòng ${room.roomCode} tháng ${invoice.month}/${invoice.year}`,
      Author: 'Quản lý nhà trọ',
    },
  });
  doc.registerFont('regular', FONT_REGULAR);
  doc.registerFont('bold', FONT_BOLD);

  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;
  const right = left + width;

  doc.font('bold').fontSize(20).fillColor(COLORS.accent).text('HÓA ĐƠN TIỀN PHÒNG', left, 50, { width, align: 'center' });
  doc
    .font('regular')
    .fontSize(12)
    .fillColor(COLORS.muted)
    .text(`Tháng ${invoice.month}/${invoice.year}`, left, doc.y + 2, { width, align: 'center' });

  // Khối thông tin
  let y = doc.y + 24;
  const info = [
    ['Phòng', `${room.roomCode} (tầng ${room.floor})`],
    ['Người thuê', tenant.fullName],
    ['Điện thoại', tenant.phone || 'Chưa cập nhật'],
    ['Hạn nộp', formatVnDate(invoice.dueDate)],
    ['Trạng thái', STATUS_LABELS[invoice.status] || invoice.status],
  ];
  if (invoice.status === 'PAID' && invoice.paidAt) {
    info.push(['Ngày thanh toán', `${formatVnDate(invoice.paidAt)}${invoice.paymentMethod ? ` (${METHOD_LABELS[invoice.paymentMethod] || invoice.paymentMethod})` : ''}`]);
  }
  for (const [label, value] of info) {
    doc.font('regular').fontSize(11).fillColor(COLORS.muted).text(label, left, y, { width: 110 });
    doc.font('bold').fillColor(COLORS.ink).text(value, left + 120, y, { width: width - 120 });
    y = Math.max(doc.y, y + 18) + 2;
  }

  // Bảng khoản mục
  y += 14;
  doc.moveTo(left, y).lineTo(right, y).strokeColor(COLORS.line).stroke();
  y += 8;
  doc.font('bold').fontSize(10).fillColor(COLORS.muted);
  doc.text('KHOẢN MỤC', left, y, { width: 120 });
  doc.text('CHI TIẾT', left + 125, y, { width: 230 });
  doc.text('THÀNH TIỀN', left + 360, y, { width: width - 360, align: 'right' });
  y += 20;

  for (const line of invoiceLines(invoice, reading)) {
    const rowTop = y;
    doc.font('regular').fontSize(11).fillColor(COLORS.ink).text(line.label, left, rowTop, { width: 120 });
    doc.fontSize(9).fillColor(COLORS.muted).text(line.detail, left + 125, rowTop + 1, { width: 230 });
    const detailBottom = doc.y;
    doc.font('regular').fontSize(11).fillColor(COLORS.ink).text(money(line.amount), left + 360, rowTop, { width: width - 360, align: 'right' });
    y = Math.max(detailBottom, rowTop + 18) + 6;
    doc.moveTo(left, y - 3).lineTo(right, y - 3).strokeColor('#e2e8f0').stroke();
  }

  y += 6;
  doc.font('bold').fontSize(13).fillColor(COLORS.ink).text('TỔNG CỘNG', left, y, { width: 200 });
  doc.fillColor(COLORS.accent).text(money(invoice.totalAmount), left + 200, y, { width: width - 200, align: 'right' });
  y = doc.y + 24;

  // Thông tin thanh toán
  if (invoice.status !== 'PAID' && paymentInfo?.accountNo) {
    doc.font('bold').fontSize(11).fillColor(COLORS.ink).text('Thông tin chuyển khoản', left, y);
    y = doc.y + 6;
    const rows = [
      ['Ngân hàng', paymentInfo.bankName || paymentInfo.bankId],
      ['Số tài khoản', paymentInfo.accountNo],
      ['Chủ tài khoản', paymentInfo.accountName],
      ['Nội dung', paymentInfo.transferContent],
    ];
    for (const [label, value] of rows) {
      doc.font('regular').fontSize(10).fillColor(COLORS.muted).text(label, left, y, { width: 110 });
      doc.font('bold').fillColor(COLORS.ink).text(value, left + 120, y, { width: width - 120 });
      y = Math.max(doc.y, y + 14) + 2;
    }
  }

  if (invoice.status === 'OVERDUE') {
    doc.font('bold').fontSize(10).fillColor('#b91c1c').text('Hóa đơn đã quá hạn nộp. Vui lòng thanh toán sớm.', left, y + 8, { width });
  }

  doc.font('regular').fontSize(8).fillColor(COLORS.muted).text(
    'Hóa đơn được lập tự động bởi hệ thống quản lý nhà trọ.',
    left,
    doc.page.height - 70,
    { width, align: 'center' }
  );
  return doc;
}
