import React from 'react';
import { Inbox } from 'lucide-react';

// Hiện khi dữ liệu tải được nhưng danh sách rỗng.
//
//   <EmptyState title="Chưa có hóa đơn" message="Hóa đơn sẽ hiện ở đây khi chủ trọ phát hành." />
//   <EmptyState icon={Home} title="..." action={<button className="btn btn-primary">Thêm</button>} />
//
// Trong bảng: <tr><td colSpan={n}><EmptyState compact title="..." /></td></tr>
//
//   icon     một icon của lucide-react (không phải phần tử), mặc định Inbox
//   title    dòng chính
//   message  dòng phụ
//   action   nút hay liên kết đặt bên dưới
//   compact  true khi đặt trong ô bảng hay thẻ nhỏ

export default function EmptyState({ icon: Icon = Inbox, title = 'Chưa có dữ liệu', message, action, compact = false }) {
  return (
    <div className={`state-box ${compact ? 'compact' : ''}`}>
      <div className="state-icon">
        <Icon size={compact ? 20 : 26} />
      </div>
      <h3 className="state-title">{title}</h3>
      {message && <p className="state-message">{message}</p>}
      {action && <div className="state-action">{action}</div>}
    </div>
  );
}
