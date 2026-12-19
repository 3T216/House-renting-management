import React, { useState } from 'react';
import Modal from '../Modal';
import { useToast } from '../Toast';
import { EXPENSE_CATEGORIES } from './expenseLabels';
import { toInputDate } from '../../utils/format';
import { getErrorMessage } from '../../utils/error';
import api from '../../services/api';

// Thêm hoặc sửa một khoản chi. `expense` rỗng là thêm mới.
// Props: expense, rooms [{ id, roomCode }], onClose, onSaved()

export default function ExpenseModal({ expense, rooms, onClose, onSaved }) {
  const toast = useToast();
  const editing = Boolean(expense);
  const [form, setForm] = useState(() => ({
    title: expense?.title || '',
    category: expense?.category || 'REPAIR',
    amount: expense ? String(expense.amount) : '',
    spentAt: expense ? toInputDate(expense.spentAt) : toInputDate(),
    roomId: expense?.roomId ? String(expense.roomId) : '',
    note: expense?.note || '',
  }));
  const [saving, setSaving] = useState(false);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const body = {
        title: form.title,
        category: form.category,
        amount: Number(form.amount),
        spentAt: form.spentAt,
        roomId: form.roomId === '' ? null : Number(form.roomId),
        note: form.note,
      };
      const res = editing ? await api.put(`/expenses/${expense.id}`, body) : await api.post('/expenses', body);
      toast.success(res.data.message || 'Đã lưu khoản chi.');
      await onSaved?.();
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không lưu được khoản chi.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal onClose={onClose} dismissible={!saving} title={editing ? 'Sửa khoản chi' : 'Thêm khoản chi'} maxWidth={520}>
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label className="form-label" htmlFor="exp-title">Nội dung chi *</label>
          <input
            id="exp-title"
            required
            data-autofocus
            maxLength={200}
            className="form-input"
            value={form.title}
            onChange={(e) => set({ title: e.target.value })}
            placeholder="Ví dụ: Thay vòi nước phòng P201"
          />
        </div>

        <div className="form-grid-2">
          <div className="form-group">
            <label className="form-label" htmlFor="exp-category">Loại chi phí *</label>
            <select id="exp-category" className="form-select" value={form.category} onChange={(e) => set({ category: e.target.value })}>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="exp-amount">Số tiền (đ) *</label>
            <input
              id="exp-amount"
              type="number"
              required
              min="1"
              step="1000"
              inputMode="numeric"
              className="form-input"
              value={form.amount}
              onChange={(e) => set({ amount: e.target.value })}
            />
          </div>
        </div>

        <div className="form-grid-2">
          <div className="form-group">
            <label className="form-label" htmlFor="exp-date">Ngày chi *</label>
            <input
              id="exp-date"
              type="date"
              required
              className="form-input"
              value={form.spentAt}
              onChange={(e) => set({ spentAt: e.target.value })}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="exp-room">Phòng liên quan</label>
            <select id="exp-room" className="form-select" value={form.roomId} onChange={(e) => set({ roomId: e.target.value })}>
              <option value="">Không gắn phòng nào</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>Phòng {r.roomCode}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="exp-note">Ghi chú (không bắt buộc)</label>
          <textarea
            id="exp-note"
            rows={2}
            maxLength={500}
            className="form-textarea"
            value={form.note}
            onChange={(e) => set({ note: e.target.value })}
          />
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Hủy
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Đang lưu...' : editing ? 'Lưu thay đổi' : 'Thêm khoản chi'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
