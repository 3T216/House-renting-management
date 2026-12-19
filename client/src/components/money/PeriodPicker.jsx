import React from 'react';
import { MONTHS, yearChoices } from './period';

// Hai ô chọn tháng và năm đi cùng nhau.
//
//   <PeriodPicker month={m} year={y} onChange={({ month, year }) => ...} />
//
//   allowAllMonths / allowAllYears  thêm lựa chọn "Tất cả" (giá trị rỗng '')
//   idPrefix  tiền tố id để nhãn gắn đúng ô khi một trang có nhiều bộ chọn
export default function PeriodPicker({
  month,
  year,
  onChange,
  allowAllMonths = false,
  allowAllYears = false,
  idPrefix = 'period',
  disabled = false,
}) {
  const toValue = (v) => (v === '' ? '' : Number(v));
  return (
    <div className="period-picker">
      <div className="period-field">
        <label className="form-label" htmlFor={`${idPrefix}-month`}>Tháng</label>
        <select
          id={`${idPrefix}-month`}
          className="form-select"
          value={month}
          disabled={disabled}
          onChange={(e) => onChange({ month: toValue(e.target.value), year })}
        >
          {allowAllMonths && <option value="">Tất cả tháng</option>}
          {MONTHS.map((m) => (
            <option key={m} value={m}>Tháng {m}</option>
          ))}
        </select>
      </div>
      <div className="period-field">
        <label className="form-label" htmlFor={`${idPrefix}-year`}>Năm</label>
        <select
          id={`${idPrefix}-year`}
          className="form-select"
          value={year}
          disabled={disabled}
          onChange={(e) => onChange({ month, year: toValue(e.target.value) })}
        >
          {allowAllYears && <option value="">Tất cả năm</option>}
          {yearChoices(year).map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
      </div>
    </div>
  );
}
