import React, { useState, useMemo } from 'react';
import { Plus, FileText, ArrowUpDown, ArrowUp, ArrowDown, Search } from 'lucide-react';
import api from '../../services/api';
import useLoad from '../../hooks/useLoad';
import { useToast } from '../../components/Toast';
import { useConfirm } from '../../components/ConfirmDialog';
import Modal from '../../components/Modal';
import StatusBadge from '../../components/StatusBadge';
import Loading from '../../components/Loading';
import ErrorState from '../../components/ErrorState';
import EmptyState from '../../components/EmptyState';
import { formatMoney, formatDate, toInputDate, addMonthsToInputDate } from '../../utils/format';
import { getErrorMessage } from '../../utils/error';

const STATUS_ORDER = { ACTIVE: 0, EXPIRED: 1, TERMINATED: 2 };

const newFormData = () => ({
  roomId: '',
  tenantId: '',
  startDate: toInputDate(),
  endDate: addMonthsToInputDate(12),
  depositAmount: 3500000,
  monthlyRent: 3500000,
});

export default function Contracts() {
  const toast = useToast();
  const confirm = useConfirm();
  const { data, loading, error, reload } = useLoad(async () => {
    const [cRes, rRes] = await Promise.all([
      api.get('/contracts'),
      api.get('/rooms?status=VACANT'),
    ]);

    // Lấy danh sách người thuê bằng cách trích từ các hợp đồng đã có
    const tenants = [];
    const seen = new Set();
    cRes.data.forEach((c) => {
      if (c.tenant && !seen.has(c.tenant.id)) {
        seen.add(c.tenant.id);
        tenants.push(c.tenant);
      }
    });
    return { contracts: cRes.data, rooms: rRes.data, tenants };
  });
  const contracts = data?.contracts || [];
  const rooms = data?.rooms || [];
  const tenants = data?.tenants || [];

  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('roomCode');
  const [sortOrder, setSortOrder] = useState('asc');
  const [formData, setFormData] = useState(newFormData);

  const openModal = () => {
    setFormData(newFormData());
    setShowModal(true);
  };

  const handleRoomChange = (e) => {
    const roomId = e.target.value;
    const selected = rooms.find((r) => r.id === parseInt(roomId));
    setFormData({
      ...formData,
      roomId,
      depositAmount: selected ? selected.basePrice : formData.depositAmount,
      monthlyRent: selected ? selected.basePrice : formData.monthlyRent,
    });
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/contracts', formData);
      toast.success('Đã lập hợp đồng thuê phòng.');
      setShowModal(false);
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Lỗi khi tạo hợp đồng.'));
    } finally {
      setSaving(false);
    }
  };

  const handleTerminate = async (id, roomCode) => {
    const ok = await confirm({
      title: 'Trả phòng & thanh lý hợp đồng',
      message: `Bạn có chắc chắn muốn thanh lý và kết thúc hợp đồng thuê của phòng ${roomCode}?`,
      confirmText: 'Thanh lý hợp đồng',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.put(`/contracts/${id}/terminate`);
      toast.success(`Đã kết thúc hợp đồng phòng ${roomCode}.`);
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Lỗi khi kết thúc hợp đồng.'));
    }
  };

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
    const q = searchQuery.trim().toLowerCase();
    const filtered = contracts.filter((c) => {
      const matchStatus = statusFilter === 'ALL' || c.status === statusFilter;
      const matchQuery =
        !q ||
        c.room?.roomCode?.toLowerCase().includes(q) ||
        c.tenant?.fullName?.toLowerCase().includes(q) ||
        c.tenant?.phone?.toLowerCase().includes(q);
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
        <button onClick={openModal} className="btn btn-primary">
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
            placeholder="Tìm theo mã phòng, tên, SĐT..."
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
            <option value="ALL">Tất cả trạng thái</option>
            <option value="ACTIVE">Đang hiệu lực</option>
            <option value="EXPIRED">Hết hạn</option>
            <option value="TERMINATED">Đã kết thúc</option>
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
          <table className="data-table">
            <thead>
              <tr>
                {sortHeader('roomCode', 'Mã phòng')}
                {sortHeader('tenantName', 'Người thuê')}
                <th>Số điện thoại</th>
                {sortHeader('endDate', 'Thời hạn hợp đồng')}
                {sortHeader('depositAmount', 'Tiền cọc')}
                {sortHeader('monthlyRent', 'Giá thuê/tháng')}
                {sortHeader('status', 'Trạng thái')}
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {sortedContracts.length === 0 ? (
                <tr>
                  <td colSpan="8">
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
                    <td>
                      <strong style={{ fontSize: '15px', color: '#4f46e5' }}>{c.room?.roomCode}</strong>
                      <span style={{ fontSize: '11px', color: '#64748b', display: 'block' }}>Tầng {c.room?.floor}</span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <img
                          src={c.tenant?.avatarUrl || `https://api.dicebear.com/7.x/initials/svg?seed=${c.tenant?.fullName}`}
                          alt=""
                          className="avatar"
                          style={{ width: '28px', height: '28px' }}
                        />
                        <strong>{c.tenant?.fullName}</strong>
                      </div>
                    </td>
                    <td>{c.tenant?.phone || '—'}</td>
                    <td>
                      <div style={{ fontSize: '12px' }}>
                        <div>{formatDate(c.startDate)}</div>
                        <span style={{ color: '#94a3b8' }}>đến</span>{' '}
                        <div>{formatDate(c.endDate)}</div>
                      </div>
                    </td>
                    <td>
                      <strong>{formatMoney(c.depositAmount)}</strong>
                    </td>
                    <td>
                      <strong style={{ color: '#059669' }}>{formatMoney(c.monthlyRent)}</strong>
                    </td>
                    <td>
                      <StatusBadge type="contract" status={c.status} />
                    </td>
                    <td>
                      {c.status !== 'TERMINATED' && (
                        <button
                          onClick={() => handleTerminate(c.id, c.room?.roomCode)}
                          className="btn btn-outline btn-sm"
                          style={{ color: '#ef4444', borderColor: '#fecaca', fontSize: '12px' }}
                        >
                          Trả phòng
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Lập Hợp Đồng Mới */}
      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        dismissible={!saving}
        title="Lập Hợp Đồng Thuê Phòng Mới"
      >
        <form onSubmit={handleCreate}>
          <div className="form-group">
            <label className="form-label">Chọn phòng còn trống *</label>
            <select
              required
              value={formData.roomId}
              onChange={handleRoomChange}
              className="form-select"
            >
              <option value="">-- Chọn phòng trống --</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  Phòng {r.roomCode} (Tầng {r.floor} - {formatMoney(r.basePrice)}/tháng)
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Chọn khách thuê *</label>
            <select
              required
              value={formData.tenantId}
              onChange={(e) => setFormData({ ...formData, tenantId: e.target.value })}
              className="form-select"
            >
              <option value="">-- Chọn khách thuê --</option>
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullName} ({t.phone || t.email})
                </option>
              ))}
            </select>
          </div>

          <div className="form-grid-2">
            <div className="form-group">
              <label className="form-label">Ngày bắt đầu thuê *</label>
              <input
                type="date"
                required
                value={formData.startDate}
                onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                className="form-input"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Ngày kết thúc hợp đồng *</label>
              <input
                type="date"
                required
                value={formData.endDate}
                onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                className="form-input"
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="form-group">
              <label className="form-label">Tiền đặt cọc (VNĐ) *</label>
              <input
                type="number"
                step="50000"
                required
                value={formData.depositAmount}
                onChange={(e) => setFormData({ ...formData, depositAmount: e.target.value })}
                className="form-input"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Giá thuê thỏa thuận (VNĐ) *</label>
              <input
                type="number"
                step="50000"
                required
                value={formData.monthlyRent}
                onChange={(e) => setFormData({ ...formData, monthlyRent: e.target.value })}
                className="form-input"
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" onClick={() => setShowModal(false)} className="btn btn-secondary" disabled={saving}>
              Hủy
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Đang lưu...' : 'Ký Hợp Đồng'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
