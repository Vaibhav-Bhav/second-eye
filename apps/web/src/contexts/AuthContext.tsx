import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import type { UserRole } from '@secondeye/types';
import { supabase } from '../lib/supabase';
import { apiClient } from '../lib/api-client';

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  role: UserRole;
}

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (data: { fullName: string; email: string; phone: string; password: string }) => Promise<void>;
  forgotPassword: (email: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

const TOKEN_KEY = 'secondeye_access_token';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Resolve profile from the login response (or from a re-validation call)
  const resolveUser = useCallback(
    (profile: Record<string, unknown>): AuthUser => ({
      id: profile.id as string,
      fullName: profile.full_name as string,
      email: profile.email as string,
      phone: profile.phone as string | undefined,
      role: ((profile.roles as Record<string, string>)?.role_name ??
        profile.role) as UserRole,
    }),
    [],
  );

  // On mount: try to restore session from stored token
  useEffect(() => {
    const stored = localStorage.getItem(TOKEN_KEY);
    if (!stored) {
      setIsLoading(false);
      return;
    }

    setAccessToken(stored);
    // Validate the stored token by fetching profile
    supabase.auth
      .getUser(stored)
      .then(async ({ data }) => {
        if (!data.user) throw new Error('Invalid session');
        // Fetch the profile row — may 501 in dev, that's OK
        try {
          const profile = await apiClient.get<Record<string, unknown>>('/profile');
          setUser(resolveUser(profile));
        } catch {
          // Profile endpoint may be 501 — use Supabase user metadata as fallback
          setUser({
            id: data.user.id,
            fullName: data.user.user_metadata?.full_name as string ?? 'Customer',
            email: data.user.email ?? '',
            phone: data.user.user_metadata?.phone as string | undefined,
            role: 'Customer',
          });
        }
      })
      .catch(() => {
        // Token expired or invalid — clear it
        localStorage.removeItem(TOKEN_KEY);
        setAccessToken(null);
        setUser(null);
      })
      .finally(() => setIsLoading(false));
  }, [resolveUser]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await apiClient.post<{
        accessToken: string;
        user: Record<string, unknown>;
      }>('/auth/login', { email, password });

      const resolved = resolveUser(res.user);
      localStorage.setItem(TOKEN_KEY, res.accessToken);
      setAccessToken(res.accessToken);
      setUser(resolved);
    },
    [resolveUser],
  );

  const register = useCallback(
    async (data: { fullName: string; email: string; phone: string; password: string }) => {
      await apiClient.post('/auth/register', {
        fullName: data.fullName,
        email: data.email,
        phone: data.phone,
        password: data.password,
      });
      // Registration successful — user needs to log in separately
    },
    [],
  );

  const forgotPassword = useCallback(async (email: string) => {
    await apiClient.post('/auth/forgot-password', { email });
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setAccessToken(null);
    setUser(null);
    // Fire-and-forget — server logout is a no-op (stateless JWT)
    apiClient.post('/auth/logout').catch(() => {});
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, accessToken, isLoading, login, register, forgotPassword, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
