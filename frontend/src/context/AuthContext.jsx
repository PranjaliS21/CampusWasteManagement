import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authApi } from '../services/api';

const AuthContext = createContext(null);

export const ROLE_HOME_PATH = {
  admin: '/admin/dashboard',
  staff: '/staff/dashboard',
  student: '/student/dashboard',
  super_admin: '/select-dashboard',
};

export const ROLE_HOME = {
  admin: 'Overview',
  staff: 'Overview',
  student: 'Overview',
  super_admin: 'Overview',
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('campuscare_user');
    const token = localStorage.getItem('campuscare_token');
    if (saved && token) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return null;
      }
    }
    localStorage.removeItem('campuscare_user');
    localStorage.removeItem('campuscare_token');
    return null;
  });

  const [loading, setLoading] = useState(false);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const validate = async () => {
      const token = localStorage.getItem('campuscare_token');
      if (token) {
        try {
          const data = await authApi.getCurrentUser();
          if (!cancelled && data?.user) {
            setUser((prev) => ({
              ...data.user,
              active_interface: prev?.active_interface
            }));
            localStorage.setItem('campuscare_user', JSON.stringify(data.user));
          }
        } catch (err) {
          if (!cancelled) {
            setUser(null);
            localStorage.removeItem('campuscare_token');
            localStorage.removeItem('campuscare_user');
          }
        }
      }
      if (!cancelled) setInitializing(false);
    };
    validate();
    return () => { cancelled = true; };
  }, []);

  const login = async (credentials) => {
    setLoading(true);
    try {
      const data = await authApi.login(credentials);
      if (!data.token) {
        throw new Error('Backend authentication unavailable. Start the Flask server and try again.');
      }
      setUser(data.user);
      return data;
    } finally {
      setLoading(false);
    }
  };

  const registerStudent = async (payload) => {
    setLoading(true);
    try {
      const data = await authApi.register(payload);
      if (!data.token) {
        throw new Error('Student registration did not return a valid session.');
      }
      setUser(data.user);
      return data;
    } finally {
      setLoading(false);
    }
  };

  const loginWithGoogle = useCallback(async (credentialOrPayload) => {
    setLoading(true);
    try {
      const data = await authApi.googleLogin(credentialOrPayload);
      if (!data.token) {
        throw new Error('Google authentication did not return a valid session.');
      }
      setUser(data.user);
      return data;
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = async () => {
    await authApi.logout();
    setUser(null);
  };

  const switchInterface = useCallback((interfaceRole) => {
    setUser((prev) => {
      if (!prev || prev.role !== 'super_admin') return prev;
      return { ...prev, active_interface: interfaceRole };
    });
  }, []);

  const effectiveRole = user
    ? (user.role === 'super_admin' ? (user.active_interface || 'selection') : user.role)
    : null;

  return (
    <AuthContext.Provider value={{
      user,
      role: user?.role || null,
      effectiveRole,
      login,
      registerStudent,
      loginWithGoogle,
      logout,
      switchInterface,
      loading,
      initializing
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export default AuthContext;
