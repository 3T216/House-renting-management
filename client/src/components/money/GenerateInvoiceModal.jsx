import React, { useEffect, useState } from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import { Link } from 'react-router-dom';
import Modal from '../Modal';
import { useToast } from '../Toast';
import PeriodPicker from './PeriodPicker';
import { currentPeriod, defaultDueDateFor } from './period';
import { formatNumber } from '../../utils/format';
import { getErrorMessage } from '../../utils/error';
import api from '../../services/api';

// Lập hóa đơn cho một phòng. Tiền phòng điền sẵn theo hợp đồng, sửa được cho tháng ở không trọn.
// Kiểm trước (qua /utilities/status) phòng đã ghi điện nước chưa, đã có hóa đơn chưa,
// để chủ trọ biết lý do ngay thay vì chờ máy chủ báo lỗi.
//
// Props: rooms [{ id, roomCode, floor, monthlyRent }], initial { roomId, month, year },
//        onClose, onCreated(invoice)

export default function GenerateInvoiceModal({ rooms, initial, onClose, onCreated }) {
  const toast = useToast();
  const [roomId, setRoomId] = useState(initial?.roomId ? String(initial.roomId) : '');
  const [period, setPeriod] = useState(() => ({
    month: initial?.month ?? currentPeriod().month,
    year: initial?.year ?? currentPeriod().year,
  }));
  const [roomCharge, setRoomCharge] = useState('');
  const [otherCharge, setOtherCharge] = useState('0');
  const [dueDate, setDueDate] = useState(() => defaultDueDateFor(period.month, period.year));
  const [dueTouched, setDueTouched] = useState(false);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusRows, setStatusRows] = useState(null);
  const [statusError, setStatusError] = useState('');

  const room = rooms.find((r) => String(r.id) === roomId);

  // Chọn phòng thì điền sẵn tiền phòng theo hợp đồng
  useEffect(() => {
    setRoomCharge(room ? String(room.monthlyRent) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  // Đổi kỳ thì hạn nộp đi theo (trừ khi chủ trọ đã tự chọn)
  useEffect(() => {
    if (!dueTouched) setDueDate(defaultDueDateFor(period.month, period.year));
  }, [period.month, period.year, dueTouched]);

  // Tình trạng điện nước và hóa đơn của cả khu trong kỳ đang chọn
  useEffect(() => {
    let alive = true;
    setStatusRows(null);
    setStatusError('');
    api
      .get('/utilities/status', { params: { month: period.month, year: period.year } })
      .then((res) => alive && setStatusRows(res.data))
      .catch((err) => alive && setStatusError(getErrorMessage(err, 'Không kiểm tra được điện nước của kỳ này.')));
    return () => {
      alive = false;
    };
  }, [period.month, period.year]);

  const row = statusRows?.find((r) => String(r.roomId) === roomId);
  const periodText = `${period.month}/${period.year}`;
  let blocker = '';
  if (row) {
    if (!row.contractCoversMonth) blocker = `Hợp đồng của phòng ${row.roomCode} không có hiệu lực trong tháng ${periodText}.`;
    else if (row.hasInvoice) blocker = `Phòng ${row.roomCode} đã có hóa đơn tháng ${periodText}.`;
    else if (!row.hasReading) blocker = `Phòng ${row.roomCode} chưa ghi điện nước tháng ${periodText}.`;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const body = {
        roomId: Number(roomId),
        month: period.month,
        year: period.year,
        otherCharge: otherCharge === '' ? 0 : Number(otherCharge),
        dueDate: dueDate || undefined,
        note: note.trim() || undefined,
      };
      if (roomCharge !== '') body.roomCharge = Number(roomCharge);
      const res = await api.post('/invoices/generate', body);
      toast.success(res.data.message || 'Đã lập hóa đơn.');
      onCreated?.(res.data.invoice);
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Lỗi khi tạo hóa đơn.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal onClose={onClose} dismissible={!saving} title="Lập hóa đơn cho một phòng" maxWidth={560}>
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label className="form-label" htmlFor="gen-room">Phòng đang có người thuê *</label>
          <select
            id="gen-room"
            required
            data-autofocus
            value={roomId}
            onChange={(e) => setRoomId(e.target.value)}
            className="form-select"
          >
            <option value="">-- Chọn phòng --</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                Phòng {r.roomCode} (Tầng {r.floor})
              </option>
            ))}
          </select>
        </div>

        <PeriodPicker month={period.month} year={period.year} onChange={setPeriod} idPrefix="gen" />

        {statusError && (
          <div className="notice-box warn" role="alert" style={{ marginBottom: 12 }}>
            <AlertTriangle size={16} style={{ flexShrink: 0 }} /> <span>{statusError}</span>
          </div>
        )}
        {row && blocker && (
          <div className="notice-box danger" role="alert" style={{ marginBottom: 12 }}>
            <AlertTriangle size={16} style={{ flexShrink: 0 }} />
            <span>
              {blocker}
              {!row.hasReading && row.contractCoversMonth && !row.hasInvoice && (
                <>
                  {' '}
                  <Link to="/landlord/utilities" className="inline-link" onClick={onClose}>
                    Ghi điện nước ngay
                  </Link>
                </>
              )}
            </span>
          </div>
        )}
        {row && !blocker && row.reading && (
          <div className="notice-box ok" role="status" style={{ marginBottom: 12 }}>
            <Info size={16} style={{ flexShrink: 0 }} />
            <span>
              Đã ghi điện nước tháng {periodText}: điện{' '}
              <strong>{formatNumber(Math.max(0, row.reading.electricityNew - row.reading.electricityOld))} kWh</strong>
              , nước <strong>{formatNumber(Math.max(0, row.reading.waterNew - row.reading.waterOld))} m³</strong>.
            </span>
          </div>
        )}

        <div className="form-grid-2">
          <div className="form-group">
            <label className="form-label" htmlFor="gen-room-charge">Tiền phòng (đ)</label>
            <input
              id="gen-room-charge"
              type="number"
              min="0"
              step="1000"
              value={roomCharge}
              onChange={(e) => setRoomCharge(e.target.value)}
              className="form-input"
            />
            <span className="field-hint">Điền sẵn theo hợp đồng. Sửa nếu tháng này ở không trọn.</span>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="gen-other">Phí khác (đ)</label>
            <input
              id="gen-other"
              type="number"
              min="0"
              step="1000"
              value={otherCharge}
              onChange={(e) => setOtherCharge(e.target.value)}
              className="form-input"
            />
            <span className="field-hint">Ví dụ: sửa đồ, phí gửi xe.</span>
          </div>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="gen-due">Hạn nộp *</label>
          <input
            id="gen-due"
            type="date"
            required
            value={dueDate}
            onChange={(e) => {
              setDueTouched(true);
              setDueDate(e.target.value);
            }}
            className="form-input"
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="gen-note">Ghi chú (không bắt buộc)</label>
          <textarea
            id="gen-note"
            rows={2}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="form-textarea"
            placeholder="Ví dụ: Ở từ ngày 10, tính nửa tháng tiền phòng."
          />
        </div>

        <p className="field-hint" style={{ marginBottom: 4 }}>
          Tiền điện nước tính theo số đã ghi và đơn giá trong mục Cài đặt tại lúc lập.
        </p>

        <div className="modal-footer">
          <button type="button" onClick={onClose} className="btn btn-secondary" disabled={saving}>
            Hủy
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving || !roomId || Boolean(blocker)}>
            {saving ? 'Đang lập hóa đơn...' : 'Lập hóa đơn'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
