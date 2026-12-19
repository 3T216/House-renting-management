import React, { useMemo, useState } from 'react';
import api from '../../services/api';
import { useToast } from '../Toast';
import Modal from '../Modal';
import Field from './Field';
import Callout from './Callout';
import TenantPicker from './TenantPicker';
import OccupantsEditor, { cleanOccupants } from './OccupantsEditor';
import useAction from './useAction';
import { formatMoney, toInputDate, addMonthsToInputDate } from '../../utils/format';
import { getErrorMessage } from '../../utils/error';

const newForm = () => ({
  roomId: '',
  tenantId: '',
  startDate: toInputDate(),
  endDate: addMonthsToInputDate(12),
  depositAmount: '',
  monthlyRent: '',
});

// Hộp lập hợp đồng mới. Khách lấy từ /api/tenants (do trang cha tải), người ở cùng nhập ngay lúc lập.
// Trang cha chỉ dựng hộp này khi đang mở, nên mỗi lần mở là một biểu mẫu mới.
export default function CreateContractModal({ onClose, rooms, tenants, onCreated }) {
  const toast = useToast();
  const [run, saving] = useAction();
  const [form, setForm] = useState(newForm);
  const [occupants, setOccupants] = useState([]);
  const [error, setError] = useState('');

  const room = useMemo(() => rooms.find((r) => String(r.id) === form.roomId), [rooms, form.roomId]);
  const maxExtra = room ? Math.max(0, room.maxOccupants - 1) : null;
  const filled = cleanOccupants(occupants);
  const tooMany = maxExtra !== null && filled.length > maxExtra;

  const set = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));

  // Đổi phòng thì gợi ý lại giá theo phòng mới, nhưng không ghi đè số chủ trọ đã tự nhập
  const handleRoomChange = (e) => {
    const selected = rooms.find((r) => String(r.id) === e.target.value);
    setForm((prev) => {
      const previous = rooms.find((r) => String(r.id) === prev.roomId);
      const suggest = (current) => (selected && (current === '' || Number(current) === previous?.basePrice) ? selected.basePrice : current);
      return {
        ...prev,
        roomId: e.target.value,
        depositAmount: suggest(prev.depositAmount),
        monthlyRent: suggest(prev.monthlyRent),
      };
    });
  };

  const submit = (e) => {
    e.preventDefault();
    if (tooMany) return;
    setError('');
    run(async () => {
      try {
        await api.post('/contracts', {
          roomId: form.roomId,
          tenantId: form.tenantId,
          startDate: form.startDate,
          endDate: form.endDate,
          depositAmount: form.depositAmount,
          monthlyRent: form.monthlyRent,
          occupants: filled,
        });
        toast.success(`Đã lập hợp đồng thuê phòng ${room.roomCode}.`);
        onClose();
        onCreated();
      } catch (err) {
        setError(getErrorMessage(err, 'Không lập được hợp đồng.'));
      }
    });
  };

  return (
    <Modal onClose={onClose} dismissible={!saving} title="Lập hợp đồng thuê phòng" maxWidth={680}>
      <form onSubmit={submit}>
        {error && (
          <Callout tone="danger" alert className="callout-spaced">
            {error}
          </Callout>
        )}

        <Field label="Chọn phòng còn trống" required hint={rooms.length === 0 ? 'Hiện không còn phòng trống. Hãy trả phòng hoặc thêm phòng mới.' : undefined}>
          <select required value={form.roomId} onChange={handleRoomChange} className="form-select" data-autofocus>
            <option value="">-- Chọn phòng trống --</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                Phòng {r.roomCode} (Tầng {r.floor}, {formatMoney(r.basePrice)}/tháng, tối đa {r.maxOccupants} người)
              </option>
            ))}
          </select>
        </Field>

        <TenantPicker tenants={tenants} value={form.tenantId} onChange={(tenantId) => setForm((prev) => ({ ...prev, tenantId }))} />

        <div className="form-grid-2">
          <Field label="Ngày bắt đầu thuê" required>
            <input type="date" required value={form.startDate} onChange={set('startDate')} className="form-input" />
          </Field>
          <Field label="Ngày kết thúc hợp đồng" required>
            <input type="date" required min={form.startDate} value={form.endDate} onChange={set('endDate')} className="form-input" />
          </Field>
        </div>

        <div className="form-grid-2">
          <Field label="Tiền đặt cọc (đ)" required hint={form.depositAmount !== '' ? formatMoney(form.depositAmount) : undefined}>
            <input type="number" min="0" step="1000" required value={form.depositAmount} onChange={set('depositAmount')} className="form-input" />
          </Field>
          <Field label="Giá thuê mỗi tháng (đ)" required hint={form.monthlyRent !== '' ? formatMoney(form.monthlyRent) : undefined}>
            <input type="number" min="1000" step="1000" required value={form.monthlyRent} onChange={set('monthlyRent')} className="form-input" />
          </Field>
        </div>

        <fieldset className="occupants-fieldset">
          <legend className="form-label">Người ở cùng (không tính người đứng tên)</legend>
          <OccupantsEditor
            value={occupants}
            onChange={setOccupants}
            maxExtra={maxExtra}
            roomCode={room?.roomCode}
            maxOccupants={room?.maxOccupants}
            disabled={saving}
          />
        </fieldset>

        {tooMany && (
          <Callout tone="danger" alert className="callout-spaced">
            Phòng {room.roomCode} tối đa {room.maxOccupants} người, kể cả người đứng tên. Hãy bớt {filled.length - maxExtra} người ở cùng.
          </Callout>
        )}

        <div className="modal-footer">
          <button type="button" onClick={onClose} className="btn btn-secondary" disabled={saving}>
            Hủy
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving || tooMany}>
            {saving ? 'Đang lưu...' : 'Ký hợp đồng'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
