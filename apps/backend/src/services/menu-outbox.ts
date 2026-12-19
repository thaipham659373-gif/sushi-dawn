/**
 * GHI CHÚ ĐỌC MÃ — src/services/menu-outbox.ts
 * Vai trò: Chuyển sự kiện còn/hết món từ operations sang management.
 * Luồng: Khóa lô sự kiện chưa chuyển → cập nhật món nếu sự kiện không cũ hơn dữ liệu hiện tại → đánh dấu đã chuyển → trả số sự kiện.
 * Điểm đọc: dispatchMenuOutbox.
 */
import type { Databases } from '../models/database.js';
import * as queries from '../repositories/menu-outbox.repository.js';
export async function dispatchMenuOutbox(db: Databases) {
  return db.operations.transaction(async (c) => {
    const events = (await queries.listHangDoiCapNhatMonForUpdateForDispatchMenuOutbox(c)).rows;
    for (const event of events) {
      await queries.updateMonAnForDispatchMenuOutbox(db.management, [
        event.dish_id,
        event.available,
        event.staff_id,
        event.created_at,
      ]);
      await queries.updateHangDoiCapNhatMonForDispatchMenuOutbox(c, [event.id]);
    }
    return events.length;
  });
}
