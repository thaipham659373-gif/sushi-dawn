// =============================================================================
// TIỆN ÍCH · Lỗi nghiệp vụ và hàm kiểm tra điều kiện
// -----------------------------------------------------------------------------
// check(điều kiện, câu báo lỗi, status, code): sai thì ném ApiError; middlewares/error.ts
// chuyển lỗi thành câu trả lời HTTP qua views/error.view.ts.
// =============================================================================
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
