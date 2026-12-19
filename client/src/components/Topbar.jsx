import React, { useState, useEffect, useRef } from 'react';
import { Bell, CheckCircle, AlertCircle, Info, RefreshCw, Menu, CheckCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from './Toast';
import { formatDate } from '../utils/format';
import { getErrorMessage } from '../utils/error';
import api from '../services/api';

export default function Topbar({
  title = 'Hệ Thống Quản Lý Phòng Trọ',
  onMenuClick,
  menuOpen = false,
  menuButtonRef,
}) {
  const { user, login, demoMode } = useAuth();
  const toast = useToast();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifDropdown, setShowNotifDropdown] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const notifRef = useRef(null);

  const fetchNotifications = async () => {
    try {
      const res = await api.get('/notifications');
      setNotifications(res.data.notifications || []);
      setUnreadCount(res.data.unreadCount || 0);
    } catch (err) {
      console.error('Lỗi lấy thông báo:', err);
    }
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 15000);
    return () => clearInterval(interval);
  }, []);

  // Bấm ra ngoài hoặc Esc thì đóng danh sách thông báo
  useEffect(() => {
    if (!showNotifDropdown) return undefined;
    const onPointerDown = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) setShowNotifDropdown(false);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setShowNotifDropdown(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [showNotifDropdown]);

  const markRead = async (id) => {
    try {
      await api.put(`/notifications/${id}/read`);
      fetchNotifications();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không đánh dấu được thông báo này.'));
    }
  };

  const markAllRead = async () => {
    setMarkingAll(true);
    try {
      await api.put('/notifications/read-all');
      await fetchNotifications();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không đánh dấu được các thông báo.'));
    } finally {
      setMarkingAll(false);
    }
  };

  // Nút chuyển đổi nhanh tài khoản thử nghiệm (chỉ hiện khi máy chủ bật DEMO_MODE)
  const handleQuickSwitch = async (targetEmail, targetPassword) => {
    try {
      const res = await api.post('/auth/login', {
        email: targetEmail,
        password: targetPassword,
      });
      login(res.data.token, res.data.user);
      window.location.href = res.data.user.role === 'LANDLORD' ? '/landlord/dashboard' : '/tenant/portal';
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể chuyển tài khoản demo.'));
    }
  };

  const today = new Date().toLocaleDateString('vi-VN', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  });

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          type="button"
          ref={menuButtonRef}
          className="menu-toggle"
          onClick={onMenuClick}
          aria-label="Mở menu"
          aria-expanded={menuOpen}
          aria-controls="app-sidebar"
        >
          <Menu size={20} />
        </button>
        <div className="topbar-heading">
          <h1 className="topbar-title">{title}</h1>
          <p className="topbar-date">Hôm nay: {today}</p>
        </div>
      </div>

      <div className="topbar-right">
        {/* Nút Demo Switcher */}
        {demoMode && (user?.role === 'LANDLORD' ? (
          <button
            type="button"
            onClick={() => handleQuickSwitch('hoang.nam@gmail.com', '123456')}
            className="btn btn-secondary btn-sm topbar-switch"
            title="Chuyển sang giao diện Người thuê phòng P101"
            aria-label="Chuyển sang Khách thuê (P101)"
          >
            <RefreshCw size={14} /> <span className="topbar-switch-label">Chuyển sang Khách thuê (P101)</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => handleQuickSwitch('admin@gmail.com', 'admin123')}
            className="btn btn-primary btn-sm topbar-switch"
            title="Chuyển sang giao diện Chủ trọ Quản lý"
            aria-label="Chuyển sang Chủ trọ (Admin)"
          >
            <RefreshCw size={14} /> <span className="topbar-switch-label">Chuyển sang Chủ trọ (Admin)</span>
          </button>
        ))}

        {/* Chuông thông báo */}
        <div className="notif-wrapper" ref={notifRef}>
          <button
            type="button"
            className="notif-button"
            onClick={() => setShowNotifDropdown(!showNotifDropdown)}
            aria-label={`Thông báo${unreadCount > 0 ? `, ${unreadCount} chưa đọc` : ''}`}
            aria-expanded={showNotifDropdown}
          >
            <Bell size={20} />
            {unreadCount > 0 && <span className="notif-badge">{unreadCount}</span>}
          </button>

          {showNotifDropdown && (
            <div className="notif-dropdown">
              <div className="notif-head">
                <div>
                  <span style={{ fontWeight: 700, fontSize: '14px', color: '#0f172a' }}>Thông báo mới</span>
                  <span style={{ fontSize: '12px', color: '#64748b', marginLeft: '8px' }}>{unreadCount} chưa đọc</span>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={markAllRead}
                  disabled={markingAll || unreadCount === 0}
                >
                  <CheckCheck size={14} /> {markingAll ? 'Đang lưu...' : 'Đánh dấu đã đọc tất cả'}
                </button>
              </div>

              <div className="notif-list">
                {notifications.length === 0 ? (
                  <p style={{ padding: '24px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>
                    Không có thông báo nào.
                  </p>
                ) : (
                  notifications.map((n) => (
                    <button
                      type="button"
                      key={n.id}
                      onClick={() => markRead(n.id)}
                      className="notif-item"
                      style={{ backgroundColor: n.isRead ? '#ffffff' : '#f0fdf4' }}
                    >
                      <div style={{ marginTop: '2px' }}>
                        {n.type === 'BILL' ? (
                          <CheckCircle size={16} color="#10b981" />
                        ) : n.type === 'ALERT' ? (
                          <AlertCircle size={16} color="#ef4444" />
                        ) : (
                          <Info size={16} color="#3b82f6" />
                        )}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p style={{ fontSize: '13px', fontWeight: n.isRead ? 500 : 700, color: '#0f172a' }}>
                          {n.title}
                        </p>
                        <p style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>{n.content}</p>
                        <span style={{ fontSize: '10px', color: '#94a3b8' }}>{formatDate(n.createdAt)}</span>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
