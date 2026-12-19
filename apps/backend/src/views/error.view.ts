// =============================================================================
// VIEW · Trả lỗi
// -----------------------------------------------------------------------------
// API giao diện: dạng application/problem+json (có code để frontend tự dịch câu tiếng Việt).
// API cũ: { error: { code, message, details }, requestId }.
// =============================================================================
import type { Response } from 'express';

export function renderError(
  res: Response,
  status: number,
  code: string,
  message: string,
  details?: unknown,
) {
  if (res.locals.uiContract) {
    res
      .status(status)
      .type('application/problem+json')
      .json({
        type: 'about:blank',
        title: message,
        status,
        detail: message,
        code,
        requestId: res.locals.requestId,
        ...(details ? { errors: details } : {}),
        error: { code, message },
      });
    return;
  }
  res.status(status).json({
    error: { code, message, ...(details ? { details } : {}) },
    requestId: res.locals.requestId,
  });
}
