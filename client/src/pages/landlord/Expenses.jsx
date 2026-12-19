import React, { useState } from 'react';
import { Plus, Wallet, Pencil, Trash2 } from 'lucide-react';
import api from '../../services/api';
import useLoad from '../../hooks/useLoad';
import { useToast } from '../../components/Toast';
import { useConfirm } from '../../components/ConfirmDialog';
import Loading from '../../components/Loading';
import ErrorState from '../../components/ErrorState';
import EmptyState from '../../components/EmptyState';
import PeriodPicker from '../../components/money/PeriodPicker';
import ExpenseModal from '../../components/money/ExpenseModal';
import { currentPeriod } from '../../components/money/period';
import { EXPENSE_CATEGORIES, EXPENSE_LABELS } from '../../components/money/expenseLabels';
import { formatMoney, formatDate } from '../../utils/format';
import { getErrorMessage } from '../../utils/error';

// Chi phí vận hành (sửa chữa, điện nước chung, lương, thuế...). Tổng chi trừ vào lợi nhuận ở trang Tổng quan.

export default function Expenses() {
  const toast = useToast();
  const confirm = useConfirm();
  const [period, setPeriod] = useState(currentPeriod);
  const [category, setCategory] = useState('');
  const [editing, setEditing] = useState(null); // null = đóng, {} = thêm mới, khoản chi = sửa
  const [deletingId, setDeletingId] = useState(null);

  const { data, loading, error, reload } = useLoad(async () => {
    const params = {};
    if (period.month) params.month = period.month;
    if (period.year) params.year = period.year;
    if (category) params.category = category;
    const [expRes, roomRes] = await Promise.all([api.get('/expenses', { params }), api.get('/rooms')]);
    return { expenses: expRes.data, rooms: roomRes.data.map((r) => ({ id: r.id, roomCode: r.roomCode })) };
  }, [period.month, period.year, category]);

  if (loading) return <Loading label="Đang tải chi phí..." />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  const { expenses, rooms } = data;
  const total = expenses.reduce((sum, e) => sum + e.amount, 0);
  const periodText = period.month ? `tháng ${period.month}/${period.year}` : `năm ${period.year}`;

  const handleDelete = async (expense) => {
    const ok = await confirm({
      title: 'Xóa khoản chi',
      message: `Xóa khoản chi "${expense.title}" (${formatMoney(expense.amount)})? Lợi nhuận sẽ được tính lại.`,
      confirmText: 'Xóa khoản chi',
      danger: true,
    });
    if (!ok) return;
    setDeletingId(expense.id);
    try {
      const res = await api.delete(`/expenses/${expense.id}`);
      toast.success(res.data.message || 'Đã xóa khoản chi.');
      await reload();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không xóa được khoản chi.'));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <h2 className="page-title">Chi Phí Vận Hành</h2>
          <p className="page-sub">Ghi các khoản chi để tính lợi nhuận thật của khu trọ.</p>
        </div>
        <div className="page-actions">
          <button type="button" onClick={() => setEditing({})} className="btn btn-primary">
            <Plus size={18} /> Thêm khoản chi
          </button>
        </div>
      </div>

      <div className="filter-bar">
        <PeriodPicker month={period.month} year={period.year} onChange={setPeriod} allowAllMonths idPrefix="exp-filter" />
        <div className="period-field" style={{ minWidth: 180 }}>
          <label className="form-label" htmlFor="exp-filter-category">Loại chi phí</label>
          <select id="exp-filter-category" className="form-select" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Tất cả loại</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="stat-card total-card">
        <div>
          <span className="stat-label">Tổng chi {periodText}</span>
          <div className="stat-value" style={{ color: '#ef4444' }}>{formatMoney(total)}</div>
          <p className="field-hint">{expenses.length} khoản chi{category ? ` loại "${EXPENSE_LABELS[category]}"` : ''}</p>
        </div>
      </div>

      <div className="card" style={{ padding: 0 }}>
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Ngày chi</th>
                <th>Nội dung</th>
                <th>Số tiền</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {expenses.length === 0 ? (
                <tr>
                  <td colSpan="4">
                    <EmptyState
                      compact
                      icon={Wallet}
                      title="Chưa có khoản chi nào"
                      message={`Không có khoản chi nào trong ${periodText}. Bấm "Thêm khoản chi" để ghi.`}
                    />
                  </td>
                </tr>
              ) : (
                expenses.map((e) => (
                  <tr key={e.id}>
                    <td className="nowrap">{formatDate(e.spentAt)}</td>
                    <td>
                      <strong>{e.title}</strong>
                      <div className="cell-sub">
                        {EXPENSE_LABELS[e.category] || e.category}
                        {e.room ? ` · Phòng ${e.room.roomCode}` : ''}
                      </div>
                      {e.note && <div className="cell-sub">{e.note}</div>}
                    </td>
                    <td className="nowrap">
                      <strong>{formatMoney(e.amount)}</strong>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => setEditing(e)}
                          disabled={deletingId === e.id}
                          aria-label={`Sửa khoản chi ${e.title}`}
                        >
                          <Pencil size={14} /> Sửa
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-danger-outline btn-sm"
                          onClick={() => handleDelete(e)}
                          disabled={deletingId === e.id}
                          aria-label={`Xóa khoản chi ${e.title}`}
                        >
                          <Trash2 size={14} /> {deletingId === e.id ? 'Đang xóa...' : 'Xóa'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <ExpenseModal
          expense={editing.id ? editing : null}
          rooms={rooms}
          onClose={() => setEditing(null)}
          onSaved={reload}
        />
      )}
    </div>
  );
}
