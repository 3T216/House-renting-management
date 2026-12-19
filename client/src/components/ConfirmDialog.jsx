import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertTriangle, HelpCircle } from 'lucide-react';
import Modal from './Modal';

// Hộp xác nhận thay cho hộp hỏi của trình duyệt. Dùng qua hook:
//
//   const confirm = useConfirm();
//   if (await confirm({ title: 'Xóa phòng', message: 'Xóa phòng P101?', danger: true })) { ... }
//
// confirm(options) trả Promise<boolean>: true khi bấm nút xác nhận, false khi hủy,
// bấm Esc hoặc bấm nền mờ. Cũng nhận thẳng một chuỗi: confirm('Bạn chắc chứ?').
//   title        mặc định "Xác nhận"
//   message      nội dung (chuỗi hoặc node)
//   confirmText  mặc định "Xác nhận"
//   cancelText   mặc định "Hủy"
//   danger       true thì nút đỏ và focus mặc định rơi vào nút Hủy

export function ConfirmDialog({
  open,
  title = 'Xác nhận',
  message,
  confirmText = 'Xác nhận',
  cancelText = 'Hủy',
  danger = false,
  onConfirm,
  onCancel,
}) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      maxWidth={440}
      title={
        <span className="confirm-title">
          <span className={`confirm-icon ${danger ? 'danger' : ''}`}>
            {danger ? <AlertTriangle size={20} /> : <HelpCircle size={20} />}
          </span>
          {title}
        </span>
      }
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onCancel} data-autofocus={danger ? '' : undefined}>
            {cancelText}
          </button>
          <button
            type="button"
            className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}
            onClick={onConfirm}
            data-autofocus={danger ? undefined : ''}
          >
            {confirmText}
          </button>
        </>
      }
    >
      {message && <div className="confirm-message">{message}</div>}
    </Modal>
  );
}

const ConfirmContext = createContext(null);

export function ConfirmProvider({ children }) {
  const [state, setState] = useState(null);
  const resolverRef = useRef(null);

  const settle = useCallback((result) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setState(null);
    if (resolve) resolve(result);
  }, []);

  const confirm = useCallback((options) => {
    const opts = typeof options === 'string' ? { message: options } : options || {};
    // Đang có hộp khác mở thì coi như hủy hộp đó.
    if (resolverRef.current) resolverRef.current(false);
    return new Promise((resolve) => {
      resolverRef.current = resolve;
      setState(opts);
    });
  }, []);

  // Provider gỡ đi thì không để Promise treo.
  useEffect(
    () => () => {
      if (resolverRef.current) resolverRef.current(false);
    },
    []
  );

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <ConfirmDialog
        open={Boolean(state)}
        {...(state || {})}
        onConfirm={() => settle(true)}
        onCancel={() => settle(false)}
      />
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error('useConfirm phải dùng bên trong ConfirmProvider.');
  return confirm;
}

export default ConfirmDialog;
