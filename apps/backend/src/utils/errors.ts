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
