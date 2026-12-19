import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

// Hiện khi tải dữ liệu hỏng, thay cho trang trống. Có nút "Thử lại" nếu truyền onRetry.
//
//   <ErrorState message={error} onRetry={reload} />
//
//   title    mặc định "Không tải được dữ liệu"
//   message  lý do (thường là getErrorMessage(err))
//   onRetry  hàm gọi lại việc tải; bỏ trống thì không có nút
//   compact  true khi đặt trong một ô bảng hay một thẻ nhỏ

export default function ErrorState({
  title = 'Không tải được dữ liệu',
  message,
  onRetry,
  retryText = 'Thử lại',
  compact = false,
}) {
  return (
    <div className={`state-box ${compact ? 'compact' : ''}`} role="alert">
      <div className="state-icon danger">
        <AlertTriangle size={compact ? 20 : 26} />
      </div>
      <h3 className="state-title">{title}</h3>
      {message && <p className="state-message">{message}</p>}
      {onRetry && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
          <RefreshCw size={14} /> {retryText}
        </button>
      )}
    </div>
  );
}
