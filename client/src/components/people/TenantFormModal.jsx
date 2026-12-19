import React, { useState } from 'react';
import api from '../../services/api';
import { useToast } from '../Toast';
import Modal from '../Modal';
import Field from './Field';
import Callout from './Callout';
import useAction from './useAction';
import { getErrorMessage } from '../../utils/error';

// Tạo tài khoản khách (có mật khẩu ban đầu) hoặc sửa thông tin khách đã có.
// Sửa thì không có ô mật khẩu: đổi mật khẩu đi qua hộp "Đặt lại mật khẩu".
export default function TenantFormModal({ tenant, minPassword = 6, onClose, onDone }) {
  const toast = useToast();
  const [run, saving] = useAction();
  const editing = Boolean(tenant);
  const [form, setForm] = useState({
    fullName: tenant?.fullName || '',
    email: tenant?.email || '',
    password: '',
    phone: tenant?.phone || '',
    identityCard: tenant?.identityCard || '',
  });
  const [error, setError] = useState('');

  const set = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const submit = (e) => {
    e.preventDefault();
    setError('');
    run(async () => {
      try {
        if (editing) {
          const { password, ...rest } = form;
          await api.put(`/tenants/${tenant.id}`, rest);
          toast.success(`Đã lưu thông tin của ${form.fullName.trim()}.`);
        } else {
          await api.post('/tenants', form);
          toast.success(`Đã tạo tài khoản cho ${form.fullName.trim()}.`);
        }
        onClose();
        onDone();
      } catch (err) {
        setError(getErrorMessage(err, editing ? 'Không lưu được thông tin khách.' : 'Không tạo được tài khoản khách.'));
      }
    });
  };

  return (
    <Modal
      onClose={onClose}
      dismissible={!saving}
      maxWidth={540}
      title={editing ? `Sửa thông tin: ${tenant.fullName}` : 'Thêm khách thuê'}
      subtitle={editing ? undefined : 'Tạo tài khoản để khách đăng nhập xem phòng và hóa đơn.'}
    >
      <form onSubmit={submit}>
        {error && (
          <Callout tone="danger" alert className="callout-spaced">
            {error}
          </Callout>
        )}
        <Field label="Họ và tên" required>
          <input type="text" required value={form.fullName} onChange={set('fullName')} className="form-input" maxLength={100} data-autofocus />
        </Field>
        <Field label="Email đăng nhập" required>
          <input type="email" required value={form.email} onChange={set('email')} className="form-input" autoComplete="off" />
        </Field>
        {!editing && (
          <Field label="Mật khẩu ban đầu" required hint={`Tối thiểu ${minPassword} ký tự. Hãy báo mật khẩu này cho khách, khách đổi lại được ở trang Cá nhân.`}>
            <input type="text" required minLength={minPassword} value={form.password} onChange={set('password')} className="form-input" autoComplete="off" />
          </Field>
        )}
        <div className="form-grid-2">
          <Field label="Số điện thoại">
            <input type="tel" value={form.phone} onChange={set('phone')} className="form-input" />
          </Field>
          <Field label="Số CCCD" hint="9 đến 12 chữ số.">
            <input type="text" inputMode="numeric" value={form.identityCard} onChange={set('identityCard')} className="form-input" />
          </Field>
        </div>
        <div className="modal-footer">
          <button type="button" onClick={onClose} className="btn btn-secondary" disabled={saving}>
            Hủy
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Đang lưu...' : editing ? 'Lưu thay đổi' : 'Tạo tài khoản'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
