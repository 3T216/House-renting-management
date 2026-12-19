import React, { Suspense, lazy, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Edit2, Trash2, User, Users, Home, Calendar, Phone } from 'lucide-react';
import api from '../../services/api';
import useLoad from '../../hooks/useLoad';
import { useToast } from '../../components/Toast';
import { useConfirm } from '../../components/ConfirmDialog';
import Modal from '../../components/Modal';
import StatusBadge, { STATUS_LABELS } from '../../components/StatusBadge';
import Loading from '../../components/Loading';
import ErrorState from '../../components/ErrorState';
import EmptyState from '../../components/EmptyState';
import Field from '../../components/people/Field';
import Callout from '../../components/people/Callout';
import useAction from '../../components/people/useAction';
import { daysUntil, timeLeftText } from '../../components/people/contractTime';
import { formatMoney, formatDate } from '../../utils/format';
import { getErrorMessage } from '../../utils/error';

const ROOM_LABELS = STATUS_LABELS.room;

// Màu ô phòng trên sơ đồ theo trạng thái
// Thư viện biểu đồ khá nặng, chỉ tải khi mở chi tiết một phòng
const RoomUsageChart = lazy(() => import('../../components/money/RoomUsageChart'));

const STATUS_CONFIG = {
  VACANT: { bg: '#ecfdf5', border: '#10b981', text: '#065f46', dot: '#10b981' },
  RENTED: { bg: '#fef2f2', border: '#ef4444', text: '#991b1b', dot: '#ef4444' },
  MAINTENANCE: { bg: '#fffbeb', border: '#f59e0b', text: '#92400e', dot: '#f59e0b' },
  INACTIVE: { bg: '#f1f5f9', border: '#94a3b8', text: '#475569', dot: '#94a3b8' },
};

const EMPTY_FORM = {
  roomCode: '',
  floor: 1,
  area: 25,
  basePrice: 3500000,
  status: 'VACANT',
  maxOccupants: 2,
  description: '',
  amenities: 'Điều hòa, Nóng lạnh, Wifi',
};

export default function Rooms() {
  const toast = useToast();
  const confirm = useConfirm();
  const { data, loading, error, reload } = useLoad(async () => {
    const res = await api.get('/rooms');
    return res.data;
  });
  const rooms = data || [];

  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterFloor, setFilterFloor] = useState('ALL');
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [editingRoom, setEditingRoom] = useState(null);
  const [run, saving] = useAction();
  const [formError, setFormError] = useState('');
  const [formData, setFormData] = useState(EMPTY_FORM);

  // Phòng còn người ở (hợp đồng hiệu lực hoặc hết hạn chưa trả phòng): không đổi trạng thái hay xóa được
  const liveContractOf = (room) => room?.contracts?.[0] || null;
  const isOccupied = (room) => Boolean(room) && (room.status === 'RENTED' || Boolean(liveContractOf(room)));
  const headcountOf = (room) => {
    const live = liveContractOf(room);
    return live ? 1 + (live.occupants?.length || 0) : 0;
  };

  const openAddModal = () => {
    setEditingRoom(null);
    setFormData(EMPTY_FORM);
    setFormError('');
    setShowModal(true);
  };

  const openEditModal = (room) => {
    setEditingRoom(room);
    setFormError('');
    setFormData({
      roomCode: room.roomCode,
      floor: room.floor,
      area: room.area,
      basePrice: room.basePrice,
      status: room.status,
      maxOccupants: room.maxOccupants,
      description: room.description || '',
      amenities: room.amenities || '',
    });
    setShowModal(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setFormError('');
    run(async () => {
      try {
        if (editingRoom) {
          // Phòng đang có người thuê thì không gửi trạng thái: máy chủ do hợp đồng quyết định
          const { status, ...rest } = formData;
          await api.put(`/rooms/${editingRoom.id}`, isOccupied(editingRoom) ? rest : formData);
          toast.success(`Đã lưu phòng ${formData.roomCode}.`);
        } else {
          await api.post('/rooms', formData);
          toast.success(`Đã tạo phòng ${formData.roomCode}.`);
        }
        setShowModal(false);
        setSelectedRoom(null);
        reload();
      } catch (err) {
        setFormError(getErrorMessage(err));
      }
    });
  };

  const handleDelete = async (room) => {
    const ok = await confirm({
      title: 'Xóa phòng',
      message: `Bạn có chắc chắn muốn xóa phòng ${room.roomCode}?`,
      confirmText: 'Xóa phòng',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/rooms/${room.id}`);
      toast.success(`Đã xóa phòng ${room.roomCode}.`);
      setSelectedRoom(null);
      reload();
    } catch (err) {
      const message = getErrorMessage(err, 'Không thể xóa phòng này.');
      // Phòng đã có lịch sử thì máy chủ từ chối xóa (409): gợi ý chuyển sang Ngừng sử dụng
      const canRetire = err.response?.status === 409 && room.status !== 'INACTIVE' && !isOccupied(room);
      if (!canRetire) {
        toast.error(message);
        return;
      }
      const retire = await confirm({
        title: 'Không xóa được phòng',
        message,
        confirmText: 'Chuyển sang Ngừng sử dụng',
      });
      if (!retire) return;
      try {
        await api.put(`/rooms/${room.id}`, { status: 'INACTIVE' });
        toast.success(`Phòng ${room.roomCode} đã chuyển sang Ngừng sử dụng.`);
        setSelectedRoom(null);
        reload();
      } catch (retireErr) {
        toast.error(getErrorMessage(retireErr, 'Không chuyển được phòng sang Ngừng sử dụng.'));
      }
    }
  };

  if (loading) return <Loading label="Đang tải danh sách phòng..." />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  const filteredRooms = rooms.filter((r) => {
    const matchStatus = filterStatus === 'ALL' || r.status === filterStatus;
    const matchFloor = filterFloor === 'ALL' || r.floor === parseInt(filterFloor);
    return matchStatus && matchFloor;
  });

  const floors = [...new Set(rooms.map((r) => r.floor))].sort((a, b) => a - b);
  const visibleFloors = [...new Set(filteredRooms.map((r) => r.floor))].sort((a, b) => a - b);

  const activeContract = selectedRoom?.contracts?.[0];
  const tenant = activeContract?.tenant;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Thanh công cụ & Bộ lọc */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Lọc trạng thái */}
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {[
              { id: 'ALL', label: `Tất cả (${rooms.length})` },
              { id: 'VACANT', label: `${ROOM_LABELS.VACANT} (${rooms.filter((r) => r.status === 'VACANT').length})` },
              { id: 'RENTED', label: `${ROOM_LABELS.RENTED} (${rooms.filter((r) => r.status === 'RENTED').length})` },
              { id: 'MAINTENANCE', label: `${ROOM_LABELS.MAINTENANCE} (${rooms.filter((r) => r.status === 'MAINTENANCE').length})` },
              { id: 'INACTIVE', label: `${ROOM_LABELS.INACTIVE} (${rooms.filter((r) => r.status === 'INACTIVE').length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={filterStatus === tab.id}
                onClick={() => setFilterStatus(tab.id)}
                className={`btn btn-sm ${filterStatus === tab.id ? 'btn-primary' : 'btn-secondary'}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Lọc tầng */}
          <select
            value={filterFloor}
            onChange={(e) => setFilterFloor(e.target.value)}
            className="form-select"
            style={{ width: 'auto', padding: '6px 12px', fontSize: '13px' }}
            aria-label="Lọc theo tầng"
          >
            <option value="ALL">Tất cả các tầng</option>
            {floors.map((f) => (
              <option key={f} value={f}>
                Tầng {f}
              </option>
            ))}
          </select>
        </div>

        <button type="button" onClick={openAddModal} className="btn btn-primary">
          <Plus size={18} /> Thêm Phòng Mới
        </button>
      </div>

      {/* Sơ đồ phòng theo tầng kiểu rạp chiếu phim */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', borderBottom: '1px solid #f1f5f9', paddingBottom: '16px' }}>
          <div>
            <h2 className="card-title">
              <Home size={20} color="#4f46e5" /> Sơ Đồ Phòng Theo Tầng
            </h2>
            <p style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
              Bấm trực tiếp vào từng ô phòng để xem thông tin chi tiết, người thuê và chỉnh sửa
            </p>
          </div>

          {/* Chú thích màu trạng thái */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
            {Object.entries(STATUS_CONFIG).map(([key, cfg]) => (
              <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: '#334155' }}>
                <span
                  style={{
                    width: '14px',
                    height: '14px',
                    borderRadius: '4px',
                    background: cfg.bg,
                    border: `2px solid ${cfg.border}`,
                    display: 'inline-block',
                  }}
                />
                {ROOM_LABELS[key]}
              </div>
            ))}
          </div>
        </div>

        {visibleFloors.length === 0 ? (
          <EmptyState
            icon={Home}
            title={rooms.length === 0 ? 'Chưa có phòng nào' : 'Không có phòng phù hợp'}
            message={
              rooms.length === 0
                ? 'Bấm "Thêm Phòng Mới" để tạo phòng đầu tiên.'
                : 'Không có phòng nào phù hợp với bộ lọc hiện tại.'
            }
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {visibleFloors.map((floorNum) => {
              const floorRooms = filteredRooms
                .filter((r) => r.floor === floorNum)
                .sort((a, b) => a.roomCode.localeCompare(b.roomCode, 'vi', { numeric: true }));

              return (
                <div
                  key={floorNum}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '16px',
                    padding: '14px 16px',
                    background: '#f8fafc',
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    flexWrap: 'wrap',
                  }}
                >
                  {/* Nhãn tầng bên trái */}
                  <div
                    style={{
                      minWidth: '88px',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      background: '#1e1b4b',
                      color: '#ffffff',
                      textAlign: 'center',
                    }}
                  >
                    <div style={{ fontSize: '13px', fontWeight: 800 }}>Tầng {floorNum}</div>
                    <div style={{ fontSize: '11px', color: '#a5b4fc' }}>{floorRooms.length} phòng</div>
                  </div>

                  {/* Hàng các ô phòng giống sơ đồ ghế */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', flex: 1 }}>
                    {floorRooms.map((room) => {
                      const cfg = STATUS_CONFIG[room.status] || STATUS_CONFIG.VACANT;
                      const label = ROOM_LABELS[room.status] || room.status;
                      const isSelected = selectedRoom?.id === room.id;

                      return (
                        <button
                          key={room.id}
                          type="button"
                          onClick={() => setSelectedRoom(room)}
                          title={`Phòng ${room.roomCode} - ${label} (Bấm để xem chi tiết)`}
                          style={{
                            minWidth: '104px',
                            padding: '12px 14px',
                            borderRadius: '12px',
                            background: cfg.bg,
                            border: `2px solid ${isSelected ? '#4f46e5' : cfg.border}`,
                            boxShadow: isSelected ? '0 0 0 3px rgba(79, 70, 229, 0.25)' : '0 2px 4px rgba(15, 23, 42, 0.05)',
                            cursor: 'pointer',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: '4px',
                            transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.transform = 'translateY(-2px)';
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.transform = 'translateY(0)';
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span
                              style={{
                                width: '8px',
                                height: '8px',
                                borderRadius: '50%',
                                background: cfg.dot,
                              }}
                            />
                            <span style={{ fontSize: '16px', fontWeight: 800, color: cfg.text }}>
                              {room.roomCode}
                            </span>
                          </div>
                          <span style={{ fontSize: '11px', fontWeight: 600, color: cfg.text, opacity: 0.9 }}>
                            {label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Chi Tiết Phòng khi bấm vào ô phòng */}
      <Modal
        open={Boolean(selectedRoom)}
        onClose={() => setSelectedRoom(null)}
        maxWidth={520}
        title={
          selectedRoom && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              Phòng {selectedRoom.roomCode}
              <StatusBadge type="room" status={selectedRoom.status} />
            </span>
          )
        }
        subtitle={
          selectedRoom &&
          `Tầng ${selectedRoom.floor} • ${selectedRoom.area} m² • Tối đa ${selectedRoom.maxOccupants || 2} người`
        }
      >
        {selectedRoom && (
          <>
            {/* Giá thuê */}
            <div style={{ padding: '14px 16px', background: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0', marginBottom: '16px' }}>
              <div style={{ fontSize: '12px', color: '#64748b' }}>Giá thuê niêm yết</div>
              <div style={{ fontSize: '22px', fontWeight: 800, color: '#4f46e5', marginTop: '2px' }}>
                {formatMoney(selectedRoom.basePrice)}
                <span style={{ fontSize: '13px', fontWeight: 500, color: '#64748b' }}>/tháng</span>
              </div>
            </div>

            {/* Thông tin khách thuê hiện tại */}
            <div style={{ marginBottom: '16px' }}>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: '8px' }}>
                Người thuê hiện tại
              </div>
              {tenant ? (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', padding: '12px 14px', background: '#eef2ff', borderRadius: '10px', border: '1px solid #c7d2fe' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <User size={18} color="#4f46e5" />
                      <div>
                        <strong style={{ fontSize: '14px', color: '#1e1b4b' }}>{tenant.fullName}</strong>
                        <div style={{ fontSize: '12px', color: '#4338ca', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                          <Phone size={12} /> {tenant.phone || 'Chưa có SĐT'}
                        </div>
                      </div>
                    </div>
                    {activeContract?.endDate && (
                      <div style={{ fontSize: '11px', color: '#4338ca' }}>
                        <Calendar size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                        Hết hạn: {formatDate(activeContract.endDate)} ({timeLeftText(daysUntil(activeContract.endDate)).toLowerCase()})
                      </div>
                    )}
                  </div>
                  {activeContract?.status === 'EXPIRED' && (
                    <Callout tone="warning" className="callout-top">
                      Hợp đồng đã hết hạn nhưng khách vẫn ở. Vào trang <Link to="/landlord/contracts">Hợp đồng</Link> để gia hạn hoặc trả phòng.
                    </Callout>
                  )}
                  <div className="room-occupants">
                    <strong>
                      <Users size={13} aria-hidden="true" /> Người ở cùng ({activeContract?.occupants?.length || 0})
                    </strong>
                    {activeContract?.occupants?.length > 0 ? (
                      <span>
                        {activeContract.occupants.map((o) => o.fullName).join(', ')}
                      </span>
                    ) : (
                      <span>Không có</span>
                    )}
                  </div>
                </>
              ) : (
                <div style={{ padding: '12px 14px', background: '#f8fafc', borderRadius: '10px', fontSize: '13px', color: '#94a3b8', fontStyle: 'italic' }}>
                  {selectedRoom.status === 'MAINTENANCE'
                    ? 'Phòng đang tiến hành bảo trì, chưa thể cho thuê.'
                    : selectedRoom.status === 'INACTIVE'
                      ? 'Phòng đã ngừng sử dụng.'
                      : 'Hiện chưa có người thuê.'}
                </div>
              )}
            </div>

            {/* Điện nước đã dùng qua các kỳ */}
            <div style={{ marginBottom: '16px' }}>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: '8px' }}>
                Điện nước đã dùng
              </div>
              <Suspense fallback={<Loading inline label="Đang tải điện nước..." />}>
                <RoomUsageChart roomId={selectedRoom.id} />
              </Suspense>
            </div>

            {/* Tiện nghi & Mô tả */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '20px', fontSize: '13px', color: '#334155' }}>
              <div>
                <strong>Tiện nghi:</strong> {selectedRoom.amenities || 'Chưa cập nhật'}
              </div>
              {selectedRoom.description && (
                <div>
                  <strong>Mô tả:</strong> {selectedRoom.description}
                </div>
              )}
            </div>

            {/* Nút hành động */}
            <div style={{ display: 'flex', gap: '10px', borderTop: '1px solid #f1f5f9', paddingTop: '14px' }}>
              <button
                type="button"
                onClick={() => {
                  const target = selectedRoom;
                  setSelectedRoom(null);
                  openEditModal(target);
                }}
                className="btn btn-primary"
                style={{ flex: 1 }}
              >
                <Edit2 size={15} /> Chỉnh sửa phòng
              </button>
              <button
                type="button"
                onClick={() => handleDelete(selectedRoom)}
                className="btn btn-outline"
                style={{ color: '#ef4444', borderColor: '#fecaca' }}
                disabled={isOccupied(selectedRoom)}
                title={isOccupied(selectedRoom) ? 'Phòng đang có người thuê, hãy trả phòng trước' : undefined}
              >
                <Trash2 size={15} /> Xóa
              </button>
            </div>
            {isOccupied(selectedRoom) && (
              <p className="field-hint">Phòng đang có người thuê nên chưa xóa được. Hãy trả phòng ở trang Hợp đồng trước.</p>
            )}
          </>
        )}
      </Modal>

      {/* Modal Thêm / Sửa Phòng */}
      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        dismissible={!saving}
        title={editingRoom ? `Sửa Thông Tin Phòng ${editingRoom.roomCode}` : 'Thêm Phòng Mới'}
      >
        <form onSubmit={handleSubmit}>
          {formError && (
            <Callout tone="danger" alert className="callout-spaced">
              {formError}
            </Callout>
          )}

          <div className="form-grid-2">
            <Field label="Mã phòng" required>
              <input
                type="text"
                required
                placeholder="VD: P103"
                value={formData.roomCode}
                onChange={(e) => setFormData({ ...formData, roomCode: e.target.value })}
                className="form-input"
              />
            </Field>

            <Field label="Tầng số" required>
              <input
                type="number"
                min="1"
                required
                value={formData.floor}
                onChange={(e) => setFormData({ ...formData, floor: e.target.value })}
                className="form-input"
              />
            </Field>
          </div>

          <div className="form-grid-2">
            <Field label="Diện tích (m²)" required>
              <input
                type="number"
                step="0.5"
                required
                value={formData.area}
                onChange={(e) => setFormData({ ...formData, area: e.target.value })}
                className="form-input"
              />
            </Field>

            <Field label="Giá thuê niêm yết (đ)" required>
              <input
                type="number"
                step="1000"
                required
                value={formData.basePrice}
                onChange={(e) => setFormData({ ...formData, basePrice: e.target.value })}
                className="form-input"
              />
            </Field>
          </div>

          <div className="form-grid-2">
            {editingRoom && isOccupied(editingRoom) ? (
              <Field
                label="Trạng thái hiện tại"
                hint={
                  <>
                    Phòng đang có người thuê nên không đổi trạng thái bằng tay được. Muốn đổi, hãy trả phòng ở trang{' '}
                    <Link to="/landlord/contracts">Hợp đồng</Link> trước.
                  </>
                }
              >
                <select value="RENTED" disabled className="form-select">
                  <option value="RENTED">Đang thuê</option>
                </select>
              </Field>
            ) : (
              <Field
                label="Trạng thái hiện tại"
                hint={
                  formData.status === 'INACTIVE'
                    ? 'Phòng ngừng sử dụng không cho thuê, không tính vào tỉ lệ lấp đầy. Vẫn giữ nguyên lịch sử.'
                    : undefined
                }
              >
                <select value={formData.status} onChange={(e) => setFormData({ ...formData, status: e.target.value })} className="form-select">
                  <option value="VACANT">Còn trống</option>
                  <option value="MAINTENANCE">Đang sửa chữa / bảo trì</option>
                  <option value="INACTIVE">Ngừng sử dụng</option>
                </select>
              </Field>
            )}

            <Field
              label="Số người tối đa"
              hint={headcountOf(editingRoom) > 0 ? `Đang có ${headcountOf(editingRoom)} người ở, không giảm xuống dưới số này.` : undefined}
            >
              <input
                type="number"
                min={Math.max(1, headcountOf(editingRoom))}
                value={formData.maxOccupants}
                onChange={(e) => setFormData({ ...formData, maxOccupants: e.target.value })}
                className="form-input"
              />
            </Field>
          </div>

          <Field label="Trang thiết bị & Tiện nghi">
            <input
              type="text"
              placeholder="Điều hòa, Nóng lạnh, Tủ lạnh, Gác lửng..."
              value={formData.amenities}
              onChange={(e) => setFormData({ ...formData, amenities: e.target.value })}
              className="form-input"
            />
          </Field>

          <Field label="Mô tả thêm">
            <textarea
              rows="2"
              placeholder="Mô tả hướng cửa, vị trí phơi đồ..."
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="form-textarea"
            />
          </Field>

          <div className="modal-footer">
            <button type="button" onClick={() => setShowModal(false)} className="btn btn-secondary" disabled={saving}>
              Hủy bỏ
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Đang lưu...' : editingRoom ? 'Lưu Thay Đổi' : 'Tạo Phòng'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
