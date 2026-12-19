import React, { useState, useMemo } from 'react';
import { Plus, FileText, ArrowUpDown, ArrowUp, ArrowDown, Search, Users, CalendarPlus, LogOut } from 'lucide-react';
import api from '../../services/api';
import useLoad from '../../hooks/useLoad';
import StatusBadge from '../../components/StatusBadge';
import Loading from '../../components/Loading';
import ErrorState from '../../components/ErrorState';
import EmptyState from '../../components/EmptyState';
import CreateContractModal from '../../components/people/CreateContractModal';
import RenewModal from '../../components/people/RenewModal';
import OccupantsModal from '../../components/people/OccupantsModal';
import SettlementModal from '../../components/people/SettlementModal';
import { daysUntil, timeLeftText, timeLeftTone, foldText } from '../../components/people/contractTime';
import { formatMoney, formatDate } from '../../utils/format';

const STATUS_ORDER = { ACTIVE: 0, EXPIRED: 1, TERMINATED: 2 };

const LIVE = ['ACTIVE', 'EXPIRED'];

// Số ngày còn lại của hợp đồng, đổi màu khi sắp hết hạn (30 ngày) hoặc đã quá hạn
function TimeLeft({ endDate }) {
  const days = daysUntil(endDate);
  return <span className={`time-left time-left-${timeLeftTone(days)}`}>{timeLeftText(days)}</span>;
}

export default function Contracts() {
  const { data, loading, error, reload } = useLoad(async () => {
    const [cRes, rRes, tRes] = await Promise.all([
      api.get('/contracts'),
      api.get('/rooms?status=VACANT'),
      // Cả khách mới đăng ký, chưa thuê phòng nào
      api.get('/tenants'),
    ]);
    return { contracts: cRes.data, rooms: rRes.data, tenants: tRes.data };
  });
  const contracts = data?.contracts || [];
  const rooms = data?.rooms || [];
  const tenants = data?.tenants || [];

  // Hộp đang mở: { kind: 'create' } hoặc { kind: 'renew' | 'occupants' | 'settle', id }
  const [dialog, setDialog] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('roomCode');
  const [sortOrder, setSortOrder] = useState('asc');

  // Lấy lại hợp đồng từ danh sách mới nhất, để hộp thoại không giữ bản cũ sau khi tải lại
  const dialogContract = dialog?.id ? contracts.find((c) => c.id === dialog.id) : null;
  const closeDialog = () => setDialog(null);

  const handleSort = (field) => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  const renderSortIcon = (field) => {
    if (sortBy !== field) return <ArrowUpDown size={13} style={{ opacity: 0.4 }} />;
    return sortOrder === 'asc' ? <ArrowUp size={13} color="#4f46e5" /> : <ArrowDown size={13} color="#4f46e5" />;
  };

  // Gọi như hàm (không dùng làm component) để nút không bị dựng lại, mất focus sau mỗi lần sắp xếp.
  const sortHeader = (field, label) => (
    <th aria-sort={sortBy === field ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" className="th-sort" onClick={() => handleSort(field)}>
        {label} {renderSortIcon(field)}
      </button>
    </th>
  );

  const sortedContracts = useMemo(() => {
    const q = foldText(searchQuery);
    const filtered = contracts.filter((c) => {
      const matchStatus = statusFilter === 'ALL' || c.status === statusFilter;
      const matchQuery =
        !q ||
        [c.room?.roomCode, c.tenant?.fullName, c.tenant?.phone, ...(c.occupants || []).map((o) => o.fullName)].some((field) =>
          foldText(field).includes(q)
        );
      return matchStatus && matchQuery;
    });

    return [...filtered].sort((a, b) => {
      let valA;
      let valB;

      switch (sortBy) {
        case 'roomCode':
          valA = a.room?.roomCode || '';
          valB = b.room?.roomCode || '';
          return sortOrder === 'asc'
            ? valA.localeCompare(valB, 'vi', { numeric: true })
            : valB.localeCompare(valA, 'vi', { numeric: true });
        case 'tenantName':
          valA = a.tenant?.fullName || '';
          valB = b.tenant?.fullName || '';
          return sortOrder === 'asc'
            ? valA.localeCompare(valB, 'vi')
            : valB.localeCompare(valA, 'vi');
        case 'startDate':
          valA = new Date(a.startDate).getTime();
          valB = new Date(b.startDate).getTime();
          break;
        case 'endDate':
          valA = new Date(a.endDate).getTime();
          valB = new Date(b.endDate).getTime();
          break;
        case 'depositAmount':
          valA = Number(a.depositAmount) || 0;
          valB = Number(b.depositAmount) || 0;
          break;
        case 'monthlyRent':
          valA = Number(a.monthlyRent) || 0;
          valB = Number(b.monthlyRent) || 0;
          break;
        case 'status':
          valA = STATUS_ORDER[a.status] ?? 9;
          valB = STATUS_ORDER[b.status] ?? 9;
          break;
        default:
          return 0;
      }

      return sortOrder === 'asc' ? valA - valB : valB - valA;
    });
  }, [contracts, searchQuery, statusFilter, sortBy, sortOrder]);

  if (loading) return <Loading label="Đang tải danh sách hợp đồng..." />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a' }}>Quản Lý Hợp Đồng Thuê</h2>
          <p style={{ fontSize: '13px', color: '#64748b' }}>
            Theo dõi thời hạn thuê phòng, tiền đặt cọc và thanh lý hợp đồng
          </p>
        </div>
        <button type="button" onClick={() => setDialog({ kind: 'create' })} className="btn btn-primary">
          <Plus size={18} /> Lập Hợp Đồng Mới
        </button>
      </div>

      {/* Thanh tìm kiếm, lọc và sắp xếp */}
      <div
        className="card"
        style={{
          padding: '14px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: '340px' }}>
          <Search
            size={15}
            color="#94a3b8"
            style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }}
          />
          <input
            type="text"
            className="form-input"
            style={{ paddingLeft: '34px', paddingTop: '7px', paddingBottom: '7px', fontSize: '13px' }}
            placeholder="Tìm theo mã phòng, tên khách, SĐT..."
            aria-label="Tìm hợp đồng"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <select
            className="form-select"
            style={{ width: 'auto', padding: '7px 12px', fontSize: '13px' }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Lọc theo trạng thái"
          >
            <option value="ALL">Tất cả trạng thái ({contracts.length})</option>
            <option value="ACTIVE">Đang hiệu lực ({contracts.filter((c) => c.status === 'ACTIVE').length})</option>
            <option value="EXPIRED">Hết hạn, chưa trả phòng ({contracts.filter((c) => c.status === 'EXPIRED').length})</option>
            <option value="TERMINATED">Đã kết thúc ({contracts.filter((c) => c.status === 'TERMINATED').length})</option>
          </select>

          <select
            className="form-select"
            style={{ width: 'auto', padding: '7px 12px', fontSize: '13px' }}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sắp xếp theo"
          >
            <option value="roomCode">Sắp xếp: Mã phòng</option>
            <option value="tenantName">Sắp xếp: Người thuê</option>
            <option value="startDate">Sắp xếp: Ngày bắt đầu</option>
            <option value="endDate">Sắp xếp: Ngày hết hạn</option>
            <option value="depositAmount">Sắp xếp: Tiền cọc</option>
            <option value="monthlyRent">Sắp xếp: Giá thuê/tháng</option>
            <option value="status">Sắp xếp: Trạng thái</option>
          </select>

          <button
            type="button"
            onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
            className="btn btn-secondary btn-sm"
            title="Đảo chiều sắp xếp"
          >
            {sortOrder === 'asc' ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
            {sortOrder === 'asc' ? 'Tăng dần' : 'Giảm dần'}
          </button>
        </div>
      </div>

      {/* Bảng danh sách hợp đồng */}
      <div className="card" style={{ padding: 0 }}>
        <div className="table-container">
          <table className="data-table table-stack">
            <thead>
              <tr>
                {sortHeader('roomCode', 'Mã phòng')}
                {sortHeader('tenantName', 'Người thuê')}
                {sortHeader('endDate', 'Thời hạn')}
                {sortHeader('monthlyRent', 'Giá thuê / Cọc')}
                {sortHeader('status', 'Trạng thái')}
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {sortedContracts.length === 0 ? (
                <tr>
                  <td colSpan="6">
                    <EmptyState
                      compact
                      icon={FileText}
                      title="Không tìm thấy hợp đồng phù hợp"
                      message={contracts.length === 0 ? 'Chưa có hợp đồng nào được lập.' : 'Thử đổi từ khóa hoặc bộ lọc.'}
                    />
                  </td>
                </tr>
              ) : (
                sortedContracts.map((c) => (
                  <tr key={c.id}>
                    <td data-label="Phòng">
                      <strong style={{ fontSize: '15px', color: '#4f46e5' }}>{c.room?.roomCode}</strong>
                      <span style={{ fontSize: '11px', color: '#64748b', display: 'block' }}>Tầng {c.room?.floor}</span>
                    </td>
                    <td data-label="Người thuê">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <img
                          src={c.tenant?.avatarUrl || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(c.tenant?.fullName || '')}`}
                          alt=""
                          className="avatar"
                          style={{ width: '28px', height: '28px' }}
                        />
                        <div>
                          <strong>{c.tenant?.fullName}</strong>
                          <span className="cell-note">{c.tenant?.phone || 'Chưa có SĐT'}</span>
                          {c.occupants?.length > 0 && <span className="cell-note">Ở cùng: {c.occupants.length} người</span>}
                        </div>
                      </div>
                    </td>
                    <td data-label="Thời hạn">
                      <div style={{ fontSize: '12px', whiteSpace: 'nowrap' }}>
                        {formatDate(c.startDate)} <span style={{ color: '#94a3b8' }}>đến</span> {formatDate(c.endDate)}
                      </div>
                      <div style={{ marginTop: '4px' }}>
                        {c.status === 'TERMINATED' ? (
                          <span className="time-left time-left-ended">Kết thúc {formatDate(c.terminatedAt)}</span>
                        ) : (
                          <TimeLeft endDate={c.endDate} />
                        )}
                      </div>
                    </td>
                    <td data-label="Giá thuê / Cọc">
                      <strong style={{ color: '#059669' }}>{formatMoney(c.monthlyRent)}</strong>
                      <span className="cell-note">Cọc {formatMoney(c.depositAmount)}</span>
                    </td>
                    <td data-label="Trạng thái">
                      <StatusBadge type="contract" status={c.status} />
                    </td>
                    <td data-label="Thao tác">
                      <div className="row-actions">
                        <button
                          type="button"
                          onClick={() => setDialog({ kind: 'occupants', id: c.id })}
                          className="btn btn-outline btn-sm"
                          aria-label={`${LIVE.includes(c.status) ? 'Người ở cùng' : 'Chi tiết'} phòng ${c.room?.roomCode}`}
                        >
                          <Users size={13} /> {LIVE.includes(c.status) ? 'Người ở cùng' : 'Chi tiết'}
                        </button>
                        {LIVE.includes(c.status) && (
                          <>
                            <button
                              type="button"
                              onClick={() => setDialog({ kind: 'renew', id: c.id })}
                              className="btn btn-outline btn-sm"
                              aria-label={`Gia hạn hợp đồng phòng ${c.room?.roomCode}`}
                            >
                              <CalendarPlus size={13} /> Gia hạn
                            </button>
                            <button
                              type="button"
                              onClick={() => setDialog({ kind: 'settle', id: c.id })}
                              className="btn btn-outline btn-sm btn-danger-outline"
                              aria-label={`Trả phòng ${c.room?.roomCode}`}
                            >
                              <LogOut size={13} /> Trả phòng
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {dialog?.kind === 'create' && (
        <CreateContractModal onClose={closeDialog} rooms={rooms} tenants={tenants} onCreated={reload} />
      )}
      {dialog?.kind === 'renew' && dialogContract && (
        <RenewModal contract={dialogContract} onClose={closeDialog} onDone={reload} />
      )}
      {dialog?.kind === 'occupants' && dialogContract && (
        <OccupantsModal contract={dialogContract} onClose={closeDialog} onDone={reload} />
      )}
      {dialog?.kind === 'settle' && dialogContract && (
        <SettlementModal contract={dialogContract} onClose={closeDialog} onDone={reload} />
      )}
    </div>
  );
}
