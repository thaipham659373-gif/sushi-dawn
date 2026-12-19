/**
 * GHI CHÚ ĐỌC MÃ — src/utils/errors.ts
 * Vai trò: Định nghĩa lỗi nghiệp vụ và hàm kiểm tra điều kiện.
 * Luồng: check nhận điều kiện → nếu sai ném ApiError mang status/code → middleware lỗi chuyển thành HTTP.
 * Điểm đọc: ApiError, check.
 */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}
export function check(
  value: unknown,
  message: string,
  status = 409,
  code = 'CONFLICT',
): asserts value {
  if (!value) throw new ApiError(status, code, message);
}
