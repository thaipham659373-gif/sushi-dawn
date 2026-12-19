/**
 * GHI CHÚ ĐỌC MÃ — src/middlewares/error.ts
 * Vai trò: Đổi lỗi nội bộ thành phản hồi HTTP an toàn.
 * Luồng: Nhận lỗi từ handler → phân loại lỗi validation/nghiệp vụ/database → ghi thông tin cần thiết → trả lỗi theo hợp đồng UI hoặc legacy.
 * Điểm đọc: errorHandler.
 */
import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { ApiError } from '../utils/errors.js';
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  let status = 500,
    code = 'INTERNAL_ERROR',
    message = 'Lỗi hệ thống';
  let details: unknown;
  if (err instanceof ZodError) {
    status = 400;
    code = 'VALIDATION_ERROR';
    message = 'Dữ liệu không hợp lệ';
    details = err.issues;
  } else if (err instanceof ApiError) {
    status = err.status;
    code = err.code;
    message = err.message;
    details = err.details;
  } else if (['23505', '23503', '23514', '40001', '40P01', '55P03', '57014'].includes(err.code)) {
    status = 409;
    code = 'DATABASE_CONFLICT';
    message =
      'Dữ liệu xung đột hoặc thao tác đang bận; kiểm tra nội dung hoặc thử lại cùng Idempotency-Key';
  } else if (
    err.code === '22P02' ||
    err.code === '22007' ||
    err.code === '22008' ||
    err.type === 'entity.parse.failed'
  ) {
    status = 400;
    code = 'INVALID_DATA';
    message = 'Dữ liệu sai định dạng';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    code = 'PAYLOAD_TOO_LARGE';
    message = 'Nội dung gửi quá lớn';
  }
  if (status === 500)
    console.error(JSON.stringify({ requestId: res.locals.requestId, error: err.message }));
  if (err.code === 'LIMIT_FILE_SIZE') {
    status = 413;
    code = 'UPLOAD_TOO_LARGE';
    message = 'Ảnh tối đa 5 MB mỗi tệp';
  } else if (String(err.code ?? '').startsWith('LIMIT_')) {
    status = 400;
    code = 'INVALID_MULTIPART';
    message = 'Số tệp hoặc trường multipart không hợp lệ';
  }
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
};
