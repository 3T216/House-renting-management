import React from 'react';
import { formatMoney, formatNumber } from '../../utils/format';
import { daysInMonth } from './period';

// Bảng từng khoản của hóa đơn: tiền phòng, điện (số cũ, số mới, đơn giá), nước, internet, rác, phí khác.
// Dùng chung cho hộp chi tiết của chủ trọ và hộp thanh toán của khách.
// `invoice` là bản chi tiết từ GET /invoices/:id (có utilityReading).
//
// Đơn giá điện nước là đơn giá đã chụp lúc lập hóa đơn, nên đổi giá ở Cài đặt không làm đổi bảng này.

function UtilityLine({ title, unit, reading, usage, rate, charge, replaced, carried }) {
  const old = reading ? formatNumber(reading[`${unit.key}Old`]) : null;
  const next = reading ? formatNumber(reading[`${unit.key}New`]) : null;
  return (
    <li className="inv-line">
      <div className="inv-line-text">
        <div className="inv-line-main">{title}</div>
        <div className="inv-line-sub">
          {carried ? 'Đã tính ở hợp đồng trước của phòng' : reading ? (
            <>
              Số cũ {old} → số mới {next}
              {replaced ? ' (có thay đồng hồ)' : ''}
              <br />
            </>
          ) : null}
          {!carried && `${formatNumber(usage)} ${unit.label} × ${formatMoney(rate)}`}
        </div>
      </div>
      <div className="inv-line-amount">{formatMoney(charge)}</div>
    </li>
  );
}

export default function InvoiceBreakdown({ invoice }) {
  const reading = invoice.utilityReading;
  const replaced = Boolean(reading?.meterReplaced);
  const electricityRate = invoice.electricityRate ?? invoice.rates?.electricityRate;
  const waterRate = invoice.waterRate ?? invoice.rates?.waterRate;

  return (
    <ul className="inv-lines" aria-label="Các khoản của hóa đơn">
      <li className="inv-line">
        <div className="inv-line-text">
          <div className="inv-line-main">Tiền phòng</div>
          {invoice.stayedDays && (
            <div className="inv-line-sub">
              Ở {invoice.stayedDays}/{daysInMonth(invoice.month, invoice.year)} ngày
            </div>
          )}
        </div>
        <div className="inv-line-amount">{formatMoney(invoice.roomCharge)}</div>
      </li>
      <UtilityLine
        title="Tiền điện"
        unit={{ key: 'electricity', label: 'kWh' }}
        reading={reading}
        usage={invoice.electricityUsage}
        rate={electricityRate}
        charge={invoice.electricityCharge}
        replaced={replaced}
        carried={Boolean(invoice.usageCarried)}
      />
      <UtilityLine
        title="Tiền nước"
        unit={{ key: 'water', label: 'm³' }}
        reading={reading}
        usage={invoice.waterUsage}
        rate={waterRate}
        charge={invoice.waterCharge}
        replaced={replaced}
        carried={Boolean(invoice.usageCarried)}
      />
      <li className="inv-line">
        <div className="inv-line-text">
          <div className="inv-line-main">Internet</div>
        </div>
        <div className="inv-line-amount">{formatMoney(invoice.internetCharge)}</div>
      </li>
      <li className="inv-line">
        <div className="inv-line-text">
          <div className="inv-line-main">Rác</div>
        </div>
        <div className="inv-line-amount">{formatMoney(invoice.trashCharge)}</div>
      </li>
      <li className="inv-line">
        <div className="inv-line-text">
          <div className="inv-line-main">Phí khác</div>
        </div>
        <div className="inv-line-amount">{formatMoney(invoice.otherCharge)}</div>
      </li>
      <li className="inv-line inv-line-total">
        <div className="inv-line-text">
          <div className="inv-line-main">Tổng cộng</div>
        </div>
        <div className="inv-line-amount">{formatMoney(invoice.totalAmount)}</div>
      </li>
    </ul>
  );
}
