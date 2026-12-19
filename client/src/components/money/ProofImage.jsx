import React, { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import Loading from '../Loading';
import { fetchBlob } from '../../services/files';
import { getErrorMessage } from '../../utils/error';

// Ảnh biên lai của một hóa đơn. Ảnh chỉ tải được qua API có kiểm quyền (cần header Authorization),
// nên không dùng thẳng thuộc tính src của thẻ <img> mà tải thành blob rồi hiện.
//
//   <ProofImage invoiceId={inv.id} />
//
// `version` đổi (ví dụ trạng thái hóa đơn đổi) thì tải lại.
export default function ProofImage({ invoiceId, version = '', maxHeight = 320 }) {
  const [state, setState] = useState({ url: null, error: null });

  useEffect(() => {
    let alive = true;
    let objectUrl = null;
    setState({ url: null, error: null });
    fetchBlob(`/invoices/${invoiceId}/proof`)
      .then((res) => {
        if (!alive) return;
        objectUrl = URL.createObjectURL(res.data);
        setState({ url: objectUrl, error: null });
      })
      .catch((err) => {
        if (alive) setState({ url: null, error: getErrorMessage(err, 'Không tải được ảnh biên lai.') });
      });
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [invoiceId, version]);

  if (state.error) {
    return (
      <div className="proof-missing" role="alert">
        <ImageOff size={18} /> <span>{state.error}</span>
      </div>
    );
  }
  if (!state.url) return <Loading label="Đang tải ảnh biên lai..." />;

  return (
    <div className="proof-box">
      <img src={state.url} alt="Ảnh biên lai khách đã gửi" className="proof-img" style={{ maxHeight }} />
      <a href={state.url} target="_blank" rel="noreferrer" className="proof-open">
        Mở ảnh lớn trong thẻ mới
      </a>
    </div>
  );
}
