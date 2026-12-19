import React, { useState } from 'react';
import { Plus, Receipt, CheckCircle, Eye } from 'lucide-react';
import api from '../../services/api';
import useLoad from '../../hooks/useLoad';
import { useToast } from '../../components/Toast';
import { useConfirm } from '../../components/ConfirmDialog';
import Modal from '../../components/Modal';
import StatusBadge from '../../components/StatusBadge';
import Loading from '../../components/Loading';
import ErrorState from '../../components/ErrorState';
import EmptyState from '../../components/EmptyState';
import VietQrModal from '../../components/VietQrModal';
import { formatMoney, formatDate, toInputDate, addMonthsToInputDate } from '../../utils/format';
import { getErrorMessage } from '../../utils/error';

const newFormData = () => {
  const today = new Date();
  return {
    roomId: '',
    month: today.getMonth() + 1,
    year: today.getFullYear(),
    otherCharge: 0,
    dueDate: addMonthsToInputDate(1, toInputDate(today)),
  };
};

export default function Invoices() {
  const toast = useToast();
  const confirm = useConfirm();
  const { data, loading, error, reload } = useLoad(async () => {
    const [invRes, roomRes] = await Promise.all([
      api.get('/invoices'),
      api.get('/rooms'),
    ]);
    return {
      invoices: invRes.data,
      rooms: roomRes.data.filter((r) => r.status === 'RENTED'),
    };
  });
  const invoices = data?.invoices || [];
  const rooms = data?.rooms || [];

  const [filterStatus, setFilterStatus] = useState('ALL');
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [viewProofModal, setViewProofModal] = useState(null);
  const [formData, setFormData] = useState(newFormData);

  const openGenerateModal = () => {
    setFormData(newFormData());
    setShowGenerateModal(true);
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    setGenerating(true);
    try {
      await api.post('/invoices/generate', formData);
      setShowGenerateModal(false);
      reload();
      toast.success('Phát hành hóa đơn thành công! Người thuê đã nhận được thông báo.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Lỗi khi tạo hóa đơn.'));
    } finally {
      setGenerating(false);
    }
  };

  const handleVerifyPayment = async (invoiceId) => {
    const ok = await confirm({
      title: 'Duyệt thanh toán',
      message: 'Xác nhận đã nhận tiền chuyển khoản cho hóa đơn này?',
      confirmText: 'Đã nhận tiền',
    });
    if (!ok) return;
    try {
      await api.put(`/invoices/${invoiceId}/verify-payment`, { paymentMethod: 'QR' });
      toast.success('Đã duyệt thanh toán.');
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Lỗi khi duyệt thanh toán.'));
    }
  };

  const openDetail = async (invoiceId) => {
    try {
      const res = await api.get(`/invoices/${invoiceId}`);
      setSelectedInvoice(res.data);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không mở được chi tiết hóa đơn.'));
    }
  };

  if (loading) return <Loading label="Đang tải hóa đơn..." />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  const filteredInvoices = invoices.filter((inv) => {
    if (filterStatus === 'ALL') return true;
    return inv.status === filterStatus;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a' }}>Quản Lý Hóa Đơn & Thu Tiền</h2>
          <p style={{ fontSize: '13px', color: '#64748b' }}>
            Theo dõi tình trạng thanh toán, duyệt bill chuyển khoản và sinh mã VietQR
          </p>
        </div>
        <button onClick={openGenerateModal} className="btn btn-primary">
          <Plus size={18} /> Phát Hành Hóa Đơn Mới
        </button>
      </div>

      {/* Tabs lọc */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        {[
          { id: 'ALL', label: 'Tất cả hóa đơn' },
          { id: 'PENDING_APPROVAL', label: '⏳ Chờ duyệt nộp tiền' },
          { id: 'UNPAID', label: 'Chưa thanh toán' },
          { id: 'PAID', label: 'Đã thanh toán' },
          { id: 'OVERDUE', label: 'Quá hạn' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setFilterStatus(tab.id)}
            className={`btn btn-sm ${filterStatus === tab.id ? 'btn-primary' : 'btn-secondary'}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Danh sách hóa đơn */}
      <div className="card" style={{ padding: 0 }}>
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Mã phòng</th>
                <th>Khách thuê</th>
                <th>Kỳ tháng</th>
                <th>Chi tiết phân rã</th>
                <th>Tổng thanh toán</th>
                <th>Trạng thái</th>
                <th>Hạn nộp</th>
                <th>Hành động</th>
              </tr>
            </thead>
            <tbody>
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan="8">
                    <EmptyState
                      compact
                      icon={Receipt}
                      title="Không tìm thấy hóa đơn"
                      message={
                        invoices.length === 0
                          ? 'Chưa có hóa đơn nào được phát hành.'
                          : 'Không có hóa đơn nào trong danh mục này.'
                      }
                    />
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => (
                  <tr key={inv.id}>
                    <td>
                      <strong style={{ fontSize: '15px', color: '#4f46e5' }}>{inv.room?.roomCode}</strong>
                    </td>
                    <td>
                      <strong>{inv.contract?.tenant?.fullName || '—'}</strong>
                      <div style={{ fontSize: '11px', color: '#64748b' }}>{inv.contract?.tenant?.phone}</div>
                    </td>
                    <td>
                      <strong>Tháng {inv.month}/{inv.year}</strong>
                    </td>
                    <td style={{ fontSize: '12px', color: '#475569' }}>
                      <div>Phòng: {formatMoney(inv.roomCharge)}</div>
                      <div>Điện: {formatMoney(inv.electricityCharge)} • Nước: {formatMoney(inv.waterCharge)}</div>
                    </td>
                    <td>
                      <strong style={{ fontSize: '16px', color: '#0f172a' }}>
                        {formatMoney(inv.totalAmount)}
                      </strong>
                    </td>
                    <td>
                      <StatusBadge type="invoice" status={inv.status} />
                    </td>
                    <td style={{ fontSize: '12px', color: '#64748b' }}>{formatDate(inv.dueDate)}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {/* Nút xem chi tiết & VietQR */}
                        <button
                          onClick={() => openDetail(inv.id)}
                          className="btn btn-outline btn-sm"
                          title="Xem chi tiết & mã VietQR"
                        >
                          <Eye size={14} /> Chi tiết
                        </button>

                        {/* Nút xem ảnh biên lai nếu có */}
                        {inv.paymentProofUrl && (
                          <button
                            onClick={() => setViewProofModal(inv.paymentProofUrl)}
                            className="btn btn-secondary btn-sm"
                            title="Xem ảnh chụp giao dịch ngân hàng"
                            style={{ color: '#0ea5e9' }}
                          >
                            Ảnh Bill
                          </button>
                        )}

                        {/* Nút duyệt bill */}
                        {inv.status === 'PENDING_APPROVAL' && (
                          <button
                            onClick={() => handleVerifyPayment(inv.id)}
                            className="btn btn-success btn-sm"
                            title="Duyệt hóa đơn này đã nộp đủ tiền"
                          >
                            <CheckCircle size={14} /> Duyệt nộp
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Phát Hành Hóa Đơn */}
      <Modal
        open={showGenerateModal}
        onClose={() => setShowGenerateModal(false)}
        dismissible={!generating}
        title="Phát Hành Hóa Đơn Tiền Nhà"
      >
        <form onSubmit={handleGenerate}>
          <div className="form-group">
            <label className="form-label">Chọn phòng đang thuê *</label>
            <select
              required
              value={formData.roomId}
              onChange={(e) => setFormData({ ...formData, roomId: e.target.value })}
              className="form-select"
            >
              <option value="">-- Chọn phòng --</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  Phòng {r.roomCode} (Tầng {r.floor})
                </option>
              ))}
            </select>
            <span style={{ fontSize: '11px', color: '#64748b', marginTop: '4px', display: 'block' }}>
              * Lưu ý: Cần ghi chỉ số điện nước của tháng này trước khi lập hóa đơn.
            </span>
          </div>

          <div className="form-grid-2">
            <div className="form-group">
              <label className="form-label">Tháng *</label>
              <select
                value={formData.month}
                onChange={(e) => setFormData({ ...formData, month: parseInt(e.target.value) })}
                className="form-select"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>Tháng {m}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Năm *</label>
              <input
                type="number"
                value={formData.year}
                onChange={(e) => setFormData({ ...formData, year: parseInt(e.target.value) })}
                className="form-input"
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="form-group">
              <label className="form-label">Phí phát sinh khác (nếu có)</label>
              <input
                type="number"
                value={formData.otherCharge}
                onChange={(e) => setFormData({ ...formData, otherCharge: e.target.value })}
                className="form-input"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Hạn chót thanh toán *</label>
              <input
                type="date"
                required
                value={formData.dueDate}
                onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                className="form-input"
              />
            </div>
          </div>

          <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '8px', fontSize: '12px', color: '#475569', marginBottom: '4px' }}>
            Đơn giá áp dụng: Điện 3.500đ/kWh • Nước 25.000đ/m³ • Internet 100.000đ • Rác 30.000đ. Hệ thống sẽ tự động nhân số tiêu thụ và cộng tiền phòng.
          </div>

          <div className="modal-footer">
            <button type="button" onClick={() => setShowGenerateModal(false)} className="btn btn-secondary" disabled={generating}>
              Hủy
            </button>
            <button type="submit" className="btn btn-primary" disabled={generating}>
              {generating ? 'Đang phát hành...' : 'Tính Toán & Phát Hành'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal xem chi tiết VietQR */}
      {selectedInvoice && (
        <VietQrModal
          invoice={selectedInvoice}
          onClose={() => setSelectedInvoice(null)}
          onPaymentSubmitted={reload}
        />
      )}

      {/* Modal xem ảnh bill */}
      <Modal
        open={Boolean(viewProofModal)}
        onClose={() => setViewProofModal(null)}
        maxWidth={520}
        title="Ảnh Chụp Ủy Nhiệm Chi / Biên Lai"
        footer={
          <button onClick={() => setViewProofModal(null)} className="btn btn-secondary" style={{ width: '100%' }}>
            Đóng lại
          </button>
        }
      >
        <img
          src={viewProofModal || ''}
          alt="Ảnh biên lai thanh toán"
          style={{ width: '100%', maxHeight: '450px', objectFit: 'contain', borderRadius: '8px', border: '1px solid #e2e8f0' }}
        />
      </Modal>
    </div>
  );
}
