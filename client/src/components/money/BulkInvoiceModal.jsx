import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, MinusCircle, AlertTriangle } from 'lucide-react';
import Modal from '../Modal';
import Loading from '../Loading';
import ErrorState from '../ErrorState';
import EmptyState from '../EmptyState';
import StatusBadge from '../StatusBadge';
import { useToast } from '../Toast';
import PeriodPicker from './PeriodPicker';
import { currentPeriod, defaultDueDateFor } from './period';
import { formatMoney } from '../../utils/format';
import { getErrorMessage } from '../../utils/error';
import api from '../../services/api';

// Lập hóa đơn cho cả khu trong một lần bấm.
// Bước 1: chọn kỳ, xem trước phòng nào lập được, phòng nào thiếu điện nước (qua /utilities/status).
// Bước 2: sau khi lập, hiện danh sách đã lập và phòng bị bỏ qua kèm lý do của máy chủ.

// Phòng này sẽ được lập hay bị bỏ qua, và vì sao (cùng thứ tự kiểm với máy chủ)
function classify(row, periodText) {
  if (!row.contractCoversMonth) return { ok: false, reason: `Hợp đồng không có hiệu lực trong tháng ${periodText}` };
  if (row.hasInvoice) return { ok: false, reason: 'Đã có hóa đơn kỳ này' };
  if (!row.hasReading) return { ok: false, reason: 'Chưa ghi điện nước', needsReading: true };
  return { ok: true };
}

export default function BulkInvoiceModal({ onClose, onDone }) {
  const toast = useToast();
  const [period, setPeriod] = useState(currentPeriod);
  const [dueDate, setDueDate] = useState('');
  const [rows, setRows] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [generating, setGenerating] = useState(false);
  const [result, setResult] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    setRows(null);
    setLoadError('');
    api
      .get('/utilities/status', { params: { month: period.month, year: period.year } })
      .then((res) => alive && setRows(res.data))
      .catch((err) => alive && setLoadError(getErrorMessage(err, 'Không tải được tình trạng điện nước.')));
    return () => {
      alive = false;
    };
  }, [period.month, period.year, reloadKey]);

  const periodText = `${period.month}/${period.year}`;
  const plan = useMemo(() => (rows || []).map((row) => ({ row, ...classify(row, periodText) })), [rows, periodText]);
  const willCreate = plan.filter((p) => p.ok).length;

  const handleGenerate = async () => {
    if (generating) return;
    setGenerating(true);
    try {
      const body = { month: period.month, year: period.year };
      if (dueDate) body.dueDate = dueDate;
      const res = await api.post('/invoices/generate-bulk', body);
      setResult(res.data);
      toast.success(res.data.message || 'Đã lập hóa đơn hàng loạt.');
      onDone?.();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Lỗi khi lập hóa đơn hàng loạt.'));
    } finally {
      setGenerating(false);
    }
  };

  // Bước 2: kết quả
  if (result) {
    return (
      <Modal onClose={onClose} title={`Kết quả lập hóa đơn tháng ${periodText}`} maxWidth={640}>
        <div className="notice-box ok" role="status" style={{ marginBottom: 16 }}>
          <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
          <span>{result.message}</span>
        </div>

        <h3 className="section-title">Đã lập ({result.created.length})</h3>
        {result.created.length === 0 ? (
          <p className="field-hint">Không có hóa đơn nào được lập.</p>
        ) : (
          <ul className="bulk-list" aria-label="Hóa đơn đã lập">
            {result.created.map((c) => (
              <li key={c.id} className="bulk-row">
                <div className="bulk-row-main">
                  <strong>{c.roomCode}</strong>
                  <span className="bulk-row-sub">{c.tenantName}</span>
                </div>
                <div className="bulk-row-side">
                  <strong>{formatMoney(c.totalAmount)}</strong>
                  <StatusBadge type="invoice" status={c.status} />
                </div>
              </li>
            ))}
          </ul>
        )}

        <h3 className="section-title">Bỏ qua ({result.skipped.length})</h3>
        {result.skipped.length === 0 ? (
          <p className="field-hint">Không có phòng nào bị bỏ qua.</p>
        ) : (
          <ul className="bulk-list" aria-label="Phòng bị bỏ qua">
            {result.skipped.map((s) => (
              <li key={s.roomCode} className="bulk-row">
                <div className="bulk-row-main">
                  <strong>{s.roomCode}</strong>
                </div>
                <div className="bulk-row-reason">{s.reason}</div>
              </li>
            ))}
          </ul>
        )}

        <div className="modal-footer">
          <button type="button" className="btn btn-primary" onClick={onClose} data-autofocus>
            Xong
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal onClose={onClose} dismissible={!generating} title="Lập hóa đơn hàng loạt" subtitle="Lập cho mọi phòng đang có người thuê trong một lần." maxWidth={640}>
      <PeriodPicker month={period.month} year={period.year} onChange={setPeriod} idPrefix="bulk" disabled={generating} />
      <div className="form-group">
        <label className="form-label" htmlFor="bulk-due">Hạn nộp (không bắt buộc)</label>
        <input
          id="bulk-due"
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          className="form-input"
          disabled={generating}
        />
        <span className="field-hint">Để trống thì hạn nộp là {defaultDueDateFor(period.month, period.year).split('-').reverse().join('/')}.</span>
      </div>

      <h3 className="section-title">Xem trước tháng {periodText}</h3>
      {loadError ? (
        <ErrorState compact message={loadError} onRetry={() => setReloadKey((k) => k + 1)} />
      ) : !rows ? (
        <Loading label="Đang kiểm tra điện nước từng phòng..." />
      ) : plan.length === 0 ? (
        <EmptyState compact title="Chưa có phòng nào đang có người thuê" message="Hãy lập hợp đồng cho khách trước." />
      ) : (
        <>
          <ul className="bulk-list" aria-label="Xem trước các phòng">
            {plan.map(({ row, ok, reason, needsReading }) => (
              <li key={row.roomId} className="bulk-row">
                <div className="bulk-row-main">
                  <strong>{row.roomCode}</strong>
                  <span className="bulk-row-sub">{row.tenantName}</span>
                </div>
                <div className={`bulk-row-state ${ok ? 'ok' : 'skip'}`}>
                  {ok ? (
                    <>
                      <CheckCircle2 size={14} /> Sẽ lập hóa đơn
                      {row.stayedDays < row.daysInMonth ? ` (${row.stayedDays}/${row.daysInMonth} ngày)` : ''}
                    </>
                  ) : (
                    <>
                      {needsReading ? <AlertTriangle size={14} /> : <MinusCircle size={14} />} Bỏ qua: {reason}
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {plan.some((p) => p.needsReading) && (
            <p className="field-hint" style={{ marginTop: 8 }}>
              Phòng thiếu điện nước sẽ không được lập.{' '}
              <Link to="/landlord/utilities" className="inline-link" onClick={onClose}>
                Ghi điện nước cả khu
              </Link>{' '}
              rồi quay lại.
            </p>
          )}
        </>
      )}

      <div className="modal-footer">
        <button type="button" onClick={onClose} className="btn btn-secondary" disabled={generating}>
          Hủy
        </button>
        <button
          type="button"
          onClick={handleGenerate}
          className="btn btn-primary"
          disabled={generating || !rows || willCreate === 0}
        >
          {generating ? 'Đang lập hóa đơn...' : willCreate > 0 ? `Lập ${willCreate} hóa đơn` : 'Không có phòng nào để lập'}
        </button>
      </div>
    </Modal>
  );
}
