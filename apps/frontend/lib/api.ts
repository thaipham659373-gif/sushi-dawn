import { messageFor } from './errors';
import { uuid } from './uuid';

// Gọi API backend qua /api/v1 (Next chuyển tiếp sang Express, xem next.config.ts).
// - Luôn gửi X-API-Contract: ui-v1 để vào đúng bộ API cho giao diện.
// - Lệnh ghi (POST/PATCH/PUT/DELETE) tự có Idempotency-Key. Muốn bấm lại an toàn khi
//   mất mạng thì tự tạo key một lần rồi truyền vào `idempotencyKey` cho mọi lần thử.
// - Cookie phiên là HttpOnly, trình duyệt tự gửi; JS chỉ giữ csrfToken.
// - Kết quả thành công là phần `data`; lỗi ném ApiError có `code` và câu tiếng Việt.

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public serverMessage?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
export type ApiOptions = {
  body?: unknown;
  csrf?: string;
  idempotencyKey?: string;
  headers?: Record<string, string>;
  signal?: AbortSignal;
};

export async function api<T>(method: Method, path: string, options: ApiOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    'X-API-Contract': 'ui-v1',
    Accept: 'application/json',
    ...options.headers,
  };
  let body: BodyInit | undefined;
  if (options.body instanceof FormData) body = options.body;
  else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }
  if (options.csrf) headers['X-CSRF-Token'] = options.csrf;
  if (method !== 'GET') headers['Idempotency-Key'] = options.idempotencyKey ?? uuid();

  let response: Response;
  try {
    response = await fetch('/api/v1' + path, {
      method,
      headers,
      body,
      credentials: 'same-origin',
      cache: 'no-store',
      signal: options.signal,
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new ApiError(0, 'NETWORK_ERROR', messageFor('NETWORK_ERROR', 0));
  }

  const text = await response.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!response.ok) {
    const code: string =
      json?.error?.code ?? json?.code ?? (response.status === 429 ? 'RATE_LIMITED' : `HTTP_${response.status}`);
    const serverMessage: string | undefined = json?.error?.message ?? json?.detail;
    throw new ApiError(response.status, code, messageFor(code, response.status, serverMessage), serverMessage);
  }
  // Phản hồi luôn có `meta`; khi không có dữ liệu (vd. KH09 lúc bàn chưa yêu cầu thanh toán)
  // backend bỏ hẳn khóa `data` → trả null cho trang tự xử lý.
  if (json && typeof json === 'object' && ('data' in json || 'meta' in json)) return (json.data ?? null) as T;
  return json as T;
}

export const isApiError = (error: unknown, status?: number): error is ApiError =>
  error instanceof ApiError && (status === undefined || error.status === status);

export const errorText = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Có lỗi xảy ra, vui lòng thử lại.';
