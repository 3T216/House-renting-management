import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Home, Receipt, QrCode, AlertCircle, Send, Clock, FileText, ArrowRight, MessageSquareWarning } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import useLoad from '../../hooks/useLoad';
import { useToast } from '../../components/Toast';
import VietQrModal from '../../components/VietQrModal';
import StatusBadge from '../../components/StatusBadge';
import Loading from '../../components/Loading';
import ErrorState from '../../components/ErrorState';
import EmptyState from '../../components/EmptyState';
import { formatMoney, formatDate, formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../utils/error';

export default function TenantPortal({ section = 'room' }) {
  const { user } = useAuth();
  const toast = useToast();
  const { data, loading, error, reload } = useLoad(async () => {
    const [invRes, fbRes] = await Promise.all([
      api.get('/invoices'),
      api.get('/feedbacks'),
    ]);
    return { invoices: invRes.data, feedbacks: fbRes.data };
  });
  const invoices = data?.invoices || [];
  const feedbacks = data?.feedbacks || [];
  const [selectedInvoice, setSelectedInvoice] = useState(null);

  // Form gửi phản ánh
  const [fbTitle, setFbTitle] = useState('');
  const [fbContent, setFbContent] = useState('');
  const [fbCategory, setFbCategory] = useState('REPAIR');
  const [fbSubmitting, setFbSubmitting] = useState(false);

  // Phản hồi trực tiếp trong lịch sử
  const [replyInputs, setReplyInputs] = useState({});
  const [replySubmittingId, setReplySubmittingId] = useState(null);

  const activeContract = user?.contracts?.[0];
  const room = activeContract?.room;

  const openInvoice = async (invoiceId) => {
    try {
      const res = await api.get(`/invoices/${invoiceId}`);
      setSelectedInvoice(res.data);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không mở được hóa đơn.'));
    }
  };

  const handleSendFeedback = async (e) => {
    e.preventDefault();
    if (!room) {
      toast.warning('Bạn chưa được gán vào hợp đồng phòng nào.');
      return;
    }
    setFbSubmitting(true);
    try {
      await api.post('/feedbacks', {
        roomId: room.id,
        title: fbTitle,
        content: fbContent,
        category: fbCategory,
      });
      setFbTitle('');
      setFbContent('');
      toast.success('Gửi phản ánh thành công! Chủ trọ đã nhận được thông báo.');
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Lỗi khi gửi phản ánh.'));
    } finally {
      setFbSubmitting(false);
    }
  };

  const handleSendReply = async (feedbackId, e) => {
    e.preventDefault();
    const content = (replyInputs[feedbackId] || '').trim();
    if (!content) return;

    setReplySubmittingId(feedbackId);
    try {
      await api.post(`/feedbacks/${feedbackId}/messages`, { content });
      setReplyInputs((prev) => ({ ...prev, [feedbackId]: '' }));
      await reload();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Lỗi khi gửi phản hồi.'));
    } finally {
      setReplySubmittingId(null);
    }
  };

  if (loading) return <Loading label="Đang nạp dữ liệu..." />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  const unpaidCount = invoices.filter((inv) => inv.status === 'UNPAID' || inv.status === 'OVERDUE').length;
  const openFeedbackCount = feedbacks.filter((fb) => fb.status !== 'RESOLVED').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
      {/* Mục 1: Thông tin phòng tôi */}
      {section === 'room' && (
        <>
          <div
            className="hero-banner"
            style={{
              background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)',
              borderRadius: '16px',
              color: '#ffffff',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '20px',
              boxShadow: '0 10px 25px -5px rgba(49, 46, 129, 0.4)',
            }}
          >
            <div>
              <span style={{ fontSize: '13px', background: 'rgba(255,255,255,0.15)', padding: '4px 10px', borderRadius: '20px', fontWeight: 600 }}>
                Cổng Dành Cho Người Thuê
              </span>
              <h2 style={{ fontSize: '26px', fontWeight: 800, marginTop: '8px' }}>
                Xin chào, {user?.fullName}!
              </h2>
              <p style={{ color: '#c7d2fe', fontSize: '14px', marginTop: '4px' }}>
                {room ? (
                  <>Bạn đang thuê <strong>Phòng {room.roomCode}</strong> (Tầng {room.floor} - {room.area} m²)</>
                ) : (
                  'Bạn chưa có hợp đồng thuê phòng nào đang hoạt động.'
                )}
              </p>
            </div>

            {room && (
              <div className="hero-banner-side" style={{ background: 'rgba(255, 255, 255, 0.1)', padding: '14px 20px', borderRadius: '12px' }}>
                <span style={{ fontSize: '12px', color: '#cbd5e1' }}>Tiền phòng thỏa thuận:</span>
                <div style={{ fontSize: '22px', fontWeight: 800, color: '#38bdf8' }}>
                  {formatMoney(activeContract?.monthlyRent)}<span style={{ fontSize: '12px', color: '#cbd5e1' }}>/tháng</span>
                </div>
                <span style={{ fontSize: '11px', color: '#a5b4fc' }}>
                  Hợp đồng đến: {formatDate(activeContract?.endDate)}
                </span>
              </div>
            )}
          </div>

          {/* Tóm tắt nhanh & Chi tiết hợp đồng */}
          <div className="grid-cols-3">
            <div className="stat-card">
              <div>
                <p className="stat-label">Phòng đang thuê</p>
                <p className="stat-value">{room ? room.roomCode : 'Chưa có'}</p>
                <p style={{ fontSize: '12px', color: '#64748b', marginTop: '6px' }}>
                  {room ? `Tầng ${room.floor} • ${room.area} m² • Tối đa ${room.maxOccupants || 2} người` : 'Liên hệ chủ trọ để gán hợp đồng'}
                </p>
              </div>
              <div className="stat-icon" style={{ background: '#eef2ff', color: '#4f46e5' }}>
                <Home size={22} />
              </div>
            </div>

            <div className="stat-card">
              <div>
                <p className="stat-label">Hóa đơn cần thanh toán</p>
                <p className="stat-value" style={{ color: unpaidCount > 0 ? '#ef4444' : '#10b981' }}>
                  {unpaidCount}
                </p>
                <Link
                  to="/tenant/invoices"
                  style={{ fontSize: '12px', color: '#4f46e5', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px', marginTop: '6px' }}
                >
                  Xem hóa đơn & nộp tiền <ArrowRight size={13} />
                </Link>
              </div>
              <div className="stat-icon" style={{ background: '#fef3c7', color: '#d97706' }}>
                <Receipt size={22} />
              </div>
            </div>

            <div className="stat-card">
              <div>
                <p className="stat-label">Phản ánh đang xử lý</p>
                <p className="stat-value">{openFeedbackCount}</p>
                <Link
                  to="/tenant/feedbacks"
                  style={{ fontSize: '12px', color: '#4f46e5', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px', marginTop: '6px' }}
                >
                  Gửi phản ánh sự cố <ArrowRight size={13} />
                </Link>
              </div>
              <div className="stat-icon" style={{ background: '#e0f2fe', color: '#0284c7' }}>
                <AlertCircle size={22} />
              </div>
            </div>
          </div>

          {activeContract && (
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">
                  <FileText size={20} color="#4f46e5" /> Thông Tin Hợp Đồng Thuê Phòng
                </h2>
                <StatusBadge type="contract" status={activeContract.status || 'ACTIVE'} />
              </div>
              <div className="grid-cols-4">
                <div>
                  <span style={{ fontSize: '12px', color: '#64748b' }}>Mã phòng</span>
                  <p style={{ fontWeight: 700, fontSize: '15px', marginTop: '4px' }}>{room?.roomCode}</p>
                </div>
                <div>
                  <span style={{ fontSize: '12px', color: '#64748b' }}>Ngày bắt đầu</span>
                  <p style={{ fontWeight: 700, fontSize: '15px', marginTop: '4px' }}>
                    {formatDate(activeContract.startDate)}
                  </p>
                </div>
                <div>
                  <span style={{ fontSize: '12px', color: '#64748b' }}>Ngày kết thúc</span>
                  <p style={{ fontWeight: 700, fontSize: '15px', marginTop: '4px' }}>
                    {formatDate(activeContract.endDate)}
                  </p>
                </div>
                <div>
                  <span style={{ fontSize: '12px', color: '#64748b' }}>Tiền cọc</span>
                  <p style={{ fontWeight: 700, fontSize: '15px', marginTop: '4px', color: '#4f46e5' }}>
                    {formatMoney(activeContract.depositAmount || 0)}
                  </p>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Mục 2: Hóa đơn & Nộp tiền */}
      {section === 'invoices' && (
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Receipt size={20} color="#4f46e5" /> Hóa Đơn Tiền Nhà Của Bạn
          </h2>
          <span style={{ fontSize: '13px', color: '#64748b' }}>Hỗ trợ thanh toán nhanh quét mã VietQR</span>
        </div>

        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Kỳ tháng</th>
                <th>Tiền phòng</th>
                <th>Điện / Nước / Dịch vụ</th>
                <th>Tổng thanh toán</th>
                <th>Hạn chót</th>
                <th>Trạng thái</th>
                <th>Hành động</th>
              </tr>
            </thead>
            <tbody>
              {invoices.length === 0 ? (
                <tr>
                  <td colSpan="7">
                    <EmptyState
                      compact
                      icon={Receipt}
                      title="Chưa có hóa đơn"
                      message="Hóa đơn sẽ hiện ở đây khi chủ trọ phát hành."
                    />
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => {
                  const isPayable = inv.status === 'UNPAID' || inv.status === 'OVERDUE';

                  return (
                    <tr key={inv.id}>
                      <td><strong>Tháng {inv.month}/{inv.year}</strong></td>
                      <td>{formatMoney(inv.roomCharge)}</td>
                      <td style={{ fontSize: '12px', color: '#64748b' }}>
                        Điện: {formatMoney(inv.electricityCharge)} • Nước: {formatMoney(inv.waterCharge)}
                      </td>
                      <td>
                        <strong style={{ fontSize: '16px', color: '#4f46e5' }}>
                          {formatMoney(inv.totalAmount)}
                        </strong>
                      </td>
                      <td style={{ fontSize: '13px', color: '#64748b' }}>{formatDate(inv.dueDate)}</td>
                      <td><StatusBadge type="invoice" status={inv.status} /></td>
                      <td>
                        <button
                          onClick={() => openInvoice(inv.id)}
                          className={`btn btn-sm ${isPayable ? 'btn-primary' : 'btn-outline'}`}
                          style={{ fontSize: '12px' }}
                        >
                          <QrCode size={14} /> {isPayable ? 'Thanh Toán VietQR' : 'Xem Phiếu Thu'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* Mục 3: Gửi phản ánh / Báo hỏng thiết bị */}
      {section === 'feedbacks' && (
      <div className="grid-cols-2">
        {/* Cột 1: Form báo sự cố */}
        <div className="card">
          <h2 className="card-title" style={{ marginBottom: '16px' }}>
            <AlertCircle size={20} color="#f59e0b" /> Báo Cáo Sự Cố & Hỏng Hóc
          </h2>

          <form onSubmit={handleSendFeedback}>
            <div className="form-group">
              <label className="form-label">Loại sự cố / Vấn đề *</label>
              <select
                value={fbCategory}
                onChange={(e) => setFbCategory(e.target.value)}
                className="form-select"
              >
                <option value="REPAIR">Hỏng hóc thiết bị (Điện, Nước, Điều hòa, Bóng đèn)</option>
                <option value="NOISE">Phản ánh tiếng ồn / An ninh</option>
                <option value="HYGIENE">Vệ sinh hành lang / Nhà rác</option>
                <option value="BILLING">Thắc mắc về hóa đơn tiền trọ</option>
                <option value="OTHER">Vấn đề khác</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Tiêu đề ngắn gọn *</label>
              <input
                type="text"
                required
                placeholder="VD: Hỏng vòi sen nhà tắm..."
                value={fbTitle}
                onChange={(e) => setFbTitle(e.target.value)}
                className="form-input"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Chi tiết sự cố *</label>
              <textarea
                rows="3"
                required
                placeholder="Mô tả cụ thể để chủ trọ chuẩn bị dụng cụ hoặc hẹn thợ sửa..."
                value={fbContent}
                onChange={(e) => setFbContent(e.target.value)}
                className="form-textarea"
              />
            </div>

            <button type="submit" disabled={fbSubmitting} className="btn btn-primary" style={{ width: '100%' }}>
              <Send size={16} /> {fbSubmitting ? 'Đang gửi...' : 'Gửi Cho Chủ Trọ'}
            </button>
          </form>
        </div>

        {/* Cột 2: Tiến độ xử lý phản ánh của bạn */}
        <div className="card">
          <h2 className="card-title" style={{ marginBottom: '16px' }}>
            <Clock size={20} color="#0ea5e9" /> Lịch Sử Yêu Cầu Của Bạn
          </h2>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '520px', overflowY: 'auto' }}>
            {feedbacks.length === 0 ? (
              <EmptyState compact icon={MessageSquareWarning} title="Bạn chưa gửi yêu cầu nào" />
            ) : (
              feedbacks.map((fb) => {
                const hasReplies = Boolean(fb.landlordReply) || (fb.replies && fb.replies.length > 0);

                return (
                  <div key={fb.id} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '14px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '6px' }}>
                      <strong style={{ fontSize: '14px', color: '#0f172a' }}>{fb.title}</strong>
                      <StatusBadge type="feedback" status={fb.status} />
                    </div>
                    <p style={{ fontSize: '13px', color: '#475569', marginBottom: '8px' }}>{fb.content}</p>

                    {/* Hiển thị phản hồi cũ (dữ liệu seed chưa có trong bảng replies) */}
                    {(!fb.replies || fb.replies.length === 0) && fb.landlordReply && (
                      <div style={{ background: '#eef2ff', padding: '8px 12px', borderRadius: '6px', fontSize: '12px', borderLeft: '3px solid #4f46e5', marginBottom: '8px' }}>
                        <strong style={{ color: '#4338ca' }}>Chủ trọ phản hồi:</strong>
                        <p style={{ color: '#1e1b4b', marginTop: '2px' }}>{fb.landlordReply}</p>
                      </div>
                    )}

                    {/* Luồng trao đổi trực tiếp */}
                    {fb.replies && fb.replies.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '10px' }}>
                        {fb.replies.map((rep) => {
                          const isLandlordReply = rep.user?.role === 'LANDLORD';
                          return (
                            <div
                              key={rep.id}
                              style={{
                                background: isLandlordReply ? '#eef2ff' : '#ffffff',
                                padding: '8px 12px',
                                borderRadius: '8px',
                                fontSize: '12px',
                                border: isLandlordReply ? '1px solid #c7d2fe' : '1px solid #e2e8f0',
                                borderLeft: `3px solid ${isLandlordReply ? '#4f46e5' : '#0ea5e9'}`,
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
                                <strong style={{ color: isLandlordReply ? '#4338ca' : '#0369a1' }}>
                                  {isLandlordReply ? 'Chủ trọ' : 'Bạn'}
                                </strong>
                                <span style={{ fontSize: '10px', color: '#94a3b8' }}>
                                  {formatDateTime(rep.createdAt)}
                                </span>
                              </div>
                              <p style={{ color: '#1e293b' }}>{rep.content}</p>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Form phản hồi trực tiếp khi đã có phản hồi */}
                    {hasReplies && (
                      <form
                        onSubmit={(e) => handleSendReply(fb.id, e)}
                        style={{ display: 'flex', gap: '8px', marginTop: '8px' }}
                      >
                        <input
                          type="text"
                          className="form-input"
                          style={{ padding: '7px 11px', fontSize: '12px' }}
                          placeholder="Phản hồi trực tiếp lại cho chủ trọ..."
                          value={replyInputs[fb.id] || ''}
                          onChange={(e) =>
                            setReplyInputs((prev) => ({ ...prev, [fb.id]: e.target.value }))
                          }
                        />
                        <button
                          type="submit"
                          disabled={replySubmittingId === fb.id || !(replyInputs[fb.id] || '').trim()}
                          className="btn btn-primary btn-sm"
                          style={{ whiteSpace: 'nowrap', fontSize: '12px' }}
                        >
                          <Send size={13} />
                          {replySubmittingId === fb.id ? 'Đang gửi' : 'Gửi'}
                        </button>
                      </form>
                    )}

                    <span style={{ fontSize: '11px', color: '#94a3b8', display: 'block', marginTop: '8px' }}>
                      Gửi lúc: {formatDate(fb.createdAt)}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
      )}

      {/* Modal VietQR */}
      {selectedInvoice && (
        <VietQrModal
          invoice={selectedInvoice}
          onClose={() => setSelectedInvoice(null)}
          onPaymentSubmitted={reload}
        />
      )}
    </div>
  );
}
