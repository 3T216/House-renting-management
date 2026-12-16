import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Home, Receipt, QrCode, AlertCircle, CheckCircle2, Send, Clock, FileText, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import VietQrModal from '../../components/VietQrModal';

export default function TenantPortal({ section = 'room' }) {
  const { user } = useAuth();
  const [invoices, setInvoices] = useState([]);
  const [feedbacks, setFeedbacks] = useState([]);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [loading, setLoading] = useState(true);

  // Form gửi phản ánh
  const [fbTitle, setFbTitle] = useState('');
  const [fbContent, setFbContent] = useState('');
  const [fbCategory, setFbCategory] = useState('REPAIR');
  const [fbSubmitting, setFbSubmitting] = useState(false);
  const [fbSuccess, setFbSuccess] = useState(false);

  // Phản hồi trực tiếp trong lịch sử
  const [replyInputs, setReplyInputs] = useState({});
  const [replySubmittingId, setReplySubmittingId] = useState(null);

  const activeContract = user?.contracts?.[0];
  const room = activeContract?.room;

  const fetchData = async () => {
    try {
      const [invRes, fbRes] = await Promise.all([
        api.get('/invoices'),
        api.get('/feedbacks'),
      ]);
      setInvoices(invRes.data);
      setFeedbacks(fbRes.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleSendFeedback = async (e) => {
    e.preventDefault();
    if (!room) {
      alert('Bạn chưa được gán vào hợp đồng phòng nào.');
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
      setFbSuccess(true);
      setTimeout(() => setFbSuccess(false), 3000);
      fetchData();
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi khi gửi phản ánh.');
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
      await fetchData();
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi khi gửi phản hồi.');
    } finally {
      setReplySubmittingId(null);
    }
  };

  if (loading) {
    return <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>Đang nạp dữ liệu...</div>;
  }

  const unpaidCount = invoices.filter((inv) => inv.status === 'UNPAID' || inv.status === 'OVERDUE').length;
  const openFeedbackCount = feedbacks.filter((fb) => fb.status !== 'RESOLVED').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
      {/* Mục 1: Thông tin phòng tôi */}
      {section === 'room' && (
        <>
          <div
            style={{
              background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)',
              borderRadius: '16px',
              padding: '28px 32px',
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
              <div style={{ background: 'rgba(255, 255, 255, 0.1)', padding: '14px 20px', borderRadius: '12px', textAlign: 'right' }}>
                <span style={{ fontSize: '12px', color: '#cbd5e1' }}>Tiền phòng thỏa thuận:</span>
                <div style={{ fontSize: '22px', fontWeight: 800, color: '#38bdf8' }}>
                  {Number(activeContract?.monthlyRent).toLocaleString('vi-VN')} đ<span style={{ fontSize: '12px', color: '#cbd5e1' }}>/tháng</span>
                </div>
                <span style={{ fontSize: '11px', color: '#a5b4fc' }}>
                  Hợp đồng đến: {new Date(activeContract?.endDate).toLocaleDateString('vi-VN')}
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
                <span className="badge badge-paid">Đang hiệu lực</span>
              </div>
              <div className="grid-cols-4">
                <div>
                  <span style={{ fontSize: '12px', color: '#64748b' }}>Mã phòng</span>
                  <p style={{ fontWeight: 700, fontSize: '15px', marginTop: '4px' }}>{room?.roomCode}</p>
                </div>
                <div>
                  <span style={{ fontSize: '12px', color: '#64748b' }}>Ngày bắt đầu</span>
                  <p style={{ fontWeight: 700, fontSize: '15px', marginTop: '4px' }}>
                    {new Date(activeContract.startDate).toLocaleDateString('vi-VN')}
                  </p>
                </div>
                <div>
                  <span style={{ fontSize: '12px', color: '#64748b' }}>Ngày kết thúc</span>
                  <p style={{ fontWeight: 700, fontSize: '15px', marginTop: '4px' }}>
                    {new Date(activeContract.endDate).toLocaleDateString('vi-VN')}
                  </p>
                </div>
                <div>
                  <span style={{ fontSize: '12px', color: '#64748b' }}>Tiền cọc</span>
                  <p style={{ fontWeight: 700, fontSize: '15px', marginTop: '4px', color: '#4f46e5' }}>
                    {Number(activeContract.depositAmount || 0).toLocaleString('vi-VN')} đ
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
                  <td colSpan="7" style={{ textAlign: 'center', padding: '32px', color: '#94a3b8' }}>
                    Chưa có hóa đơn nào được phát hành cho bạn.
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => {
                  let badge = <span className="badge badge-unpaid">Chưa thanh toán</span>;
                  if (inv.status === 'PAID') {
                    badge = <span className="badge badge-paid">Đã thanh toán</span>;
                  } else if (inv.status === 'PENDING_APPROVAL') {
                    badge = <span className="badge badge-pending">Đã nộp bill, chờ duyệt</span>;
                  } else if (inv.status === 'OVERDUE') {
                    badge = <span className="badge badge-overdue">Quá hạn</span>;
                  }

                  const isPayable = inv.status === 'UNPAID' || inv.status === 'OVERDUE';

                  return (
                    <tr key={inv.id}>
                      <td><strong>Tháng {inv.month}/{inv.year}</strong></td>
                      <td>{Number(inv.roomCharge).toLocaleString('vi-VN')} đ</td>
                      <td style={{ fontSize: '12px', color: '#64748b' }}>
                        Điện: {Number(inv.electricityCharge).toLocaleString('vi-VN')} đ • Nước: {Number(inv.waterCharge).toLocaleString('vi-VN')} đ
                      </td>
                      <td>
                        <strong style={{ fontSize: '16px', color: '#4f46e5' }}>
                          {Number(inv.totalAmount).toLocaleString('vi-VN')} đ
                        </strong>
                      </td>
                      <td style={{ fontSize: '13px', color: '#64748b' }}>
                        {new Date(inv.dueDate).toLocaleDateString('vi-VN')}
                      </td>
                      <td>{badge}</td>
                      <td>
                        <button
                          onClick={async () => {
                            const res = await api.get(`/invoices/${inv.id}`);
                            setSelectedInvoice(res.data);
                          }}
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

          {fbSuccess && (
            <div style={{ background: '#d1fae5', color: '#065f46', padding: '10px 14px', borderRadius: '8px', fontSize: '13px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <CheckCircle2 size={16} /> Gửi phản ánh thành công! Chủ trọ đã nhận được thông báo.
            </div>
          )}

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
              <p style={{ color: '#94a3b8', fontSize: '13px', textAlign: 'center', padding: '30px' }}>
                Bạn chưa gửi yêu cầu nào.
              </p>
            ) : (
              feedbacks.map((fb) => {
                const hasReplies = Boolean(fb.landlordReply) || (fb.replies && fb.replies.length > 0);

                return (
                  <div key={fb.id} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '14px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '6px' }}>
                      <strong style={{ fontSize: '14px', color: '#0f172a' }}>{fb.title}</strong>
                      {fb.status === 'RESOLVED' ? (
                        <span className="badge badge-paid">Đã xử lý xong</span>
                      ) : fb.status === 'IN_PROGRESS' ? (
                        <span className="badge badge-pending">Đang sửa chữa</span>
                      ) : (
                        <span className="badge badge-unpaid">Chờ tiếp nhận</span>
                      )}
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
                                  {new Date(rep.createdAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}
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
                      Gửi lúc: {new Date(fb.createdAt).toLocaleDateString('vi-VN')}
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
          onPaymentSubmitted={fetchData}
        />
      )}
    </div>
  );
}
