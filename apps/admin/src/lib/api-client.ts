// Thin fetch wrapper matching API_Design.docx's response envelope
// ({ success, message, data } / { success, message, error }).
const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5000/api/v1';

interface ApiSuccess<T> {
  success: true;
  message: string;
  data: T;
}
interface ApiErrorBody {
  success: false;
  message: string;
  error?: { code: string };
  details?: string;
}

export class ApiRequestError extends Error {
  code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.code = code;
  }
}

export interface RequestOptions extends RequestInit {
  responseType?: 'blob' | 'json' | 'text';
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const token = localStorage.getItem('secondeye_access_token');

  const isFormData = options.body instanceof FormData;
  const headers: HeadersInit = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  if (!isFormData && !(headers as Record<string, string>)['Content-Type'] && options.responseType !== 'blob') {
    (headers as Record<string, string>)['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (options.responseType === 'blob') {
    if (!res.ok) {
      throw new ApiRequestError(`Request failed with status ${res.status}`);
    }
    const blobData = await res.blob();
    return { data: blobData } as unknown as T;
  }

  if (options.responseType === 'text') {
    if (!res.ok) {
      let errorMsg = `Request failed with status ${res.status}`;
      try {
        const errBody = (await res.json()) as ApiErrorBody;
        if (errBody?.message) {
          errorMsg = errBody.details ? `${errBody.message}: ${errBody.details}` : errBody.message;
        }
      } catch {
        // Non-JSON error body; keep status message
      }
      throw new ApiRequestError(errorMsg);
    }
    return (await res.text()) as unknown as T;
  }

  const body = (await res.json()) as ApiSuccess<T> | ApiErrorBody;

  if (!body.success) {
    const errorMsg = body.details ? `${body.message}: ${body.details}` : body.message;
    throw new ApiRequestError(errorMsg, body.error?.code);
  }
  return body.data;
}

export const apiClient = {
  get: <T>(path: string, options?: RequestOptions) => request<T>(path, { method: 'GET', ...options }),
  post: <T>(path: string, data?: unknown, options?: RequestOptions) =>
    request<T>(path, { method: 'POST', body: data instanceof FormData ? data : (data ? JSON.stringify(data) : undefined), ...options }),
  put: <T>(path: string, data?: unknown, options?: RequestOptions) =>
    request<T>(path, { method: 'PUT', body: data instanceof FormData ? data : (data ? JSON.stringify(data) : undefined), ...options }),
  patch: <T>(path: string, data?: unknown, options?: RequestOptions) =>
    request<T>(path, { method: 'PATCH', body: data instanceof FormData ? data : (data ? JSON.stringify(data) : undefined), ...options }),
  delete: <T>(path: string, options?: RequestOptions) => request<T>(path, { method: 'DELETE', ...options }),
};
