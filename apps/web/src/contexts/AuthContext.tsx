import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import type { UserRole } from '@secondeye/types';
import { supabase } from '../lib/supabase';
import { apiClient } from '../lib/api-client';
import type { Session } from '@supabase/supabase-js';

export interface AuthUser {
  id: string;
  fullName: string;
  full_name?: string;
  name?: string;
  email: string;
  phone?: string;
  gender?: string;
  role: UserRole;
  branch_name?: string;
  branch_id?: string;
}

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (data: { fullName: string; email: string; phone: string; password: string }) => Promise<void>;
  forgotPassword: (email: string) => Promise<void>;
  logout: () => void;
  updateUser: (data: Partial<AuthUser>) => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => {
    try {
      const stored = localStorage.getItem('authUser');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });
  const [accessToken, setAccessToken] = useState<string | null>(() => {
    return localStorage.getItem('accessToken');
  });
  const [isLoading, setIsLoading] = useState(true);

  const syncGoogleUser = useCallback(async (session: Session | null) => {
    if (!session) {
      const storedToken = localStorage.getItem('accessToken');
      const storedUser = localStorage.getItem('authUser');
      if (storedToken && storedUser) {
        try {
          setAccessToken(storedToken);
          setUser(JSON.parse(storedUser));
        } catch {
          localStorage.removeItem('accessToken');
          localStorage.removeItem('authUser');
          setUser(null);
          setAccessToken(null);
        }
      } else {
        setUser(null);
        setAccessToken(null);
      }
      setIsLoading(false);
      return;
    }

    try {
      const syncRes = await apiClient.post<{ accessToken: string; user: AuthUser }>('/auth/google-sync', {
        email: session.user.email,
        name: session.user.user_metadata?.full_name || session.user.user_metadata?.name,
        avatar: session.user.user_metadata?.avatar_url || session.user.user_metadata?.picture,
        phone: session.user.user_metadata?.phone,
      });

      if (syncRes && syncRes.accessToken) {
        setAccessToken(syncRes.accessToken);
        setUser(syncRes.user);
        localStorage.setItem('accessToken', syncRes.accessToken);
        localStorage.setItem('authUser', JSON.stringify(syncRes.user));
      }
    } catch (syncErr) {
      console.error('[AuthContext] Google sync failed:', syncErr);
      const storedToken = localStorage.getItem('accessToken');
      const storedUser = localStorage.getItem('authUser');
      if (storedToken && storedUser) {
        setAccessToken(storedToken);
        setUser(JSON.parse(storedUser));
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      syncGoogleUser(session);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (session) {
        await syncGoogleUser(session);
      }
      if (event === 'SIGNED_IN') {
        const pendingRaw = localStorage.getItem('secondeye_pending_cart_item');
        if (pendingRaw && session?.user) {
          try {
            const item = JSON.parse(pendingRaw);
            const variantId = item.variantId || item.variant_id;
            const lensPackageId = item.lensPackageId || item.lens_package_id || item.lensCustomization?.package_id;
            const lensTypeId = item.lensTypeId || item.lens_type_id || item.lensCustomization?.power_type_id;
            const prescriptionId = item.prescriptionId || item.prescription_id;
            const customization = item.lensCustomization || item.customization;
            let prescription = item.prescription;
            if (!prescription && customization?.prescription) {
              const p = customization.prescription;
              prescription = {
                name: p.patient_name ? `Prescription - ${p.patient_name}` : 'Prescription',
                type: customization.prescription_mode === 'upload' ? 'upload' : 'manual',
                file_url: p.file_url,
                image_url: p.file_url,
                details: {
                  odSph: p.od?.sph || '',
                  odCyl: p.od?.cyl || '',
                  odAxis: p.od?.axis || '',
                  odAdd: p.od?.add || '',
                  osSph: p.os?.sph || '',
                  osCyl: p.os?.cyl || '',
                  osAxis: p.os?.axis || '',
                  osAdd: p.os?.add || '',
                  patientName: p.patient_name || '',
                  patientPhone: p.patient_phone || '',
                  ...p,
                },
              };
            }

            await apiClient.post('/cart', {
              variantId,
              lensTypeId: lensTypeId && String(lensTypeId).trim() !== '' ? lensTypeId : undefined,
              lensPackageId: lensPackageId && String(lensPackageId).trim() !== '' ? lensPackageId : undefined,
              prescriptionId: prescriptionId && String(prescriptionId).trim() !== '' ? prescriptionId : undefined,
              prescription,
              quantity: item.quantity || 1,
              customization,
            });

            localStorage.removeItem('secondeye_pending_cart_item');
            const target = localStorage.getItem('secondeye_auth_redirect');
            if (target) {
              localStorage.removeItem('secondeye_auth_redirect');
              window.location.href = target;
            }
          } catch (e) {
            console.error('Failed to sync pending item on auth state change in AuthContext:', e);
          }
        }
      }
    });

    return () => subscription.unsubscribe();
  }, [syncGoogleUser]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiClient.post<{ accessToken: string; user: AuthUser }>('/auth/login', {
      email,
      password,
    });

    if (res && res.accessToken) {
      setAccessToken(res.accessToken);
      setUser(res.user);
      localStorage.setItem('accessToken', res.accessToken);
      localStorage.setItem('authUser', JSON.stringify(res.user));
    }
  }, []);

  const register = useCallback(
    async (data: { fullName: string; email: string; phone: string; password: string }) => {
      const res = await apiClient.post<{ accessToken: string; user: AuthUser }>('/auth/register', data);
      if (res && res.accessToken) {
        setAccessToken(res.accessToken);
        setUser(res.user);
        localStorage.setItem('accessToken', res.accessToken);
        localStorage.setItem('authUser', JSON.stringify(res.user));
      }
    },
    []
  );

  const forgotPassword = useCallback(async (email: string) => {
    await apiClient.post('/auth/forgot-password', { email });
  }, []);

  const logout = useCallback(async () => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('authUser');
    setUser(null);
    setAccessToken(null);

    try {
      await apiClient.post('/auth/logout');
    } catch {}

    try {
      await supabase.auth.signOut();
    } catch {}
  }, []);

  const updateUser = useCallback((data: Partial<AuthUser>) => {
    setUser((prev) => {
      const updated = prev ? { ...prev, ...data } : null;
      if (updated) {
        localStorage.setItem('authUser', JSON.stringify(updated));
      }
      return updated;
    });
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, accessToken, isLoading, login, register, forgotPassword, logout, updateUser }}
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
