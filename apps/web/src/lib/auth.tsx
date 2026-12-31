import React, { createContext, useContext, useEffect, useState } from 'react';
import { api, setToken, getToken } from '../lib/api';
import type { User } from '../lib/types';

interface AuthState { user: User | null; permissions: string[]; loading: boolean; login: (email: string, password: string) => Promise<void>; logout: () => Promise<void> }
const AuthContext = createContext<AuthState>({ user: null, permissions: [], loading: true, login: async () => {}, logout: async () => {} });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const data = await api<{ user: User; permissions: string[] }>('/auth/me');
        setUser(data.user); setPermissions(data.permissions);
      } catch {
        try {
          const res = await fetch('/api/v1/auth/refresh', { method: 'POST', credentials: 'include' });
          const body = await res.json();
          if (body?.data?.accessToken) { setToken(body.data.accessToken); const data = await api<{ user: User; permissions: string[] }>('/auth/me'); setUser(data.user); setPermissions(data.permissions); }
        } catch { /* not authenticated */ }
      } finally { setLoading(false); }
    })();
  }, []);

  const login = async (email: string, password: string) => {
    const data = await api<{ user: User; accessToken: string }>('/auth/login', { json: { email, password } });
    setToken(data.accessToken);
    const me = await api<{ user: User; permissions: string[] }>('/auth/me');
    setUser(me.user); setPermissions(me.permissions);
  };
  const logout = async () => { await api('/auth/logout', { method: 'POST' }).catch(() => {}); setToken(null); setUser(null); setPermissions([]); };

  return <AuthContext.Provider value={{ user, permissions, loading, login, logout }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
export const can = (permissions: string[], p: string) => permissions.includes('*') || permissions.includes(p);
