/**
 * GHI CHÚ ĐỌC MÃ — src/services/guest-session.ts
 * Vai trò: Tạo hoặc khôi phục phiên khách từ QR cố định tại bàn.
 * Luồng: Kiểm tra bàn, khóa QR, thông tin khách và Turnstile → khóa lượt mở → dùng lại cookie hợp lệ hoặc tạo phiên → trả token cho controller.
 * Điểm đọc: activateGuest.
 */
import type { UIContext } from '../models/context.js';
import * as queries from '../repositories/guest-session.repository.js';
import { check } from '../utils/errors.js';
import { digest, token } from '../utils/security.js';
import { customerInformation, parseCustomer, verifyTable, verifyTurnstile } from './customer.js';
export async function activateGuest(x: UIContext, existing: string | undefined) {
  const { db, body } = x;
  check(
    !('activationCode' in Object(body)) && !('visitQr' in Object(body)),
    'Use the fixed table QR',
    422,
  );
  const table = await queries.findBanAnForActivateGuest(db.operations, [
    typeof body.tableCode === 'string' ? body.tableCode.slice(0, 81) : null,
  ]);
  verifyTable(table, body.tableKey);
  const customer = parseCustomer(customerInformation, body);
  await verifyTurnstile(body.turnstileToken, x.query.clientIp);
  const activation = await db.operations.transaction(async (c) => {
    const visit = await queries.findLuotBuffetForUpdateForActivateGuest(c, [table!.id]);
    check(visit, 'Table is not open', 409, 'TABLE_NOT_OPEN');
    if (existing) {
      const session = await queries.findPhienThietBiForActivateGuest(c, [
        digest(existing),
        visit.id,
      ]);
      if (session) return { id: session!.id, visit_id: session!.visit_id, token: existing };
    }
    const raw = token();
    const session = await queries.insertPhienThietBiForActivateGuest(c, [
      visit.id,
      digest(raw),
      customer.guestName,
      customer.phoneNumber,
    ]);
    return { id: session!.id, visit_id: session!.visit_id, token: raw };
  });

  return activation;
}
