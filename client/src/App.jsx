import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './components/Toast';
import { ConfirmProvider } from './components/ConfirmDialog';

// Components
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import Loading from './components/Loading';
import NotFound from './pages/NotFound';

// Mỗi trang là một gói riêng, chỉ tải khi người dùng mở trang đó
const Login = lazy(() => import('./pages/auth/Login'));
const Register = lazy(() => import('./pages/auth/Register'));
const Dashboard = lazy(() => import('./pages/landlord/Dashboard'));
const Rooms = lazy(() => import('./pages/landlord/Rooms'));
const Contracts = lazy(() => import('./pages/landlord/Contracts'));
const Utilities = lazy(() => import('./pages/landlord/Utilities'));
const Invoices = lazy(() => import('./pages/landlord/Invoices'));
const Feedbacks = lazy(() => import('./pages/landlord/Feedbacks'));
const Tenants = lazy(() => import('./pages/landlord/Tenants'));
const Expenses = lazy(() => import('./pages/landlord/Expenses'));
const Announcements = lazy(() => import('./pages/landlord/Announcements'));
const Settings = lazy(() => import('./pages/landlord/Settings'));
const TenantPortal = lazy(() => import('./pages/tenant/TenantPortal'));
const Profile = lazy(() => import('./pages/Profile'));

// Tiêu đề thanh trên cùng theo đường dẫn
const PAGE_TITLES = {
  '/landlord/dashboard': 'Tổng Quan Hoạt Động & Doanh Thu',
  '/landlord/rooms': 'Sơ Đồ & Danh Mục Phòng Trọ',
  '/landlord/contracts': 'Quản Lý Hợp Đồng Thuê',
  '/landlord/utilities': 'Ghi Nhận Chỉ Số Điện Nước',
  '/landlord/invoices': 'Hóa Đơn & Thu Tiền Phòng',
  '/landlord/feedbacks': 'Hộp Thư Tiếp Nhận Sự Cố',
  '/landlord/tenants': 'Quản Lý Khách Thuê',
  '/landlord/expenses': 'Chi Phí Vận Hành',
  '/landlord/announcements': 'Thông Báo Khu Trọ',
  '/landlord/settings': 'Cài Đặt Đơn Giá & Tài Khoản',
  '/tenant/portal': 'Cổng Thông Tin Người Thuê',
  '/tenant/invoices': 'Hóa Đơn Của Tôi & Quét Mã QR',
  '/tenant/feedbacks': 'Báo Cáo Sự Cố & Hỏng Hóc',
  '/profile': 'Hồ Sơ Cá Nhân & Bảo Mật',
};

const homePathOf = (user) => (user.role === 'LANDLORD' ? '/landlord/dashboard' : '/tenant/portal');

// Khung có thanh bên + thanh trên cùng. Trên màn hình nhỏ thanh bên là menu trượt.
function AppShell({ title, children }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const toggleRef = useRef(null);
  const { pathname } = useLocation();

  // Đổi trang thì đóng menu
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  // Menu mở: Esc đóng, nền không cuộn
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        toggleRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [menuOpen]);

  return (
    <div className="app-container">
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div
        className={`sidebar-backdrop ${menuOpen ? 'open' : ''}`}
        onClick={() => setMenuOpen(false)}
        aria-hidden="true"
      />
      <div className="main-wrapper">
        <Topbar title={title} menuOpen={menuOpen} onMenuClick={() => setMenuOpen(true)} menuButtonRef={toggleRef} />
        <main className="content-body">
          <Suspense fallback={<Loading />}>{children}</Suspense>
        </main>
      </div>
    </div>
  );
}

// Chặn người chưa đăng nhập, rồi bọc các trang con trong khung
function ProtectedLayout() {
  const { user } = useAuth();
  const { pathname } = useLocation();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <AppShell title={PAGE_TITLES[pathname]}>
      <Outlet />
    </AppShell>
  );
}

// Route Guard theo vai trò
function RoleRoute({ role, fallback }) {
  const { user } = useAuth();
  if (user?.role !== role) {
    return <Navigate to={fallback} replace />;
  }
  return <Outlet />;
}

// Đường dẫn không có thật: đã đăng nhập thì hiện trong khung, chưa thì đứng riêng
function NotFoundRoute() {
  const { user } = useAuth();
  if (!user) return <NotFound standalone />;
  return (
    <AppShell title="Không Tìm Thấy Trang">
      <NotFound />
    </AppShell>
  );
}

function AppRoutes() {
  const { user } = useAuth();

  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        {/* Public Routes */}
        <Route path="/login" element={user ? <Navigate to={homePathOf(user)} replace /> : <Login />} />
        <Route path="/register" element={user ? <Navigate to={homePathOf(user)} replace /> : <Register />} />

        {/* Điều hướng mặc định */}
        <Route path="/" element={<Navigate to={user ? homePathOf(user) : '/login'} replace />} />

        <Route element={<ProtectedLayout />}>
          {/* Landlord Routes */}
          <Route element={<RoleRoute role="LANDLORD" fallback="/tenant/portal" />}>
            <Route path="/landlord/dashboard" element={<Dashboard />} />
            <Route path="/landlord/rooms" element={<Rooms />} />
            <Route path="/landlord/contracts" element={<Contracts />} />
            <Route path="/landlord/utilities" element={<Utilities />} />
            <Route path="/landlord/invoices" element={<Invoices />} />
            <Route path="/landlord/feedbacks" element={<Feedbacks />} />
            <Route path="/landlord/tenants" element={<Tenants />} />
            <Route path="/landlord/expenses" element={<Expenses />} />
            <Route path="/landlord/announcements" element={<Announcements />} />
            <Route path="/landlord/settings" element={<Settings />} />
          </Route>

          {/* Tenant Routes */}
          <Route element={<RoleRoute role="TENANT" fallback="/landlord/dashboard" />}>
            <Route path="/tenant/portal" element={<TenantPortal section="room" />} />
            <Route path="/tenant/invoices" element={<TenantPortal section="invoices" />} />
            <Route path="/tenant/feedbacks" element={<TenantPortal section="feedbacks" />} />
          </Route>

          {/* Shared Profile Route */}
          <Route path="/profile" element={<Profile />} />
        </Route>

        <Route path="*" element={<NotFoundRoute />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <ConfirmProvider>
        <AuthProvider>
          <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ConfirmProvider>
    </ToastProvider>
  );
}
