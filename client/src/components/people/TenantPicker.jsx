import React, { useId, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { foldText } from './contractTime';

// Chọn khách thuê từ danh sách /api/tenants: gõ để lọc (không cần gõ dấu), rồi chọn trong ô.
// Có cả khách mới đăng ký chưa thuê phòng nào. Khách đang ở phòng khác vẫn chọn được
// (một người có thể thuê nhiều phòng); tên phòng hiện bên cạnh để chủ trọ biết.
//
//   <TenantPicker tenants={list} value={tenantId} onChange={setTenantId} />
export default function TenantPicker({ tenants, value, onChange, disabled = false }) {
  const [query, setQuery] = useState('');
  const selectId = useId();
  const hintId = `${selectId}-hint`;

  const matches = useMemo(() => {
    const q = foldText(query);
    if (!q) return tenants;
    return tenants.filter(
      (t) => String(t.id) === value || [t.fullName, t.phone, t.email, t.identityCard].some((field) => foldText(field).includes(q))
    );
  }, [tenants, query, value]);

  const describe = (t) => {
    const rooms = (t.activeContracts || []).map((c) => c.roomCode);
    const where = rooms.length > 0 ? `đang ở ${rooms.join(', ')}` : 'chưa thuê phòng nào';
    return `${t.fullName} (${t.phone || t.email}) - ${where}`;
  };

  return (
    <div className="form-group tenant-picker">
      <label className="form-label" htmlFor={selectId}>
        Chọn khách thuê <span className="field-required" aria-hidden="true">*</span>
      </label>
      <div className="tenant-picker-search">
        <Search size={15} aria-hidden="true" />
        <input
          type="search"
          className="form-input"
          placeholder="Gõ tên, số điện thoại hoặc email để lọc"
          aria-label="Lọc danh sách khách thuê"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          disabled={disabled}
        />
      </div>
      <select
        id={selectId}
        aria-describedby={hintId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="form-select"
        required
        disabled={disabled}
      >
        <option value="">{matches.length === 0 ? 'Không có khách phù hợp' : '-- Chọn khách thuê --'}</option>
        {matches.map((t) => (
          <option key={t.id} value={t.id}>
            {describe(t)}
          </option>
        ))}
      </select>
      <p id={hintId} className="field-hint">
        {tenants.length === 0 ? (
          <>
            Chưa có khách nào. <Link to="/landlord/tenants">Tạo khách ở trang Khách thuê</Link>.
          </>
        ) : (
          <>
            Có {tenants.length} khách, gồm cả khách mới đăng ký. Chưa thấy người cần tìm thì tạo ở{' '}
            <Link to="/landlord/tenants">trang Khách thuê</Link>.
          </>
        )}
      </p>
    </div>
  );
}
