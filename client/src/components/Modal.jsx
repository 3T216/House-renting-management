import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

// Hộp thoại dùng chung. Đóng bằng phím Esc, giữ focus trong hộp, khóa cuộn nền,
// trả focus về chỗ cũ khi đóng. Nhiều hộp chồng nhau thì chỉ hộp trên cùng nhận phím.
//
// Props:
//   open        hiện hay ẩn (mặc định true; có thể bỏ qua nếu render có điều kiện)
//   onClose     gọi khi bấm Esc, bấm nền mờ hoặc nút X
//   title       tiêu đề (chuỗi hoặc node), cũng là nhãn aria của hộp
//   subtitle    dòng mô tả nhỏ dưới tiêu đề
//   maxWidth    số px hoặc chuỗi CSS, mặc định 600
//   footer      vùng nút bấm dưới cùng
//   dismissible false thì Esc, nền mờ và nút X không đóng được (đang gửi dữ liệu)
//
// Phần tử có thuộc tính data-autofocus sẽ được focus khi mở; không có thì focus cả hộp.

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const stack = [];
let lockCount = 0;
let saved = null;

function lockPage() {
  lockCount += 1;
  if (lockCount > 1) return;
  const body = document.body;
  const scrollbar = window.innerWidth - document.documentElement.clientWidth;
  saved = { overflow: body.style.overflow, paddingRight: body.style.paddingRight };
  body.style.overflow = 'hidden';
  if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;
  const root = document.getElementById('root');
  if (root) root.inert = true;
}

function unlockPage() {
  lockCount = Math.max(0, lockCount - 1);
  if (lockCount > 0 || !saved) return;
  document.body.style.overflow = saved.overflow;
  document.body.style.paddingRight = saved.paddingRight;
  saved = null;
  const root = document.getElementById('root');
  if (root) root.inert = false;
}

export default function Modal({
  open = true,
  onClose,
  title,
  subtitle,
  maxWidth = 600,
  footer,
  dismissible = true,
  className = '',
  children,
}) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  const dismissibleRef = useRef(dismissible);
  closeRef.current = onClose;
  dismissibleRef.current = dismissible;

  useEffect(() => {
    if (!open) return undefined;

    const token = {};
    const previouslyFocused = document.activeElement;
    stack.push(token);
    lockPage();

    const dialog = dialogRef.current;
    const initial = dialog?.querySelector('[data-autofocus]') || dialog;
    initial?.focus({ preventScroll: true });

    const onKeyDown = (e) => {
      if (stack[stack.length - 1] !== token) return;

      if (e.key === 'Escape') {
        e.stopPropagation();
        if (dismissibleRef.current) closeRef.current?.();
        return;
      }

      if (e.key === 'Tab' && dialog) {
        const items = Array.from(dialog.querySelectorAll(FOCUSABLE)).filter(
          (el) => el.offsetParent !== null || el === document.activeElement
        );
        if (items.length === 0) {
          e.preventDefault();
          dialog.focus();
          return;
        }
        const first = items[0];
        const last = items[items.length - 1];
        const active = document.activeElement;
        if (e.shiftKey && (active === first || active === dialog)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        } else if (!dialog.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', onKeyDown, true);

    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      const index = stack.indexOf(token);
      if (index !== -1) stack.splice(index, 1);
      unlockPage();
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [open]);

  if (!open) return null;

  const handleOverlayMouseDown = (e) => {
    // Chỉ đóng khi bấm thẳng lên nền mờ, tránh đóng nhầm lúc bôi đen chữ rồi thả chuột ra ngoài.
    if (e.target === e.currentTarget && dismissible) onClose?.();
  };

  return createPortal(
    <div className="modal-overlay" onMouseDown={handleOverlayMouseDown}>
      <div
        ref={dialogRef}
        className={`modal-content ${className}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        style={{ maxWidth }}
      >
        {(title || dismissible) && (
          <div className="modal-header">
            <div className="modal-heading">
              {title && (
                <h2 id={titleId} className="modal-title">
                  {title}
                </h2>
              )}
              {subtitle && <p className="modal-subtitle">{subtitle}</p>}
            </div>
            {dismissible && (
              <button type="button" className="modal-close" onClick={onClose} aria-label="Đóng hộp thoại">
                <X size={18} />
              </button>
            )}
          </div>
        )}
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}
