import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('p10_user')); } catch { return null; }
  });
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('p10_token')));

  useEffect(() => {
    if (!localStorage.getItem('p10_token')) return;
    api.get('/auth/me')
      .then(({ data }) => {
        setUser(data.user);
        localStorage.setItem('p10_user', JSON.stringify(data.user));
      })
      .catch(() => logout())
      .finally(() => setLoading(false));
  }, []);

  function saveSession(data) {
    localStorage.setItem('p10_token', data.token);
    localStorage.setItem('p10_user', JSON.stringify(data.user));
    setUser(data.user);
  }

  async function login(values) {
    const { data } = await api.post('/auth/login', values);
    saveSession(data);
    return data.user;
  }

  async function register(values) {
    const { data } = await api.post('/auth/register', values);
    saveSession(data);
    return data.user;
  }

  function logout() {
    localStorage.removeItem('p10_token');
    localStorage.removeItem('p10_user');
    setUser(null);
  }

  function updateUser(nextUser) {
    setUser(nextUser);
    localStorage.setItem('p10_user', JSON.stringify(nextUser));
  }

  const value = useMemo(() => ({ user, loading, login, register, logout, updateUser }), [user, loading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
