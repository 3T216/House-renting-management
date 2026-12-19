import React, { useEffect, useState } from 'react';
import { Users, UserPlus, Search, Eye, Pencil, KeyRound } from 'lucide-react';
import api from '../../services/api';
import useLoad from '../../hooks/useLoad';
import StatusBadge from '../../components/StatusBadge';
import Loading from '../../components/Loading';
import ErrorState from '../../components/ErrorState';
import EmptyState from '../../components/EmptyState';
import TenantFormModal from '../../components/people/TenantFormModal';
import ResetPasswordModal from '../../components/people/ResetPasswordModal';
import TenantDetailModal from '../../components/people/TenantDetailModal';
import { formatMoney } from '../../utils/format';

export default function Tenants() {
  const [search, setSearch] = useState('');
  // Chờ người dùng gõ xong một nhịp rồi mới hỏi máy chủ (máy chủ tìm không phân biệt dấu)
  const [query, setQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const { data, loading, error, reload } = useLoad(async () => {
    const res = await api.get('/tenants', { params: query ? { q: query } : {} });
    return res.data;
  }, [query]);
  const tenants = data || [];

  // Độ dài mật khẩu tối thiểu do máy chủ quy định
  const [minPassword, setMinPassword] = useState(6);
  useEffect(() => {
    api
      .get('/config')
      .then((res) => setMinPassword(res.data.passwordMinLength || 6))
      .catch(() => {});
  }, []);

  // { kind: 'create' } hoặc { kind: 'edit' | 'password' | 'detail', tenant }
  const [dialog, setDialog] = useState(null);
  const closeDialog = () => setDialog(null);

  if (loading) return <Loading label="Đang tải danh sách khách thuê..." />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a' }}>Khách Thuê</h2>
          <p style={{ fontSize: '13px', color: '#64748b' }}>Tài khoản khách, phòng đang ở và số tiền còn nợ</p>
        </div>
        <button type="button" onClick={() => setDialog({ kind: 'create' })} className="btn btn-primary">
          <UserPlus size={18} /> Thêm Khách Thuê
        </button>
      </div>

      <div className="card" style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: '380px' }}>
          <Search size={15} color="#94a3b8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} aria-hidden="true" />
          <input
            type="search"
            className="form-input"
            style={{ paddingLeft: '34px', paddingTop: '7px', paddingBottom: '7px', fontSize: '13px' }}
            placeholder="Tìm tên, SĐT, email, phòng..."
            aria-label="Tìm khách thuê"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <span className="field-hint" style={{ margin: 0 }} aria-live="polite">
          {query ? `Tìm thấy ${tenants.length} khách` : `${tenants.length} khách`}
        </span>
      </div>

      <div className="card" style={{ padding: 0 }}>
        <div className="table-container">
          <table className="data-table table-stack">
            <thead>
              <tr>
                <th>Khách thuê</th>
                <th>Liên hệ</th>
                <th>Phòng đang ở</th>
                <th>Số nợ</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {tenants.length === 0 ? (
                <tr>
                  <td colSpan="5">
                    <EmptyState
                      compact
                      icon={Users}
                      title={query ? 'Không tìm thấy khách phù hợp' : 'Chưa có khách thuê nào'}
                      message={query ? 'Thử gõ tên khác hoặc bớt chữ.' : 'Khách tự đăng ký, hoặc bấm "Thêm Khách Thuê" để tạo tài khoản.'}
                    />
                  </td>
                </tr>
              ) : (
                tenants.map((t) => (
                  <tr key={t.id}>
                    <td data-label="Khách thuê">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <img
                          src={t.avatarUrl || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(t.fullName)}`}
                          alt=""
                          className="avatar"
                          style={{ width: '32px', height: '32px' }}
                        />
                        <div>
                          <strong>{t.fullName}</strong>
                          <span className="cell-note">{t.email}</span>
                        </div>
                      </div>
                    </td>
                    <td data-label="Liên hệ">
                      {t.phone || '—'}
                      {t.identityCard && <span className="cell-note">CCCD {t.identityCard}</span>}
                    </td>
                    <td data-label="Phòng đang ở">
                      {t.activeContracts.length === 0 ? (
                        <span style={{ color: '#94a3b8', fontSize: '13px' }}>Chưa thuê phòng nào</span>
                      ) : (
                        <div className="chip-list">
                          {t.activeContracts.map((c) => (
                            <span key={c.id} className="room-chip">
                              <strong>{c.roomCode}</strong>
                              <StatusBadge type="contract" status={c.status} />
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td data-label="Số nợ">
                      {t.outstandingDebt > 0 ? (
                        <strong className="text-danger">{formatMoney(t.outstandingDebt)}</strong>
                      ) : (
                        <span className="text-ok">Không nợ</span>
                      )}
                    </td>
                    <td data-label="Thao tác">
                      <div className="row-actions">
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => setDialog({ kind: 'detail', tenant: t })} aria-label={`Xem chi tiết ${t.fullName}`}>
                          <Eye size={13} /> Chi tiết
                        </button>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => setDialog({ kind: 'edit', tenant: t })} aria-label={`Sửa thông tin ${t.fullName}`}>
                          <Pencil size={13} /> Sửa
                        </button>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => setDialog({ kind: 'password', tenant: t })} aria-label={`Đặt lại mật khẩu ${t.fullName}`}>
                          <KeyRound size={13} /> Mật khẩu
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {dialog?.kind === 'create' && <TenantFormModal minPassword={minPassword} onClose={closeDialog} onDone={reload} />}
      {dialog?.kind === 'edit' && <TenantFormModal tenant={dialog.tenant} onClose={closeDialog} onDone={reload} />}
      {dialog?.kind === 'password' && <ResetPasswordModal tenant={dialog.tenant} minPassword={minPassword} onClose={closeDialog} />}
      {dialog?.kind === 'detail' && <TenantDetailModal tenantId={dialog.tenant.id} fallbackName={dialog.tenant.fullName} onClose={closeDialog} />}
    </div>
  );
}
