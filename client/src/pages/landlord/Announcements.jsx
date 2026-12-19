import React, { useState } from 'react';
import { Send, Megaphone, Users, User } from 'lucide-react';
import api from '../../services/api';
import useLoad from '../../hooks/useLoad';
import { useToast } from '../../components/Toast';
import Loading from '../../components/Loading';
import ErrorState from '../../components/ErrorState';
import EmptyState from '../../components/EmptyState';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../utils/error';

// Gửi thông báo cho cả khu hoặc một khách, và xem lại những thông báo đã soạn.
// Danh sách đã gửi không gồm thông báo hệ thống tự sinh (hóa đơn, hợp đồng...).

const TYPES = [
  { id: 'ANNOUNCEMENT', label: 'Thông báo thường' },
  { id: 'ALERT', label: 'Cảnh báo quan trọng' },
  { id: 'BILL', label: 'Về tiền phòng' },
];
const TYPE_LABELS = Object.fromEntries(TYPES.map((t) => [t.id, t.label]));

const emptyForm = { audience: 'ALL', receiverId: '', type: 'ANNOUNCEMENT', title: '', content: '' };

export default function Announcements() {
  const toast = useToast();
  const { data, loading, error, reload } = useLoad(async () => {
    const [tenantRes, sentRes] = await Promise.all([api.get('/tenants'), api.get('/notifications/sent')]);
    return { tenants: tenantRes.data, sent: sentRes.data };
  });
  const [form, setForm] = useState(emptyForm);
  const [sending, setSending] = useState(false);

  if (loading) return <Loading label="Đang tải thông báo..." />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  const { tenants, sent } = data;
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (sending) return;
    if (form.audience === 'ONE' && !form.receiverId) {
      toast.warning('Hãy chọn khách thuê sẽ nhận thông báo.');
      return;
    }
    setSending(true);
    try {
      const body = { title: form.title, content: form.content, type: form.type };
      if (form.audience === 'ONE') body.receiverId = Number(form.receiverId);
      const res = await api.post('/notifications', body);
      toast.success(res.data.message || 'Đã gửi thông báo.');
      setForm({ ...emptyForm, audience: form.audience, receiverId: form.receiverId });
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không gửi được thông báo.'));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <h2 className="page-title">Thông Báo Khu Trọ</h2>
          <p className="page-sub">Gửi tin tới tất cả khách hoặc một khách. Khách thấy ở chuông thông báo.</p>
        </div>
      </div>

      <form className="card" onSubmit={handleSubmit} aria-label="Soạn thông báo">
        <fieldset className="audience-set" disabled={sending}>
          <legend className="form-label">Gửi cho</legend>
          <label className={`audience-opt ${form.audience === 'ALL' ? 'on' : ''}`}>
            <input type="radio" name="audience" value="ALL" checked={form.audience === 'ALL'} onChange={() => set({ audience: 'ALL' })} />
            <Users size={16} /> Cả khu trọ
          </label>
          <label className={`audience-opt ${form.audience === 'ONE' ? 'on' : ''}`}>
            <input type="radio" name="audience" value="ONE" checked={form.audience === 'ONE'} onChange={() => set({ audience: 'ONE' })} />
            <User size={16} /> Một khách thuê
          </label>
        </fieldset>

        {form.audience === 'ONE' && (
          <div className="form-group">
            <label className="form-label" htmlFor="ann-receiver">Khách nhận thông báo *</label>
            <select
              id="ann-receiver"
              className="form-select"
              value={form.receiverId}
              onChange={(e) => set({ receiverId: e.target.value })}
              disabled={sending}
            >
              <option value="">-- Chọn khách thuê --</option>
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullName}
                  {t.activeContracts?.length ? ` (phòng ${t.activeContracts.map((c) => c.roomCode).join(', ')})` : ' (chưa có phòng)'}
                </option>
              ))}
            </select>
            {tenants.length === 0 && <span className="field-hint">Chưa có khách nào. Hãy tạo khách ở trang Khách thuê.</span>}
          </div>
        )}

        <div className="form-group">
          <label className="form-label" htmlFor="ann-type">Loại thông báo</label>
          <select id="ann-type" className="form-select" value={form.type} onChange={(e) => set({ type: e.target.value })} disabled={sending}>
            {TYPES.map((t) => (
              <option key={t.id} value={t.id}>{t.label}</option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="ann-title">Tiêu đề *</label>
          <input
            id="ann-title"
            required
            maxLength={200}
            className="form-input"
            value={form.title}
            onChange={(e) => set({ title: e.target.value })}
            placeholder="Ví dụ: Cắt nước sáng thứ Bảy"
            disabled={sending}
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="ann-content">Nội dung *</label>
          <textarea
            id="ann-content"
            required
            rows={4}
            maxLength={2000}
            className="form-textarea"
            value={form.content}
            onChange={(e) => set({ content: e.target.value })}
            placeholder="Viết ngắn gọn, đủ ý."
            disabled={sending}
          />
        </div>

        <div className="modal-footer" style={{ marginTop: 4 }}>
          <button type="submit" className="btn btn-primary" disabled={sending}>
            <Send size={16} /> {sending ? 'Đang gửi...' : form.audience === 'ALL' ? 'Gửi cho cả khu' : 'Gửi cho khách này'}
          </button>
        </div>
      </form>

      <div className="card">
        <h3 className="card-title" style={{ marginBottom: 12 }}>
          <Megaphone size={20} color="#4f46e5" /> Thông báo đã gửi
        </h3>
        {sent.length === 0 ? (
          <EmptyState compact icon={Megaphone} title="Bạn chưa gửi thông báo nào" />
        ) : (
          <ul className="bulk-list" aria-label="Thông báo đã gửi">
            {sent.map((s) => (
              <li key={s.id} className="bulk-row">
                <div className="bulk-row-main">
                  <strong>{s.title}</strong>
                  <span className="bulk-row-sub">{s.content}</span>
                  <span className="bulk-row-sub">
                    Gửi cho: {s.receiver ? s.receiver.fullName : 'Cả khu trọ'} · {TYPE_LABELS[s.type]} · {formatDateTime(s.createdAt)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
