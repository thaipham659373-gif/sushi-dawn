// =============================================================================
// TIỆN ÍCH · ETag: dấu vân tay nội dung một dòng dữ liệu
// -----------------------------------------------------------------------------
// Giao diện gửi lại qua header If-Match khi sửa; Model so sánh để không ghi đè bản người khác vừa đổi.
// =============================================================================
import { canonical, digest } from './security.js';

export function etag(row: any) {
  return '"' + digest(canonical(row)).toString('hex') + '"';
}
