import React, { useState } from 'react';
import api from '../../services/api';
import { useToast } from '../Toast';
import Modal from '../Modal';
import Callout from './Callout';
import OccupantsEditor, { cleanOccupants } from './OccupantsEditor';
import useAction from './useAction';
import { formatDate, formatMoney } from '../../utils/format';
import { getErrorMessage } from '../../utils/error';

const toRows = (occupants = []) =>
  occupants.map((o) => ({ fullName: o.fullName || '', phone: o.phone || '', identityCard: o.identityCard || '' }));

// Xem và sửa người ở cùng của một hợp đồng. Hợp đồng đã kết thúc thì chỉ xem,
// kèm kết quả quyết toán đã lưu.
export default function OccupantsModal({ contract, onClose, onDone }) {
  const toast = useToast();
  const [run, saving] = useAction();
  const [occupants, setOccupants] = useState(() => toRows(contract.occupants));
  const [error, setError] = useState('');

  const ended = contract.status === 'TERMINATED';
  const room = contract.room;
  const maxExtra = Math.max(0, room.maxOccupants - 1);
  const filled = cleanOccupants(occupants);
  const tooMany = filled.length > maxExtra;

  const submit = (e) => {
    e.preventDefault();
    if (tooMany) return;
    setError('');
    run(async () => {
      try {
        await api.put(`/contracts/${contract.id}/occupants`, { occupants: filled });
        toast.success(`Đã lưu danh sách người ở cùng phòng ${room.roomCode}.`);
        onClose();
        onDone();
      } catch (err) {
        setError(getErrorMessage(err, 'Không lưu được danh sách người ở cùng.'));
      }
    });
  };

  return (
    <Modal
      onClose={onClose}
      dismissible={!saving}
      maxWidth={680}
      title={`Người ở cùng, phòng ${room.roomCode}`}
      subtitle={`Người đứng tên: ${contract.tenant?.fullName}`}
    >
      {ended && (
        <>
          <Callout tone="info" className="callout-spaced" title="Hợp đồng đã kết thúc">
            Kết thúc {formatDate(contract.terminatedAt)}. Tiền bồi thường {formatMoney(contract.damageFee || 0)}, hoàn lại cho khách{' '}
            {formatMoney(contract.depositRefund || 0)}.
            {contract.settlementNote ? ` Ghi chú: ${contract.settlementNote}` : ''}
          </Callout>
          {contract.occupants?.length > 0 ? (
            <ul className="occupant-list">
              {contract.occupants.map((o) => (
                <li key={o.id}>
                  <strong>{o.fullName}</strong>
                  <span>{[o.phone, o.identityCard && `CCCD ${o.identityCard}`].filter(Boolean).join(' | ') || 'Không có thêm thông tin'}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="field-hint">Hợp đồng này không có người ở cùng.</p>
          )}
          <div className="modal-footer">
            <button type="button" onClick={onClose} className="btn btn-secondary">
              Đóng
            </button>
          </div>
        </>
      )}

      {!ended && (
        <form onSubmit={submit}>
          {error && (
            <Callout tone="danger" alert className="callout-spaced">
              {error}
            </Callout>
          )}
          <OccupantsEditor
            value={occupants}
            onChange={setOccupants}
            maxExtra={maxExtra}
            roomCode={room.roomCode}
            maxOccupants={room.maxOccupants}
            disabled={saving}
          />
          {tooMany && (
            <Callout tone="danger" alert className="callout-spaced">
              Phòng {room.roomCode} tối đa {room.maxOccupants} người, kể cả người đứng tên. Hãy bớt {filled.length - maxExtra} người.
            </Callout>
          )}
          <div className="modal-footer">
            <button type="button" onClick={onClose} className="btn btn-secondary" disabled={saving}>
              Hủy
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving || tooMany}>
              {saving ? 'Đang lưu...' : 'Lưu danh sách'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
