// Thin fetch wrapper matching API_Design.docx's response envelope
// ({ success, message, data } / { success, message, error }).
import { supabase } from './supabase';

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5000/api/v1';

interface ApiSuccess<T> {
  success: true;
  message: string;
  data: T;
}
interface ApiErrorBody {
  success: false;
  message: string;
  error: { code: string };
}

export class ApiRequestError extends Error {
  code: string;
  constructor(message: string, code: string) {
    super(message);
    this.code = code;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  // Dynamically read token from localStorage (unified backend token) or Supabase session
  let token = localStorage.getItem('accessToken');
  if (!token) {
    const { data: sessionData } = await supabase.auth.getSession();
    token = sessionData?.session?.access_token ?? null;
  }

  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers as Record<string, string> || {}),
  };

  if (!isFormData && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const body = (await res.json()) as ApiSuccess<T> | ApiErrorBody;

  if (!body.success) {
    throw new ApiRequestError(body.message, (body as ApiErrorBody).error?.code || 'ERROR');
  }
  return (body as any).data !== undefined ? (body as any).data : (body as any);
}

export const apiClient = {
  get: <T>(path: string, options?: { params?: Record<string, any> }) => {
    let url = path;
    if (options?.params) {
      const searchParams = new URLSearchParams();
      Object.entries(options.params).forEach(([k, v]) => {
        if (v !== undefined && v !== null) {
          searchParams.append(k, String(v));
        }
      });
      const qs = searchParams.toString();
      if (qs) {
        url += (url.includes('?') ? '&' : '?') + qs;
      }
    }
    return request<T>(url, { method: 'GET' });
  },
  post: <T>(path: string, data?: unknown) => {
    const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
    return request<T>(path, {
      method: 'POST',
      body: isFormData ? (data as FormData) : (data !== undefined ? JSON.stringify(data) : undefined),
    });
  },
  put: <T>(path: string, data?: unknown) => {
    const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
    return request<T>(path, {
      method: 'PUT',
      body: isFormData ? (data as FormData) : (data !== undefined ? JSON.stringify(data) : undefined),
    });
  },
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};
