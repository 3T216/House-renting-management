import { useCallback, useRef, useState } from 'react';

// Chạy một việc gửi lên máy chủ và khóa nút trong lúc chạy.
// Dùng ref để bấm đúp rất nhanh cũng chỉ chạy một lần (state chỉ cập nhật sau lần vẽ lại).
//
//   const [run, busy] = useAction();
//   const submit = (e) => { e.preventDefault(); run(async () => { await api.post(...); }); };
//   <button disabled={busy}>Lưu</button>
export default function useAction() {
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const run = useCallback(async (job) => {
    if (busyRef.current) return undefined;
    busyRef.current = true;
    setBusy(true);
    try {
      return await job();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, []);

  return [run, busy];
}
