import React, { useEffect, useRef, useState } from 'react';
import { Copy, Check, Upload, CheckCircle2, Clock, Info } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from './Toast';
import Modal from './Modal';
import StatusBadge from './StatusBadge';
import { formatMoney } from '../utils/format';
import { getErrorMessage } from '../utils/error';
import api from '../services/api';

// Chỉ khách thuê, và chỉ khi hóa đơn còn phải trả, mới có form nộp bill.
const PAYABLE_STATUSES = ['UNPAID', 'OVERDUE'];

export default function VietQrModal({ invoice, onClose, onPaymentSubmitted }) {
  const { isLandlord } = useAuth();
  const toast = useToast();
  const [copiedField, setCopiedField] = useState(null);
  const [proofUrl, setProofUrl] = useState(invoice?.paymentProofUrl || '');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const closeTimer = useRef(null);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  if (!invoice) return null;

  const canSubmit = !isLandlord && PAYABLE_STATUSES.includes(invoice.status);

  const copyToClipboard = async (text, fieldName) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(fieldName);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      toast.error('Không sao chép được, hãy bôi đen và chép thủ công.');
    }
  };

  const handleSubmitProof = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      // Không dán link thì không gửi biên lai nào, chủ trọ sẽ đối chiếu theo tiền vào tài khoản.
      await api.post(`/invoices/${invoice.id}/submit-payment`, {
        paymentProofUrl: proofUrl.trim() || undefined,
        paymentMethod: 'QR',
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

  const bankName = 'MB Bank (Ngân Hàng Quân Đội)';
  const accountNo = invoice.paymentInfo?.accountNo || '0388889999';
  const accountName = invoice.paymentInfo?.accountName || 'NGUYEN VAN CHU TRO';
  const transferContent = invoice.paymentInfo?.transferContent || `${invoice.room?.roomCode} T${invoice.month}_${invoice.year}`;
  const qrUrl = invoice.paymentInfo?.vietQrUrl || `https://img.vietqr.io/image/MB-0388889999-compact2.png?amount=${Math.round(invoice.totalAmount)}&addInfo=${encodeURIComponent(transferContent)}&accountName=${encodeURIComponent(accountName)}`;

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
      maxWidth={680}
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
        <div className="split-2">
          {/* Cột 1: Mã VietQR */}
          <div style={{ textAlign: 'center', background: '#f8fafc', padding: '16px', borderRadius: '12px', border: '1px solid #e2e8f0', alignSelf: 'start' }}>
            <p style={{ fontSize: '12px', fontWeight: 700, color: '#475569', marginBottom: '8px', textTransform: 'uppercase' }}>
              Quét mã qua ứng dụng ngân hàng
            </p>
            <img
              src={qrUrl}
              alt="VietQR Transfer"
              style={{ width: '100%', maxWidth: '240px', borderRadius: '8px', boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }}
            />
            <p style={{ fontSize: '11px', color: '#94a3b8', marginTop: '8px' }}>
              Chuẩn Napas247 - Tự động điền đúng số tiền & nội dung
            </p>
          </div>

          {/* Cột 2: Thông tin chuyển khoản & Bảng giá */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', minWidth: 0 }}>
            <div style={{ background: '#eef2ff', padding: '12px', borderRadius: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '12px', color: '#4338ca', fontWeight: 600 }}>TỔNG TIỀN CẦN THANH TOÁN</span>
                <StatusBadge type="invoice" status={invoice.status} />
              </div>
              <p style={{ fontSize: '24px', fontWeight: 800, color: '#4f46e5' }}>
                {formatMoney(invoice.totalAmount)}
              </p>
            </div>

            {/* Thông tin STK */}
            <div style={{ fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span style={{ color: '#64748b' }}>Ngân hàng:</span>
                <strong style={{ textAlign: 'right' }}>{bankName}</strong>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span style={{ color: '#64748b' }}>Số tài khoản:</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <code style={{ background: '#f1f5f9', padding: '2px 6px', borderRadius: '4px', fontWeight: 700 }}>
                    {accountNo}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(accountNo, 'acc')}
                    className="icon-btn"
                    style={{ color: '#6366f1' }}
                    aria-label="Sao chép số tài khoản"
                  >
                    {copiedField === 'acc' ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span style={{ color: '#64748b' }}>Chủ tài khoản:</span>
                <strong style={{ textAlign: 'right' }}>{accountName}</strong>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span style={{ color: '#64748b' }}>Nội dung CK:</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                  <code style={{ background: '#fef3c7', padding: '2px 6px', borderRadius: '4px', fontWeight: 700, color: '#92400e', overflowWrap: 'anywhere' }}>
                    {transferContent}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(transferContent, 'content')}
                    className="icon-btn"
                    style={{ color: '#6366f1' }}
                    aria-label="Sao chép nội dung chuyển khoản"
                  >
                    {copiedField === 'content' ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
                  </button>
                </div>
              </div>
            </div>

            {/* Form gửi ảnh minh chứng: chỉ khách thuê và chỉ khi hóa đơn còn phải trả */}
            {canSubmit && (
              <form onSubmit={handleSubmitProof} style={{ marginTop: '8px', borderTop: '1px solid #f1f5f9', paddingTop: '12px' }}>
                <label className="form-label" style={{ fontSize: '12px' }} htmlFor="proof-url">
                  Link ảnh biên lai / Ủy nhiệm chi (Tùy chọn):
                </label>
                <div style={{ marginBottom: '12px' }}>
                  <input
                    id="proof-url"
                    type="url"
                    placeholder="https://..."
                    value={proofUrl}
                    onChange={(e) => setProofUrl(e.target.value)}
                    className="form-input"
                    style={{ fontSize: '12px', padding: '8px 10px' }}
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn btn-primary"
                  style={{ width: '100%', fontSize: '13px' }}
                >
                  <Upload size={16} /> {submitting ? 'Đang gửi...' : 'Tôi Đã Chuyển Khoản & Gửi Bill'}
                </button>
              </form>
            )}

            {notice && (
              <div
                style={{
                  marginTop: '8px',
                  display: 'flex',
                  gap: '8px',
                  alignItems: 'flex-start',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  fontSize: '12px',
                  background: noticeDone ? '#d1fae5' : '#f1f5f9',
                  color: noticeDone ? '#065f46' : '#475569',
                }}
              >
                {noticeDone ? <CheckCircle2 size={16} style={{ flexShrink: 0 }} /> : invoice.status === 'PENDING_APPROVAL' ? <Clock size={16} style={{ flexShrink: 0 }} /> : <Info size={16} style={{ flexShrink: 0 }} />}
                <span>{notice}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
