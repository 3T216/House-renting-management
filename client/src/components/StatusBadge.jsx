import React from 'react';

// Nhãn trạng thái dùng chung cho phòng, hợp đồng, hóa đơn, phản ánh.
//
//   <StatusBadge type="invoice" status={inv.status} />
//   <StatusBadge type="room" status="INACTIVE" />
//   <StatusBadge type="contract" status="EXPIRED" label="Hết hạn, đang gia hạn" />
//
//   type    'room' | 'contract' | 'invoice' | 'feedback'
//   status  mã trạng thái của máy chủ (VACANT, ACTIVE, PAID, PENDING, ...)
//   label   (tùy chọn) đổi chữ hiển thị, giữ nguyên màu
//
// Muốn lấy riêng chữ (ví dụ cho ô chọn hay ô lọc): import { STATUS_LABELS }.

const STATUS_MAP = {
  room: {
    VACANT: { label: 'Còn trống', className: 'badge-vacant' },
    RENTED: { label: 'Đang thuê', className: 'badge-rented' },
    MAINTENANCE: { label: 'Bảo trì', className: 'badge-maintenance' },
    INACTIVE: { label: 'Ngừng sử dụng', className: 'badge-inactive' },
  },
  contract: {
    ACTIVE: { label: 'Hiệu lực', className: 'badge-paid' },
    EXPIRED: { label: 'Hết hạn', className: 'badge-expired' },
    TERMINATED: { label: 'Đã kết thúc', className: 'badge-rented' },
  },
  invoice: {
    UNPAID: { label: 'Chưa thanh toán', className: 'badge-unpaid' },
    PENDING_APPROVAL: { label: 'Chờ duyệt', className: 'badge-pending' },
    PAID: { label: 'Đã thanh toán', className: 'badge-paid' },
    OVERDUE: { label: 'Quá hạn', className: 'badge-overdue' },
    CANCELLED: { label: 'Đã hủy', className: 'badge-cancelled' },
  },
  feedback: {
    PENDING: { label: 'Chờ tiếp nhận', className: 'badge-unpaid' },
    IN_PROGRESS: { label: 'Đang xử lý', className: 'badge-pending' },
    RESOLVED: { label: 'Đã giải quyết', className: 'badge-paid' },
  },
};

// STATUS_LABELS.invoice.PAID === 'Đã thanh toán'
export const STATUS_LABELS = Object.fromEntries(
  Object.entries(STATUS_MAP).map(([type, map]) => [
    type,
    Object.fromEntries(Object.entries(map).map(([code, cfg]) => [code, cfg.label])),
  ])
);

export default function StatusBadge({ type, status, label }) {
  const cfg = STATUS_MAP[type]?.[status];
  // Mã lạ (máy chủ thêm trạng thái mới) thì vẫn hiện mã gốc chứ không để trống.
  const text = label || cfg?.label || status || '—';
  const className = cfg?.className || 'badge-inactive';
  return <span className={`badge ${className}`}>{text}</span>;
}
