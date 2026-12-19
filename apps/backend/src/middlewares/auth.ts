/**
 * GHI CHÚ ĐỌC MÃ — src/middlewares/auth.ts
 * Vai trò: Cầu nối giữa yêu cầu HTTP và service xác thực.
 * Luồng: Lấy Authorization và IP từ request → gọi authenticateCredential → trả actor hoặc lỗi.
 * Điểm đọc: authenticate.
 */
import type { Request } from 'express';
import type { Databases } from '../models/database.js';
import { authenticateCredential } from '../services/authentication.js';
export { ownVisit } from '../services/authorization.js';
export { staffNetwork } from '../utils/network.js';
export function authenticate(db: Databases, req: Request, permission: string) {
  return authenticateCredential(db, req.headers.authorization, req.ip, permission);
}
