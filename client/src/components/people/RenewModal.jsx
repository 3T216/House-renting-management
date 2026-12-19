import React, { useState } from 'react';
import api from '../../services/api';
import { useToast } from '../Toast';
import Modal from '../Modal';
import Field from './Field';
import Callout from './Callout';
import useAction from './useAction';
import { addMonthsTo, nextDay } from './contractTime';
import { formatDate, formatMoney, toInputDate } from '../../utils/format';
import { getErrorMessage } from '../../utils/error';

// Gia hạn hợp đồng: chọn ngày kết thúc mới (sau ngày hiện tại và không ở quá khứ),
// có thể đổi giá thuê. Hợp đồng đã hết hạn được gia hạn thì về lại "Hiệu lực".
export default function RenewModal({ contract, onClose, onDone }) {
  const toast = useToast();
  const [run, saving] = useAction();
  const currentEnd = toInputDate(contract.endDate);
  const today = toInputDate();
  // Gia hạn thêm 12 tháng tính từ ngày muộn hơn giữa hạn cũ và hôm nay
  const base = currentEnd > today ? currentEnd : today;
  const [endDate, setEndDate] = useState(addMonthsTo(base, 12));
  const [monthlyRent, setMonthlyRent] = useState(String(contract.monthlyRent));
  const [error, setError] = useState('');

  // Ngày mới phải sau hạn cũ, và không ở quá khứ (hôm nay vẫn được)
  const earliest = currentEnd >= today ? nextDay(currentEnd) : today;
  const expired = contract.status === 'EXPIRED';
  const rentChanged = Number(monthlyRent) !== contract.monthlyRent;

  const submit = (e) => {
    e.preventDefault();
    setError('');
    run(async () => {
      try {
        await api.put(`/contracts/${contract.id}/renew`, {
          endDate,
          ...(monthlyRent !== '' && { monthlyRent }),
        });
        toast.success(`Đã gia hạn hợp đồng phòng ${contract.room?.roomCode} đến ${formatDate(endDate)}.`);
        onClose();
        onDone();
      } catch (err) {
        setError(getErrorMessage(err, 'Không gia hạn được hợp đồng.'));
      }
    });
  };

  return (
    <Modal
      onClose={onClose}
      dismissible={!saving}
      maxWidth={520}
      title={`Gia hạn hợp đồng phòng ${contract.room?.roomCode}`}
      subtitle={`${contract.tenant?.fullName}, hiện hết hạn ${formatDate(contract.endDate)}`}
    >
      <form onSubmit={submit}>
        {error && (
          <Callout tone="danger" alert className="callout-spaced">
            {error}
          </Callout>
        )}
        {expired && (
          <Callout tone="warning" className="callout-spaced">
            Hợp đồng này đã hết hạn nhưng khách vẫn đang ở. Gia hạn xong, hợp đồng trở lại "Hiệu lực".
          </Callout>
        )}

        <Field label="Ngày kết thúc mới" required hint={`Phải từ ${formatDate(earliest)} trở đi.`}>
          <input type="date" required min={earliest} value={endDate} onChange={(e) => setEndDate(e.target.value)} className="form-input" data-autofocus />
        </Field>

        <Field
          label="Giá thuê mỗi tháng (đ)"
          hint={rentChanged ? `Giá mới ${formatMoney(monthlyRent)} áp dụng cho hóa đơn lập từ nay.` : 'Để nguyên nếu không đổi giá.'}
        >
          <input type="number" min="1000" step="1000" value={monthlyRent} onChange={(e) => setMonthlyRent(e.target.value)} className="form-input" />
        </Field>

        <div className="modal-footer">
          <button type="button" onClick={onClose} className="btn btn-secondary" disabled={saving}>
            Hủy
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Đang lưu...' : 'Gia hạn'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
