// =============================================================================
// MODEL · Biên nhận lệnh (Idempotency): đọc lại kết quả một lệnh đã gửi khi mất mạng giữa chừng.
// =============================================================================
import { camel } from '../utils/case.js';
import { check } from '../utils/errors.js';
import { decryptReceipt } from '../utils/security.js';
import { one } from './db.js';
import type { Context, UIContext } from './shared/context.js';

/** HT03 / HT04 / HT05 · Kết quả lệnh theo (mã API, Idempotency-Key) của chính người hỏi. */
export async function commandResult(x: UIContext, operation: string, key: string) {
  const mapping: Record<string, [keyof Context['db'], string]> = {
    KH05: ['operations', 'createOrder'],
    KH07: ['operations', 'cancelOrder'],
    KH10: ['operations', 'ui:KH10'],
    KH12: ['operations', 'ui:KH12'],
    NV03: ['operations', 'openVisit'],
    NV05: ['operations', 'addGuests'],
    NV09: ['operations', 'upgrade'],
    NV10: ['operations', 'extend'],
    NV12: ['operations', 'closeVisit'],
    NV49: ['operations', 'ui:NV49'],
    NV16: ['operations', 'revokeDevice'],
    NV19: ['operations', 'approve'],
    NV21: ['operations', 'exclude'],
    NV23: ['management', 'availability'],
    NV24: ['operations', 'serve'],
    NV25: ['operations', 'correctServing'],
    NV32: ['finance', 'checkout'],
    NV33: ['finance', 'cancelCheckout'],
    NV35: ['finance', 'provisional'],
    NV36: ['finance', 'recordPayment'],
    NV37: ['finance', 'confirmPayment'],
    NV38: ['finance', 'correctPayment'],
    NV39: ['finance', 'refund'],
    NV43: ['operations', 'reprint'],
    QL12: ['management', 'createGroup'],
    QL15: ['management', 'createDish'],
    QL22: ['management', 'createPolicy'],
    QL26: ['finance', 'ui:QL26'],
    QL28: ['management', 'createAccount'],
    QL30: ['management', 'password'],
  };
  const found = mapping[operation] ?? [
    operation.startsWith('QL') ? 'management' : 'operations',
    'ui:' + operation,
  ];
  const scope = `${x.actor.kind}:${x.actor.id}:${found[1]}:${key}`;
  const r = await one(
    x.db[found[0] as keyof Context['db']],
    'SELECT phan_hoi_json FROM buffet.bien_nhan_api WHERE pham_vi=$1',
    [scope],
  );
  check(r, 'Chưa có kết quả lệnh của chủ thể này', 404);
  return {
    operation,
    requestKey: key,
    status: 'completed',
    result: camel(decryptReceipt(r.response)),
  };
}
