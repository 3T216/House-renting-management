import React, { useState, useEffect } from 'react';
import { Plus, Edit2, Trash2, User, Users, CheckCircle, AlertCircle, Wrench, X, Home, Maximize2, Calendar, Phone } from 'lucide-react';
import api from '../../services/api';

const STATUS_CONFIG = {
  VACANT: {
    label: 'Còn trống',
    badgeClass: 'badge-vacant',
    bg: '#ecfdf5',
    border: '#10b981',
    text: '#065f46',
    dot: '#10b981',
  },
  RENTED: {
    label: 'Đang thuê',
    badgeClass: 'badge-rented',
    bg: '#fef2f2',
    border: '#ef4444',
    text: '#991b1b',
    dot: '#ef4444',
  },
  MAINTENANCE: {
    label: 'Bảo trì',
    badgeClass: 'badge-maintenance',
    bg: '#fffbeb',
    border: '#f59e0b',
    text: '#92400e',
    dot: '#f59e0b',
  },
};

export default function Rooms() {
  const [rooms, setRooms] = useState([]);
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterFloor, setFilterFloor] = useState('ALL');
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [editingRoom, setEditingRoom] = useState(null);
  const [formData, setFormData] = useState({
    roomCode: '',
    floor: 1,
    area: 25,
    basePrice: 3500000,
    status: 'VACANT',
    maxOccupants: 2,
    description: '',
    amenities: 'Điều hòa, Nóng lạnh, Wifi',
  });

  const fetchRooms = async () => {
    try {
      const res = await api.get('/rooms');
      setRooms(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchRooms();
  }, []);

  const openAddModal = () => {
    setEditingRoom(null);
    setFormData({
      roomCode: '',
      floor: 1,
      area: 25,
      basePrice: 3500000,
      status: 'VACANT',
      maxOccupants: 2,
      description: '',
      amenities: 'Điều hòa, Nóng lạnh, Wifi',
    });
    setShowModal(true);
  };

  const openEditModal = (room) => {
    setEditingRoom(room);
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editingRoom) {
        await api.put(`/rooms/${editingRoom.id}`, formData);
      } else {
        await api.post('/rooms', formData);
      }
      setShowModal(false);
      setSelectedRoom(null);
      fetchRooms();
    } catch (err) {
      alert(err.response?.data?.message || 'Có lỗi xảy ra.');
    }
  };

  const handleDelete = async (id, code) => {
    if (window.confirm(`Bạn có chắc chắn muốn xóa phòng ${code}?`)) {
      try {
        await api.delete(`/rooms/${id}`);
        setSelectedRoom(null);
        fetchRooms();
      } catch (err) {
        alert(err.response?.data?.message || 'Không thể xóa phòng này.');
      }
    }
  };

  const filteredRooms = rooms.filter((r) => {
    const matchStatus = filterStatus === 'ALL' || r.status === filterStatus;
    const matchFloor = filterFloor === 'ALL' || r.floor === parseInt(filterFloor);
    return matchStatus && matchFloor;
  });

  const floors = [...new Set(rooms.map((r) => r.floor))].sort((a, b) => a - b);
  const visibleFloors = [...new Set(filteredRooms.map((r) => r.floor))].sort((a, b) => a - b);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Thanh công cụ & Bộ lọc */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Lọc trạng thái */}
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {[
              { id: 'ALL', label: `Tất cả (${rooms.length})` },
              { id: 'VACANT', label: `Còn trống (${rooms.filter((r) => r.status === 'VACANT').length})` },
              { id: 'RENTED', label: `Đang thuê (${rooms.filter((r) => r.status === 'RENTED').length})` },
              { id: 'MAINTENANCE', label: `Bảo trì (${rooms.filter((r) => r.status === 'MAINTENANCE').length})` },
            ].map((tab) => (
              <button
                key={tab.id}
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
          >
            <option value="ALL">Tất cả các tầng</option>
            {floors.map((f) => (
              <option key={f} value={f}>
                Tầng {f}
              </option>
            ))}
          </select>
        </div>

        <button onClick={openAddModal} className="btn btn-primary">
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
                {cfg.label}
              </div>
            ))}
          </div>
        </div>

        {visibleFloors.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px', color: '#94a3b8', fontSize: '14px' }}>
            Không có phòng nào phù hợp với bộ lọc hiện tại.
          </div>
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
                      const isSelected = selectedRoom?.id === room.id;

                      return (
                        <button
                          key={room.id}
                          type="button"
                          onClick={() => setSelectedRoom(room)}
                          title={`Phòng ${room.roomCode} - ${cfg.label} (Bấm để xem chi tiết)`}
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
                            {cfg.label}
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
      {selectedRoom && (
        <div className="modal-overlay" onClick={() => setSelectedRoom(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '520px' }}>
            {(() => {
              const cfg = STATUS_CONFIG[selectedRoom.status] || STATUS_CONFIG.VACANT;
              const activeContract = selectedRoom.contracts?.[0];
              const tenant = activeContract?.tenant;

              return (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '18px' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <h2 style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a' }}>
                          Phòng {selectedRoom.roomCode}
                        </h2>
                        <span className={`badge ${cfg.badgeClass}`}>{cfg.label}</span>
                      </div>
                      <p style={{ fontSize: '13px', color: '#64748b', marginTop: '4px' }}>
                        Tầng {selectedRoom.floor} • {selectedRoom.area} m² • Tối đa {selectedRoom.maxOccupants || 2} người
                      </p>
                    </div>
                    <button
                      onClick={() => setSelectedRoom(null)}
                      style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#64748b' }}
                    >
                      <X size={20} />
                    </button>
                  </div>

                  {/* Giá thuê */}
                  <div style={{ padding: '14px 16px', background: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0', marginBottom: '16px' }}>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>Giá thuê niêm yết</div>
                    <div style={{ fontSize: '22px', fontWeight: 800, color: '#4f46e5', marginTop: '2px' }}>
                      {Number(selectedRoom.basePrice).toLocaleString('vi-VN')} đ
                      <span style={{ fontSize: '13px', fontWeight: 500, color: '#64748b' }}>/tháng</span>
                    </div>
                  </div>

                  {/* Thông tin khách thuê hiện tại */}
                  <div style={{ marginBottom: '16px' }}>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: '8px' }}>
                      Người thuê hiện tại
                    </div>
                    {tenant ? (
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', background: '#eef2ff', borderRadius: '10px', border: '1px solid #c7d2fe' }}>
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
                          <div style={{ textAlign: 'right', fontSize: '11px', color: '#4338ca' }}>
                            <Calendar size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                            Hết hạn: {new Date(activeContract.endDate).toLocaleDateString('vi-VN')}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div style={{ padding: '12px 14px', background: '#f8fafc', borderRadius: '10px', fontSize: '13px', color: '#94a3b8', fontStyle: 'italic' }}>
                        {selectedRoom.status === 'MAINTENANCE' ? 'Phòng đang tiến hành bảo trì, chưa thể cho thuê.' : 'Hiện chưa có người thuê.'}
                      </div>
                    )}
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
                      onClick={() => handleDelete(selectedRoom.id, selectedRoom.roomCode)}
                      className="btn btn-outline"
                      style={{ color: '#ef4444', borderColor: '#fecaca' }}
                    >
                      <Trash2 size={15} /> Xóa
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Modal Thêm / Sửa Phòng */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h2 style={{ fontSize: '18px', fontWeight: 800 }}>
                {editingRoom ? `Sửa Thông Tin Phòng ${editingRoom.roomCode}` : 'Thêm Phòng Mới'}
              </h2>
              <button onClick={() => setShowModal(false)} style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="form-group">
                  <label className="form-label">Mã phòng *</label>
                  <input
                    type="text"
                    required
                    placeholder="VD: P103"
                    value={formData.roomCode}
                    onChange={(e) => setFormData({ ...formData, roomCode: e.target.value })}
                    className="form-input"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Tầng số *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={formData.floor}
                    onChange={(e) => setFormData({ ...formData, floor: e.target.value })}
                    className="form-input"
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="form-group">
                  <label className="form-label">Diện tích (m²) *</label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    value={formData.area}
                    onChange={(e) => setFormData({ ...formData, area: e.target.value })}
                    className="form-input"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Giá thuê niêm yết (VNĐ) *</label>
                  <input
                    type="number"
                    step="50000"
                    required
                    value={formData.basePrice}
                    onChange={(e) => setFormData({ ...formData, basePrice: e.target.value })}
                    className="form-input"
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="form-group">
                  <label className="form-label">Trạng thái hiện tại</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    className="form-select"
                  >
                    <option value="VACANT">Còn trống</option>
                    <option value="RENTED">Đang cho thuê</option>
                    <option value="MAINTENANCE">Đang sửa chữa / bảo trì</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Số người tối đa</label>
                  <input
                    type="number"
                    min="1"
                    value={formData.maxOccupants}
                    onChange={(e) => setFormData({ ...formData, maxOccupants: e.target.value })}
                    className="form-input"
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Trang thiết bị & Tiện nghi</label>
                <input
                  type="text"
                  placeholder="Điều hòa, Nóng lạnh, Tủ lạnh, Gác lửng..."
                  value={formData.amenities}
                  onChange={(e) => setFormData({ ...formData, amenities: e.target.value })}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Mô tả thêm</label>
                <textarea
                  rows="2"
                  placeholder="Mô tả hướng cửa, vị trí phơi đồ..."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="form-textarea"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
                <button type="button" onClick={() => setShowModal(false)} className="btn btn-secondary">
                  Hủy bỏ
                </button>
                <button type="submit" className="btn btn-primary">
                  {editingRoom ? 'Lưu Thay Đổi' : 'Tạo Phòng'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
