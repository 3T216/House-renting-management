import React, { useState } from 'react';
import {
  CheckCircle, XCircle, Banknote, Pencil, Ban, QrCode, FileDown, RotateCcw, Clock, AlertTriangle, Info,
} from 'lucide-react';
import api from '../../services/api';
import useLoad from '../../hooks/useLoad';
import Modal from '../Modal';
import Loading from '../Loading';
import ErrorState from '../ErrorState';
import StatusBadge from '../StatusBadge';
import VietQrModal from '../VietQrModal';
import { useToast } from '../Toast';
import { useConfirm } from '../ConfirmDialog';
import InvoiceBreakdown from './InvoiceBreakdown';
import ProofImage from './ProofImage';
import { downloadFile } from '../../services/files';
import { formatDate, formatDateTime, formatMoney, toInputDate } from '../../utils/format';
import { getErrorMessage } from '../../utils/error';

// Hộp chi tiết hóa đơn của chủ trọ: gom mọi thao tác cho một hóa đơn để bảng ngoài chỉ giữ nút chính.
//
//   Chờ duyệt        : xem ảnh biên lai, duyệt, từ chối kèm lý do
//   Chưa trả/Quá hạn : thu tiền mặt, sửa (phí khác, hạn nộp, ghi chú), hủy, xem mã QR
//   Đã hủy           : lập lại
//   Mọi trạng thái   : tải PDF
//
// Props: invoiceId, onClose, onChanged() (gọi sau mỗi thao tác để bảng tải lại), onRegenerate(invoice)

const OPEN = ['UNPAID', 'OVERDUE'];
const METHOD_LABELS = {
  CASH: 'tiền mặt',
  BANK_TRANSFER: 'chuyển khoản',
  QR: 'quét mã QR',
  DEPOSIT: 'trừ vào tiền cọc',
};

export default function InvoiceDetailModal({ invoiceId, onClose, onChanged, onRegenerate }) {
  const toast = useToast();
  const confirm = useConfirm();
  const { data: invoice, loading, error, reload } = useLoad(async () => (await api.get(`/invoices/${invoiceId}`)).data, [invoiceId]);

  const [busy, setBusy] = useState('');
  const [mode, setMode] = useState(null); // null | 'reject' | 'edit'
  const [rejectReason, setRejectReason] = useState('');
  const [edit, setEdit] = useState({ otherCharge: '0', dueDate: '', note: '' });
  const [showQr, setShowQr] = useState(false);

  // Chạy một thao tác: khóa mọi nút, báo kết quả bằng nguyên câu của máy chủ, rồi tải lại cả hộp lẫn bảng.
  // Trả true nếu thao tác thành công.
  const run = async (kind, action, errorFallback) => {
    if (busy) return false;
    setBusy(kind);
    try {
      const res = await action();
      if (res?.data?.message) toast.success(res.data.message);
      setMode(null);
      await Promise.all([reload(), onChanged?.()]);
      return true;
    } catch (err) {
      toast.error(getErrorMessage(err, errorFallback));
      return false;
    } finally {
      setBusy('');
    }
  };

  const handleVerify = async () => {
    const ok = await confirm({
      title: 'Duyệt thanh toán',
      message: `Xác nhận đã nhận đủ ${formatMoney(invoice.totalAmount)} cho hóa đơn này?`,
      confirmText: 'Đã nhận tiền',
    });
    if (ok) run('verify', () => api.put(`/invoices/${invoice.id}/verify-payment`), 'Lỗi khi duyệt thanh toán.');
  };

  const handleCash = async () => {
    const ok = await confirm({
      title: 'Thu tiền mặt',
      message: `Xác nhận đã nhận ${formatMoney(invoice.totalAmount)} tiền mặt của phòng ${invoice.room?.roomCode}?`,
      confirmText: 'Đã thu tiền mặt',
    });
    if (ok) run('cash', () => api.put(`/invoices/${invoice.id}/collect-cash`), 'Lỗi khi ghi nhận thu tiền mặt.');
  };

  const handleCancel = async () => {
    const ok = await confirm({
      title: 'Hủy hóa đơn',
      message: `Hủy hóa đơn tháng ${invoice.month}/${invoice.year} của phòng ${invoice.room?.roomCode}? Khách sẽ không còn thấy hóa đơn này. Bạn có thể lập lại sau.`,
      confirmText: 'Hủy hóa đơn',
      danger: true,
    });
    if (ok) run('cancel', () => api.put(`/invoices/${invoice.id}/cancel`), 'Lỗi khi hủy hóa đơn.');
  };

  const submitReject = (e) => {
    e.preventDefault();
    run(
      'reject',
      () => api.put(`/invoices/${invoice.id}/reject-payment`, { reason: rejectReason }),
      'Lỗi khi từ chối bill.'
    ).then((ok) => {
      if (ok) setRejectReason('');
    });
  };

  const openEdit = () => {
    setEdit({
      otherCharge: String(invoice.otherCharge ?? 0),
      dueDate: toInputDate(invoice.dueDate),
      note: invoice.note || '',
    });
    setMode('edit');
  };

  const submitEdit = (e) => {
    e.preventDefault();
    run(
      'edit',
      () =>
        api.put(`/invoices/${invoice.id}`, {
          otherCharge: edit.otherCharge === '' ? 0 : Number(edit.otherCharge),
          dueDate: edit.dueDate || undefined,
          note: edit.note,
        }),
      'Lỗi khi sửa hóa đơn.'
    );
  };

  const handlePdf = async () => {
    if (busy) return;
    setBusy('pdf');
    try {
      await downloadFile(`/invoices/${invoice.id}/pdf`, `hoa-don-${invoice.room?.roomCode}-T${invoice.month}-${invoice.year}.pdf`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không tải được tệp PDF.'));
    } finally {
      setBusy('');
    }
  };

  if (showQr && invoice) {
    return <VietQrModal invoice={invoice} onClose={() => setShowQr(false)} onPaymentSubmitted={() => {}} />;
  }

  const title = invoice ? `Hóa đơn phòng ${invoice.room?.roomCode} · Tháng ${invoice.month}/${invoice.year}` : 'Chi tiết hóa đơn';
  const isOpen = invoice && OPEN.includes(invoice.status);

  let footer = null;
  if (invoice) {
    footer = (
      <>
        <button type="button" className="btn btn-outline" onClick={handlePdf} disabled={Boolean(busy)}>
          <FileDown size={16} /> {busy === 'pdf' ? 'Đang tải...' : 'Tải PDF'}
        </button>
        {invoice.status === 'PENDING_APPROVAL' && mode !== 'reject' && (
          <>
            <button type="button" className="btn btn-outline btn-danger-outline" onClick={() => setMode('reject')} disabled={Boolean(busy)}>
              <XCircle size={16} /> Từ chối bill
            </button>
            <button type="button" className="btn btn-success" onClick={handleVerify} disabled={Boolean(busy)}>
              <CheckCircle size={16} /> {busy === 'verify' ? 'Đang duyệt...' : 'Duyệt thanh toán'}
            </button>
          </>
        )}
        {isOpen && mode === null && (
          <>
            <button type="button" className="btn btn-outline" onClick={() => setShowQr(true)} disabled={Boolean(busy)}>
              <QrCode size={16} /> Xem mã QR
            </button>
            <button type="button" className="btn btn-outline" onClick={openEdit} disabled={Boolean(busy)}>
              <Pencil size={16} /> Sửa
            </button>
            <button type="button" className="btn btn-outline btn-danger-outline" onClick={handleCancel} disabled={Boolean(busy)}>
              <Ban size={16} /> {busy === 'cancel' ? 'Đang hủy...' : 'Hủy hóa đơn'}
            </button>
            <button type="button" className="btn btn-success" onClick={handleCash} disabled={Boolean(busy)}>
              <Banknote size={16} /> {busy === 'cash' ? 'Đang lưu...' : 'Thu tiền mặt'}
            </button>
          </>
        )}
        {invoice.status === 'CANCELLED' && (
          <button type="button" className="btn btn-primary" onClick={() => onRegenerate?.(invoice)} disabled={Boolean(busy)}>
            <RotateCcw size={16} /> Lập lại hóa đơn
          </button>
        )}
      </>
    );
  }

  return (
    <Modal onClose={onClose} dismissible={!busy} title={title} maxWidth={720} footer={footer}>
      {loading ? (
        <Loading label="Đang tải chi tiết hóa đơn..." />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} compact />
      ) : (
        <>
          <div className="detail-head">
            <div>
              <span className="detail-label">Khách thuê</span>
              <strong>{invoice.contract?.tenant?.fullName || '—'}</strong>
              <span className="detail-sub">{invoice.contract?.tenant?.phone || 'Chưa có số điện thoại'}</span>
            </div>
            <div>
              <span className="detail-label">Hạn nộp</span>
              <strong>{formatDate(invoice.dueDate)}</strong>
            </div>
            <div>
              <span className="detail-label">Trạng thái</span>
              <StatusBadge type="invoice" status={invoice.status} />
            </div>
          </div>

          <InvoiceBreakdown invoice={invoice} />

          {invoice.note && (
            <div className="notice-box" role="note">
              <Info size={16} style={{ flexShrink: 0 }} />
              <span>
                Ghi chú: <strong>{invoice.note}</strong>
              </span>
            </div>
          )}

          {isOpen && invoice.rejectReason && (
            <div className="notice-box danger" role="alert">
              <AlertTriangle size={16} style={{ flexShrink: 0 }} />
              <span>
                Bill lần trước bị từ chối. Lý do: <strong>{invoice.rejectReason}</strong>
              </span>
            </div>
          )}

          {invoice.status === 'PAID' && (
            <div className="notice-box ok" role="status">
              <CheckCircle size={16} style={{ flexShrink: 0 }} />
              <span>
                Đã thanh toán {invoice.paidAt ? `lúc ${formatDateTime(invoice.paidAt)}` : ''}
                {invoice.paymentMethod ? ` bằng ${METHOD_LABELS[invoice.paymentMethod] || invoice.paymentMethod}` : ''}.
              </span>
            </div>
          )}

          {invoice.status === 'PENDING_APPROVAL' && (
            <>
              <div className="notice-box" role="status">
                <Clock size={16} style={{ flexShrink: 0 }} />
                <span>Khách đã báo chuyển khoản. Hãy đối chiếu với tiền vào tài khoản rồi duyệt hoặc từ chối.</span>
              </div>
              <h3 className="section-title">Ảnh biên lai khách gửi</h3>
              {invoice.hasProof ? (
                <ProofImage invoiceId={invoice.id} version={`${invoice.status}-${invoice.createdAt}`} />
              ) : (
                <p className="field-hint">Khách không đính kèm ảnh biên lai. Hãy kiểm tra tiền trong tài khoản ngân hàng.</p>
              )}
            </>
          )}

          {mode === 'reject' && (
            <form onSubmit={submitReject} className="inline-form" aria-label="Từ chối bill">
              <label className="form-label" htmlFor="reject-reason">Lý do từ chối * (khách sẽ đọc được)</label>
              <textarea
                id="reject-reason"
                required
                data-autofocus
                rows={3}
                maxLength={500}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="form-textarea"
                placeholder="Ví dụ: Ảnh mờ, không đọc được số tiền."
                disabled={busy === 'reject'}
              />
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setMode(null)} disabled={busy === 'reject'}>
                  Không từ chối nữa
                </button>
                <button type="submit" className="btn btn-danger" disabled={busy === 'reject' || !rejectReason.trim()}>
                  {busy === 'reject' ? 'Đang gửi...' : 'Gửi lý do từ chối'}
                </button>
              </div>
            </form>
          )}

          {mode === 'edit' && (
            <form onSubmit={submitEdit} className="inline-form" aria-label="Sửa hóa đơn">
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label" htmlFor="edit-other">Phí khác (đ)</label>
                  <input
                    id="edit-other"
                    type="number"
                    min="0"
                    step="1000"
                    value={edit.otherCharge}
                    onChange={(e) => setEdit({ ...edit, otherCharge: e.target.value })}
                    className="form-input"
                    disabled={busy === 'edit'}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="edit-due">Hạn nộp</label>
                  <input
                    id="edit-due"
                    type="date"
                    value={edit.dueDate}
                    onChange={(e) => setEdit({ ...edit, dueDate: e.target.value })}
                    className="form-input"
                    disabled={busy === 'edit'}
                  />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="edit-note">Ghi chú</label>
                <textarea
                  id="edit-note"
                  rows={2}
                  maxLength={500}
                  value={edit.note}
                  onChange={(e) => setEdit({ ...edit, note: e.target.value })}
                  className="form-textarea"
                  disabled={busy === 'edit'}
                />
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setMode(null)} disabled={busy === 'edit'}>
                  Đóng
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy === 'edit'}>
                  {busy === 'edit' ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </Modal>
  );
}
