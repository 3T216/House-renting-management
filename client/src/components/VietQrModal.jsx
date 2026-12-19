import React, { useEffect, useRef, useState } from 'react';
import { Copy, Check, Upload, CheckCircle2, Clock, Info, AlertTriangle, ImagePlus, X, QrCode } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from './Toast';
import Modal from './Modal';
import StatusBadge from './StatusBadge';
import InvoiceBreakdown from './money/InvoiceBreakdown';
import ProofImage from './money/ProofImage';
import { formatMoney } from '../utils/format';
import { getErrorMessage } from '../utils/error';
import api from '../services/api';

// Chỉ khách thuê, và chỉ khi hóa đơn còn phải trả, mới có form nộp bill.
const PAYABLE_STATUSES = ['UNPAID', 'OVERDUE'];
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_PROOF_BYTES = 5 * 1024 * 1024;

const formatSize = (bytes) => (bytes < 1024 ? `${bytes} byte` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

// Kiểm ảnh biên lai ngay trên máy khách để báo sớm; máy chủ vẫn kiểm lại nội dung thật.
function checkProofFile(file) {
  if (!ALLOWED_TYPES.includes(file.type)) return 'Chỉ nhận ảnh JPG, PNG hoặc WEBP.';
  if (file.size > MAX_PROOF_BYTES) return 'Ảnh lớn hơn 5 MB. Hãy chọn ảnh nhỏ hơn.';
  return '';
}

export default function VietQrModal({ invoice, onClose, onPaymentSubmitted }) {
  const { isLandlord } = useAuth();
  const toast = useToast();
  const [copiedField, setCopiedField] = useState(null);
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [fileError, setFileError] = useState('');
  const [qrFailed, setQrFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const closeTimer = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  // Ảnh xem trước dùng địa chỉ tạm của trình duyệt, thu hồi khi đổi ảnh hoặc đóng hộp
  useEffect(() => {
    if (!file) {
      setPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  if (!invoice) return null;

  const canSubmit = !isLandlord && PAYABLE_STATUSES.includes(invoice.status);
  const info = invoice.paymentInfo || {};
  const hasBankAccount = Boolean(info.accountNo);
  const rejectedBefore = PAYABLE_STATUSES.includes(invoice.status) && invoice.rejectReason;

  const copyToClipboard = async (text, fieldName) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(fieldName);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      toast.error('Không sao chép được, hãy bôi đen và chép thủ công.');
    }
  };

  const handleFileChange = (e) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    const problem = checkProofFile(picked);
    if (problem) {
      setFile(null);
      setFileError(problem);
      e.target.value = '';
      return;
    }
    setFileError('');
    setFile(picked);
  };

  const clearFile = () => {
    setFile(null);
    setFileError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmitProof = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const body = new FormData();
      body.append('paymentMethod', 'QR');
      if (file) body.append('proof', file);
      // Phải nêu kiểu multipart, nếu không axios giữ kiểu JSON mặc định của api.js và gửi sai
      await api.post(`/invoices/${invoice.id}/submit-payment`, body, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      import('canvas-confetti')
        .then(({ default: confetti }) => confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 } }))
        .catch(() => {});

      setSuccess(true);
      closeTimer.current = setTimeout(() => {
        if (onPaymentSubmitted) onPaymentSubmitted();
        onClose();
      }, 1500);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Lỗi khi gửi xác nhận thanh toán.'));
    } finally {
      setSubmitting(false);
    }
  };

  // Lời nhắn thay cho form nộp bill khi người xem không nộp được
  let notice = null;
  if (!canSubmit) {
    if (invoice.status === 'PENDING_APPROVAL') {
      notice = isLandlord
        ? 'Khách đã nộp bill cho hóa đơn này. Hãy đối chiếu rồi duyệt ở danh sách hóa đơn.'
        : 'Bạn đã gửi xác nhận chuyển khoản. Hóa đơn đang chờ chủ trọ duyệt.';
    } else if (invoice.status === 'PAID') {
      notice = 'Hóa đơn này đã được thanh toán.';
    } else if (invoice.status === 'CANCELLED') {
      notice = 'Hóa đơn này đã bị hủy.';
    } else if (isLandlord) {
      notice = 'Đây là phiếu thu để khách quét mã. Khách tự nộp bill trên tài khoản của họ.';
    }
  }
  const noticeDone = invoice.status === 'PAID';

  return (
    <Modal
      onClose={onClose}
      dismissible={!submitting && !success}
      maxWidth={760}
      title="Phiếu Thu & Thanh Toán VietQR"
      subtitle={
        <>
          Phòng: <strong>{invoice.room?.roomCode}</strong> | Kỳ thanh toán: Tháng {invoice.month}/{invoice.year}
        </>
      }
    >
      {success ? (
        <div style={{ textAlign: 'center', padding: '40px 20px' }}>
          <CheckCircle2 size={64} color="#10b981" style={{ margin: '0 auto 16px' }} />
          <h3 style={{ fontSize: '20px', fontWeight: 700, color: '#065f46' }}>
            Gửi Xác Nhận Nộp Tiền Thành Công!
          </h3>
          <p style={{ color: '#64748b', fontSize: '14px', marginTop: '8px' }}>
            Hóa đơn đã được chuyển sang trạng thái <strong>Chờ chủ trọ duyệt</strong>.
          </p>
        </div>
      ) : (
        <>
          <div className="split-2">
            {/* Cột 1: Mã VietQR */}
            <div className="qr-box">
              <p className="qr-box-title">Quét mã qua ứng dụng ngân hàng</p>
              {info.vietQrUrl && !qrFailed ? (
                <>
                  <img
                    src={info.vietQrUrl}
                    alt={`Mã VietQR chuyển ${formatMoney(invoice.totalAmount)} cho phòng ${invoice.room?.roomCode}`}
                    className="qr-img"
                    onError={() => setQrFailed(true)}
                  />
                  <p className="qr-hint">Mã tự điền đúng số tiền và nội dung chuyển khoản.</p>
                </>
              ) : (
                <div className="qr-missing" role="status">
                  <QrCode size={28} />
                  <p>
                    {hasBankAccount && qrFailed
                      ? 'Không tải được ảnh mã QR (có thể do mất mạng). Hãy chuyển khoản theo thông tin bên cạnh.'
                      : 'Chủ trọ chưa cài tài khoản ngân hàng nhận tiền nên chưa có mã QR. Hãy hỏi chủ trọ cách chuyển tiền.'}
                  </p>
                </div>
              )}
            </div>

            {/* Cột 2: Thông tin chuyển khoản */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', minWidth: 0 }}>
              <div className="pay-total">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '12px', color: '#4338ca', fontWeight: 600 }}>TỔNG TIỀN CẦN THANH TOÁN</span>
                  <StatusBadge type="invoice" status={invoice.status} />
                </div>
                <p className="pay-total-value">{formatMoney(invoice.totalAmount)}</p>
              </div>

              {hasBankAccount ? (
                <div className="bank-rows">
                  <div className="bank-row">
                    <span className="bank-row-label">Ngân hàng:</span>
                    <strong className="bank-row-value">{info.bankName || info.bankId}</strong>
                  </div>
                  <div className="bank-row">
                    <span className="bank-row-label">Số tài khoản:</span>
                    <div className="bank-row-value copy">
                      <code className="code-acc">{info.accountNo}</code>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(info.accountNo, 'acc')}
                        className="icon-btn"
                        style={{ color: '#6366f1' }}
                        aria-label="Sao chép số tài khoản"
                      >
                        {copiedField === 'acc' ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
                      </button>
                    </div>
                  </div>
                  <div className="bank-row">
                    <span className="bank-row-label">Chủ tài khoản:</span>
                    <strong className="bank-row-value">{info.accountName}</strong>
                  </div>
                  <div className="bank-row">
                    <span className="bank-row-label">Nội dung CK:</span>
                    <div className="bank-row-value copy">
                      <code className="code-content">{info.transferContent}</code>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(info.transferContent, 'content')}
                        className="icon-btn"
                        style={{ color: '#6366f1' }}
                        aria-label="Sao chép nội dung chuyển khoản"
                      >
                        {copiedField === 'content' ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="notice-box warn" role="status">
                  <Info size={16} style={{ flexShrink: 0 }} />
                  <span>
                    {isLandlord
                      ? 'Bạn chưa nhập số tài khoản nhận tiền. Vào mục Cài đặt để nhập thì khách mới thấy mã QR.'
                      : 'Chủ trọ chưa cài số tài khoản ngân hàng nhận tiền.'}
                  </span>
                </div>
              )}
            </div>
          </div>

          <h3 className="section-title">Chi tiết hóa đơn</h3>
          <InvoiceBreakdown invoice={invoice} />

          {rejectedBefore && (
            <div className="notice-box danger" role="alert">
              <AlertTriangle size={16} style={{ flexShrink: 0 }} />
              <span>
                Lần nộp bill trước chưa được chủ trọ chấp nhận. Lý do: <strong>{invoice.rejectReason}</strong>
              </span>
            </div>
          )}

          {/* Khách đã nộp bill thì cho xem lại ảnh mình đã gửi */}
          {invoice.status === 'PENDING_APPROVAL' && invoice.hasProof && !isLandlord && (
            <>
              <h3 className="section-title">Ảnh biên lai bạn đã gửi</h3>
              <ProofImage invoiceId={invoice.id} version={invoice.status} />
            </>
          )}

          {/* Form gửi ảnh biên lai: chỉ khách thuê và chỉ khi hóa đơn còn phải trả */}
          {canSubmit && (
            <form onSubmit={handleSubmitProof} className="proof-form" aria-label="Gửi bill chuyển khoản">
              <label className="form-label" htmlFor="proof-file">
                Ảnh biên lai chuyển khoản (không bắt buộc)
              </label>
              <p className="field-hint">Chọn ảnh JPG, PNG hoặc WEBP từ máy, tối đa 5 MB.</p>
              <input
                id="proof-file"
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                disabled={submitting}
                className="proof-file-input"
              />
              {fileError && (
                <p className="field-error" role="alert">
                  {fileError}
                </p>
              )}
              {previewUrl && (
                <div className="proof-preview">
                  <img src={previewUrl} alt="Ảnh biên lai đã chọn, xem trước khi gửi" />
                  <div className="proof-preview-info">
                    <span className="proof-file-name">{file.name}</span>
                    <span className="field-hint">{formatSize(file.size)}</span>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={clearFile} disabled={submitting}>
                      <X size={14} /> Bỏ ảnh này
                    </button>
                  </div>
                </div>
              )}
              {!previewUrl && (
                <p className="field-hint" style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                  <ImagePlus size={14} /> Không gửi ảnh thì chủ trọ sẽ đối chiếu theo tiền vào tài khoản.
                </p>
              )}
              <button type="submit" disabled={submitting} className="btn btn-primary" style={{ width: '100%', marginTop: '12px' }}>
                <Upload size={16} /> {submitting ? 'Đang gửi...' : 'Tôi Đã Chuyển Khoản & Gửi Bill'}
              </button>
            </form>
          )}

          {notice && (
            <div className={`notice-box ${noticeDone ? 'ok' : ''}`} role="status">
              {noticeDone ? (
                <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
              ) : invoice.status === 'PENDING_APPROVAL' ? (
                <Clock size={16} style={{ flexShrink: 0 }} />
              ) : (
                <Info size={16} style={{ flexShrink: 0 }} />
              )}
              <span>{notice}</span>
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
