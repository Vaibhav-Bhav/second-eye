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
  const [isLoading, setIsLoading] = useState(true);

  // Resolve profile from the login response (or from a re-validation call)
  const resolveUser = useCallback(
    (profile: Record<string, unknown>): AuthUser => ({
      id: profile.id as string,
      fullName: profile.full_name as string,
      email: profile.email as string,
      // Supabase join returns roles as { role_name: string }
      role: ((profile.roles as Record<string, string>)?.role_name ??
        profile.role) as UserRole,
      branchId: (profile.branch_id as string) ?? null,
      branchName: profile.branch_name as string | undefined,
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

    // Validate the stored token is still alive
    setAccessToken(stored);
    apiClient
      .get<{ user: Record<string, unknown> }>('/admin/dashboard')
      .then(() => {
        // Token is valid — we need the user profile though.
        // Re-fetch via a lightweight call. We'll use Supabase's getUser
        // to avoid adding a dedicated /me endpoint.
        return supabase.auth.getUser(stored);
      })
      .then(async ({ data }) => {
        if (!data.user) throw new Error('Invalid session');
        // Fetch the profile row
        const profile = await apiClient.get<Record<string, unknown>>(
          '/profile',
        );
        setUser(resolveUser(profile));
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

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setAccessToken(null);
    setUser(null);
    // Fire-and-forget — server logout is a no-op (stateless JWT)
    apiClient.post('/auth/logout').catch(() => {});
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
