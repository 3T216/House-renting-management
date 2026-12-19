import React, { useState } from 'react';
import api from '../../services/api';
import { useToast } from '../Toast';
import Modal from '../Modal';
import Field from './Field';
import Callout from './Callout';
import useAction from './useAction';
import { getErrorMessage } from '../../utils/error';

// Chủ trọ đặt mật khẩu mới cho khách (quên mật khẩu). Mật khẩu cũ mất hiệu lực ngay.
export default function ResetPasswordModal({ tenant, minPassword = 6, onClose }) {
  const toast = useToast();
  const [run, saving] = useAction();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');

  const mismatch = confirm !== '' && confirm !== password;

  const submit = (e) => {
    e.preventDefault();
    if (password !== confirm) {
      setError('Hai lần nhập mật khẩu chưa giống nhau.');
      return;
    }
    setError('');
    run(async () => {
      try {
        await api.put(`/tenants/${tenant.id}/reset-password`, { password });
        toast.success(`Đã đặt lại mật khẩu cho ${tenant.fullName}. Hãy báo mật khẩu mới cho khách.`);
        onClose();
      } catch (err) {
        setError(getErrorMessage(err, 'Không đặt lại được mật khẩu.'));
      }
    });
  };

  return (
    <Modal onClose={onClose} dismissible={!saving} maxWidth={460} title={`Đặt lại mật khẩu: ${tenant.fullName}`} subtitle={tenant.email}>
      <form onSubmit={submit}>
        {error && (
          <Callout tone="danger" alert className="callout-spaced">
            {error}
          </Callout>
        )}
        <Field label="Mật khẩu mới" required hint={`Tối thiểu ${minPassword} ký tự.`}>
          <input type="text" required minLength={minPassword} value={password} onChange={(e) => setPassword(e.target.value)} className="form-input" autoComplete="off" data-autofocus />
        </Field>
        <Field label="Nhập lại mật khẩu mới" required hint={mismatch ? 'Chưa giống mật khẩu ở trên.' : undefined}>
          <input type="text" required value={confirm} onChange={(e) => setConfirm(e.target.value)} className="form-input" autoComplete="off" />
        </Field>
        <div className="modal-footer">
          <button type="button" onClick={onClose} className="btn btn-secondary" disabled={saving}>
            Hủy
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Đang lưu...' : 'Đặt lại mật khẩu'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
