import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import api, { ensureCsrf, setCsrfToken } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [employee, setEmployee] = useState(null);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    await ensureCsrf();
    try {
      const response = await api.get('/employee/auth/me');
      setEmployee(response.data.data);
      return response.data.data;
    } catch (error) {
      setEmployee(null);
      return null;
    }
  }

  useEffect(() => {
    refresh().finally(() => setLoading(false));
  }, []);

  async function login(values) {
    await ensureCsrf();
    const response = await api.post('/employee/auth/login', values);
    setCsrfToken(response.data.data.csrfToken);
    setEmployee(response.data.data.employee);
    return response.data.data.employee;
  }

  async function logout() {
    try {
      await api.post('/employee/auth/logout');
    } finally {
      setEmployee(null);
      setCsrfToken('');
      await ensureCsrf().catch(() => {});
    }
  }

  const value = useMemo(
    () => ({ employee, loading, login, logout, refresh, setEmployee }),
    [employee, loading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
