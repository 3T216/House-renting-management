import React from 'react';

// Vòng quay báo đang tải.
//
//   <Loading />                          khối giữa trang, kèm chữ "Đang tải dữ liệu..."
//   <Loading label="Đang nạp thống kê" />
//   <Loading inline />                   vòng nhỏ cạnh chữ, đặt được trong nút hay dòng

export default function Loading({ label = 'Đang tải dữ liệu...', inline = false }) {
  if (inline) {
    return <span className="spinner spinner-inline" role="status" aria-label={label} />;
  }
  return (
    <div className="loading-box" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
