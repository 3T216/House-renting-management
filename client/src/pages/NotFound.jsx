import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

// Trang 404. Đã đăng nhập thì hiện trong khung có thanh bên (App.jsx bọc);
// chưa đăng nhập thì hiện đứng riêng với nút về trang đăng nhập.
export default function NotFound({ standalone = false }) {
  const { user } = useAuth();
  const { pathname } = useLocation();

  const home = !user ? '/login' : user.role === 'LANDLORD' ? '/landlord/dashboard' : '/tenant/portal';
  const homeLabel = user ? 'Về trang chính' : 'Về trang đăng nhập';

  const box = (
    <div className="card notfound-card">
      <div className="state-icon">
        <Compass size={26} />
      </div>
      <p className="notfound-code">404</p>
      <h2 className="state-title">Không tìm thấy trang</h2>
      <p className="state-message">
        Địa chỉ <code className="notfound-path">{pathname}</code> không tồn tại hoặc đã được chuyển đi.
      </p>
      <Link to={home} className="btn btn-primary" style={{ marginTop: '12px' }}>
        {homeLabel}
      </Link>
    </div>
  );

  if (!standalone) return box;
  return <div className="notfound-page">{box}</div>;
}
