import React, { useEffect, useState } from 'react';
import { Zap, Banknote, Info, Save, AlertTriangle } from 'lucide-react';
import api from '../../services/api';
import useLoad from '../../hooks/useLoad';
import { useToast } from '../../components/Toast';
import Loading from '../../components/Loading';
import ErrorState from '../../components/ErrorState';
import { BANKS } from '../../services/banks';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../utils/error';

// Cài đặt: đơn giá và tài khoản nhận tiền. Thay cho các con số ghi cứng trước đây.
// Đơn giá mới chỉ áp dụng cho hóa đơn lập từ lúc lưu; hóa đơn đã lập giữ đơn giá đã chụp.

const RATE_FIELDS = [
  { key: 'electricityRate', label: 'Điện (đ/kWh)', hint: 'Nhân với số kWh đã dùng.' },
  { key: 'waterRate', label: 'Nước (đ/m³)', hint: 'Nhân với số m³ đã dùng.' },
  { key: 'internetRate', label: 'Internet (đ/tháng)', hint: 'Khoản cố định mỗi hóa đơn.' },
  { key: 'trashRate', label: 'Rác, vệ sinh (đ/tháng)', hint: 'Khoản cố định mỗi hóa đơn.' },
];

const toForm = (s) => ({
  electricityRate: String(s.electricityRate ?? ''),
  waterRate: String(s.waterRate ?? ''),
  internetRate: String(s.internetRate ?? ''),
  trashRate: String(s.trashRate ?? ''),
  bankId: s.bankId || '',
  bankName: s.bankName || '',
  bankAccountNo: s.bankAccountNo || '',
  bankAccountName: s.bankAccountName || '',
});

export default function Settings() {
  const toast = useToast();
  const { data, loading, error, reload, setData } = useLoad(async () => (await api.get('/settings')).data);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [problems, setProblems] = useState([]);

  useEffect(() => {
    if (data) setForm(toForm(data));
  }, [data]);

  if (loading || (data && !form)) return <Loading label="Đang tải cài đặt..." />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  const saved = toForm(data);
  const dirty = Object.keys(saved).some((k) => saved[k] !== form[k]);
  const noBank = !data.bankId || !data.bankAccountNo;

  // Ngân hàng đang lưu mà không có trong danh sách (cấu hình cũ) thì vẫn hiện để không mất
  const knownBank = BANKS.some((b) => b.code === form.bankId);
  const bankOptions = !form.bankId || knownBank ? BANKS : [{ code: form.bankId, name: form.bankName || form.bankId }, ...BANKS];

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const pickBank = (code) => {
    const bank = bankOptions.find((b) => b.code === code);
    set({ bankId: code, bankName: bank ? bank.name : '' });
  };

  // Kiểm trước các lỗi dễ gặp; câu nào máy chủ báo thêm vẫn hiện nguyên văn
  const validate = () => {
    const list = [];
    for (const f of RATE_FIELDS) {
      const v = form[f.key];
      if (v === '' || Number.isNaN(Number(v)) || Number(v) < 0) list.push(`${f.label}: nhập số từ 0 trở lên.`);
    }
    if (!form.bankId) list.push('Hãy chọn ngân hàng nhận tiền.');
    if (!form.bankAccountNo.trim()) list.push('Hãy nhập số tài khoản.');
    else if (!/^[0-9]+$/.test(form.bankAccountNo.trim())) list.push('Số tài khoản chỉ gồm chữ số, không có dấu cách.');
    if (!form.bankAccountName.trim()) list.push('Hãy nhập tên chủ tài khoản.');
    return list;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    const list = validate();
    setProblems(list);
    if (list.length > 0) {
      toast.warning('Có ô nhập chưa đúng. Xem danh sách phía trên nút Lưu.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.put('/settings', {
        electricityRate: Number(form.electricityRate),
        waterRate: Number(form.waterRate),
        internetRate: Number(form.internetRate),
        trashRate: Number(form.trashRate),
        bankId: form.bankId,
        bankName: form.bankName,
        bankAccountNo: form.bankAccountNo.trim(),
        bankAccountName: form.bankAccountName.trim(),
      });
      toast.success(res.data.message || 'Đã lưu cài đặt.');
      setData(res.data.settings);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không lưu được cài đặt.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="page-stack settings-page" onSubmit={handleSubmit} aria-label="Cài đặt đơn giá và tài khoản">
      <div className="page-head">
        <div>
          <h2 className="page-title">Cài Đặt Đơn Giá & Tài Khoản</h2>
          <p className="page-sub">
            {data.updatedAt ? `Cập nhật lần cuối: ${formatDateTime(data.updatedAt)}` : 'Đơn giá và nơi nhận tiền của khu trọ.'}
          </p>
        </div>
        <div className="page-actions">
          <button type="submit" className="btn btn-primary" disabled={saving || !dirty}>
            <Save size={18} /> {saving ? 'Đang lưu...' : dirty ? 'Lưu cài đặt' : 'Chưa có thay đổi'}
          </button>
        </div>
      </div>

      <div className="notice-box warn" role="note">
        <Info size={16} style={{ flexShrink: 0 }} />
        <span>
          Đơn giá mới chỉ áp dụng cho hóa đơn <strong>lập từ lúc lưu</strong>. Hóa đơn đã lập giữ nguyên đơn giá cũ, không bị tính lại.
        </span>
      </div>

      {problems.length > 0 && (
        <div className="notice-box danger" role="alert">
          <AlertTriangle size={16} style={{ flexShrink: 0 }} />
          <ul className="error-list">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="card">
        <h3 className="card-title" style={{ marginBottom: 16 }}>
          <Zap size={20} color="#f59e0b" /> Đơn giá
        </h3>
        <div className="form-grid-2">
          {RATE_FIELDS.map((f) => (
            <div className="form-group" key={f.key}>
              <label className="form-label" htmlFor={`set-${f.key}`}>{f.label}</label>
              <input
                id={`set-${f.key}`}
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                className="form-input"
                value={form[f.key]}
                onChange={(e) => set({ [f.key]: e.target.value })}
                disabled={saving}
              />
              <span className="field-hint">{f.hint}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h3 className="card-title" style={{ marginBottom: 16 }}>
          <Banknote size={20} color="#4f46e5" /> Tài khoản nhận tiền
        </h3>
        {noBank && (
          <div className="notice-box warn" role="status" style={{ marginTop: 0, marginBottom: 16 }}>
            <AlertTriangle size={16} style={{ flexShrink: 0 }} />
            <span>Chưa cài tài khoản ngân hàng. Khách sẽ chưa thấy mã QR cho tới khi bạn lưu thông tin dưới đây.</span>
          </div>
        )}
        <div className="form-group">
          <label className="form-label" htmlFor="set-bank">Ngân hàng</label>
          <select id="set-bank" className="form-select" value={form.bankId} onChange={(e) => pickBank(e.target.value)} disabled={saving}>
            <option value="">-- Chọn ngân hàng --</option>
            {bankOptions.map((b) => (
              <option key={b.code} value={b.code}>
                {b.name} ({b.code})
              </option>
            ))}
          </select>
          <span className="field-hint">Mã trong ngoặc là mã VietQR, dùng để tạo mã QR cho khách.</span>
        </div>
        <div className="form-grid-2">
          <div className="form-group">
            <label className="form-label" htmlFor="set-account-no">Số tài khoản</label>
            <input
              id="set-account-no"
              inputMode="numeric"
              autoComplete="off"
              maxLength={30}
              className="form-input"
              value={form.bankAccountNo}
              onChange={(e) => set({ bankAccountNo: e.target.value })}
              disabled={saving}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="set-account-name">Tên chủ tài khoản</label>
            <input
              id="set-account-name"
              autoComplete="off"
              maxLength={100}
              className="form-input"
              value={form.bankAccountName}
              onChange={(e) => set({ bankAccountName: e.target.value })}
              disabled={saving}
            />
            <span className="field-hint">Nên viết hoa, không dấu, đúng như trên thẻ.</span>
          </div>
        </div>
      </div>
    </form>
  );
}
