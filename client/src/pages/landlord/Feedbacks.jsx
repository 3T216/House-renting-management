import React, { useState } from 'react';
import { MessageSquareWarning, MessageCircle } from 'lucide-react';
import api from '../../services/api';
import useLoad from '../../hooks/useLoad';
import { useToast } from '../../components/Toast';
import Modal from '../../components/Modal';
import StatusBadge, { STATUS_LABELS } from '../../components/StatusBadge';
import Loading from '../../components/Loading';
import ErrorState from '../../components/ErrorState';
import EmptyState from '../../components/EmptyState';
import Field from '../../components/people/Field';
import Callout from '../../components/people/Callout';
import useAction from '../../components/people/useAction';
import { formatDate, formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../utils/error';

export default function Feedbacks() {
  const toast = useToast();
  const { data, loading, error, reload } = useLoad(async () => {
    const res = await api.get('/feedbacks');
    return res.data;
  });
  const feedbacks = data || [];
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedFeedback, setSelectedFeedback] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [newStatus, setNewStatus] = useState('IN_PROGRESS');
  const [run, submitting] = useAction();
  const [formError, setFormError] = useState('');

  const openReplyModal = (fb) => {
    setSelectedFeedback(fb);
    // Ô trả lời để trống: câu trả lời cũ đã nằm trong lịch sử trao đổi, chép lại vào đây sẽ gửi trùng
    setReplyText('');
    setFormError('');
    setNewStatus(fb.status === 'PENDING' ? 'IN_PROGRESS' : fb.status);
  };

  // Dữ liệu cũ có lời phản hồi nhưng chưa có dòng trao đổi nào thì vẫn cho chủ trọ thấy
  const history = !selectedFeedback
    ? []
    : selectedFeedback.replies?.length > 0
      ? selectedFeedback.replies
      : selectedFeedback.landlordReply
        ? [{ id: 'cu', user: { role: 'LANDLORD' }, content: selectedFeedback.landlordReply, createdAt: null }]
        : [];

  const reply = replyText.trim();
  const nothingToSend = !reply && selectedFeedback && newStatus === selectedFeedback.status;

  const handleReplySubmit = (e) => {
    e.preventDefault();
    if (nothingToSend) return;
    setFormError('');
    run(async () => {
      try {
        // Chỉ đổi trạng thái thì không cần gửi lời phản hồi
        await api.put(`/feedbacks/${selectedFeedback.id}/reply`, {
          ...(reply && { landlordReply: reply }),
          status: newStatus,
        });
        setSelectedFeedback(null);
        toast.success(reply ? 'Đã gửi phản hồi cho người thuê.' : 'Đã cập nhật trạng thái phản ánh.');
        reload();
      } catch (err) {
        setFormError(getErrorMessage(err, 'Lỗi khi gửi phản hồi.'));
      }
    });
  };

  const categoryLabels = {
    REPAIR: { label: 'Sửa chữa hỏng hóc', color: '#dc2626', bg: '#fee2e2' },
    NOISE: { label: 'Tiếng ồn / An ninh', color: '#d97706', bg: '#fef3c7' },
    HYGIENE: { label: 'Vệ sinh chung', color: '#059669', bg: '#d1fae5' },
    BILLING: { label: 'Thắc mắc tiền trọ', color: '#2563eb', bg: '#dbeafe' },
    OTHER: { label: 'Khác', color: '#4b5563', bg: '#f3f4f6' },
  };

  const visibleFeedbacks = statusFilter === 'ALL' ? feedbacks : feedbacks.filter((fb) => fb.status === statusFilter);

  if (loading) return <Loading label="Đang tải phản ánh..." />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div>
        <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a' }}>Hộp Thư Phản Ánh & Sự Cố</h2>
        <p style={{ fontSize: '13px', color: '#64748b' }}>
          Tiếp nhận khiếu nại, yêu cầu sửa chữa điện nước, thiết bị từ người thuê phòng
        </p>
      </div>

      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }} role="group" aria-label="Lọc phản ánh theo trạng thái">
        {[
          { id: 'ALL', label: 'Tất cả' },
          ...Object.entries(STATUS_LABELS.feedback).map(([id, label]) => ({ id, label })),
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-pressed={statusFilter === tab.id}
            onClick={() => setStatusFilter(tab.id)}
            className={`btn btn-sm ${statusFilter === tab.id ? 'btn-primary' : 'btn-secondary'}`}
          >
            {tab.label} ({tab.id === 'ALL' ? feedbacks.length : feedbacks.filter((fb) => fb.status === tab.id).length})
          </button>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(360px, 100%), 1fr))', gap: '20px' }}>
        {visibleFeedbacks.length === 0 ? (
          <div className="card" style={{ gridColumn: '1 / -1' }}>
            <EmptyState
              icon={MessageSquareWarning}
              title={feedbacks.length === 0 ? 'Chưa có phản ánh nào' : 'Không có phản ánh ở trạng thái này'}
              message={feedbacks.length === 0 ? 'Phản ánh từ người thuê sẽ hiện ở đây.' : 'Chọn trạng thái khác để xem.'}
            />
          </div>
        ) : (
          visibleFeedbacks.map((fb) => {
            const cat = categoryLabels[fb.category] || categoryLabels.OTHER;

            return (
              <div key={fb.id} className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        padding: '3px 8px',
                        borderRadius: '6px',
                        background: cat.bg,
                        color: cat.color,
                        textTransform: 'uppercase',
                      }}
                    >
                      {cat.label}
                    </span>
                    <StatusBadge type="feedback" status={fb.status} />
                  </div>

                  <h3 style={{ fontSize: '16px', fontWeight: 700, color: '#0f172a', marginBottom: '6px' }}>
                    {fb.title}
                  </h3>

                  <p style={{ fontSize: '13px', color: '#475569', lineHeight: 1.5, marginBottom: '14px' }}>
                    {fb.content}
                  </p>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '12px', color: '#64748b', marginBottom: '12px' }}>
                    <strong>{fb.user?.fullName}</strong> • Phòng <strong>{fb.room?.roomCode}</strong>
                    <span>• {formatDate(fb.createdAt)}</span>
                  </div>

                  {(!fb.replies || fb.replies.length === 0) && fb.landlordReply && (
                    <div style={{ background: '#f8fafc', borderLeft: '3px solid #4f46e5', padding: '8px 12px', borderRadius: '4px', fontSize: '12px', marginTop: '10px' }}>
                      <strong style={{ color: '#4f46e5' }}>Phản hồi của bạn:</strong>
                      <p style={{ color: '#334155', marginTop: '2px' }}>{fb.landlordReply}</p>
                    </div>
                  )}

                  {fb.replies && fb.replies.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '10px' }}>
                      {fb.replies.map((rep) => {
                        const isLandlordReply = rep.user?.role === 'LANDLORD';
                        return (
                          <div
                            key={rep.id}
                            style={{
                              background: isLandlordReply ? '#eef2ff' : '#f8fafc',
                              borderLeft: `3px solid ${isLandlordReply ? '#4f46e5' : '#0ea5e9'}`,
                              padding: '8px 12px',
                              borderRadius: '4px',
                              fontSize: '12px',
                            }}
                          >
                            <strong style={{ color: isLandlordReply ? '#4f46e5' : '#0369a1' }}>
                              {isLandlordReply ? 'Bạn' : fb.user?.fullName || 'Khách thuê'}:
                            </strong>
                            <p style={{ color: '#334155', marginTop: '2px' }}>{rep.content}</p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '12px', marginTop: '12px' }}>
                  <button
                    type="button"
                    onClick={() => openReplyModal(fb)}
                    className="btn btn-primary btn-sm"
                    style={{ width: '100%' }}
                  >
                    <MessageCircle size={14} /> Phản hồi & Cập nhật tiến độ
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal Trả Lời Phản Ánh */}
      <Modal
        open={Boolean(selectedFeedback)}
        onClose={() => setSelectedFeedback(null)}
        dismissible={!submitting}
        title="Xử Lý Phản Ánh Sự Cố"
      >
        {selectedFeedback && (
          <>
            <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '8px', marginBottom: '16px', fontSize: '13px' }}>
              <div><strong>Phòng:</strong> {selectedFeedback.room?.roomCode} ({selectedFeedback.user?.fullName})</div>
              <div><strong>Vấn đề:</strong> {selectedFeedback.title}</div>
              <div style={{ marginTop: '4px', color: '#475569' }}>"{selectedFeedback.content}"</div>
              <div style={{ marginTop: '4px', color: '#64748b' }}>
                Trạng thái hiện tại: <StatusBadge type="feedback" status={selectedFeedback.status} />
              </div>
            </div>

            {history.length > 0 && (
              <div className="reply-history" aria-label="Các lần trao đổi trước">
                <strong>Đã trao đổi ({history.length})</strong>
                {history.map((rep) => (
                  <p key={rep.id}>
                    <span>
                      {rep.user?.role === 'LANDLORD' ? 'Bạn' : selectedFeedback.user?.fullName || 'Khách'}
                      {rep.createdAt ? `, ${formatDateTime(rep.createdAt)}` : ''}
                    </span>
                    {rep.content}
                  </p>
                ))}
              </div>
            )}

            <form onSubmit={handleReplySubmit}>
              {formError && (
                <Callout tone="danger" alert className="callout-spaced">
                  {formError}
                </Callout>
              )}

              <Field label="Trạng thái xử lý" required>
                <select value={newStatus} onChange={(e) => setNewStatus(e.target.value)} className="form-select">
                  <option value="PENDING">Chờ tiếp nhận</option>
                  <option value="IN_PROGRESS">Đang xử lý (đã tiếp nhận hoặc hẹn thợ)</option>
                  <option value="RESOLVED">Đã giải quyết xong</option>
                </select>
              </Field>

              <Field label="Nội dung phản hồi cho người thuê" hint="Không bắt buộc. Để trống nếu chỉ muốn đổi trạng thái.">
                <textarea
                  rows="3"
                  placeholder="VD: Đã báo thợ sửa vào 14h chiều nay / Đã thay thiết bị mới..."
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  className="form-textarea"
                  maxLength={2000}
                  data-autofocus
                />
              </Field>

              {nothingToSend && <p className="field-hint">Hãy nhập phản hồi hoặc chọn trạng thái khác.</p>}

              <div className="modal-footer">
                <button type="button" onClick={() => setSelectedFeedback(null)} className="btn btn-secondary" disabled={submitting}>
                  Hủy
                </button>
                <button type="submit" disabled={submitting || nothingToSend} className="btn btn-primary">
                  {submitting ? 'Đang gửi...' : reply ? 'Gửi phản hồi' : 'Cập nhật trạng thái'}
                </button>
              </div>
            </form>
          </>
        )}
      </Modal>
    </div>
  );
}
