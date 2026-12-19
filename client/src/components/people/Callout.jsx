import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';

// Khung lời nhắn trong trang hoặc hộp thoại. Lỗi nên dùng tone="danger" kèm alert
// để trình đọc màn hình đọc ngay khi nó hiện ra.
//
//   <Callout tone="danger" alert>{message}</Callout>
//   <Callout tone="warning" title="Hợp đồng đã hết hạn">...</Callout>
const ICONS = { danger: AlertCircle, warning: AlertTriangle, info: Info, success: CheckCircle2 };

export default function Callout({ tone = 'info', title, alert = false, children, className = '' }) {
  const Icon = ICONS[tone] || Info;
  return (
    <div className={`callout callout-${tone} ${className}`.trim()} role={alert ? 'alert' : undefined}>
      <Icon size={18} className="callout-icon" aria-hidden="true" />
      <div className="callout-body">
        {title && <strong className="callout-title">{title}</strong>}
        {children && <div>{children}</div>}
      </div>
    </div>
  );
}
