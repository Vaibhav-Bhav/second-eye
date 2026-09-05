import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import type { UserRole } from '@secondeye/types';
import { supabase } from '../lib/supabase';
import { apiClient } from '../lib/api-client';

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  branchId: string | null;
  branchName?: string;
}

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

const TOKEN_KEY = 'secondeye_access_token';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  // IMPORTANT: must start as true so ProtectedRoute shows spinner until
  // the async session check is completely finished.
  const [isLoading, setIsLoading] = useState(true);

  const resolveUser = useCallback(
    (profile: Record<string, unknown>): AuthUser => ({
      id: profile.id as string,
      fullName: profile.full_name as string,
      email: profile.email as string,
      role: ((profile.roles as Record<string, string>)?.role_name ??
        profile.role) as UserRole,
      branchId: (profile.branch_id as string) ?? null,
      branchName: profile.branch_name as string | undefined,
    }),
    [],
  );

  useEffect(() => {
    let mounted = true;

    const clearSession = () => {
      if (mounted) {
        setAccessToken(null);
        setUser(null);
        localStorage.removeItem(TOKEN_KEY);
      }
    };

    const initSession = async () => {
      setIsLoading(true);
      const token = localStorage.getItem(TOKEN_KEY);

      if (!token) {
        clearSession();
        if (mounted) setIsLoading(false);
        return;
      }

      if (mounted) {
        setAccessToken(token);
      }

      try {
        const profile = await apiClient.get<Record<string, unknown>>('/profile', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (mounted) setUser(resolveUser(profile));
      } catch (err) {
        console.error('Profile fetch failed during initialization:', err);
        clearSession();
      } finally {
        if (mounted) setIsLoading(false);
      }
    };

    initSession();

    return () => {
      mounted = false;
    };
  }, [resolveUser]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await apiClient.post<{
        accessToken: string;
        user: Record<string, unknown>;
      }>('/auth/login', { email, password });

      const resolved = resolveUser(res.user);

      // Only Owner and Branch Manager may access admin
      if (resolved.role !== 'Owner' && resolved.role !== 'Branch Manager') {
        throw new Error('Access denied. Admin portal is for staff only.');
      }

      localStorage.setItem(TOKEN_KEY, res.accessToken);
      setAccessToken(res.accessToken);
      setUser(resolved);
    },
    [resolveUser],
  );

  const logout = useCallback(async () => {
    try {
      // Fire server logout first so the interceptor still has the token in localStorage
      await apiClient.post('/auth/logout');
    } catch (err) {
      console.error('Logout request failed:', err);
    } finally {
      localStorage.removeItem(TOKEN_KEY);
      setAccessToken(null);
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, accessToken, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
