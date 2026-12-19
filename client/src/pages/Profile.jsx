import React, { useState, useEffect } from 'react';
import {
  User,
  Mail,
  Phone,
  CreditCard,
  Image as ImageIcon,
  Lock,
  Save,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Home,
  Shield,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { getErrorMessage } from '../utils/error';
import api from '../services/api';

export default function Profile() {
  const { user, updateUser, isLandlord } = useAuth();
  const toast = useToast();

  // Form thông tin cá nhân
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [identityCard, setIdentityCard] = useState(user?.identityCard || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState(null);

  // Form đổi mật khẩu
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState(null);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const res = await api.get('/auth/me');
        const me = res.data;
        updateUser(me);
        // Ô nào người dùng đã sửa trong lúc chờ thì giữ nguyên
        const fill = (setter, key) => setter((cur) => (cur === (user?.[key] || '') ? me[key] || '' : cur));
        fill(setFullName, 'fullName');
        fill(setPhone, 'phone');
        fill(setIdentityCard, 'identityCard');
        fill(setAvatarUrl, 'avatarUrl');
      } catch (err) {
        toast.error(getErrorMessage(err, 'Không tải được thông tin cá nhân mới nhất.'));
      }
    };
    fetchProfile();
  }, []);

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setProfileMsg(null);

    if (!fullName.trim()) {
      setProfileMsg({ type: 'error', text: 'Họ và tên không được để trống.' });
      return;
    }

    setProfileSaving(true);
    try {
      const res = await api.put('/auth/profile', {
        fullName: fullName.trim(),
        phone: phone.trim(),
        identityCard: identityCard.trim(),
        avatarUrl: avatarUrl.trim() || undefined,
      });
      updateUser({ ...user, ...res.data.user });
      setProfileMsg({ type: 'success', text: res.data.message || 'Cập nhật thông tin thành công!' });
    } catch (err) {
      setProfileMsg({
        type: 'error',
        text: err.response?.data?.message || 'Không thể cập nhật thông tin cá nhân.',
      });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordMsg(null);

    if (newPassword.length < 6) {
      setPasswordMsg({ type: 'error', text: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMsg({ type: 'error', text: 'Mật khẩu xác nhận không khớp.' });
      return;
    }

    setPasswordSaving(true);
    try {
      const res = await api.put('/auth/change-password', {
        oldPassword,
        newPassword,
      });
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMsg({ type: 'success', text: res.data.message || 'Đổi mật khẩu thành công!' });
    } catch (err) {
      setPasswordMsg({
        type: 'error',
        text: err.response?.data?.message || 'Không thể đổi mật khẩu.',
      });
    } finally {
      setPasswordSaving(false);
    }
  };

  const resetDefaultAvatar = () => {
    const seed = encodeURIComponent(fullName.trim() || user?.fullName || 'User');
    setAvatarUrl(`https://api.dicebear.com/7.x/initials/svg?seed=${seed}`);
  };

  // Hợp đồng đang ở (hiệu lực hoặc hết hạn chưa trả phòng), lấy từ /auth/me mỗi lần mở trang
  const liveContracts = user?.contracts || [];
  const displayAvatar =
    avatarUrl ||
    user?.avatarUrl ||
    `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(fullName || 'User')}`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Thẻ tổng quan tài khoản */}
      <div
        className="card"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '20px',
          background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)',
          color: '#ffffff',
          border: 'none',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '20px', minWidth: 0 }}>
          <img
            src={displayAvatar}
            alt={fullName || user?.fullName}
            style={{
              width: '76px',
              height: '76px',
              borderRadius: '50%',
              objectFit: 'cover',
              border: '3px solid rgba(255,255,255,0.25)',
              backgroundColor: '#ffffff',
              flexShrink: 0,
            }}
          />
          <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '22px', fontWeight: 800, color: '#ffffff' }}>
                {user?.fullName}
              </h2>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '4px 10px',
                  borderRadius: '9999px',
                  fontSize: '12px',
                  fontWeight: 600,
                  backgroundColor: 'rgba(255,255,255,0.16)',
                  color: '#e0e7ff',
                }}
              >
                <Shield size={13} />
                {isLandlord ? 'Chủ nhà trọ' : 'Khách thuê'}
              </span>
            </div>
            <p style={{ fontSize: '14px', color: '#c7d2fe', marginTop: '4px' }}>{user?.email}</p>
            {!isLandlord && liveContracts.length > 0 && (
              <p
                style={{
                  fontSize: '13px',
                  color: '#a5b4fc',
                  marginTop: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Home size={14} /> Đang thuê:{' '}
                <strong>
                  {liveContracts.length > 1 ? 'Các phòng' : 'Phòng'} {liveContracts.map((c) => c.room.roomCode).join(', ')}
                </strong>
              </p>
            )}
          </div>
        </div>
      </div>

      {/* 2 cột: Cập nhật hồ sơ & Đổi mật khẩu */}
      <div className="grid-cols-2">
        {/* Form thông tin cá nhân */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <User size={20} color="#4f46e5" /> Thông tin cá nhân
            </h3>
          </div>

          {profileMsg && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '12px 14px',
                borderRadius: '10px',
                marginBottom: '16px',
                fontSize: '13px',
                fontWeight: 600,
                backgroundColor: profileMsg.type === 'success' ? '#d1fae5' : '#fee2e2',
                color: profileMsg.type === 'success' ? '#065f46' : '#991b1b',
              }}
            >
              {profileMsg.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
              <span>{profileMsg.text}</span>
            </div>
          )}

          <form onSubmit={handleUpdateProfile}>
            <div className="form-group">
              <label className="form-label" htmlFor="profile-email">
                <Mail size={14} style={{ verticalAlign: 'middle', marginRight: '6px' }} />
                Email đăng nhập
              </label>
              <input
                id="profile-email"
                type="email"
                className="form-input"
                value={user?.email || ''}
                disabled
                style={{ backgroundColor: '#f1f5f9', color: '#64748b', cursor: 'not-allowed' }}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="profile-fullName">
                <User size={14} style={{ verticalAlign: 'middle', marginRight: '6px' }} />
                Họ và tên *
              </label>
              <input
                id="profile-fullName"
                type="text"
                autoComplete="name"
                className="form-input"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nhập họ và tên"
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="profile-phone">
                <Phone size={14} style={{ verticalAlign: 'middle', marginRight: '6px' }} />
                Số điện thoại
              </label>
              <input
                id="profile-phone"
                type="tel"
                autoComplete="tel"
                className="form-input"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="VD: 0912345678"
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="profile-identityCard">
                <CreditCard size={14} style={{ verticalAlign: 'middle', marginRight: '6px' }} />
                Số CCCD / CMND
              </label>
              <input
                id="profile-identityCard"
                type="text"
                className="form-input"
                value={identityCard}
                onChange={(e) => setIdentityCard(e.target.value)}
                placeholder="Nhập số căn cước công dân"
              />
            </div>

            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label className="form-label" htmlFor="profile-avatar" style={{ marginBottom: 0 }}>
                  <ImageIcon size={14} style={{ verticalAlign: 'middle', marginRight: '6px' }} />
                  URL Ảnh đại diện
                </label>
                <button
                  type="button"
                  onClick={resetDefaultAvatar}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#4f46e5',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Dùng avatar mặc định
                </button>
              </div>
              <input
                id="profile-avatar"
                type="url"
                className="form-input"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://..."
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={profileSaving}>
              <Save size={16} />
              {profileSaving ? 'Đang lưu...' : 'Lưu thay đổi'}
            </button>
          </form>
        </div>

        {/* Form đổi mật khẩu */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <Lock size={20} color="#4f46e5" /> Đổi mật khẩu
            </h3>
          </div>

          {passwordMsg && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '12px 14px',
                borderRadius: '10px',
                marginBottom: '16px',
                fontSize: '13px',
                fontWeight: 600,
                backgroundColor: passwordMsg.type === 'success' ? '#d1fae5' : '#fee2e2',
                color: passwordMsg.type === 'success' ? '#065f46' : '#991b1b',
              }}
            >
              {passwordMsg.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
              <span>{passwordMsg.text}</span>
            </div>
          )}

          <form onSubmit={handleChangePassword}>
            <div className="form-group">
              <label className="form-label" htmlFor="pw-old">Mật khẩu hiện tại *</label>
              <input
                id="pw-old"
                type="password"
                autoComplete="current-password"
                className="form-input"
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                placeholder="Nhập mật khẩu hiện tại"
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="pw-new">Mật khẩu mới *</label>
              <input
                id="pw-new"
                type="password"
                autoComplete="new-password"
                className="form-input"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Ít nhất 6 ký tự"
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="pw-confirm">Xác nhận mật khẩu mới *</label>
              <input
                id="pw-confirm"
                type="password"
                autoComplete="new-password"
                className="form-input"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu mới"
                required
              />
            </div>

            <button type="submit" className="btn btn-secondary" disabled={passwordSaving}>
              <KeyRound size={16} />
              {passwordSaving ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
