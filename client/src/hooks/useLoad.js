import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '../components/Toast';
import { getErrorMessage } from '../utils/error';

// Tải dữ liệu cho một trang và giữ trạng thái đang tải / lỗi.
//
//   const { data, loading, error, reload } = useLoad(async () => {
//     const [a, b] = await Promise.all([api.get('/invoices'), api.get('/rooms')]);
//     return { invoices: a.data, rooms: b.data };
//   });
//
//   if (loading) return <Loading />;
//   if (error) return <ErrorState message={error} onRetry={reload} />;
//
// - Lần tải đầu hỏng: `error` có chữ, `data` là null, trang hiện ErrorState.
// - Tải lại (sau khi lưu, bấm Thử lại) hỏng mà đã có dữ liệu cũ: giữ dữ liệu cũ,
//   bắn một toast lỗi, `error` vẫn là null, trang không bị thay bằng màn lỗi.
// - reload() trả Promise; truyền deps để tải lại khi tham số đổi (ví dụ tháng đang chọn).
// - setData cho phép cập nhật cục bộ sau một thao tác mà không cần gọi lại máy chủ.

export default function useLoad(loader, deps = []) {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const hasDataRef = useRef(false);
  const requestRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const reload = useCallback(async () => {
    const requestId = ++requestRef.current;
    if (!hasDataRef.current) setLoading(true);
    try {
      const result = await loaderRef.current();
      if (!mountedRef.current || requestId !== requestRef.current) return;
      hasDataRef.current = true;
      setData(result);
      setError(null);
    } catch (err) {
      if (!mountedRef.current || requestId !== requestRef.current) return;
      const message = getErrorMessage(err, 'Không tải được dữ liệu.');
      if (hasDataRef.current) {
        toast.error(message);
      } else {
        setError(message);
      }
    } finally {
      if (mountedRef.current && requestId === requestRef.current) setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, loading, error, reload, setData };
}
