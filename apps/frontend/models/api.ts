// ============================================================================
// models/api.ts — HÀM GỌI BACKEND DÙNG CHUNG CHO CẢ 3 PHẦN (khách, nhân viên, quản lý)
// ----------------------------------------------------------------------------
// Màn hình nào cần dữ liệu từ backend đều gọi: api('GET' | 'POST' | ..., '/đường-dẫn', {...})
// Ví dụ (EntryScreen.tsx dòng 80): await api<GuestSession>('GET', '/guest/current')
//
// Đường đi của một lời gọi:
//   màn hình → api() ở file này → fetch('/api/v1/...') → next.config.ts chuyển tiếp → backend
//
// File này lo giùm mọi màn hình 4 việc:
//   1. Kèm thông tin chuẩn (X-API-Contract, CSRF, Idempotency-Key)
//   2. Đổi dữ liệu gửi đi thành JSON
//   3. Lỗi → tạo "phiếu lỗi" ApiError có câu tiếng Việt (lấy từ models/errors.ts)
//   4. Thành công → chỉ trả lại phần `data` trong phản hồi
// ============================================================================

// messageFor: đổi mã lỗi thành câu tiếng Việt (models/errors.ts)
import { messageFor } from '@/models/errors';
// uuid: tạo mã ngẫu nhiên không trùng, dùng làm Idempotency-Key (models/uuid.ts)
import { uuid } from '@/models/uuid';

// Gọi API backend qua /api/v1 (Next chuyển tiếp sang Express, xem next.config.ts).
// - Luôn gửi X-API-Contract: ui-v1 để vào đúng bộ API cho giao diện.
// - Lệnh ghi (POST/PATCH/PUT/DELETE) tự có Idempotency-Key. Muốn bấm lại an toàn khi
//   mất mạng thì tự tạo key một lần rồi truyền vào `idempotencyKey` cho mọi lần thử.
// - Cookie phiên là HttpOnly, trình duyệt tự gửi; JS chỉ giữ csrfToken.
// - Kết quả thành công là phần `data`; lỗi ném ApiError có `code` và câu tiếng Việt.

// "Phiếu báo lỗi" khi gọi API thất bại. Màn hình bắt bằng try/catch rồi đọc các trường:
//   status        : số lỗi HTTP (404, 429...; 0 = mất mạng)
//   code          : mã lỗi, ví dụ 'TABLE_NOT_OPEN'
//   message       : câu tiếng Việt để hiện cho người dùng
//   serverMessage : câu gốc backend gửi (nếu có)
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public serverMessage?: string,
  ) {
    // lưu câu tiếng Việt vào phần lỗi gốc của JavaScript
    super(message);
    // đặt tên loại lỗi để dễ nhận ra khi xem lỗi trong trình duyệt
    this.name = 'ApiError';
  }
}

// 5 kiểu gọi: GET = lấy dữ liệu; POST / PATCH / PUT / DELETE = ghi dữ liệu
type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
// Các lựa chọn thêm khi gọi api() — đều không bắt buộc
// Một lệnh ghi (POST/PATCH/PUT/DELETE) do Model mô tả: đường dẫn + dữ liệu gửi.
// Controller gửi lệnh qua useCommand / useManagerCommand (giữ Idempotency-Key khi bấm lại).
export type Command = { method: 'POST' | 'PATCH' | 'PUT' | 'DELETE'; path: string; body?: unknown };

export type ApiOptions = {
  // dữ liệu gửi đi, ví dụ { tableCode: 'B17', guestName: 'Lan' }
  body?: unknown;
  // mã chống giả mạo (CSRF) — lấy từ phiên đăng nhập / phiên khách
  csrf?: string;
  // mã chống ghi trùng; không truyền thì dòng "Idempotency-Key" bên dưới tự tạo
  idempotencyKey?: string;
  // thông tin kèm thêm (ví dụ If-Match khi sửa dữ liệu có ETag)
  headers?: Record<string, string>;
  // "nút hủy" giữa chừng (AbortController) khi màn hình không cần kết quả nữa
  signal?: AbortSignal;
};

// HÀM CHÍNH
//   api<T>  : T là chỗ trống cho kiểu kết quả. Gọi api<GuestSession>(...) thì kết quả có dạng GuestSession
//   method  : 'GET', 'POST'...
//   path    : đường dẫn sau /api/v1, ví dụ '/guest/current'
//   options : lựa chọn thêm (ApiOptions), mặc định rỗng
//   trả về Promise<T>: phải "await" mới lấy được kết quả
export async function api<T>(method: Method, path: string, options: ApiOptions = {}): Promise<T> {
  // --- Bước 1: chuẩn bị thông tin kèm theo gói tin (headers) ---
  const headers: Record<string, string> = {
    // báo backend: dùng bộ API dành cho giao diện (ui-v1)
    'X-API-Contract': 'ui-v1',
    // xin backend trả về dạng JSON
    Accept: 'application/json',
    // cộng thêm thông tin người gọi tự truyền vào (nếu có)
    ...options.headers,
  };
  // --- Bước 2: chuẩn bị dữ liệu gửi đi (body) ---
  let body: BodyInit | undefined;
  // dữ liệu là file/ảnh (FormData) → gửi nguyên, trình duyệt tự đóng gói
  if (options.body instanceof FormData) body = options.body;
  // dữ liệu thường → báo là JSON rồi đổi object thành chữ: { a: 1 } → '{"a":1}'
  else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }
  // có mã CSRF → kèm vào để backend biết lệnh đến từ đúng trang của mình
  if (options.csrf) headers['X-CSRF-Token'] = options.csrf;
  // lệnh ghi (không phải GET) → kèm mã chống ghi trùng.
  // Bấm 2 lần hoặc mạng chập chờn gửi lại: cùng mã → backend chỉ ghi 1 lần.
  if (method !== 'GET') headers['Idempotency-Key'] = options.idempotencyKey ?? uuid();

  // --- Bước 3: gửi đi thật ---
  let response: Response;
  try {
    // '/api/v1' + '/guest/current' → '/api/v1/guest/current'
    // (next.config.ts chuyển tiếp mọi /api/... sang backend cổng 4000)
    response = await fetch('/api/v1' + path, {
      method,
      headers,
      body,
      // gửi kèm cookie phiên của máy (sd_guest / sd_staff / sd_manager)
      credentials: 'same-origin',
      // luôn lấy dữ liệu mới, không dùng bản lưu tạm
      cache: 'no-store',
      signal: options.signal,
    });
  } catch (error) {
    // bị hủy chủ động (signal) → báo nguyên lỗi hủy lên trên, không coi là mất mạng
    if ((error as Error).name === 'AbortError') throw error;
    // không gửi được (mất Wi-Fi, máy chủ tắt) → phiếu lỗi NETWORK_ERROR
    // câu hiện ra: "Mất kết nối mạng. Kiểm tra Wi-Fi rồi thử lại."
    throw new ApiError(0, 'NETWORK_ERROR', messageFor('NETWORK_ERROR', 0));
  }

  // --- Bước 4: đọc phản hồi ---
  // đọc phản hồi thành chữ
  const text = await response.text();
  // đổi chữ sang dữ liệu JSON; không phải JSON thì coi như rỗng (null)
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  // --- Bước 5a: backend báo lỗi (mã HTTP không phải 2xx) ---
  if (!response.ok) {
    // lấy mã lỗi backend gửi; không có thì tự đặt: 429 → 'RATE_LIMITED', 500 → 'HTTP_500'...
    const code: string =
      json?.error?.code ??
      json?.code ??
      (response.status === 429 ? 'RATE_LIMITED' : `HTTP_${response.status}`);
    // câu gốc backend gửi (có thể tiếng Anh)
    const serverMessage: string | undefined = json?.error?.message ?? json?.detail;
    // tạo phiếu lỗi kèm câu tiếng Việt rồi "ném" cho màn hình — màn hình bắt bằng catch
    throw new ApiError(
      response.status,
      code,
      messageFor(code, response.status, serverMessage),
      serverMessage,
    );
  }
  // --- Bước 5b: thành công ---
  // Phản hồi luôn có `meta`; khi không có dữ liệu (vd. KH09 lúc bàn chưa yêu cầu thanh toán)
  // backend bỏ hẳn khóa `data` → trả null cho trang tự xử lý.
  // Ví dụ: backend trả { data: { table: { code: 'B17' } }, meta: {...} } → trả lại { table: { code: 'B17' } }
  if (json && typeof json === 'object' && ('data' in json || 'meta' in json)) return (json.data ?? null) as T;
  // phản hồi dạng khác → trả nguyên
  return json as T;
}

// Kiểm tra một lỗi có phải phiếu ApiError không; truyền thêm status thì kiểm tra đúng số đó.
// Ví dụ (EntryScreen.tsx dòng 53): isApiError(error, 404) → true nếu lỗi là "không tìm thấy"
export const isApiError = (error: unknown, status?: number): error is ApiError =>
  error instanceof ApiError && (status === undefined || error.status === status);

// Lấy câu tiếng Việt để hiện lên màn hình; lỗi lạ (không phải ApiError) → câu chung.
// Ví dụ (EntryScreen.tsx dòng 55): setCheckError(errorText(error))
export const errorText = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Có lỗi xảy ra, vui lòng thử lại.';
