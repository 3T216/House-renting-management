import React, { cloneElement, isValidElement, useId } from 'react';

// Nhãn gắn với ô nhập bằng id: bấm vào chữ là vào ô, trình đọc màn hình nghe đúng tên ô.
//
//   <Field label="Họ tên" required hint="Ghi đúng như CCCD">
//     <input className="form-input" value={...} onChange={...} />
//   </Field>
//
// Con của Field phải là đúng một phần tử (input, select hoặc textarea). Nếu nó đã có id
// thì giữ nguyên id đó.
export default function Field({ label, required = false, hint, children, className = 'form-group' }) {
  const generatedId = useId();
  const controlId = (isValidElement(children) && children.props.id) || generatedId;
  const hintId = hint ? `${controlId}-hint` : undefined;

  const control = isValidElement(children)
    ? cloneElement(children, {
        id: controlId,
        'aria-describedby': [children.props['aria-describedby'], hintId].filter(Boolean).join(' ') || undefined,
        'aria-required': required || undefined,
      })
    : children;

  return (
    <div className={className}>
      <label className="form-label" htmlFor={controlId}>
        {label}
        {required && <span className="field-required" aria-hidden="true"> *</span>}
      </label>
      {control}
      {hint && (
        <p id={hintId} className="field-hint">
          {hint}
        </p>
      )}
    </div>
  );
}
