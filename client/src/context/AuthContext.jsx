import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';
import Loading from '../components/Loading';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem('token') || null);
  const [loading, setLoading] = useState(true);
  // Chế độ demo do máy chủ quyết định (biến DEMO_MODE). Chưa biết hoặc không hỏi được thì coi như tắt,
  // để nút đăng nhập nhanh không lộ ra ở bản thật.
  const [demoMode, setDemoMode] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .get('/config')
      .then((res) => {
        if (!cancelled) setDemoMode(res.data?.demoMode === true);
      })
      .catch(() => {
        if (!cancelled) setDemoMode(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const verifyUser = async () => {
      if (token) {
        try {
          const res = await api.get('/auth/me');
          setUser(res.data);
          localStorage.setItem('user', JSON.stringify(res.data));
        } catch (err) {
          console.error('Xác thực phiên thất bại:', err);
          logout();
        }
      }
      setLoading(false);
    };

    verifyUser();
  }, [token]);

  const login = (newToken, userData) => {
    localStorage.setItem('token', newToken);
    localStorage.setItem('user', JSON.stringify(userData));
    setToken(newToken);
    setUser(userData);
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setToken(null);
    setUser(null);
  };

  const updateUser = (updated) => {
    setUser(updated);
    localStorage.setItem('user', JSON.stringify(updated));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        demoMode,
        login,
        logout,
        updateUser,
        isLandlord: user?.role === 'LANDLORD',
        isTenant: user?.role === 'TENANT',
      }}
    >
      {loading ? <Loading label="Đang xác thực phiên đăng nhập..." /> : children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
