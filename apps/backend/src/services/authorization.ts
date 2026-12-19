/**
 * GHI CHÚ ĐỌC MÃ — src/services/authorization.ts
 * Vai trò: Kiểm tra khách chỉ thao tác trên lượt của mình.
 * Luồng: Nhận actor và visitId → nếu là thiết bị khách, so sánh lượt sở hữu → cho tiếp tục hoặc báo lỗi quyền.
 * Điểm đọc: ownVisit.
 */
import type { Actor } from '../models/context.js';
import { check } from '../utils/errors.js';
export function ownVisit(x: { actor: Actor; params: Record<string, string> }) {
  if (x.actor.kind === 'device')
    check(x.params.visitId === x.actor.visitId, 'Thiết bị không thuộc lượt này', 403);
}
