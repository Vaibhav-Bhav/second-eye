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

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  const body = (await res.json()) as ApiSuccess<T> | ApiErrorBody;

  if (!body.success) {
    throw new ApiRequestError(body.message, body.error.code);
  }
  return body.data;
}

export const apiClient = {
  get: <T>(path: string) => request<T>(path, { method: 'GET' }),
  post: <T>(path: string, data?: unknown) =>
    request<T>(path, { method: 'POST', body: data ? JSON.stringify(data) : undefined }),
  put: <T>(path: string, data?: unknown) =>
    request<T>(path, { method: 'PUT', body: data ? JSON.stringify(data) : undefined }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};
