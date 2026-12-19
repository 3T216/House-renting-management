import React from 'react';
import { Plus, Trash2 } from 'lucide-react';

// Bảng nhập người ở cùng (không tính người đứng tên hợp đồng).
//
//   value     [{ fullName, phone, identityCard }]
//   onChange  nhận mảng mới
//   maxExtra  số người ở cùng tối đa (số người tối đa của phòng trừ người đứng tên); null là không giới hạn
//   roomCode, maxOccupants  chỉ để ghi lời nhắn
export const blankOccupant = () => ({ fullName: '', phone: '', identityCard: '' });

// Bỏ dòng để trống hoàn toàn, cắt khoảng trắng thừa trước khi gửi
export const cleanOccupants = (list) =>
  list
    .map((o) => ({ fullName: o.fullName.trim(), phone: o.phone.trim(), identityCard: o.identityCard.trim() }))
    .filter((o) => o.fullName || o.phone || o.identityCard);

export default function OccupantsEditor({ value, onChange, maxExtra = null, roomCode, maxOccupants, disabled = false }) {
  const count = cleanOccupants(value).length;
  const atLimit = maxExtra !== null && value.length >= maxExtra;
  const overLimit = maxExtra !== null && count > maxExtra;

  const update = (index, field, text) => onChange(value.map((o, i) => (i === index ? { ...o, [field]: text } : o)));
  const remove = (index) => onChange(value.filter((_, i) => i !== index));

  return (
    <div className="occupants-editor">
      {value.length === 0 && <p className="field-hint">Chưa có người ở cùng. Bấm "Thêm người ở cùng" nếu có.</p>}

      {value.map((o, index) => {
        const n = index + 1;
        return (
          <div className="occupant-row" key={index}>
            <input
              type="text"
              className="form-input"
              placeholder="Họ tên *"
              aria-label={`Họ tên người ở cùng ${n}`}
              value={o.fullName}
              onChange={(e) => update(index, 'fullName', e.target.value)}
              disabled={disabled}
              maxLength={100}
            />
            <input
              type="tel"
              className="form-input"
              placeholder="Số điện thoại"
              aria-label={`Số điện thoại người ở cùng ${n}`}
              value={o.phone}
              onChange={(e) => update(index, 'phone', e.target.value)}
              disabled={disabled}
            />
            <input
              type="text"
              className="form-input"
              placeholder="CCCD"
              aria-label={`CCCD người ở cùng ${n}`}
              value={o.identityCard}
              onChange={(e) => update(index, 'identityCard', e.target.value)}
              disabled={disabled}
              inputMode="numeric"
            />
            <button
              type="button"
              className="btn btn-outline btn-sm occupant-remove"
              onClick={() => remove(index)}
              disabled={disabled}
              aria-label={`Xóa người ở cùng ${n}`}
              title="Xóa dòng này"
            >
              <Trash2 size={15} />
            </button>
          </div>
        );
      })}

      <div className="occupants-footer">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => onChange([...value, blankOccupant()])}
          disabled={disabled || atLimit}
        >
          <Plus size={15} /> Thêm người ở cùng
        </button>
        {maxExtra !== null && (
          <span className={`field-hint ${overLimit ? 'field-hint-danger' : ''}`}>
            {roomCode ? `Phòng ${roomCode} ` : 'Phòng '}
            tối đa {maxOccupants} người, kể cả người đứng tên hợp đồng. Còn nhận thêm được{' '}
            {Math.max(0, maxExtra - count)} người.
          </span>
        )}
      </div>
    </div>
  );
}
