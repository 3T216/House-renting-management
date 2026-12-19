import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import api from '../../services/api';
import { useToast } from '../Toast';
import Modal from '../Modal';
import Field from './Field';
import Callout from './Callout';
import useAction from './useAction';
import { formatMoney, formatPeriod } from '../../utils/format';
import { getErrorMessage } from '../../utils/error';

// Màn hình quyết toán khi trả phòng. Mỗi lần đổi phí hư hỏng là hỏi lại máy chủ để có số mới ngay:
//   cấn trừ = nợ + phí hư hỏng; cọc đủ thì hoàn phần dư, cọc thiếu thì phải thu thêm rồi tích ô xác nhận.
// Còn hóa đơn chờ duyệt thì chưa cho trả phòng (phải duyệt hoặc từ chối trước).
export default function SettlementModal({ contract, onClose, onDone }) {
  const toast = useToast();
  const [run, saving] = useAction();
  const [damageFee, setDamageFee] = useState('');
  const [note, setNote] = useState('');
  // Số tiền thiếu mà chủ trọ đã tích "đã thu". Đổi phí hư hỏng làm số thiếu đổi thì dấu tích mất hiệu lực.
  const [collectedFor, setCollectedFor] = useState(null);
  const [preview, setPreview] = useState(null);
  const [previewError, setPreviewError] = useState('');
  const [previewing, setPreviewing] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [error, setError] = useState('');
  const requestRef = useRef(0);

  useEffect(() => {
    const requestId = ++requestRef.current;
    setPreviewing(true);
    // Chờ chủ trọ gõ xong một nhịp; lần đầu thì hỏi ngay
    const timer = setTimeout(
      async () => {
        try {
          const res = await api.get(`/contracts/${contract.id}/settlement`, {
            params: { damageFee: damageFee === '' ? 0 : damageFee },
          });
          if (requestId !== requestRef.current) return;
          setPreview(res.data);
          setPreviewError('');
        } catch (err) {
          if (requestId !== requestRef.current) return;
          setPreviewError(getErrorMessage(err, 'Không tính được quyết toán.'));
        } finally {
          if (requestId === requestRef.current) setPreviewing(false);
        }
      },
      preview ? 300 : 0
    );
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [damageFee, contract.id, refreshKey]);

  const shortfall = preview?.shortfall || 0;
  const collected = shortfall > 0 && collectedFor === shortfall;
  const pending = preview?.pendingApprovalCount || 0;
  const blocked = !preview || previewing || Boolean(previewError) || pending > 0 || (shortfall > 0 && !collected);

  const submit = (e) => {
    e.preventDefault();
    if (blocked) return;
    setError('');
    run(async () => {
      try {
        const res = await api.put(`/contracts/${contract.id}/terminate`, {
          damageFee: damageFee === '' ? 0 : damageFee,
          settlementNote: note,
          collectedRemaining: collected,
        });
        const s = res.data.settlement;
        toast.success(
          s.shortfall > 0
            ? `Đã trả phòng ${contract.room.roomCode}. Khách đã nộp thêm ${formatMoney(s.shortfall)}.`
            : `Đã trả phòng ${contract.room.roomCode}. Hoàn lại cho khách ${formatMoney(s.refund)}.`
        );
        onClose();
        onDone();
      } catch (err) {
        setError(getErrorMessage(err, 'Không trả phòng được.'));
      }
    });
  };

  const roomCode = contract.room?.roomCode;

  return (
    <Modal
      onClose={onClose}
      dismissible={!saving}
      maxWidth={600}
      title={`Trả phòng ${roomCode}`}
      subtitle={`Quyết toán với ${contract.tenant?.fullName}`}
    >
      <form onSubmit={submit}>
        {error && (
          <Callout tone="danger" alert className="callout-spaced">
            {error}
          </Callout>
        )}
        {previewError && (
          <Callout tone="danger" alert className="callout-spaced">
            {previewError}
          </Callout>
        )}

        {pending > 0 && (
          <Callout tone="warning" className="callout-spaced" title={`Còn ${pending} hóa đơn đang chờ duyệt`}>
            {preview.pendingInvoices.map((i) => `${formatPeriod(i.month, i.year)} (${formatMoney(i.totalAmount)})`).join(', ')}. Khách đã nộp bill
            nhưng chưa được duyệt. Hãy duyệt hoặc từ chối ở <Link to="/landlord/invoices">trang Hóa đơn</Link> rồi quay lại đây.{' '}
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRefreshKey((k) => k + 1)} disabled={previewing}>
              <RefreshCw size={13} /> Kiểm tra lại
            </button>
          </Callout>
        )}

        <div className={`settle-box ${previewing ? 'is-loading' : ''}`} aria-busy={previewing}>
          <div className="settle-row">
            <span>Tiền cọc đang giữ</span>
            <strong>{preview ? formatMoney(preview.deposit) : '...'}</strong>
          </div>
          <div className="settle-row">
            <span>
              Hóa đơn còn nợ{preview ? ` (${preview.unpaidInvoices.length})` : ''}
              {preview?.unpaidInvoices.length > 0 && (
                <small className="settle-detail">
                  {preview.unpaidInvoices.map((i) => `${i.month}/${i.year}: ${formatMoney(i.totalAmount)}`).join(' | ')}
                </small>
              )}
            </span>
            <strong>{preview ? formatMoney(preview.debt) : '...'}</strong>
          </div>
          <div className="settle-row settle-input">
            <label htmlFor="settle-damage">Phí hư hỏng, bồi thường (đ)</label>
            <input
              id="settle-damage"
              type="number"
              min="0"
              step="1000"
              className="form-input"
              placeholder="0"
              value={damageFee}
              onChange={(e) => setDamageFee(e.target.value)}
              disabled={saving}
              data-autofocus
            />
          </div>
          <div className="settle-row settle-sum">
            <span>Tổng trừ vào cọc</span>
            <strong>{preview ? formatMoney(preview.deduction) : '...'}</strong>
          </div>
          {preview && pending > 0 && (
            <div className="settle-row settle-muted">
              <span>Hoàn lại hoặc còn thiếu</span>
              <strong>Chưa tính được</strong>
            </div>
          )}
          {preview && pending === 0 && shortfall === 0 && (
            <div className="settle-row settle-result settle-ok">
              <span>Hoàn lại cho khách</span>
              <strong>{formatMoney(preview.refund)}</strong>
            </div>
          )}
          {preview && pending === 0 && shortfall > 0 && (
            <div className="settle-row settle-result settle-bad">
              <span>Cọc không đủ, còn thiếu</span>
              <strong>{formatMoney(shortfall)}</strong>
            </div>
          )}
        </div>

        {pending === 0 && shortfall > 0 && (
          <label className="check-row">
            <input type="checkbox" checked={collected} onChange={(e) => setCollectedFor(e.target.checked ? shortfall : null)} disabled={saving || previewing} />
            <span>
              Đã thu phần còn thiếu {formatMoney(shortfall)} từ khách
              <small className="field-hint">Phải tích ô này mới kết thúc được hợp đồng. Khoản này thu trực tiếp, không ghi vào hóa đơn.</small>
            </span>
          </label>
        )}

        <Field label="Ghi chú quyết toán" hint="Ví dụ: hỏng vòi nước, khách trả chìa khóa đủ.">
          <textarea rows="2" className="form-textarea" value={note} onChange={(e) => setNote(e.target.value)} disabled={saving} maxLength={1000} />
        </Field>

        <p className="field-hint">
          Khi xác nhận: hợp đồng kết thúc, các hóa đơn còn nợ được ghi là đã trả bằng tiền cọc, phòng {roomCode} chuyển sang "Còn trống".
        </p>

        <div className="modal-footer">
          <button type="button" onClick={onClose} className="btn btn-secondary" disabled={saving}>
            Hủy
          </button>
          <button type="submit" className="btn btn-danger" disabled={saving || blocked}>
            {saving ? 'Đang xử lý...' : 'Xác nhận trả phòng'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
