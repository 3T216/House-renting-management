import React from 'react';

// Thẻ số liệu ở trang Tổng quan. Số tiền dài (hàng trăm triệu, hàng tỷ) không được vỡ khỏi thẻ,
// nên cỡ chữ nhỏ dần theo độ dài của chuỗi và không bao giờ xuống dòng giữa các chữ số.
// Chuỗi đầy đủ luôn có trong thuộc tính title để rê chuột vào xem.
//
//   <StatTile label="Đã thu tháng 12" value={formatMoney(x)} hint="..." color="#10b981" icon={DollarSign} iconBg="#d1fae5" iconColor="#059669" />

const sizeFor = (text) => {
  const len = String(text).length;
  if (len <= 11) return 'lg';
  if (len <= 14) return 'md';
  if (len <= 18) return 'sm';
  return 'xs';
};

export default function StatTile({ label, value, hint, color, icon: Icon, iconBg, iconColor }) {
  const text = String(value);
  return (
    <div className="stat-card tile">
      <div className="tile-top">
        <span className="stat-label">{label}</span>
        {Icon && (
          <div className="stat-icon tile-icon" style={{ background: iconBg, color: iconColor }} aria-hidden="true">
            <Icon size={20} />
          </div>
        )}
      </div>
      <div className={`tile-value ${sizeFor(text)}`} style={{ color }} title={text}>
        {text}
      </div>
      {hint && <p className="tile-hint">{hint}</p>}
    </div>
  );
}
