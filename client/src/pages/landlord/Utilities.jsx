import React, { useState, useEffect } from 'react';
import { Zap, Droplets, History } from 'lucide-react';
import api from '../../services/api';
import useLoad from '../../hooks/useLoad';
import { useToast } from '../../components/Toast';
import Loading from '../../components/Loading';
import ErrorState from '../../components/ErrorState';
import EmptyState from '../../components/EmptyState';
import { formatMoney, formatDate } from '../../utils/format';
import { getErrorMessage } from '../../utils/error';

export default function Utilities() {
  const toast = useToast();
  const { data, loading, error, reload } = useLoad(async () => {
    const [rRes, uRes] = await Promise.all([
      api.get('/rooms'),
      api.get('/utilities'),
    ]);
    return { rooms: rRes.data, readings: uRes.data };
  });
  const rooms = data?.rooms || [];
  const readings = data?.readings || [];
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [year, setYear] = useState(new Date().getFullYear());
  const [electricityOld, setElectricityOld] = useState(0);
  const [electricityNew, setElectricityNew] = useState(0);
  const [waterOld, setWaterOld] = useState(0);
  const [waterNew, setWaterNew] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const fetchLatestReading = async (roomId) => {
    try {
      const res = await api.get(`/utilities/latest/${roomId}`);
      if (res.data) {
        setElectricityOld(res.data.electricityNew);
        setElectricityNew(res.data.electricityNew);
        setWaterOld(res.data.waterNew);
        setWaterNew(res.data.waterNew);
      } else {
        setElectricityOld(0);
        setElectricityNew(0);
        setWaterOld(0);
        setWaterNew(0);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không lấy được chỉ số kỳ trước của phòng này.'));
    }
  };

  // Tải xong lần đầu thì chọn sẵn phòng đầu tiên
  useEffect(() => {
    if (data?.rooms?.length > 0 && !selectedRoomId) {
      setSelectedRoomId(data.rooms[0].id);
      fetchLatestReading(data.rooms[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const handleRoomChange = (e) => {
    const rId = e.target.value;
    setSelectedRoomId(rId);
    fetchLatestReading(rId);
  };

  const handleRecord = async (e) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      const res = await api.post('/utilities/record', {
        roomId: selectedRoomId,
        month,
        year,
        electricityOld,
        electricityNew,
        waterOld,
        waterNew,
      });

      toast.success(res.data.message || 'Đã lưu chỉ số điện nước.');
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Lỗi khi lưu chỉ số.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <Loading label="Đang tải dữ liệu điện nước..." />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  const deltaElec = Math.max(0, electricityNew - electricityOld);
  const deltaWater = Math.max(0, waterNew - waterOld);
  const estElecCost = deltaElec * 3500;
  const estWaterCost = deltaWater * 25000;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
      <div>
        <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a' }}>Ghi Nhận Chỉ Số Điện Nước</h2>
        <p style={{ fontSize: '13px', color: '#64748b' }}>
          Tự động tính toán lượng điện tiêu thụ (kWh), khối nước (m³) và hỗ trợ xuất hóa đơn
        </p>
      </div>

      {/* Form nhập chỉ số */}
      <div className="card">
        <h3 className="card-title" style={{ marginBottom: '20px' }}>
          <Zap size={20} color="#f59e0b" /> Nhập Số Điện Nước Cuối Tháng
        </h3>

        <form onSubmit={handleRecord}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
            <div className="form-group">
              <label className="form-label">Phòng trọ *</label>
              <select
                value={selectedRoomId}
                onChange={handleRoomChange}
                className="form-select"
              >
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    Phòng {r.roomCode} (Tầng {r.floor} - {r.status === 'RENTED' ? 'Đang thuê' : 'Trống'})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Tháng ghi nhận *</label>
              <select
                value={month}
                onChange={(e) => setMonth(parseInt(e.target.value))}
                className="form-select"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    Tháng {m}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Năm *</label>
              <input
                type="number"
                value={year}
                onChange={(e) => setYear(parseInt(e.target.value))}
                className="form-input"
              />
            </div>
          </div>

          <div className="split-2" style={{ margin: '16px 0' }}>
            {/* Khối Điện */}
            <div style={{ background: '#fffbeb', border: '1px solid #fef3c7', padding: '16px', borderRadius: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#b45309', fontWeight: 700, marginBottom: '12px' }}>
                <Zap size={18} /> Chỉ Số Đồng Hồ Điện (kWh)
              </div>
              <div className="form-grid-2">
                <div>
                  <label className="form-label" style={{ fontSize: '12px' }}>Số cũ (đầu kỳ)</label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    value={electricityOld}
                    onChange={(e) => setElectricityOld(parseFloat(e.target.value) || 0)}
                    className="form-input"
                  />
                </div>
                <div>
                  <label className="form-label" style={{ fontSize: '12px' }}>Số mới (cuối kỳ)</label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    value={electricityNew}
                    onChange={(e) => setElectricityNew(parseFloat(e.target.value) || 0)}
                    className="form-input"
                  />
                </div>
              </div>
              <div style={{ marginTop: '12px', fontSize: '13px', color: '#92400e', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 12px' }}>
                <span>Tiêu thụ: <strong>{deltaElec} kWh</strong></span>
                <span>Tạm tính (3.500đ/kWh): <strong>{formatMoney(estElecCost)}</strong></span>
              </div>
            </div>

            {/* Khối Nước */}
            <div style={{ background: '#f0f9ff', border: '1px solid #e0f2fe', padding: '16px', borderRadius: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#0369a1', fontWeight: 700, marginBottom: '12px' }}>
                <Droplets size={18} /> Chỉ Số Đồng Hồ Nước (m³)
              </div>
              <div className="form-grid-2">
                <div>
                  <label className="form-label" style={{ fontSize: '12px' }}>Số cũ (đầu kỳ)</label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    value={waterOld}
                    onChange={(e) => setWaterOld(parseFloat(e.target.value) || 0)}
                    className="form-input"
                  />
                </div>
                <div>
                  <label className="form-label" style={{ fontSize: '12px' }}>Số mới (cuối kỳ)</label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    value={waterNew}
                    onChange={(e) => setWaterNew(parseFloat(e.target.value) || 0)}
                    className="form-input"
                  />
                </div>
              </div>
              <div style={{ marginTop: '12px', fontSize: '13px', color: '#075985', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 12px' }}>
                <span>Tiêu thụ: <strong>{deltaWater} m³</strong></span>
                <span>Tạm tính (25.000đ/m³): <strong>{formatMoney(estWaterCost)}</strong></span>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '16px' }}>
            <button type="submit" disabled={submitting} className="btn btn-primary" style={{ minWidth: '180px' }}>
              {submitting ? 'Đang lưu...' : 'Lưu Chỉ Số Điện Nước'}
            </button>
          </div>
        </form>
      </div>

      {/* Lịch sử ghi số */}
      <div className="card" style={{ padding: 0 }}>
        <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <History size={18} color="#4f46e5" />
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Lịch Sử Chỉ Số Đã Ghi Gần Đây</h3>
        </div>
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Phòng</th>
                <th>Kỳ tháng/năm</th>
                <th>Điện (Cũ → Mới)</th>
                <th>Tiêu thụ Điện</th>
                <th>Nước (Cũ → Mới)</th>
                <th>Tiêu thụ Nước</th>
                <th>Ngày ghi</th>
              </tr>
            </thead>
            <tbody>
              {readings.length === 0 ? (
                <tr>
                  <td colSpan="7">
                    <EmptyState compact icon={History} title="Chưa có lịch sử ghi số" />
                  </td>
                </tr>
              ) : (
                readings.map((r) => (
                  <tr key={r.id}>
                    <td><strong>{r.room?.roomCode}</strong></td>
                    <td>Tháng {r.month}/{r.year}</td>
                    <td>{r.electricityOld} → <strong>{r.electricityNew}</strong></td>
                    <td><strong style={{ color: '#d97706' }}>{r.electricityNew - r.electricityOld} kWh</strong></td>
                    <td>{r.waterOld} → <strong>{r.waterNew}</strong></td>
                    <td><strong style={{ color: '#0284c7' }}>{r.waterNew - r.waterOld} m³</strong></td>
                    <td style={{ fontSize: '12px', color: '#64748b' }}>{formatDate(r.recordedAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
