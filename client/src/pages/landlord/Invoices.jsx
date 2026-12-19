import React, { useState } from 'react';
import { Plus, Receipt, Eye, Layers } from 'lucide-react';
import api from '../../services/api';
import useLoad from '../../hooks/useLoad';
import StatusBadge, { STATUS_LABELS } from '../../components/StatusBadge';
import Loading from '../../components/Loading';
import ErrorState from '../../components/ErrorState';
import EmptyState from '../../components/EmptyState';
import PeriodPicker from '../../components/money/PeriodPicker';
import GenerateInvoiceModal from '../../components/money/GenerateInvoiceModal';
import BulkInvoiceModal from '../../components/money/BulkInvoiceModal';
import InvoiceDetailModal from '../../components/money/InvoiceDetailModal';
import { formatMoney, formatDate } from '../../utils/format';

// Hóa đơn của cả khu. Bảng chỉ giữ một nút chính cho mỗi dòng; mọi thao tác khác
// (duyệt, từ chối, thu tiền mặt, sửa, hủy, tải PDF) nằm trong hộp chi tiết.

const TABS = ['ALL', 'PENDING_APPROVAL', 'UNPAID', 'OVERDUE', 'PAID', 'CANCELLED'];
const tabLabel = (id) => (id === 'ALL' ? 'Tất cả' : STATUS_LABELS.invoice[id]);

export default function Invoices() {
  const [filter, setFilter] = useState({ month: '', year: '' });
  const [status, setStatus] = useState('ALL');
  const [selectedId, setSelectedId] = useState(null);
  const [generateForm, setGenerateForm] = useState(null); // null = đóng; {} hoặc { roomId, month, year } = mở
  const [showBulk, setShowBulk] = useState(false);

  const { data, loading, error, reload } = useLoad(async () => {
    const params = {};
    if (filter.month) params.month = filter.month;
    if (filter.year) params.year = filter.year;
    const [invRes, roomRes] = await Promise.all([api.get('/invoices', { params }), api.get('/rooms')]);
    return {
      invoices: invRes.data,
      // Chỉ phòng đang có người ở mới lập được hóa đơn
      rooms: roomRes.data
        .filter((r) => r.contracts?.length > 0)
        .map((r) => ({ id: r.id, roomCode: r.roomCode, floor: r.floor, monthlyRent: r.contracts[0].monthlyRent })),
    };
  }, [filter.month, filter.year]);

  if (loading) return <Loading label="Đang tải hóa đơn..." />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  const invoices = data.invoices;
  const counts = Object.fromEntries(TABS.map((t) => [t, t === 'ALL' ? invoices.length : invoices.filter((i) => i.status === t).length]));
  const shown = status === 'ALL' ? invoices : invoices.filter((i) => i.status === status);
  const shownTotal = shown.filter((i) => i.status !== 'CANCELLED').reduce((sum, i) => sum + i.totalAmount, 0);

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <h2 className="page-title">Hóa Đơn & Thu Tiền</h2>
          <p className="page-sub">Lập hóa đơn, duyệt bill chuyển khoản, thu tiền mặt.</p>
        </div>
        <div className="page-actions">
          <button type="button" onClick={() => setShowBulk(true)} className="btn btn-secondary">
            <Layers size={18} /> Lập hàng loạt cả khu
          </button>
          <button type="button" onClick={() => setGenerateForm({})} className="btn btn-primary">
            <Plus size={18} /> Lập hóa đơn một phòng
          </button>
        </div>
      </div>

      <div className="filter-bar">
        <PeriodPicker
          month={filter.month}
          year={filter.year}
          onChange={setFilter}
          allowAllMonths
          allowAllYears
          idPrefix="inv-filter"
        />
      </div>

      <div className="tab-row" role="group" aria-label="Lọc theo trạng thái">
        {TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatus(tab)}
            aria-pressed={status === tab}
            className={`btn btn-sm ${status === tab ? 'btn-primary' : 'btn-secondary'}`}
          >
            {tabLabel(tab)} ({counts[tab]})
          </button>
        ))}
      </div>

      <div className="card" style={{ padding: 0 }}>
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Phòng / Khách</th>
                <th>Kỳ</th>
                <th>Tổng tiền</th>
                <th>Trạng thái</th>
                <th className="col-hide-sm">Hạn nộp</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 ? (
                <tr>
                  <td colSpan="6">
                    <EmptyState
                      compact
                      icon={Receipt}
                      title="Không có hóa đơn nào"
                      message={
                        invoices.length === 0
                          ? 'Chưa có hóa đơn trong kỳ đang chọn. Bấm "Lập hàng loạt cả khu" để bắt đầu.'
                          : 'Không có hóa đơn nào ở trạng thái này.'
                      }
                    />
                  </td>
                </tr>
              ) : (
                shown.map((inv) => (
                  <tr key={inv.id} className={inv.status === 'CANCELLED' ? 'row-muted' : ''}>
                    <td>
                      <strong className="room-code">{inv.room?.roomCode}</strong>
                      <div className="cell-sub">{inv.contract?.tenant?.fullName || '—'}</div>
                    </td>
                    <td className="nowrap">
                      <strong>
                        {inv.month}/{inv.year}
                      </strong>
                    </td>
                    <td className="nowrap">
                      <strong>{formatMoney(inv.totalAmount)}</strong>
                    </td>
                    <td>
                      <StatusBadge type="invoice" status={inv.status} />
                    </td>
                    <td className="col-hide-sm cell-sub nowrap">{formatDate(inv.dueDate)}</td>
                    <td>
                      <button
                        type="button"
                        onClick={() => setSelectedId(inv.id)}
                        className={`btn btn-sm ${inv.status === 'PENDING_APPROVAL' ? 'btn-success' : 'btn-outline'}`}
                        aria-label={`${inv.status === 'PENDING_APPROVAL' ? 'Xem bill và duyệt' : 'Chi tiết'} hóa đơn phòng ${inv.room?.roomCode} tháng ${inv.month}/${inv.year}`}
                      >
                        <Eye size={14} /> {inv.status === 'PENDING_APPROVAL' ? 'Xem bill & duyệt' : 'Chi tiết'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      <p className="field-hint">
        {shown.length} hóa đơn, tổng {formatMoney(shownTotal)} (không tính hóa đơn đã hủy).
      </p>

      {selectedId && (
        <InvoiceDetailModal
          invoiceId={selectedId}
          onClose={() => setSelectedId(null)}
          onChanged={reload}
          onRegenerate={(inv) => {
            setSelectedId(null);
            setGenerateForm({ roomId: inv.roomId, month: inv.month, year: inv.year });
          }}
        />
      )}

      {generateForm && (
        <GenerateInvoiceModal
          rooms={data.rooms}
          initial={generateForm}
          onClose={() => setGenerateForm(null)}
          onCreated={reload}
        />
      )}

      {showBulk && <BulkInvoiceModal onClose={() => setShowBulk(false)} onDone={reload} />}
    </div>
  );
}
