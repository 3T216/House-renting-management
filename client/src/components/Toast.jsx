import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';

// Thông báo nổi ở góc màn hình, thay cho hộp thoại báo của trình duyệt. Dùng qua hook:
//
//   const toast = useToast();
//   toast.success('Đã lưu phòng.');
//   toast.error(getErrorMessage(err, 'Không lưu được.'));
//   toast.info('...'); toast.warning('...');
//
// Mỗi hàm nhận (message, { duration }) và trả id; toast.dismiss(id) để tắt sớm.
// Mặc định tự tắt sau 4 giây (lỗi: 6 giây). Tối đa 5 thông báo cùng lúc.

const ToastContext = createContext(null);

const ICONS = {
  success: CheckCircle2,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
};

const MAX_TOASTS = 5;
let nextId = 1;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (type, message, options = {}) => {
      const id = nextId++;
      const duration = options.duration ?? (type === 'error' ? 6000 : 4000);
      setToasts((prev) => [...prev, { id, type, message }].slice(-MAX_TOASTS));
      if (duration > 0) timers.current.set(id, setTimeout(() => dismiss(id), duration));
      return id;
    },
    [dismiss]
  );

  useEffect(() => {
    const map = timers.current;
    return () => map.forEach((timer) => clearTimeout(timer));
  }, []);

  const api = useMemo(
    () => ({
      success: (message, options) => push('success', message, options),
      error: (message, options) => push('error', message, options),
      warning: (message, options) => push('warning', message, options),
      info: (message, options) => push('info', message, options),
      dismiss,
    }),
    [push, dismiss]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {createPortal(
        <div className="toast-viewport" role="region" aria-label="Thông báo">
          {toasts.map((t) => {
            const Icon = ICONS[t.type] || Info;
            return (
              <div key={t.id} className={`toast toast-${t.type}`} role={t.type === 'error' ? 'alert' : 'status'}>
                <Icon size={18} className="toast-icon" />
                <span className="toast-message">{t.message}</span>
                <button type="button" className="toast-close" onClick={() => dismiss(t.id)} aria-label="Tắt thông báo">
                  <X size={14} />
                </button>
              </div>
            );
          })}
        </div>,
        document.body
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const api = useContext(ToastContext);
  if (!api) throw new Error('useToast phải dùng bên trong ToastProvider.');
  return api;
}

export default ToastProvider;
