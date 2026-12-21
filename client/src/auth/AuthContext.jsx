import React, { createContext, useContext, useEffect, useState } from 'react';
import api from '../api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('wrp_user') || 'null');
    } catch {
      return null;
    }
  });

  // authReady: false while we're validating an existing token on mount.
  // Once the check resolves (or there's no token), it becomes true.
  const [authReady, setAuthReady] = useState(() => {
    // If there's no token, nothing to validate — ready immediately.
    return !localStorage.getItem('wrp_token');
  });

  useEffect(() => {
    const token = localStorage.getItem('wrp_token');
    if (!token) return;
    api
      .get('/auth/me')
      .then((res) => {
        setUser(res.data.user);
        localStorage.setItem('wrp_user', JSON.stringify(res.data.user));
      })
      .catch(() => {
        localStorage.removeItem('wrp_token');
        localStorage.removeItem('wrp_user');
        setUser(null);
      })
      .finally(() => setAuthReady(true));
  }, []);

  const login = async (email, password, portal) => {
    const res = await api.post('/auth/login', { email, password, portal });
    localStorage.setItem('wrp_token', res.data.token);
    localStorage.setItem('wrp_user', JSON.stringify(res.data.user));
    setUser(res.data.user);
    setAuthReady(true);
    return res.data.user;
  };

  const logout = () => {
    localStorage.removeItem('wrp_token');
    localStorage.removeItem('wrp_user');
    setUser(null);
  };

  const refreshUser = async () => {
    try {
      const res = await api.get('/auth/me');
      setUser(res.data.user);
      localStorage.setItem('wrp_user', JSON.stringify(res.data.user));
      return res.data.user;
    } catch {
      return user;
    }
  };

  return (
    <AuthContext.Provider value={{ user, authReady, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
